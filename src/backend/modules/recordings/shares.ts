/**
 * Partage des transcriptions entre les postes d'une équipe (R-35 ; lot K-14, `docs/CONTRACTS.md` §9.1, §9.4 point 5,
 * §9.5) — gestionnaires `recordingShares.*` enregistrés par le module `recordings` (responsable : chantier M).
 *
 * Règles tenues ici :
 * - **mode individuel** : toute opération refusée (`FORBIDDEN`, cause `individual_mode`) ; l'aperçu le dit ;
 * - **origine** (appel non rejoué) : seul poste qui connaît l'enregistrement (`recordings`, propre au poste) : contrôle
 *   de l'auteur (`created_by_account_id`), de l'appartenance au projet et à la réunion donnés (MC31-K14C-8, MC32-M-2),
 *   de l'accord d'enregistrement en vigueur, de la portée invoquée et de la référence d'autorisation en vigueur
 *   (MC32-M-1), du contenu (empreinte et taille recalculées sur l'enveloppe) ; ligne `published` écrite dans la même
 *   transaction (§9.1 point 4) ;
 * - **rejeu** (`callInfo().replayed`) : aucune table propre au poste lue ni écrite ; auteur = compte de l'opération ;
 *   portée nommée contrôlée dans les tables répliquées (référence d'autorisation encore en vigueur, demande acceptée) :
 *   le point refuse un partage fait sous une autorisation retirée ou remplacée (MC32-M-1) ;
 * - **file seulement** (`flagConsentWithdrawn`, `retire`) : à l'origine, élément de file correspondant exigé
 *   (`outboxCallMatches`, compte choisi = compte attendu) et retiré dans la transaction, sinon `queue_only` ;
 * - **échéance de `retire`** sur `session.clockNow()`, à l'origine et au point, jamais au rejeu d'une opération reçue
 *   (§9.1 point 12) ;
 * - `events.data` : identifiants seulement (K14L-5) ; aucun texte, titre ni date de réunion ;
 * - **compte attendu d'un élément de file** (`enqueueShareCall`) : titulaire du jeton du poste, ou le compte choisi s'il
 *   est inconnu (`tokenAccountId` `null`, MC32-K-2) ; une écriture locale n'est jamais refusée faute de titulaire.
 */
import { partialSpokenSentence } from '../../../core/contracts/api/recordings';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import {
  decodeRecordingShareEnvelope,
  encodeRecordingShareAudioEnvelope,
  encodeRecordingShareEnvelope,
  RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES,
  RECORDING_SHARE_AUDIO_MAX_BYTES,
  RECORDING_SHARE_ENVELOPE_FORMAT,
  type RecordingShare,
  type RecordingShareAuthorization,
  type RecordingShareAutoRetention,
  type RecordingShareContent,
  type RecordingShareCopy,
  type RecordingShareCoveringScope,
  type RecordingShareGrant,
  type RecordingShareGrantState,
  type RecordingShareKind,
  type RecordingSharePreview,
  type RecordingShareRefusal,
  type RecordingShareRetention,
  UNSHARED_RECORDING_MENTION,
} from '../../../core/contracts/api/recordingShares';
import { outboxCallMatches, type SharedContentState, type SharedCopyState } from '../../../core/contracts/capture';
import { PosError } from '../../../core/contracts/errors';
import type { FieldValues, Proposal } from '../../../core/contracts/entities';
import { findType } from '../../../core/domain/method-model';
import { newId } from '../../../core/domain/ids';
import { SHARED_CONTENT_MAX_BYTES } from '../../../core/sync/protocol';
import { OPERATION_STATE_BATCH_MAX } from '../../../core/contracts/api/sync';
import type { WorkspaceSession } from '../../workspace/session';
import { writeFileAtomic } from '../../util/files';
import { parseJson } from '../../util/json';

type Call = <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

/** Genres d'historique du partage (répliqués : jamais dans `stationEventKinds`). */
export const RECORDING_SHARE_ENTITY = 'recording_share';
export const RECORDING_SHARE_AUTHORIZATION_ENTITY = 'recording_share_authorization';
export const RECORDING_SHARE_GRANT_ENTITY = 'recording_share_grant';
/**
 * Écart avec le point appliqué au rejeu reçu (MC36-M-1, M-4) : genre d'historique **propre au poste**
 * (`stationEventKinds`), jamais compté dans la comparaison des historiques ; consigne qu'une décision ou un état du point
 * a remplacé ici une valeur locale différente.
 */
export const RECORDING_SHARE_GAP_ENTITY = 'recording_share_gap';

interface ShareRow {
  id: string;
  project_id: string;
  kind: string;
  author_account_id: string;
  sha256: string;
  size: number;
  state: SharedContentState;
  state_at: string;
  state_by_account_id: string;
  retention_due_at: string | null;
  retention_auto: number;
  recording_id: string;
  version: number;
  covering_scope: string;
  authorization_ref: string;
  retention_days: number | null;
  retention_justification: string;
  created_at: string;
}

interface AuthorizationRow {
  id: string;
  future_active: number;
  future_since: string | null;
  past_active: number;
  past_since: string | null;
  set_at: string;
  set_by_account_id: string;
}

interface GrantRow {
  id: string;
  recording_id: string;
  meeting_id: string;
  project_id: string;
  requested_by_account_id: string;
  requested_at: string;
  state: RecordingShareGrantState;
  decided_by_account_id: string | null;
  decided_at: string | null;
}

/** Réglage du responsable pour l'application automatique de la conservation (répliquée, portée espace, `recordings.0007`). */
interface AutoRetentionRow {
  id: string;
  enabled: number;
  set_at: string;
  set_by_account_id: string;
}

interface ContentRow {
  share_id: string;
  direction: 'published' | 'received';
  account_id: string;
  project_id: string;
  kind: string;
  sha256: string;
  size: number;
  content: Uint8Array | null;
  state: SharedCopyState;
  received_at: string | null;
  notice: string | null;
}

interface LocalRecording {
  id: string;
  meeting_id: string;
  project_id: string;
  created_at: string;
  created_by_account_id: string | null;
  file_path: string;
  file_name: string;
  mime_type: string;
  size: number;
  sha256: string;
  audio_deleted_at: string | null;
}

const REFUSAL_MESSAGES: Record<RecordingShareRefusal, string> = {
  individual_mode: 'Le partage des transcriptions n’existe qu’en mode équipe.',
  no_authorization: 'Le responsable de l’espace n’a pas autorisé ce partage.',
  scope: 'L’autorisation invoquée ne couvre pas cet enregistrement, ou elle a été retirée ou remplacée depuis la préparation du partage.',
  not_author: 'Seul l’auteur de l’enregistrement peut faire cette opération.',
  unknown_author: 'L’auteur de cet enregistrement n’est pas connu (enregistrement ancien) : il ne peut pas être partagé.',
  consent_withdrawn: 'L’accord d’enregistrement de la réunion n’est pas en vigueur : rien n’est partagé.',
  too_large: `Contenu trop volumineux pour être partagé (limites : transcription ${SHARED_CONTENT_MAX_BYTES} octets, audio ${RECORDING_SHARE_AUDIO_MAX_BYTES} octets utiles).`,
  not_active: 'Ce partage n’est plus dans un état qui permet cette opération.',
  deadline_not_reached: 'L’échéance de conservation de ce partage n’est pas atteinte.',
  audio_until_c5: 'Le partage de l’audio n’est pas encore disponible.',
  queue_only: 'Cette opération ne naît que de la file du poste, jamais d’un geste direct.',
  already_published: 'Les propositions de cette extraction sont déjà publiées.',
  drafts_mismatch: 'Les propositions de l’appel ne sont plus celles présentées pour cette extraction : rechargez la transcription.',
};

/** Refus du partage (codes existants, `details.cause` pris dans `RECORDING_SHARE_REFUSALS`). */
export function shareRefusal(cause: RecordingShareRefusal, code: 'FORBIDDEN' | 'CONFLICT' | 'VALIDATION' = 'FORBIDDEN', message?: string): PosError {
  return new PosError(code, message ?? REFUSAL_MESSAGES[cause], { cause });
}

const STOPPABLE: readonly SharedContentState[] = ['active'];
const NONE: ReadonlySet<string> = new Set();
/**
 * Rang des états d'un partage (MC35-M-1) : actif, puis arrêté (arrêt ou accord retiré), puis final (purgé, retiré). Au
 * rejeu reçu, seules les transitions vers un rang supérieur s'appliquent ; un état final n'est jamais quitté.
 */
const STATE_RANK: Record<SharedContentState, number> = { active: 0, stopped: 1, consent_withdrawn: 1, purged: 2, retired: 2 };

/** Écart au rejeu reçu (MC35-M-1) : opération ignorée, rien n'est écrit ; signalée comme divergence par `index.ts`. */
function backwardRefusal(what: string): PosError {
  return new PosError('CONFLICT', `${what} : l’opération reçue ramènerait en arrière un état déjà atteint sur ce poste (ou quitterait un état final) ; elle est ignorée.`, { cause: 'not_active', backward: true });
}
/** Marge admise entre l'origine de l'échéance (`dueAt − durationDays`) et l'heure du partage (MC33-M-1). */
export const SHARE_DUE_MARGIN_BEFORE_MS = 600_000;
export const SHARE_DUE_MARGIN_AFTER_MS = 300_000;
const PURGEABLE: readonly SharedContentState[] = ['active', 'stopped', 'consent_withdrawn'];

/** Limites montrées avant de partager (R-46 F et suivantes). */
export const RECORDING_SHARE_LIMITS = [
  'Les sauvegardes du dossier du point contiennent les textes partagés à leur date : la suppression partout ne les atteint pas.',
  'Une copie reçue reste lisible sur le poste qui l’a reçue jusqu’à son retrait (arrêt, suppression partout, conservation, perte du droit de lecture).',
  'La justification de la conservation est visible de toute l’équipe.',
  'Le contrôle d’accès est local à chaque poste : il ne remplace pas la confiance entre les membres de l’équipe.',
];

export class RecordingShareService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly call: Call,
  ) {}

  /* ------------------------------------------------------------------------------ Lectures internes */

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  private async team(): Promise<{ team: boolean; canManage: boolean; accountId: string | null }> {
    const st = await this.call('access.status', undefined);
    return { team: st.team, canManage: st.canManage, accountId: st.currentAccount?.id ?? null };
  }

  private async requireTeam(): Promise<{ team: boolean; canManage: boolean; accountId: string | null }> {
    const t = await this.team();
    if (!t.team) throw shareRefusal('individual_mode');
    return t;
  }

  /**
   * Un projet clôturé ou archivé est en lecture seule, partages compris (UC-22) : même refus que les autres modules.
   * Écritures d'origine seulement : un rejeu reçu applique une opération déjà acceptée ailleurs ; les arrêts, retraits
   * d'accord et purges restent permis (retirer un contenu partagé n'est pas une écriture dans le projet).
   */
  private assertProjectWritable(projectId: string): void {
    if (!this.replayed) this.s.projects.assertWritable(this.s.projects.get(projectId));
  }

  /** Le compte choisi lit-il le projet (décision de `projects.get`, sans trace de refus) ? Mode individuel : oui. */
  private async readsProject(projectId: string): Promise<boolean> {
    const mine = await this.call('access.myPermissions', { projectId });
    if (!mine.account) return true;
    const c = mine.capabilities.find((x) => x.method === 'projects.get');
    return !!c && (c.decision === 'always' || c.decision === 'granted');
  }

  /** Réglage en vigueur de l'application automatique : la ligne la plus récente (même ordre que `currentAuthorization`). */
  private currentAutoRetention(): AutoRetentionRow | null {
    return this.s.db.get<AutoRetentionRow>('SELECT * FROM recording_share_auto_retention ORDER BY set_at DESC, id DESC LIMIT 1') ?? null;
  }

  /** Le responsable a-t-il activé l'application automatique de la conservation (jamais sans réglage, R-31) ? */
  private autoRetentionEnabled(): boolean {
    return this.currentAutoRetention()?.enabled === 1;
  }

  private toAutoRetention(r: AutoRetentionRow): RecordingShareAutoRetention {
    return { enabled: r.enabled === 1, setAt: r.set_at, setByAccountId: r.set_by_account_id };
  }

  /** Balayage opportuniste des partages échus « automatique » dans les lectures : jamais au détriment de la lecture. */
  private sweepDueOpportunistic(): void {
    try {
      if (!this.s.db.inTransaction) sweepRetentionDue(this.s);
    } catch {
      /* espace fermé ou occupé : repris au prochain balayage */
    }
  }

  /**
   * Autorisation en vigueur : la ligne la plus récente (heure de l'opération, puis identifiant : même ordre partout),
   * **hors lignes dont l'opération locale a été refusée par le point** (MC36-M-2, choix MC38-M-2 : lues par
   * `refusedAuthorizations`).
   */
  private currentAuthorization(refused: ReadonlySet<string> = NONE): AuthorizationRow | null {
    if (refused.size === 0) return this.s.db.get<AuthorizationRow>('SELECT * FROM recording_share_authorizations ORDER BY set_at DESC, id DESC LIMIT 1') ?? null;
    return this.s.db.all<AuthorizationRow>('SELECT * FROM recording_share_authorizations ORDER BY set_at DESC, id DESC').find((r) => !refused.has(r.id)) ?? null;
  }

  /**
   * L'opération locale qui a créé cette ligne a-t-elle été refusée par le point ? Lecture de K par identifiant créé
   * (`sync.operationState { createdId }`, choix MC38-M-2), faite **hors de l'opération en cours** (méthode `sync.*`,
   * propre au poste : imbriquée, elle rendrait l'opération non captée). Ligne non créée ici, point, ou lecture
   * impossible : non refusée.
   */
  private async refusedHere(createdId: string): Promise<boolean> {
    if (this.s.callInfo().replaySource === 'point') return false;
    try {
      const st = await this.s.outsideOperation(() => this.call('sync.operationState', { createdId }));
      return st.state === 'refused';
    } catch {
      return false;
    }
  }

  /** Lignes d'autorisation refusées au point, de la plus récente à la première qui ne l'est pas (MC36-M-2). */
  private async refusedAuthorizations(): Promise<Set<string>> {
    const out = new Set<string>();
    for (const r of this.s.db.all<{ id: string }>('SELECT id FROM recording_share_authorizations ORDER BY set_at DESC, id DESC')) {
      if (!(await this.refusedHere(r.id))) break;
      out.add(r.id);
    }
    return out;
  }

  private share(id: string): ShareRow {
    const r = this.s.db.get<ShareRow>('SELECT * FROM recording_shares WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', 'Partage introuvable.');
    return r;
  }

  private grant(id: string): GrantRow {
    const r = this.s.db.get<GrantRow>('SELECT * FROM recording_share_grants WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', 'Demande de partage introuvable.');
    return r;
  }

  /** Enregistrement de ce poste (origine seulement : `recordings` est propre au poste). */
  private localRecording(id: string): LocalRecording {
    const r = this.s.db.get<LocalRecording>(
      'SELECT id, meeting_id, project_id, created_at, created_by_account_id, file_path, file_name, mime_type, size, sha256, audio_deleted_at FROM recordings WHERE id = ?',
      id,
    );
    if (!r) throw new PosError('NOT_FOUND', 'Enregistrement introuvable sur ce poste.');
    return r;
  }

  /** Auteur de l'enregistrement = compte choisi (origine). */
  private requireAuthor(rec: LocalRecording): void {
    if (!rec.created_by_account_id) throw shareRefusal('unknown_author');
    if (rec.created_by_account_id !== this.s.actor.id) throw shareRefusal('not_author');
  }

  /** Accord d'enregistrement en vigueur : la dernière décision de la réunion, dans l'ordre d'enregistrement. */
  private consentInForce(meetingId: string): boolean {
    const last = this.s.db.get<{ decision: string }>("SELECT decision FROM recording_consents WHERE meeting_id = ? AND kind = 'recording' ORDER BY rowid DESC LIMIT 1", meetingId);
    return last?.decision === 'granted';
  }

  /**
   * Portées qui couvrent l'enregistrement, avec la référence de l'autorisation en vigueur (origine seulement : la date de
   * création de l'enregistrement ne part pas). Ordre : à venir, anciens, enregistrement choisi.
   */
  private coverings(rec: LocalRecording, projectId: string, refused: ReadonlySet<string>): { scope: RecordingShareCoveringScope; ref: string }[] {
    const out: { scope: RecordingShareCoveringScope; ref: string }[] = [];
    const a = this.currentAuthorization(refused);
    if (a?.future_active && a.future_since && rec.created_at >= a.future_since) out.push({ scope: 'future', ref: a.id });
    if (a?.past_active && a.past_since && rec.created_at < a.past_since) out.push({ scope: 'past', ref: a.id });
    const g = this.s.db.get<{ id: string }>(
      "SELECT id FROM recording_share_grants WHERE recording_id = ? AND project_id = ? AND state = 'accepted' ORDER BY decided_at DESC, id DESC LIMIT 1",
      rec.id,
      projectId,
    );
    if (g) out.push({ scope: 'grant', ref: g.id });
    return out;
  }

  /**
   * Portée nommée contrôlée dans les tables répliquées (origine et rejeu, MC32-M-1) : pour `future` et `past`, la portée
   * doit être active dans l'autorisation **en vigueur**, et la ligne référencée doit l'avoir active **avec la même date
   * d'effet** (MC33-M-4 (a) : un réglage de l'autre portée ne périme pas la référence ; une portée retirée puis
   * réactivée, si) ; pour `grant`, la demande référencée doit être acceptée pour cet enregistrement et ce projet.
   */
  private checkNamedScope(scope: RecordingShareCoveringScope, ref: string, recordingId: string, projectId: string, refused: ReadonlySet<string>): void {
    if (scope === 'grant') {
      const g = this.s.db.get<GrantRow>('SELECT * FROM recording_share_grants WHERE id = ?', ref);
      if (!g || g.recording_id !== recordingId || g.project_id !== projectId) throw shareRefusal('scope');
      if (g.state !== 'accepted') throw shareRefusal('no_authorization');
      return;
    }
    const a = this.currentAuthorization(refused);
    const active = (row: AuthorizationRow | null | undefined) => !!row && (scope === 'future' ? row.future_active === 1 : row.past_active === 1);
    const since = (row: AuthorizationRow) => (scope === 'future' ? row.future_since : row.past_since);
    if (!active(a)) throw shareRefusal('no_authorization');
    const referenced = this.s.db.get<AuthorizationRow>('SELECT * FROM recording_share_authorizations WHERE id = ?', ref);
    if (!referenced || !active(referenced) || since(referenced) !== since(a!)) throw shareRefusal('scope');
  }

  /** La réunion désigne-t-elle une réunion (type au trait `meeting`) non supprimée de ce projet ? (`items`, répliquée.) */
  private meetingOfProject(meetingId: string, projectId: string): boolean {
    const item = this.s.db.get<{ project_id: string; type_key: string; deleted_at: string | null }>('SELECT project_id, type_key, deleted_at FROM items WHERE id = ?', meetingId);
    if (!item || item.project_id !== projectId || item.deleted_at) return false;
    const def = this.s.projects.methodOf(this.s.projects.get(projectId));
    return !!findType(def, item.type_key)?.traits.includes('meeting');
  }

  /**
   * Cohérence d'une date d'effet portée par l'opération (MC35-M-2) : `null` pour une portée inactive ; la date en vigueur
   * pour une portée qui reste active ; pour une portée (ré)activée, l'heure du réglage à la marge près (10 minutes
   * avant, 5 minutes après, comme l'échéance) et postérieure au réglage en vigueur (ordre).
   */
  private checkSince(field: string, active: boolean, given: string | null, wasActive: boolean, wasSince: string | null, at: string, prevSetAt: string | null): void {
    const refuse = (why: string) => {
      throw new PosError('VALIDATION', `Date d’effet du réglage incohérente (${field}) : ${why}. Relisez l’autorisation en vigueur, puis recommencez.`, { field });
    };
    if (!active) {
      if (given !== null) refuse('une portée inactive n’a pas de date d’effet');
      return;
    }
    if (given === null) return refuse('une portée active a une date d’effet');
    if (wasActive && wasSince) {
      if (given !== wasSince) refuse('une portée qui reste active garde sa date d’effet');
      return;
    }
    const t = Date.parse(given);
    const now = Date.parse(at);
    if (t < now - SHARE_DUE_MARGIN_BEFORE_MS || t > now + SHARE_DUE_MARGIN_AFTER_MS) refuse('une portée activée prend effet à l’heure du réglage');
    if (prevSetAt && given <= prevSetAt) refuse('elle précède le réglage en vigueur');
  }

  /** Contrôles à l'origine et au point (pas au rejeu d'une opération reçue du point : le point fait foi). */
  private get checkedHere(): boolean {
    const info = this.s.callInfo();
    return !(info.replayed && info.replaySource === 'received');
  }

  /** Contenu à partager (origine) : enveloppe de la version de transcription, titre et date lus dans la réunion. */
  private async envelopeOf(rec: LocalRecording, version: number): Promise<Uint8Array> {
    const t = this.s.db.get<{ text: string; deleted_at: string | null; partial_until_ms: number | null }>('SELECT text, deleted_at, partial_until_ms FROM recording_transcripts WHERE recording_id = ? AND version = ?', rec.id, version);
    if (!t) throw new PosError('NOT_FOUND', 'Version de transcription introuvable.');
    if (t.deleted_at || !t.text) throw new PosError('CONFLICT', 'Cette transcription a été supprimée (conservation) : rien n’est partagé.');
    const m = await this.call('meetings.get', { meetingId: rec.meeting_id });
    const title = m.meeting.title.trim().slice(0, 500);
    return encodeRecordingShareEnvelope({
      format: RECORDING_SHARE_ENVELOPE_FORMAT,
      version: 1,
      kind: 'transcript',
      meetingTitle: title || null,
      meetingDate: m.date && /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? m.date : null,
      // Mandat D-288, rd-4g : la copie partagée d'une transcription partielle le dit en tête.
      text: t.partial_until_ms === null ? t.text : `${partialSpokenSentence(Number(t.partial_until_ms))}\n\n${t.text}`,
    });
  }

  /**
   * Contenu à partager (origine, sorte `audio`) : octets bruts du fichier de l'enregistrement sous
   * `files/recordings/…`, intégrité revérifiée sur la ligne locale (taille et empreinte de l'import ou de la
   * capture, jamais recalculées ailleurs) — comme la transcription : rien n'est partagé d'un audio supprimé par la
   * conservation, illisible ou altéré. Enveloppe v2 : en-tête JSON (mêmes titre et date que la transcription,
   * type MIME et nom du fichier pour le lecteur) puis octets bruts.
   */
  private async audioEnvelopeOf(rec: LocalRecording): Promise<Uint8Array> {
    // Transcription importée (RD-1e) : aucune ligne de son, chemin vide ; rien n'est partagé (même refus que les autres chemins du son).
    if (rec.file_path === '') throw new PosError('VALIDATION', 'Cette source est une transcription importée : elle n’a pas de son.');
    // Cause vraie : règle de conservation (ligne de conservation) ou choix de la personne après la transcription (RD-4d).
    if (rec.audio_deleted_at) throw new PosError('CONFLICT', `L’audio de cet enregistrement a été supprimé ${this.s.db.get<{ r: string | null }>('SELECT retention_run_id AS r FROM recordings WHERE id = ?', rec.id)?.r ? '(conservation)' : 'après la transcription, au choix de la personne'} : rien n’est partagé.`);
    if (rec.size > RECORDING_SHARE_AUDIO_MAX_BYTES) {
      throw shareRefusal('too_large', 'VALIDATION', `Audio trop volumineux pour être partagé (limite : ${RECORDING_SHARE_AUDIO_MAX_BYTES} octets utiles).`);
    }
    // Le chemin vient de la ligne locale : jamais hors de l'espace (même définition que `sendAudio`, défensif).
    const root = resolve(this.s.info.directory, 'files', 'recordings');
    const path = resolve(this.s.info.directory, rec.file_path);
    if (!path.startsWith(root + sep)) throw new PosError('CONFLICT', 'Le fichier audio de cet enregistrement est hors des fichiers de l’espace : rien n’est partagé.');
    let audio: Uint8Array;
    try {
      audio = readFileSync(path);
    } catch {
      throw new PosError('CONFLICT', 'Le fichier audio de cet enregistrement est introuvable sur ce poste : rien n’est partagé.');
    }
    if (audio.length !== rec.size || createHash('sha256').update(audio).digest('hex') !== rec.sha256) {
      throw new PosError('CONFLICT', 'Le fichier audio ne correspond plus à l’enregistrement (taille ou empreinte différentes) : rien n’est partagé.');
    }
    const m = await this.call('meetings.get', { meetingId: rec.meeting_id });
    const title = m.meeting.title.trim().slice(0, 500);
    return encodeRecordingShareAudioEnvelope(
      {
        format: RECORDING_SHARE_ENVELOPE_FORMAT,
        version: 2,
        kind: 'audio',
        meetingTitle: title || null,
        meetingDate: m.date && /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? m.date : null,
        mime: rec.mime_type,
        fileName: rec.file_name,
        bytes: audio.length,
      },
      audio,
    );
  }

  /** Enveloppe à déposer selon la sorte demandée (origine) ; `version` est la version de transcription (`audio` : 1). */
  private async envelopeFor(rec: LocalRecording, kind: RecordingShareKind, version: number): Promise<Uint8Array> {
    return kind === 'audio' ? this.audioEnvelopeOf(rec) : this.envelopeOf(rec, version);
  }

  /** Mandat D-288, rd-4g : fin d'une version partielle de transcription, `null` pour une complète. */
  private partialUntilOf(recordingId: string, version: number): number | null {
    const v = this.s.db.get<{ partial_until_ms: number | null }>('SELECT partial_until_ms FROM recording_transcripts WHERE recording_id = ? AND version = ?', recordingId, version)?.partial_until_ms;
    return v === null || v === undefined ? null : Number(v);
  }

  private latestVersion(recordingId: string): number | null {
    return this.s.db.get<{ v: number | null }>('SELECT MAX(version) AS v FROM recording_transcripts WHERE recording_id = ? AND deleted_at IS NULL', recordingId)?.v ?? null;
  }

  /** Écart appliqué au rejeu reçu : historique propre au poste (identifiants seulement, aucun texte du partage). */
  private recordGap(projectId: string, entityId: string, summary: string): void {
    // Action `gap` (« Écart avec le point », libellé de la coordination, M-17 (a), MC38-M-1).
    this.s.record({ projectId, entityKind: RECORDING_SHARE_GAP_ENTITY, entityId, action: 'gap', data: { ref: 'Partage', summary } });
  }

  private record(projectId: string | null, entityKind: string, entityId: string, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.s.record({ projectId, entityKind, entityId, action, data: { ref: 'Partage', summary, ...data } });
  }

  /* ------------------------------------------------------------------------------ Formes rendues */

  private toAuthorization(a: AuthorizationRow): RecordingShareAuthorization {
    return {
      future: { active: a.future_active === 1, since: a.future_active ? a.future_since : null },
      past: { active: a.past_active === 1, since: a.past_active ? a.past_since : null },
      updatedAt: a.set_at,
      updatedByAccountId: a.set_by_account_id,
    };
  }

  private toGrant(g: GrantRow, meetingTitle: string | null = null): RecordingShareGrant {
    return {
      id: g.id,
      recordingId: g.recording_id,
      projectId: g.project_id,
      meetingId: g.meeting_id,
      meetingTitle,
      requestedByAccountId: g.requested_by_account_id,
      requestedAt: g.requested_at,
      state: g.state,
      decidedByAccountId: g.decided_by_account_id,
      decidedAt: g.decided_at,
    };
  }

  private retentionOf(r: ShareRow): RecordingShareRetention {
    return { durationDays: r.retention_days, justification: r.retention_justification, dueAt: r.retention_due_at, automatic: r.retention_auto === 1 };
  }

  private toShare(r: ShareRow, opts: { masked: boolean; canManage: boolean; meetingDate?: string | null }): RecordingShare {
    const author = r.author_account_id === this.s.actor.id;
    const actions = {
      stop: author && STOPPABLE.includes(r.state),
      stopAsManager: opts.canManage && STOPPABLE.includes(r.state),
      purge: author && PURGEABLE.includes(r.state),
      purgeAsManager: opts.canManage && PURGEABLE.includes(r.state),
    };
    const base = { id: r.id, masked: opts.masked, authorAccountId: r.author_account_id, state: r.state, stateAt: r.state_at, stateByAccountId: r.state_by_account_id, createdAt: r.created_at, actions };
    if (opts.masked) {
      return { ...base, projectId: null, recordingId: null, kind: null, version: null, sizeBytes: null, contentSha256: null, meetingDate: null, coveringScope: null, authorizationRef: null, retention: null };
    }
    return {
      ...base,
      projectId: r.project_id,
      recordingId: r.recording_id,
      kind: r.kind as RecordingShare['kind'],
      version: r.version,
      sizeBytes: r.size,
      contentSha256: r.sha256,
      meetingDate: opts.meetingDate ?? null,
      coveringScope: r.covering_scope as RecordingShareCoveringScope,
      authorizationRef: r.authorization_ref,
      retention: this.retentionOf(r),
    };
  }

  /* ------------------------------------------------------------------------------ Opérations captées */

  async setAuthorization(p: { future: boolean; past: boolean; futureSince: string | null; pastSince: string | null }): Promise<RecordingShareAuthorization> {
    await this.requireTeam();
    const prev = this.currentAuthorization(await this.refusedAuthorizations());
    // Réglage identique : rien n'est écrit (une nouvelle ligne remplacerait la référence des partages en préparation).
    // Au rejeu, la ligne est écrite quand même (même réglage, dates d'effet gardées) : l'origine l'a créée (MC34-M-7).
    if (!this.replayed && prev && (prev.future_active === 1) === p.future && (prev.past_active === 1) === p.past) return this.toAuthorization(prev);
    const at = this.s.now();
    // Ordre des réglages (MC33-M-4 (b), choix réversible) : « la plus récente » est lue d'après `set_at` ; un réglage
    // dont l'heure ne dépasse pas celle du réglage en vigueur (horloge du poste en retard) est refusé à l'origine et au
    // point, jamais au rejeu reçu : l'ordre accepté au point est strictement croissant.
    if (prev && at <= prev.set_at && this.checkedHere) {
      throw new PosError('CONFLICT', `L’horloge de ce poste est en retard sur le dernier réglage de l’autorisation (${prev.set_at.slice(0, 16).replace('T', ' ')}) : vérifiez l’heure du poste, puis recommencez.`);
    }
    // Dates d'effet portées par l'opération (MC35-M-2, §9.4 point 5) : vérifiées à l'origine et au point, reprises telles
    // quelles au rejeu reçu, jamais recalculées sur l'état local d'un poste.
    if (this.checkedHere) {
      this.checkSince('futureSince', p.future, p.futureSince, prev?.future_active === 1, prev?.future_since ?? null, at, prev?.set_at ?? null);
      this.checkSince('pastSince', p.past, p.pastSince, prev?.past_active === 1, prev?.past_since ?? null, at, prev?.set_at ?? null);
    }
    const row: AuthorizationRow = {
      id: this.s.newEntityId(),
      future_active: p.future ? 1 : 0,
      future_since: p.futureSince,
      past_active: p.past ? 1 : 0,
      past_since: p.pastSince,
      set_at: at,
      set_by_account_id: this.s.actor.id,
    };
    this.s.tx(() => {
      this.s.db.run(
        'INSERT INTO recording_share_authorizations (id, future_active, future_since, past_active, past_since, set_at, set_by_account_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        row.id,
        row.future_active,
        row.future_since,
        row.past_active,
        row.past_since,
        row.set_at,
        row.set_by_account_id,
      );
      this.record(null, RECORDING_SHARE_AUTHORIZATION_ENTITY, row.id, 'set', `Autorisation de partage des transcriptions : à venir ${p.future ? 'oui' : 'non'}, anciens ${p.past ? 'oui' : 'non'}`, { future: p.future, past: p.past });
    });
    return this.toAuthorization(row);
  }

  async requestGrant(p: { recordingId: string; projectId: string; meetingId: string }): Promise<RecordingShareGrant> {
    await this.requireTeam();
    this.assertProjectWritable(p.projectId);
    // Partout (origine et rejeu, MC33-M-5) : la réunion est une réunion du projet donné (`items`, répliquée). Le lien
    // enregistrement-réunion n'est vérifiable qu'à l'origine (limite du §9.1 point 1).
    if (this.checkedHere && !this.meetingOfProject(p.meetingId, p.projectId)) throw new PosError('VALIDATION', 'La réunion indiquée n’est pas une réunion de ce projet.');
    if (!this.replayed) {
      const rec = this.localRecording(p.recordingId);
      if (rec.project_id !== p.projectId) throw new PosError('VALIDATION', 'Cet enregistrement n’appartient pas au projet indiqué.');
      if (rec.meeting_id !== p.meetingId) throw new PosError('VALIDATION', 'Cet enregistrement n’appartient pas à la réunion indiquée.');
      this.requireAuthor(rec);
    }
    const row: GrantRow = {
      id: this.s.newEntityId(),
      recording_id: p.recordingId,
      meeting_id: p.meetingId,
      project_id: p.projectId,
      requested_by_account_id: this.s.actor.id,
      requested_at: this.s.now(),
      state: 'pending',
      decided_by_account_id: null,
      decided_at: null,
    };
    this.s.tx(() => {
      this.s.db.run(
        "INSERT INTO recording_share_grants (id, recording_id, meeting_id, project_id, requested_by_account_id, requested_at, state) VALUES (?, ?, ?, ?, ?, ?, 'pending')",
        row.id,
        row.recording_id,
        row.meeting_id,
        row.project_id,
        row.requested_by_account_id,
        row.requested_at,
      );
      this.record(row.project_id, RECORDING_SHARE_GRANT_ENTITY, row.id, 'requested', 'Demande d’autorisation de partage d’une transcription', { recordingId: row.recording_id, meetingId: row.meeting_id });
    });
    return this.toGrant(row);
  }

  async decideGrant(p: { grantId: string; accepted: boolean }): Promise<RecordingShareGrant> {
    await this.requireTeam();
    const g = this.grant(p.grantId);
    this.assertProjectWritable(g.project_id);
    if (g.state !== 'pending' && this.checkedHere) throw shareRefusal('not_active', 'CONFLICT', 'Cette demande a déjà été décidée.');
    const at = this.s.now();
    const state: RecordingShareGrantState = p.accepted ? 'accepted' : 'refused';
    // Au rejeu reçu (MC36-M-1, §9.4 point 5) : le point n'accepte qu'une décision ; elle s'applique ici même sur une
    // demande déjà décidée localement (décision locale refusée, ou à refuser, au point), et l'écart est consigné.
    const gap = !this.checkedHere && g.state !== 'pending' && g.state !== state;
    this.s.tx(() => {
      this.s.db.run('UPDATE recording_share_grants SET state = ?, decided_by_account_id = ?, decided_at = ? WHERE id = ?', state, this.s.actor.id, at, g.id);
      this.record(g.project_id, RECORDING_SHARE_GRANT_ENTITY, g.id, state, p.accepted ? 'Demande de partage acceptée' : 'Demande de partage refusée', { recordingId: g.recording_id });
      if (gap) this.recordGap(g.project_id, g.id, `Écart avec le point : demande ${g.state === 'accepted' ? 'acceptée' : 'refusée'} sur ce poste, ${state === 'accepted' ? 'acceptée' : 'refusée'} au point ; la décision de l’équipe est appliquée ici.`);
    });
    return this.toGrant({ ...g, state, decided_by_account_id: this.s.actor.id, decided_at: at });
  }

  async publish(p: {
    recordingId: string;
    projectId: string;
    kind: RecordingShareKind;
    version: number;
    sizeBytes: number;
    contentSha256: string;
    coveringScope: RecordingShareCoveringScope;
    authorizationRef: string;
    authorAccountId: string;
    retention: RecordingShareRetention;
  }): Promise<RecordingShare> {
    const t = await this.requireTeam();
    this.assertProjectWritable(p.projectId);
    if (p.authorAccountId !== this.s.actor.id) throw shareRefusal('not_author');
    // Échéance comptée **depuis le partage** (MC33-M-1, §9.1 point 1, option (a)) : `dueAt − durationDays` doit tomber à
    // l'heure du partage (heure de l'opération, `now()`, la même au rejeu), à une marge près pour le temps de la
    // préparation (choix réversible : une heure avant, cinq minutes après) ; jamais l'heure de l'enregistrement.
    if (p.retention.durationDays !== null && p.retention.dueAt !== null) {
      const from = Date.parse(p.retention.dueAt) - p.retention.durationDays * 86_400_000;
      const at = Date.parse(this.s.now());
      if (from < at - SHARE_DUE_MARGIN_BEFORE_MS || from > at + SHARE_DUE_MARGIN_AFTER_MS) {
        throw new PosError('VALIDATION', 'L’échéance de conservation d’un partage court depuis le partage : préparez-le de nouveau.', { field: 'retention.dueAt' });
      }
    }
    // Application automatique (R-31, ADK9-7) : admise seulement si le responsable l'a activée ; vérifiée **à
    // l'origine seulement** (§9.1 point 1) — la règle portée au partage fait ensuite foi partout : un partage
    // « automatique » se retire à son échéance même si le réglage est retiré après sa publication.
    if (p.retention.automatic && !this.replayed && !this.autoRetentionEnabled()) {
      throw new PosError('VALIDATION', 'Le responsable n’a pas activé l’application automatique de la conservation : publiez sans elle (la copie échue se retire par une application explicite), ou demandez-lui de l’activer.');
    }
    // Lignes d'autorisation refusées au point (MC36-M-2), lues avant toute transaction.
    const refused = await this.refusedAuthorizations();
    let bytes: Uint8Array | null = null;
    if (!this.replayed) {
      const rec = this.localRecording(p.recordingId);
      if (rec.project_id !== p.projectId) throw new PosError('VALIDATION', 'Cet enregistrement n’appartient pas au projet indiqué.');
      this.requireAuthor(rec);
      if (!this.consentInForce(rec.meeting_id)) throw shareRefusal('consent_withdrawn');
      const covering = this.coverings(rec, p.projectId, refused);
      if (covering.length === 0) throw shareRefusal(this.currentAuthorization(refused) ? 'scope' : 'no_authorization');
      if (!covering.some((c) => c.scope === p.coveringScope && c.ref === p.authorizationRef)) throw shareRefusal('scope');
      bytes = await this.envelopeFor(rec, p.kind, p.version);
      const max = p.kind === 'audio' ? RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES : SHARED_CONTENT_MAX_BYTES;
      if (bytes.length > max) throw shareRefusal('too_large', 'VALIDATION');
      const digest = createHash('sha256').update(bytes).digest('hex');
      if (digest !== p.contentSha256 || bytes.length !== p.sizeBytes) {
        throw new PosError('CONFLICT', `${p.kind === 'audio' ? 'L’audio' : 'La transcription'} a changé depuis la préparation du partage : préparez-le de nouveau.`);
      }
    }
    const id = this.s.newEntityId();
    const at = this.s.now();
    this.s.tx(() => {
      // Portée nommée relue dans la transaction (origine et rejeu, MC32-M-1).
      // Au rejeu reçu du point, le point fait foi (MC34-M-3) : portée non recontrôlée sur l'état local.
      if (this.checkedHere) this.checkNamedScope(p.coveringScope, p.authorizationRef, p.recordingId, p.projectId, refused);
      this.s.db.run(
        `INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_due_at, retention_auto,
           recording_id, version, covering_scope, authorization_ref, retention_days, retention_justification, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        p.projectId,
        p.kind,
        this.s.actor.id,
        p.contentSha256,
        p.sizeBytes,
        at,
        this.s.actor.id,
        p.retention.dueAt,
        p.retention.automatic ? 1 : 0,
        p.recordingId,
        p.version,
        p.coveringScope,
        p.authorizationRef,
        p.retention.durationDays,
        p.retention.justification,
        at,
      );
      if (bytes) {
        // Ligne `published` (§9.1 point 4) : origine seulement, jamais au rejeu.
        this.s.db.run(
          "INSERT INTO recording_share_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice) VALUES (?, 'published', ?, ?, ?, ?, ?, ?, 'held', NULL, NULL)",
          id,
          this.s.actor.id,
          p.projectId,
          p.kind,
          p.contentSha256,
          p.sizeBytes,
          bytes,
        );
      }
      this.record(p.projectId, RECORDING_SHARE_ENTITY, id, 'published', p.kind === 'audio' ? 'Audio partagé avec l’équipe' : 'Transcription partagée avec l’équipe', {
        recordingId: p.recordingId,
        version: p.version,
        coveringScope: p.coveringScope,
      });
    });
    return this.toShare(this.share(id), { masked: false, canManage: t.canManage });
  }

  private async changeState(
    shareId: string,
    to: SharedContentState,
    opts: { from: readonly SharedContentState[]; author?: boolean; queueMethod?: string; deadline?: boolean; notIfRefused?: boolean; enqueue?: 'recordingShares.purge' },
  ): Promise<RecordingShare> {
    const t = await this.requireTeam();
    // Balayage attendu **avant** de lire le partage (MC46-M-1) : la ligne lue ensuite n'est jamais périmée par une autre
    // opération faite pendant le balayage (deux arrêts simultanés : le second est refusé).
    if (opts.notIfRefused && !this.replayed) {
      await sweepRefusedPublished(this.s, this.call).catch(() => 0);
      if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’espace a été fermé.');
    }
    const r = this.share(shareId);
    // Partage dont la publication locale est connue refusée par le point (MC45-M-4, choix réversible) : arrêt et purge
    // refusés à l'origine, comme l'affichage (`refused_at_point`). Issue illisible au dernier balayage (MC46-M-4, état
    // prudent, choix réversible) : refusés aussi, pour ne jamais perdre l'information « refusé ».
    if (opts.notIfRefused && !this.replayed && r.state === 'active') {
      if (isRefusedAtPoint(this.s, r.id)) throw shareRefusal('not_active', 'CONFLICT', 'La publication de ce partage a été refusée par le point : il n’existe que sur ce poste.');
      if (isUnreadHere(this.s, r.id)) throw shareRefusal('not_active', 'CONFLICT', 'L’issue de la publication de ce partage n’a pas pu être lue : réessayez plus tard.');
    }
    if (opts.author && r.author_account_id !== this.s.actor.id) throw shareRefusal('not_author');
    // « File seulement » contrôlé avant l'échéance : tout appel direct est refusé `queue_only` (MC34-M-9).
    let element: string | null = null;
    if (opts.queueMethod && !this.replayed) {
      const call = { method: opts.queueMethod, params: { shareId }, accountId: this.s.actor.id };
      const rows = this.s.db.all<{ id: string; method: string; params: string; account_id: string }>('SELECT id, method, params, account_id FROM recording_share_outbox WHERE method = ? ORDER BY created_at, id', opts.queueMethod);
      element = rows.find((e) => outboxCallMatches({ method: e.method, params: safeJson(e.params), accountId: e.account_id }, call))?.id ?? null;
      if (!element) throw shareRefusal('queue_only');
      // Élément devenu sans objet (AUD-7) : le partage a changé d'état avant le cycle (arrêt, purge, « accord retiré » reçu
      // d'un autre poste). L'élément est retiré sans refus ; jamais gardé comme anomalie rejouée à chaque cycle.
      if (!opts.from.includes(r.state)) {
        this.s.tx(() => this.s.db.run('DELETE FROM recording_share_outbox WHERE id = ?', element));
        return this.toShare(r, { masked: false, canManage: t.canManage });
      }
    }
    // Échéance et état de départ : à l'origine et au point ; jamais au rejeu reçu du point (le point fait foi, §9.1
    // point 12, MC34-M-3).
    if (opts.deadline && this.checkedHere) {
      if (!r.retention_due_at || r.retention_due_at > this.s.clockNow()) throw shareRefusal('deadline_not_reached', 'CONFLICT');
    }
    if (!opts.from.includes(r.state) && this.checkedHere) throw shareRefusal('not_active', 'CONFLICT');
    // Au rejeu reçu (MC35-M-1, MC36-M-4, §9.4 point 5) : vers l'avant, appliqué ; même état, ignoré sans écart ; état
    // latéral de même rang (`stopped` ↔ `consent_withdrawn`), l'état du point s'applique et l'écart est consigné ; recul
    // ou autre état final, ignoré et signalé (refus compté comme écart par K). Un état final n'est jamais quitté.
    let lateral = false;
    if (!this.checkedHere) {
      if (r.state === to) return this.toShare(r, { masked: false, canManage: t.canManage });
      lateral = STATE_RANK[to] === STATE_RANK[r.state] && STATE_RANK[to] === 1;
      if (!lateral && STATE_RANK[to] <= STATE_RANK[r.state]) throw backwardRefusal(`Partage déjà « ${r.state} » sur ce poste`);
    }
    const at = this.s.now();
    this.s.tx(() => {
      this.s.db.run('UPDATE recording_shares SET state = ?, state_at = ?, state_by_account_id = ? WHERE id = ?', to, at, this.s.actor.id, r.id);
      if (element) this.s.db.run('DELETE FROM recording_share_outbox WHERE id = ?', element);
      // Contenu publié par ce poste retiré à l'arrêt, à la purge et au retrait (§9.1 point 4) ; jamais au rejeu.
      if (!this.replayed) this.s.db.run("DELETE FROM recording_share_contents WHERE share_id = ? AND direction = 'published'", r.id);
      this.record(r.project_id, RECORDING_SHARE_ENTITY, r.id, to, STATE_SUMMARIES[to], { from: r.state });
      // Purge de l'auteur (FIN-A, D-2 d'ORCH) : elle doit aussi atteindre les copies des autres postes ; l'élément est déposé
      // dans la transaction de la purge, un seul par partage (`purge` rejoué par l'exécuteur de K : voir `purge`).
      if (opts.enqueue && !this.replayed && !queuedCallId(this.s, opts.enqueue, r.id, null)) enqueueShareCall(this.s, { method: opts.enqueue, shareId: r.id }, tokenAccountIdOf(this.s));
      if (lateral) this.recordGap(r.project_id, r.id, `Écart avec le point : partage « ${r.state} » sur ce poste, « ${to} » au point ; l’état du point est appliqué ici.`);
    });
    return this.toShare({ ...r, state: to, state_at: at, state_by_account_id: this.s.actor.id }, { masked: false, canManage: t.canManage });
  }

  stop(p: { shareId: string }): Promise<RecordingShare> {
    return this.changeState(p.shareId, 'stopped', { from: STOPPABLE, author: true, notIfRefused: true });
  }

  stopAsManager(p: { shareId: string }): Promise<RecordingShare> {
    return this.changeState(p.shareId, 'stopped', { from: STOPPABLE, notIfRefused: true });
  }

  async purge(p: { shareId: string }): Promise<RecordingShare> {
    // Rejeu par l'exécuteur de K d'un élément déposé par la purge (FIN-A, D-2) : le partage est déjà purgé ; l'élément est
    // retiré et rien d'autre n'est écrit (jamais « déjà purgé » gardé comme refus dans la file).
    if (!this.replayed) {
      const t = await this.requireTeam();
      // Ligne du partage disparue avant le cycle (AUD-7 : copie hors portée retirée) : l'élément de file n'a plus d'objet ;
      // retiré sans refus (jamais gardé comme anomalie rejouée à chaque cycle). L'exécuteur ne lit pas le résultat.
      if (!this.s.db.get('SELECT 1 AS x FROM recording_shares WHERE id = ?', p.shareId)) {
        const gone = queuedCallId(this.s, 'recordingShares.purge', p.shareId, this.s.actor.id);
        if (gone) {
          this.s.tx(() => this.s.db.run('DELETE FROM recording_share_outbox WHERE id = ?', gone));
          return null as unknown as RecordingShare;
        }
      }
      const r = this.share(p.shareId);
      const element = r.state === 'purged' && r.author_account_id === this.s.actor.id ? queuedCallId(this.s, 'recordingShares.purge', r.id, this.s.actor.id) : null;
      if (element) {
        this.s.tx(() => this.s.db.run('DELETE FROM recording_share_outbox WHERE id = ?', element));
        return this.toShare(r, { masked: false, canManage: t.canManage });
      }
    }
    return this.changeState(p.shareId, 'purged', { from: PURGEABLE, author: true, notIfRefused: true, enqueue: 'recordingShares.purge' });
  }

  purgeAsManager(p: { shareId: string }): Promise<RecordingShare> {
    return this.changeState(p.shareId, 'purged', { from: PURGEABLE, notIfRefused: true });
  }

  flagConsentWithdrawn(p: { shareId: string }): Promise<RecordingShare> {
    return this.changeState(p.shareId, 'consent_withdrawn', { from: STOPPABLE, author: true, queueMethod: 'recordingShares.flagConsentWithdrawn' });
  }

  retire(p: { shareId: string }): Promise<RecordingShare> {
    return this.changeState(p.shareId, 'retired', { from: PURGEABLE, queueMethod: 'recordingShares.retire', deadline: true });
  }

  /**
   * Réglage du responsable (R-31, ADK9-7) : `retention.automatic` n'est admis à la publication que si ce réglage est
   * actif (à l'origine seulement) ; jamais actif par défaut. Une ligne par réglage ; la plus récente est en vigueur.
   */
  async setAutoRetention(p: { enabled: boolean }): Promise<RecordingShareAutoRetention> {
    await this.requireTeam();
    const prev = this.currentAutoRetention();
    // Réglage identique à l'origine : rien n'est écrit ; au rejeu, la ligne est écrite quand même (MC34-M-7).
    if (!this.replayed && prev && (prev.enabled === 1) === p.enabled) return this.toAutoRetention(prev);
    const at = this.s.now();
    // Ordre des réglages, comme `setAuthorization` : un réglage dont l'heure ne dépasse pas l'en vigueur est refusé à
    // l'origine et au point ; au rejeu reçu, l'ordre accepté au point est appliqué.
    if (prev && at <= prev.set_at && this.checkedHere) {
      throw new PosError('CONFLICT', `L’horloge de ce poste est en retard sur le dernier réglage de la conservation automatique (${prev.set_at.slice(0, 16).replace('T', ' ')}) : vérifiez l’heure du poste, puis recommencez.`);
    }
    const row: AutoRetentionRow = { id: this.s.newEntityId(), enabled: p.enabled ? 1 : 0, set_at: at, set_by_account_id: this.s.actor.id };
    this.s.tx(() => {
      this.s.db.run('INSERT INTO recording_share_auto_retention (id, enabled, set_at, set_by_account_id) VALUES (?, ?, ?, ?)', row.id, row.enabled, row.set_at, row.set_by_account_id);
      this.record(null, RECORDING_SHARE_AUTHORIZATION_ENTITY, row.id, 'auto_retention_set', `Application automatique de la conservation des partages : ${p.enabled ? 'activée' : 'désactivée'}`, { enabled: p.enabled });
    });
    return this.toAutoRetention(row);
  }

  /* ------------------------------------------------------------------------------ Lectures */

  /** Réglage en vigueur de l'application automatique de la conservation (`null` : jamais réglée). */
  autoRetention(): RecordingShareAutoRetention | null {
    this.sweepDueOpportunistic();
    const r = this.currentAutoRetention();
    return r ? this.toAutoRetention(r) : null;
  }

  /**
   * Application explicite de la conservation d'un partage échu ((c) « copie échue ») : `retire` est déposé dans la
   * file du poste, dans la transaction de l'appel ; l'élément est exécuté sous le compte titulaire du jeton à la
   * prochaine synchronisation. Un seul élément par partage : un second dépôt est sans effet.
   */
  retireNow(p: { shareId: string }): null {
    const r = this.share(p.shareId);
    if (r.state !== 'active') throw shareRefusal('not_active', 'CONFLICT');
    if (!r.retention_due_at || r.retention_due_at > this.s.clockNow()) throw shareRefusal('deadline_not_reached', 'CONFLICT');
    this.s.tx(() => {
      if (!queuedRetire(this.s, r.id)) enqueueShareCall(this.s, { method: 'recordingShares.retire', shareId: r.id }, tokenAccountIdOf(this.s));
    });
    return null;
  }

  /**
   * Publication des propositions extraites d'une transcription (EC-54, conception §EC-54 de la fiche M) — appel capté.
   * - **origine** : la ligne `recording_extractions` (propre au poste) est relue — extraction « à publier », appartenant
   *   au projet indiqué, et les paramètres couvrant **exactement** ses brouillons (`already_published` /
   *   `drafts_mismatch`) — puis marquée « publiée » dans la même transaction ;
   * - **rejeu** : aucune table propre au poste lue ni écrite — les paramètres seuls portent le contenu ; une
   *   proposition déjà créée (rejeu après panne) est sautée, jamais dupliquée (identifiants imposés) ;
   * - **une seule transaction** (conception (ii)) : une proposition refusée (droit, type, champ) refuse **toute** la
   *   publication, l'erreur nomme laquelle (refus partiel, conception (v)) ;
   * - **décision d'accès** : écritures de service au nom du compte qui publie (« droit de proposer » du type visé,
   *   D3-3) ; `sourceKind 'ai'`, `sourceId null` (ADK9-12 — la réunion n'est pas répliquée), mention à la place de la
   *   citation (Q3, ADK9-6 : celle-ci reste sur le poste dans `recording_excerpts`).
   */
  async publishProposals(p: {
    extractionId: string;
    projectId: string;
    proposals: { proposalId: string; targetTypeKey: string; payload: { title: string; fields: FieldValues } }[];
  }): Promise<{ proposals: Proposal[] }> {
    await this.requireTeam();
    this.assertProjectWritable(p.projectId);
    if (!this.replayed) {
      const ex = this.s.db.get<{ transcript_id: string; state: string; drafts: string | null }>(
        'SELECT transcript_id, state, drafts FROM recording_extractions WHERE id = ?',
        p.extractionId,
      );
      if (!ex) throw new PosError('NOT_FOUND', 'Cette extraction n’existe plus sur ce poste : rechargez la transcription.');
      if (ex.state === 'published') throw shareRefusal('already_published', 'CONFLICT');
      if (ex.state !== 'to_publish') throw shareRefusal('drafts_mismatch', 'CONFLICT');
      const rec = this.s.db.get<{ project_id: string }>(
        'SELECT r.project_id FROM recording_transcripts t JOIN recordings r ON r.id = t.recording_id WHERE t.id = ?',
        ex.transcript_id,
      );
      if (rec?.project_id !== p.projectId) throw new PosError('VALIDATION', 'Cette extraction n’appartient pas au projet indiqué.');
      const drafts = parseJson<{ proposalId: string }[]>(ex.drafts ?? '[]', []);
      const wanted = new Set(p.proposals.map((x) => x.proposalId));
      if (drafts.length !== wanted.size || !drafts.every((d) => wanted.has(d.proposalId))) throw shareRefusal('drafts_mismatch', 'CONFLICT');
    }
    const actor = this.s.actor;
    const proposals: Proposal[] = [];
    this.s.runServiceOperation(
      { kind: 'assistant', operationId: this.s.callInfo().operationId ?? p.extractionId, accountId: actor.id, accountName: actor.name, label: 'Publication des actions extraites d’un enregistrement' },
      () =>
        this.s.tx(() => {
          for (const [i, d] of p.proposals.entries()) {
            const existing = this.s.db.get<{ id: string }>('SELECT id FROM proposals WHERE id = ?', d.proposalId);
            if (existing) {
              proposals.push(this.s.proposals.get(existing.id));
              continue;
            }
            try {
              proposals.push(
                this.s.proposals.create({
                  id: d.proposalId,
                  projectId: p.projectId,
                  sourceKind: 'ai',
                  sourceId: null,
                  sourceExcerpt: `Assistant — ${UNSHARED_RECORDING_MENTION}`,
                  targetTypeKey: d.targetTypeKey,
                  payload: d.payload,
                }),
              );
            } catch (e) {
              if (!PosError.is(e)) throw e;
              throw new PosError(e.code, `Proposition ${i + 1} sur ${p.proposals.length} (« ${d.payload.title.slice(0, 80)} ») : ${e.message}`, e.details);
            }
          }
          if (!this.replayed) this.s.db.run('UPDATE recording_extractions SET state = ? WHERE id = ?', 'published', p.extractionId);
        }),
    );
    return { proposals };
  }

  async authorization(): Promise<RecordingShareAuthorization | null> {
    const a = this.currentAuthorization(await this.refusedAuthorizations());
    return a ? this.toAuthorization(a) : null;
  }

  async grants(p: { state?: RecordingShareGrantState | undefined } = {}): Promise<RecordingShareGrant[]> {
    const t = await this.team();
    const rows = this.s.db.all<GrantRow>('SELECT * FROM recording_share_grants ORDER BY requested_at DESC, id DESC');
    const mine = rows.filter((g) => (t.canManage || g.requested_by_account_id === this.s.actor.id) && (!p.state || g.state === p.state));
    const out: RecordingShareGrant[] = [];
    for (const g of mine) out.push(this.toGrant(g, await this.meetingTitle(g.project_id, g.meeting_id)));
    return out;
  }

  /** Titre de la réunion, lu localement si le compte choisi lit le projet ; sinon `null` (mention neutre à l'écran). */
  private async meetingTitle(projectId: string, meetingId: string): Promise<string | null> {
    if (!(await this.readsProject(projectId))) return null;
    try {
      return (await this.call('meetings.get', { meetingId })).meeting.title;
    } catch {
      return null;
    }
  }

  async list(p: { projectId?: string | undefined; recordingId?: string | undefined } = {}): Promise<RecordingShare[]> {
    const t = await this.team();
    // Lecture de premier niveau non captée : les lignes `published` des publications refusées au point sont retirées.
    if (!this.replayed) await sweepRefusedPublished(this.s, this.call).catch(() => 0);
    // Partages échus « automatique » : `retire` déposé dans la file à la lecture de l'écran aussi ((c), balayage).
    if (!this.replayed) this.sweepDueOpportunistic();
    // Espace fermé pendant le balayage (la main a été rendue) : refus propre, jamais une erreur interne (MC44-M-2).
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’espace a été fermé pendant la lecture des partages.');
    const rows = this.s.db
      .all<ShareRow>('SELECT * FROM recording_shares ORDER BY created_at DESC, id DESC')
      .filter((r) => (!p.projectId || r.project_id === p.projectId) && (!p.recordingId || r.recording_id === p.recordingId));
    const reads = new Map<string, boolean>();
    const out: RecordingShare[] = [];
    for (const r of rows) {
      if (!reads.has(r.project_id)) reads.set(r.project_id, await this.readsProject(r.project_id));
      const masked = !reads.get(r.project_id);
      // Date de la réunion : à l'origine seulement (enregistrement de ce poste), jamais répliquée (R-46 D).
      let meetingDate: string | null = null;
      if (!masked) {
        const rec = this.s.db.get<{ meeting_id: string }>('SELECT meeting_id FROM recordings WHERE id = ?', r.recording_id);
        if (rec) meetingDate = await this.call('meetings.get', { meetingId: rec.meeting_id }).then((m) => m.date, () => null);
      }
      const shown = this.toShare(r, { masked, canManage: t.canManage, meetingDate });
      // Publication locale refusée par le point : montrée comme telle, jamais « active », sans action (MC44-M-4 (b)).
      out.push(r.state === 'active' && isRefusedAtPoint(this.s, r.id) ? { ...shown, state: 'refused_at_point', actions: { stop: false, stopAsManager: false, purge: false, purgeAsManager: false } } : shown);
    }
    return out;
  }

  async received(p: { projectId?: string | undefined } = {}): Promise<RecordingShareCopy[]> {
    this.sweepDueOpportunistic();
    const rows = this.s.db.all<ContentRow & { shared_by: string | null; shared_at: string | null; retention_due_at: string | null }>(
      `SELECT c.*, s.author_account_id AS shared_by, s.created_at AS shared_at, s.retention_due_at FROM recording_share_contents c
         LEFT JOIN recording_shares s ON s.id = c.share_id
        WHERE c.direction = 'received' AND c.account_id = ? ORDER BY s.created_at DESC, c.share_id`,
      this.s.actor.id,
    );
    const reads = new Map<string, boolean>();
    const out: RecordingShareCopy[] = [];
    for (const r of rows.filter((x) => !p.projectId || x.project_id === p.projectId)) {
      if (!reads.has(r.project_id)) reads.set(r.project_id, await this.readsProject(r.project_id));
      out.push({
        shareId: r.share_id,
        projectId: r.project_id,
        kind: r.kind as RecordingShareCopy['kind'],
        sizeBytes: r.size,
        state: r.state,
        sharedByAccountId: r.shared_by ?? '',
        sharedAt: r.shared_at ?? '',
        receivedAt: r.received_at,
        // Date de la réunion : seulement pour qui lit le projet (même définition que `list`, MC34-M-8).
        meetingDate: reads.get(r.project_id) && r.state === 'held' && r.content ? (envelopeOrNull(r.content)?.meetingDate ?? null) : null,
        // Échéance de la règle portée : même masquage que la date (lecteur du projet seulement, copie en clair).
        retentionDueAt: reads.get(r.project_id) && r.state !== 'masked' ? r.retention_due_at : null,
        notice: r.notice,
      });
    }
    return out;
  }

  async content(p: { shareId: string }): Promise<RecordingShareContent> {
    const r = this.s.db.get<ContentRow & { shared_by: string | null; shared_at: string | null }>(
      `SELECT c.*, s.author_account_id AS shared_by, s.created_at AS shared_at FROM recording_share_contents c
         LEFT JOIN recording_shares s ON s.id = c.share_id
        WHERE c.share_id = ? AND c.direction = 'received' AND c.account_id = ?`,
      p.shareId,
      this.s.actor.id,
    );
    if (!r) throw new PosError('NOT_FOUND', 'Aucune copie de ce partage sur ce poste pour ce compte.');
    if (r.state !== 'held' || !r.content) throw shareRefusal('not_active', 'CONFLICT', 'Cette copie n’est pas lisible (en attente, masquée, arrêtée ou échue).');
    // Titre, date et texte : seulement pour qui lit le projet (même définition que `list`, MC34-M-8).
    if (!(await this.readsProject(r.project_id))) throw new PosError('FORBIDDEN', 'Vous ne lisez pas le projet de ce partage : la copie n’est pas lisible.');
    const e = decodeRecordingShareEnvelope(r.content);
    if (e.kind === 'audio') {
      return { shareId: r.share_id, kind: 'audio', text: null, mime: e.mime, fileName: e.fileName, audioBytes: e.audio.length, sharedByAccountId: r.shared_by ?? '', sharedAt: r.shared_at ?? '', meetingTitle: e.meetingTitle, meetingDate: e.meetingDate };
    }
    return { shareId: r.share_id, kind: 'transcript', text: e.text, mime: null, fileName: null, audioBytes: null, sharedByAccountId: r.shared_by ?? '', sharedAt: r.shared_at ?? '', meetingTitle: e.meetingTitle, meetingDate: e.meetingDate };
  }

  /**
   * Fichier audio d'une copie `audio` détenue : les octets de l'enveloppe sont écrits sous
   * `files/recordings/share-copies/` (dossier du module, propre au poste — `stationFileDirs`, jamais transporté) et le
   * chemin absolu est rendu pour `shell.openPath`. Mêmes conditions que `content`. Un fichier par partage (réécrit à
   * chaque demande) ; les fichiers d'un partage dont la copie n'est plus détenue sont retirés au passage.
   */
  async copyFile(p: { shareId: string }): Promise<{ absolutePath: string }> {
    const r = this.s.db.get<ContentRow & { shared_by: string | null }>(
      "SELECT c.*, s.author_account_id AS shared_by FROM recording_share_contents c LEFT JOIN recording_shares s ON s.id = c.share_id WHERE c.share_id = ? AND c.direction = 'received' AND c.account_id = ?",
      p.shareId,
      this.s.actor.id,
    );
    if (!r) throw new PosError('NOT_FOUND', 'Aucune copie de ce partage sur ce poste pour ce compte.');
    if (r.state !== 'held' || !r.content) throw shareRefusal('not_active', 'CONFLICT', 'Cette copie n’est pas lisible (en attente, masquée, arrêtée ou échue).');
    if (!(await this.readsProject(r.project_id))) throw new PosError('FORBIDDEN', 'Vous ne lisez pas le projet de ce partage : la copie n’est pas lisible.');
    const e = decodeRecordingShareEnvelope(r.content);
    if (e.kind !== 'audio') throw new PosError('VALIDATION', 'Seule une copie audio donne un fichier : la transcription se lit en texte.');
    // Écriture atomique confinée sous `files/` (CH-80, constats D-6 et E-4) : le contrôle d'ancienneté
    // précède `mkdir` — un ancêtre ou le dossier des copies remplacé par un lien (symbolique ou
    // jonction) refuse l'écriture avant tout effet, jamais suivie au-dehors ; le temporaire exclusif,
    // synchronisé puis renommé, conserve le mode de la cible et ne sert jamais un fichier partiel.
    const filesRoot = join(this.s.info.directory, 'files');
    const dir = join(filesRoot, 'recordings', 'share-copies');
    const target = join(dir, `${r.share_id}-${safeFileName(e.fileName)}`);
    writeFileAtomic(target, e.audio, { within: filesRoot, failure: 'La copie audio n’a pas pu être écrite sur ce poste.' });
    // Copies de ce compte encore détenues : tout autre fichier du dossier (partage retiré, copie supprimée) est un
    // reliquat ré-téléchargeable — retiré au passage, jamais d'erreur remontée.
    const held = this.s.db.all<{ share_id: string }>("SELECT share_id FROM recording_share_contents WHERE direction = 'received' AND account_id = ?", this.s.actor.id).map((x) => x.share_id);
    for (const name of readdirSync(dir)) {
      if (!held.some((id) => name.startsWith(`${id}-`))) {
        try {
          unlinkSync(join(dir, name));
        } catch {
          /* occupé : repris à la prochaine demande */
        }
      }
    }
    return { absolutePath: target };
  }

  async preview(p: { recordingId: string; kind: RecordingShareKind }): Promise<RecordingSharePreview> {
    const t = await this.team();
    const rec = this.localRecording(p.recordingId);
    // Transcription importée (RD-1e) : aucun son à partager, dit tel quel (même refus que `audioEnvelopeOf`, chemin de `publish`).
    if (p.kind === 'audio' && rec.file_path === '') throw new PosError('VALIDATION', 'Cette source est une transcription importée : elle n’a pas de son.');
    const settings = this.s.db.get<{ value: string }>("SELECT value FROM recording_settings WHERE key = 'notice'");
    const notice = settings ? (safeJson(settings.value) as { recipients?: string } | null) : null;
    const base: RecordingSharePreview = {
      recordingId: rec.id,
      projectId: rec.project_id,
      kind: p.kind,
      allowed: false,
      refusal: null,
      coveringScope: null,
      authorizationRef: null,
      version: null,
      contentSha256: null,
      noticeRecipients: notice?.recipients ?? '',
      point: await this.call('sync.status', undefined).then(
        (st) => ({ url: st.point?.url ?? null, profile: st.point?.profile ?? null }),
        () => ({ url: null, profile: null }),
      ),
      projectReaderCount: t.team ? await this.call('access.projectReaderCount', { projectId: rec.project_id }).then((r) => r.count, () => null) : null,
      sizeBytes: null,
      maxBytes: p.kind === 'audio' ? RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES : SHARED_CONTENT_MAX_BYTES,
      retention: null,
      limits: [...RECORDING_SHARE_LIMITS],
    };
    const refuse = (refusal: RecordingShareRefusal): RecordingSharePreview => ({ ...base, refusal });
    if (!t.team) return refuse('individual_mode');
    if (!rec.created_by_account_id) return refuse('unknown_author');
    if (rec.created_by_account_id !== this.s.actor.id) return refuse('not_author');
    if (!this.consentInForce(rec.meeting_id)) return refuse('consent_withdrawn');
    if (p.kind === 'audio') {
      if (rec.audio_deleted_at) throw new PosError('CONFLICT', `L’audio de cet enregistrement a été supprimé ${this.s.db.get<{ r: string | null }>('SELECT retention_run_id AS r FROM recordings WHERE id = ?', rec.id)?.r ? '(conservation)' : 'après la transcription, au choix de la personne'} : rien n’est partagé.`);
    } else if (this.latestVersion(rec.id) === null) {
      throw new PosError('CONFLICT', 'Aucune transcription à partager pour cet enregistrement.');
    }
    const version = p.kind === 'audio' ? 1 : this.latestVersion(rec.id)!;
    const bytes = await this.envelopeFor(rec, p.kind, version);
    // Mandat D-288, rd-4g : une version partielle est dite dans l'aperçu (parmi les limites montrées avant le partage).
    const partialUntil = p.kind === 'transcript' ? this.partialUntilOf(rec.id, version) : null;
    const limits = partialUntil === null ? base.limits : [`${partialSpokenSentence(partialUntil)} La copie partagée le dit en tête.`, ...base.limits];
    const sized = { ...base, limits, version, sizeBytes: bytes.length, contentSha256: createHash('sha256').update(bytes).digest('hex') };
    if (bytes.length > sized.maxBytes) return { ...sized, refusal: 'too_large' };
    const refused = await this.refusedAuthorizations();
    const covering = this.coverings(rec, rec.project_id, refused)[0];
    if (!covering) return { ...sized, refusal: this.currentAuthorization(refused) ? 'scope' : 'no_authorization' };
    return { ...sized, allowed: true, coveringScope: covering.scope, authorizationRef: covering.ref };
  }
}

const STATE_SUMMARIES: Record<SharedContentState, string> = {
  active: 'Partage actif',
  stopped: 'Partage arrêté (copies gardées et signalées)',
  consent_withdrawn: 'Partage arrêté : accord retiré',
  purged: 'Partage arrêté, copies supprimées partout',
  retired: 'Copie échue retirée (conservation)',
};

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function envelopeOrNull(bytes: Uint8Array) {
  try {
    return decodeRecordingShareEnvelope(bytes);
  } catch {
    return null;
  }
}

/** Segment de nom sûr pour le fichier d'une copie audio (valeur venue de l'enveloppe, non fiable). */
function safeFileName(name: string): string {
  const s = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
  return s === '' || /^\.+$/.test(s) ? 'audio' : s;
}

/**
 * Ajout d'un élément à la file du poste (`recording_share_outbox`), dans la transaction de l'écriture locale qui le fait
 * naître. Compte attendu : titulaire du jeton du poste (`tokenAccountId`), ou le compte choisi s'il est inconnu
 * (MC32-K-2) ; jamais de refus faute de titulaire connu. `tokenAccountId` est lu par l'appelant (`sync.node`), hors de
 * toute opération captée.
 */
export function enqueueShareCall(
  s: WorkspaceSession,
  element: { method: 'recordingShares.flagConsentWithdrawn' | 'recordingShares.purge' | 'recordingShares.retire'; shareId: string },
  tokenAccountId: string | null,
): string {
  if (!s.db.inTransaction) throw new Error('enqueueShareCall() doit être appelé dans la transaction de l’écriture locale.');
  const account = tokenAccountId ? { id: tokenAccountId, name: tokenAccountId === s.actor.id ? s.actor.name : tokenAccountId } : s.actor;
  const id = newId();
  s.db.run(
    'INSERT INTO recording_share_outbox (id, method, params, created_at, account_id, account_name) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    element.method,
    JSON.stringify({ shareId: element.shareId }),
    s.clockNow(),
    account.id,
    account.name,
  );
  return id;
}

/**
 * Accord d'enregistrement retiré (FIN-A, A1 ; MC37-KF-7) : `recordingShares.flagConsentWithdrawn` est déposé dans la file
 * du poste pour chaque partage **actif** que le compte attendu (titulaire du jeton, sinon compte choisi) a publié depuis
 * un enregistrement de cette réunion — un seul élément par partage. À appeler dans la transaction du retrait ; l'exécuteur
 * de K joue ensuite l'élément sous ce compte (les autres auteurs marquent leurs partages depuis leur propre poste).
 * Rend le nombre d'éléments déposés.
 */
export function enqueueConsentWithdrawn(s: WorkspaceSession, meetingId: string): number {
  const tokenAccountId = tokenAccountIdOf(s);
  const author = tokenAccountId ?? s.actor.id;
  const queued = new Set(
    s.db
      .all<{ params: string }>("SELECT params FROM recording_share_outbox WHERE method = 'recordingShares.flagConsentWithdrawn'")
      .map((e) => (safeJson(e.params) as { shareId?: unknown } | null)?.shareId),
  );
  let n = 0;
  for (const r of s.db.all<{ id: string }>(
    `SELECT sh.id FROM recording_shares sh JOIN recordings r ON r.id = sh.recording_id
      WHERE r.meeting_id = ? AND sh.state = 'active' AND sh.author_account_id = ? ORDER BY sh.created_at, sh.id`,
    meetingId,
    author,
  )) {
    if (queued.has(r.id)) continue;
    enqueueShareCall(s, { method: 'recordingShares.flagConsentWithdrawn', shareId: r.id }, tokenAccountId);
    n++;
  }
  return n;
}

/**
 * Lignes `published` des partages devenus non actifs (MC34-M-4, §9.1 point 4) : retirées **hors rejeu**, par un appel
 * de premier niveau non capté (après la réception ou à l'ouverture de l'espace), jamais dans le rejeu. Rend le nombre
 * de lignes retirées.
 */
export function sweepInactivePublished(s: WorkspaceSession): number {
  if (s.isClosed) return 0;
  return s.outsideOperation(() =>
    s.tx(
      () =>
        s.db.run(
          "DELETE FROM recording_share_contents WHERE direction = 'published' AND share_id IN (SELECT id FROM recording_shares WHERE state <> 'active')",
        ).changes,
    ),
  );
}

/**
 * Surveille les changements d'état des partages (notices de l'historique, après validation) et retire ensuite, hors de
 * l'opération qui les a faits, les lignes `published` devenues sans objet (MC34-M-4). Rend la fonction de retrait.
 */
export function watchInactivePublished(s: WorkspaceSession): () => void {
  return s.onChange((notices) => {
    if (!notices.some((n) => n.entityKind === RECORDING_SHARE_ENTITY && n.action !== 'published' && n.action !== 'active')) return;
    setImmediate(() => {
      try {
        sweepInactivePublished(s);
      } catch {
        /* espace fermé ou occupé : repris à la prochaine ouverture */
      }
    });
  });
}

/** Titulaire confirmé du jeton du poste (`sync_state.token_account`, MC32-K-2) ; `null` s'il n'est pas encore connu. */
export function tokenAccountIdOf(s: WorkspaceSession): string | null {
  const row = s.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'token_account'`);
  if (!row) return null;
  try {
    const v = JSON.parse(row.value) as { id?: unknown } | null;
    return v && typeof v.id === 'string' ? v.id : null;
  } catch {
    return null;
  }
}

/** `retire` déjà dans la file du poste pour ce partage (tout compte attendu confondu) ? Un seul élément par partage. */
/** Identifiant de l'élément de file `method` du partage (du compte attendu `accountId` si donné), ou `null`. */
function queuedCallId(s: WorkspaceSession, method: string, shareId: string, accountId: string | null): string | null {
  return (
    s.db
      .all<{ id: string; params: string; account_id: string }>('SELECT id, params, account_id FROM recording_share_outbox WHERE method = ? ORDER BY created_at, id', method)
      .find((e) => (safeJson(e.params) as { shareId?: unknown } | null)?.shareId === shareId && (accountId === null || e.account_id === accountId))?.id ?? null
  );
}

function queuedRetire(s: WorkspaceSession, shareId: string): boolean {
  return s.db
    .all<{ params: string }>("SELECT params FROM recording_share_outbox WHERE method = 'recordingShares.retire'")
    .some((e) => (safeJson(e.params) as { shareId?: unknown } | null)?.shareId === shareId);
}

/**
 * Partages échus dont la règle portée est « automatique » ((c), R-31, ADK9-7) : `retire` déposé dans la file du poste,
 * hors de toute opération — à l'ouverture, après les changements d'état (`watchRetentionDue`) et dans les lectures de
 * l'écran (`sweepDueOpportunistic`). Un seul élément par partage (la course entre deux postes qui le déposent est
 * tranchée par le point, élément gardé et présenté, §9.6). Titulaire du jeton inconnu : rien n'est déposé (l'élément
 * resterait sans exécutant) — repris au prochain balayage, une fois le titulaire confirmé. Rend le nombre d'éléments
 * déposés.
 */
export function sweepRetentionDue(s: WorkspaceSession): number {
  if (s.isClosed) return 0;
  const tokenAccountId = tokenAccountIdOf(s);
  if (!tokenAccountId) return 0;
  return s.outsideOperation(() =>
    s.tx(() => {
      let n = 0;
      for (const d of s.db.all<{ id: string }>(
        "SELECT id FROM recording_shares WHERE state = 'active' AND retention_auto = 1 AND retention_due_at IS NOT NULL AND retention_due_at <= ?",
        s.clockNow(),
      )) {
        if (queuedRetire(s, d.id)) continue;
        enqueueShareCall(s, { method: 'recordingShares.retire', shareId: d.id }, tokenAccountId);
        n++;
      }
      return n;
    }),
  );
}

/**
 * Surveille les changements des partages (notices : publication ou changement d'état reçu ou fait ici) et dépose
 * ensuite, hors de l'opération qui les a faits, `retire` pour les partages échus « automatique » ((c)). Rend la
 * fonction de retrait.
 */
export function watchRetentionDue(s: WorkspaceSession): () => void {
  return s.onChange((notices) => {
    if (!notices.some((n) => n.entityKind === RECORDING_SHARE_ENTITY)) return;
    setImmediate(() => {
      try {
        sweepRetentionDue(s);
      } catch {
        /* espace fermé ou occupé : repris à la prochaine ouverture */
      }
    });
  });
}

/**
 * Partages dont l'issue de la publication est **définitive** pour ce poste (MC42-M-1 (a), choix réversible) : `applied`
 * (acceptée au point), `refused` (ligne déjà retirée) ou `unknown` (aucune opération locale ne l'a créée : jamais
 * refusée ici). Mémoire propre à la session : ils ne sont plus relus.
 */
const settledShares = new WeakMap<WorkspaceSession, Set<string>>();

/** Identifiants par lecture groupée `sync.operationStates` ; la main est rendue entre deux lots (MC45-M-1). */
export const SWEEP_BATCH = OPERATION_STATE_BATCH_MAX;

/** Partages relus par le dernier balayage (mesure, MC42-M-1). */
export function sweepReadsOf(s: WorkspaceSession): number {
  return sweepReads.get(s) ?? 0;
}
const sweepReads = new WeakMap<WorkspaceSession, number>();

/**
 * Lignes `published` des partages dont la publication locale a été **refusée par le point** (MC36-M-2, MC41-M-1) :
 * retirées hors rejeu, comme celles des partages non actifs (§9.1 point 4). États lus par la lecture groupée de K
 * `sync.operationStates({ createdIds })` (MC45-M-1), par lots de 1 000 au plus, main rendue entre les lots, hors de toute
 * opération, et seulement pour les publications dont l'issue n'est pas encore définitive (MC42-M-1 (a)). Un seul balayage
 * à la fois par session (promesse partagée, MC44-M-1). **Fait sur appel** (MC43-M-1 (1)) : à la création du service du
 * partage de la session, au début de `recordingShares.list`, et avant l'arrêt ou la purge d'un partage (MC45-M-4) ;
 * jamais à chaque changement de l'espace. Rend le nombre de lignes retirées.
 */
export function sweepRefusedPublished(s: WorkspaceSession, call: Call): Promise<number> {
  // Un seul balayage à la fois par session (MC44-M-1 (b)) : un appel qui arrive pendant un balayage attend le même.
  const running = sweepsInFlight.get(s);
  if (running) return running;
  const sweep = runSweep(s, call).finally(() => sweepsInFlight.delete(s));
  sweepsInFlight.set(s, sweep);
  return sweep;
}

const sweepsInFlight = new WeakMap<WorkspaceSession, Promise<number>>();

/** Partages dont la publication locale a été refusée par le point, connus de la session (MC44-M-4 (b)). */
const refusedShares = new WeakMap<WorkspaceSession, Set<string>>();

/** Partages dont l'issue n'a pas pu être lue au dernier balayage (MC46-M-4). */
const unreadShares = new WeakMap<WorkspaceSession, Set<string>>();

/** Vrai si l'issue de la publication de ce partage n'a pas pu être lue au dernier balayage (MC46-M-4). */
export function isUnreadHere(s: WorkspaceSession, shareId: string): boolean {
  return unreadShares.get(s)?.has(shareId) ?? false;
}

/** Vrai si la publication locale de ce partage a été refusée par le point (lu par le dernier balayage). */
export function isRefusedAtPoint(s: WorkspaceSession, shareId: string): boolean {
  return refusedShares.get(s)?.has(shareId) ?? false;
}

async function runSweep(s: WorkspaceSession, call: Call): Promise<number> {
  if (s.isClosed) return 0;
  let settled = settledShares.get(s);
  if (!settled) settledShares.set(s, (settled = new Set()));
  let refusedHere = refusedShares.get(s);
  if (!refusedHere) refusedShares.set(s, (refusedHere = new Set()));
  let unread = unreadShares.get(s);
  if (!unread) unreadShares.set(s, (unread = new Set()));
  // Partages actifs d'un enregistrement de ce poste (seuls à avoir pu être publiés ici), ligne `published` présente ou
  // déjà retirée (pour les montrer refusés dans une session suivante, MC44-M-4 (b)).
  const rows = s.db
    // Identifiants de plus de 64 caractères écartés (MC46-M-8) : refusés par la lecture de K, ils bloqueraient leur lot.
    .all<{ share_id: string }>("SELECT r.id AS share_id FROM recording_shares r JOIN recordings g ON g.id = r.recording_id WHERE r.state = 'active' AND length(r.id) <= 64")
    .filter((r) => !settled.has(r.share_id));
  sweepReads.set(s, rows.length);
  let removed = 0;
  // Lecture groupée de K (`sync.operationStates`, MC45-M-1) par lots de `OPERATION_STATE_BATCH_MAX` au plus, main rendue
  // à la boucle entre les lots (MC43-M-1 (2)) : le balayage ne gèle pas l'interface.
  for (let from = 0; from < rows.length; from += OPERATION_STATE_BATCH_MAX) {
    if (from > 0) await new Promise<void>((resolve) => setImmediate(resolve));
    if (s.isClosed) break;
    const batch = rows.slice(from, from + OPERATION_STATE_BATCH_MAX).map((r) => r.share_id);
    let states: Record<string, { state: string }> = {};
    try {
      states = (await s.outsideOperation(() => call('sync.operationStates', { createdIds: batch }))).byCreatedId;
    } catch {
      // Lecture impossible : rien n'est décidé ; relu au balayage suivant (repli : partage montré `active`, fiche).
      states = {};
    }
    for (const id of batch) {
      const state = states[id]?.state ?? 'unread';
      if (state === 'unread') unread.add(id);
      else unread.delete(id);
      if (state === 'applied' || state === 'unknown') settled.add(id);
      if (state !== 'refused' || s.isClosed) continue;
      removed += s.outsideOperation(() => s.tx(() => s.db.run("DELETE FROM recording_share_contents WHERE share_id = ? AND direction = 'published'", id).changes));
      refusedHere.add(id);
      settled.add(id);
    }
  }
  return removed;
}
