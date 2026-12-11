/**
 * Service des enregistrements (UC-30, UC-31 ; R-31 ; décisions D2-2, D2-6, D2-7, D2-10).
 *
 * - Aucun enregistrement sans accord d'enregistrement en vigueur pour la réunion (après la notice aux participants) ;
 *   aucun envoi d'audio sans accord d'envoi tracé **pour cet envoi** (jeton à usage unique, remis par
 *   `recordings.redeemSendConsent` au moteur `providers.transcribe`, appelé par le dispatcher).
 * - La réunion (projet, titre, participants) est lue par `meetings.get` (dispatcher) ; jamais les tables d'un autre
 *   module ; les actions extraites passent par l'assistant existant (`providers.preview`/`providers.run`) et sont des
 *   propositions du noyau (D2-6).
 * - Conservation : deux règles séparées, sans durée par défaut ; aperçu, application explicite, trace.
 */
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, isAbsolute, join, relative } from 'node:path';
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { AssistantRunResult } from '../../../core/contracts/api/providers';
import {
  CAPTURE_CHUNK_MAX_BYTES,
  CAPTURE_MAX_SECONDS,
  RECORDING_AUDIO_TYPES,
  type CaptureAudioSource,
  type CaptureMimeType,
  type CaptureStarted,
  type CaptureStatus,
  type CaptureSummary,
  MICROPHONE_TEST_MAX_MS,
  type MicrophoneTestState,
  RECORDING_MAX_BYTES,
  type ExtractionPreview,
  type MeetingRecordingState,
  type RecordingAudioData,
  type RecordingConsent,
  type RecordingConsentState,
  type RecordingNotice,
  type RecordingSettings,
  type RecordingSummary,
  type RedeemedSend,
  type RetentionKind,
  type RetentionPreview,
  type RetentionRule,
  type RetentionRun,
  type RecordingExtractionInfo,
  type SendPreview,
  type TranscriptDetail,
  type TranscriptSummary,
} from '../../../core/contracts/api/recordings';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { plural } from '../../../core/domain/text';
import { newId, UUID_PATTERN } from '../../../core/domain/ids';
import { TRANSCRIPTION_MAX_UPLOAD_BYTES } from '../../../core/providers/transcription';
import { LOCAL_STT_MAX_WAV_BYTES, localWavProblem } from '../../../core/providers/localStt';
import { AUDIO_SIGNATURE_BYTES, audioSignatureProblem, audioStoredName } from '../../../core/recordings/audio';
import { RECORDING_NOTES, RETENTION_LABELS, retentionCandidates, retentionRuleProblems } from '../../../core/recordings/retention';
import { TRANSCRIPT_IMPORT_MAX_BYTES, parseTranscriptFile } from '../../../core/recordings/transcript-import';
import { closeGap, interruptGaps, openGap, parseGaps } from '../../../core/recordings/collection-gaps';
import type { MediaGate } from '../../app/media-gate';
import { copyFileAtomic, createAppendWriter, PARTIAL_SUFFIX, publishPartialFile, publishWithoutReplace, type AppendWriter } from '../../util/files';
import { checksumOf, sha256, sha256File } from '../../util/hash';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { audioPurgePending, retryAudioPurges } from './purge';
import { enqueueConsentWithdrawn } from './shares';
import type { TranscriptionSegment } from '../../../core/providers/catalog';

export const RECORDING_ENTITY = 'recording';
export const RECORDING_CONSENT_ENTITY = 'recording_consent';
export const RECORDING_TRANSCRIPT_ENTITY = 'recording_transcript';
export const RECORDING_RETENTION_ENTITY = 'recording_retention';

/** Règle de conservation enregistrée (réglage `retention.<genre>`). */
interface StoredRule {
  days: number | null;
  justification: string | null;
  setBy?: string | null;
  setAt?: string | null;
  auto?: RetentionRule['auto'];
  lastAutoRun?: RetentionRule['lastAutoRun'];
}

/** Validité d'un jeton d'accord d'envoi (minutes) : l'envoi suit immédiatement l'accord. */
const SEND_TOKEN_MINUTES = 15;

type Call = <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

interface ConsentRow {
  id: string;
  meeting_id: string;
  project_id: string;
  kind: 'recording' | 'external_send';
  decision: 'granted' | 'refused' | 'withdrawn';
  participants_informed: number;
  notice: string | null;
  note: string | null;
  recording_id: string | null;
  config_id: string | null;
  destination: string | null;
  data_sent: string;
  language: string | null;
  token_sha256: string | null;
  expires_at: string | null;
  used_at: string | null;
  at: string;
  by_name: string;
}

interface RecordingRow {
  id: string;
  meeting_id: string;
  project_id: string;
  consent_id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  size: number;
  sha256: string;
  created_at: string;
  created_by: string;
  audio_deleted_at: string | null;
  audio_deleted_by: string | null;
  retention_run_id?: string | null;
  /** NULL : un son ; 'transcript' : transcription importée, sans son (migration `recordings.0011_sources`). */
  source_kind?: string | null;
  source_platform?: string | null;
  authorized_by?: string | null;
  authorized_on?: string | null;
}

/** Refus commun des chemins du son pour une transcription importée (RD-1e). */
export const NO_SOUND_MESSAGE = 'Cette source est une transcription importée : elle n’a pas de son.';
const isTranscriptSource = (r: { source_kind?: string | null }) => r.source_kind === 'transcript';

interface TranscriptRow {
  id: string;
  recording_id: string;
  meeting_id: string;
  project_id: string;
  version: number;
  text: string;
  segments: string;
  language: string | null;
  provider_label: string;
  model: string;
  destination: string;
  send_consent_id: string;
  text_sha256: string;
  characters: number;
  created_at: string;
  created_by: string;
  deleted_at: string | null;
  corrected_from?: number | null;
  /** Mandat D-288, rd-4g : fin du dernier passage reçu d'une transcription partielle ; NULL : complète. */
  partial_until_ms?: number | null;
}

/** Durée d'un armement du micro, renouvelé à chaque morceau reçu (le client en envoie un par seconde environ). */
const CAPTURE_ARM_MS = 60_000;

/**
 * Test du micro avant la séance (mandat D-288, tranche r3-micro ; D-304) : le test en cours, au plus un par garde du
 * micro (une garde par application). Gardé hors de la base et hors du service d'un espace : rien n'est écrit, et un test
 * lancé avant une fermeture de l'espace reste connu (et retiré) de la garde qui l'a armé.
 */
interface MicrophoneTestRun {
  id: string;
  meetingId: string;
  /** Échéance, en millisecondes (même horloge que la garde du micro : celle du système). */
  until: number;
}
const microphoneTests = new WeakMap<MediaGate, MicrophoneTestRun>();

/**
 * Fin d'un test du micro : retire l'armement **du test seulement** (jamais celui d'une capture), puis l'oublie. Sans
 * `testId`, termine le test en cours quel qu'il soit (fermeture de l'espace). Sans effet s'il n'y a pas de test.
 */
export function endMicrophoneTest(media: MediaGate | null, testId?: string): void {
  if (!media) return;
  const t = microphoneTests.get(media);
  if (!t || (testId !== undefined && t.id !== testId)) return;
  microphoneTests.delete(media);
  media.disarmMicrophone(t.id);
}
/** Fenêtre après la pause pendant laquelle un morceau livré en retard par l'enregistreur est encore accepté (LM4-3). */
const CAPTURE_LATE_MS = 5_000;

interface CaptureRow {
  id: string;
  meeting_id: string;
  project_id: string;
  consent_id: string;
  file_path: string;
  mime_type: CaptureMimeType;
  status: CaptureStatus;
  bytes: number;
  chunks: number;
  last_seq: number;
  active_ms: number;
  active_since: string | null;
  started_at: string;
  started_by: string;
  ended_at: string | null;
  recording_id: string | null;
  note: string | null;
  /** Intervalles non recueillis (JSON, RD-4f) ; NULL : capture ancienne sans relevé. */
  gaps?: string | null;
}

export const RECORDING_CAPTURE_ENTITY = 'recording_capture';

/** Signature attendue au début du premier morceau d'une capture (M3-M-5 : même contrôle que l'import, M2-M-7). */
const CAPTURE_SIGNATURES: Record<CaptureMimeType, readonly number[]> = {
  'audio/webm': [0x1a, 0x45, 0xdf, 0xa3], // en-tête EBML
  'audio/ogg': [0x4f, 0x67, 0x67, 0x53], // « OggS »
};

/**
 * Empreinte d'un jeton d'accord d'envoi, liée au compte qui l'a émis (M2R2-K-4) : présenté sous un autre compte, le
 * jeton ne correspond à aucun accord (refus, rien n'est envoyé). Seule l'empreinte est gardée.
 */
const tokenHash = (token: string, actorId: string) => createHash('sha256').update(`${actorId}\u0000${token}`).digest('hex');

/**
 * Liste fermée des causes d'arrêt ou de refus d'un envoi (données des traces `discarded` et `failed`) : aucune donnée
 * personnelle ; une cause hors de cette liste est remplacée par la cause générique (M2R6-M-4).
 */
const SEND_CAUSES = new Set([
  'accord d’enregistrement retiré',
  'accord d’enregistrement refusé',
  'accord d’enregistrement absent',
  'accord d’enregistrement retiré pendant l’envoi',
  'accord d’enregistrement refusé pendant l’envoi',
  'repère de l’envoi introuvable',
  'transcription supprimée (conservation)',
  'audio supprimé (conservation)',
  'accord d’envoi non valable',
  'fichier audio introuvable',
  'fichier audio hors du dossier',
  'audio trop grand',
  'fichier audio modifié',
  'source sans son',
  'audio supprimé après la transcription',
]);

/** Cause vraie d'un son supprimé : règle de conservation (ligne de conservation) ou choix de la personne (RD-4d). */
const goneBy = (r: { retention_run_id?: string | null }) =>
  r.retention_run_id ? { cause: 'audio supprimé (conservation)', words: '(conservation)' } : { cause: 'audio supprimé après la transcription', words: 'après la transcription, au choix de la personne' };
/** Mandat D-288, rd-4g : borne du nombre de passages repris d'un relevé (comme la lecture du texte parlé au compte rendu). */
const PARTIAL_MAX_PASSAGES = 20_000;

const GENERIC_SEND_CAUSE = 'échec de l’envoi ou du moteur';

/** Cause d'arrêt d'un envoi (libellé neutre « reçu après l'arrêt de l'envoi », M2R3-M-5). */
interface SendStop {
  cause: string;
  message: string;
}

/**
 * Le dossier d'un enregistrement est `files/recordings/<réunion>/` : l'identifiant d'une réunion reçue d'un autre poste n'a
 * d'autre forme que celle d'un identifiant créé par l'application (SEC-REPLAY-IDENTIFIANTS). Refus avant toute écriture.
 */
function assertMeetingDirId(meetingId: string): void {
  if (!UUID_PATTERN.test(meetingId)) throw new PosError('VALIDATION', 'Identifiant de réunion invalide : rien n’a été enregistré.');
}

/**
 * Fichier d'une capture publié sous son nom final alors que la transaction a échoué sans retrait d'accord
 * (D229-CAPTURE-ARRET) : il reprend son nom de fichier partiel, sans jamais remplacer un fichier existant. Si le partiel
 * est encore là et que c'est le même fichier (lien physique resté parce que son retrait a échoué, par exemple tenu par un
 * antivirus sous Windows ; revue, R2 et R3), seul le nom final est retiré : le son reste sous le nom partiel, à reprendre,
 * ou purgé avec lui si l'accord est retiré. Tout autre échec : le fichier reste sous son nom final, jamais effacé (limite
 * écrite) ; l'erreur d'origine est rendue par l'appelant.
 */
function returnToPartial(abs: string): void {
  const partial = `${abs}${PARTIAL_SUFFIX}`;
  try {
    publishWithoutReplace(abs, partial);
  } catch {
    try {
      const a = statSync(abs);
      const b = statSync(partial);
      // Identité inconnue (numéro de nœud nul sur certains volumes) ou tailles différentes : rien n'est effacé.
      if (a.ino !== 0 && a.ino === b.ino && a.dev === b.dev && a.size === b.size) rmSync(abs, { force: true });
    } catch {
      /* le fichier reste sous son nom final */
    }
  }
}

export class RecordingService {
  /** Écrivains en flux des captures en cours (perdus à la fermeture : la capture devient « interrompue »). */
  private readonly writers = new Map<string, AppendWriter>();
  /** Heure de la pause de chaque capture en pause (fenêtre des morceaux tardifs, LM4-3). */
  private readonly pausedAt = new Map<string, number>();
  /**
   * Source du son des captures ouvertes pendant cette session (rd-0e) : redite à chaque armement du micro ; oubliée à la
   * fin de la capture. Pas gardée en base (aucune migration) : le journal la dit au démarrage et à la conservation.
   */
  private readonly sources = new Map<string, CaptureAudioSource>();

  /** Armement d'une capture : le son du poste suit la source choisie au démarrage. */
  private armOptions(captureId: string): { systemAudio: boolean } {
    return { systemAudio: this.sources.get(captureId) === 'microphone+system' };
  }
  /** File d'attente par capture : les opérations d'une même capture s'exécutent une à une. */
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly call: Call,
    private readonly media: MediaGate | null = null,
  ) {}

  /* --------------------------------------------------------------------------------- Réglages */

  private setting<T>(key: string): { value: T; at: string; by: string } | null {
    const r = this.s.db.get<{ value: string; updated_at: string; updated_by: string }>('SELECT * FROM recording_settings WHERE key = ?', key);
    return r ? { value: parseJson<T>(r.value, null as T), at: r.updated_at, by: r.updated_by } : null;
  }

  private putSetting(key: string, value: unknown): void {
    this.s.db.run(
      `INSERT INTO recording_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      key,
      JSON.stringify(value),
      this.s.now(),
      this.s.actor.name,
    );
  }

  private rule(kind: RetentionKind): RetentionRule {
    const r = this.setting<StoredRule>(`retention.${kind}`);
    return {
      kind,
      days: r?.value.days ?? null,
      justification: r?.value.justification ?? null,
      setBy: r?.value.setBy ?? r?.by ?? null,
      setAt: r?.value.setAt ?? r?.at ?? null,
      auto: r?.value.auto ?? null,
      lastAutoRun: r?.value.lastAutoRun ?? null,
    };
  }

  private putRule(kind: RetentionKind, rule: RetentionRule): void {
    const v: StoredRule = { days: rule.days, justification: rule.justification, setBy: rule.setBy, setAt: rule.setAt, auto: rule.auto, lastAutoRun: rule.lastAutoRun };
    this.putSetting(`retention.${kind}`, v);
  }

  private notice(): RecordingNotice | null {
    return this.setting<RecordingNotice>('notice')?.value ?? null;
  }

  settings(): RecordingSettings {
    return {
      notice: this.notice(),
      retention: { audio: this.rule('audio'), transcript: this.rule('transcript') },
      limits: { maxBytes: RECORDING_MAX_BYTES, extensions: Object.keys(RECORDING_AUDIO_TYPES), maxUploadBytes: TRANSCRIPTION_MAX_UPLOAD_BYTES },
      notes: [
        ...RECORDING_NOTES,
        ...((this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_audio_purges WHERE completed_at IS NULL')?.n ?? 0) > 0
          ? ['Des fichiers audio sont encore présents ou leur absence reste à vérifier : suppression physique en attente. Réappliquez la règle ou rouvrez l’espace pour réessayer ; consultez l’historique pour la cause.'] : []),
      ],
    };
  }

  private record(projectId: string | null, entityKind: string, entityId: string, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.s.record({ projectId, entityKind, entityId, action, data: { ref: 'Enregistrement', summary, ...data } });
  }

  setNotice(notice: RecordingNotice): RecordingSettings {
    if (!notice.purpose.trim() || !notice.controller.trim() || !notice.contact.trim()) {
      throw new PosError('VALIDATION', 'La notice aux participants doit dire au moins la finalité, le responsable et à qui s’adresser (texte rédigé par votre organisation).');
    }
    // Brouillon proposé (`notice-default.ts`) : un passage « [à compléter : … ] » encore présent n'est pas une notice.
    const todo = noticePlaceholders(notice);
    if (todo.length) {
      throw new PosError('VALIDATION', `La notice garde un passage « [à compléter : … ] » dans : ${todo.map((k) => NOTICE_FIELD_LABELS[k]).join(', ')}. Remplacez-le par le texte de votre organisation avant d’enregistrer.`);
    }
    this.s.tx(() => {
      this.putSetting('notice', notice);
      this.record(null, RECORDING_CONSENT_ENTITY, 'notice', 'notice_set', 'Notice aux participants des enregistrements modifiée');
    });
    return this.settings();
  }

  setRetention(p: { kind: RetentionKind; days: number | null; justification?: string | undefined }): RecordingSettings {
    const problems = retentionRuleProblems(p.days, p.justification);
    if (problems.length) throw new PosError('VALIDATION', 'Règle de conservation incomplète.', problems.map((message) => ({ message })));
    const before = this.rule(p.kind);
    this.s.tx(() => {
      // Changer la règle désactive l'application automatique : elle se réactive avec un nouvel aperçu.
      this.putRule(p.kind, { ...before, days: p.days, justification: p.days === null ? null : p.justification!.trim(), setBy: this.s.actor.name, setAt: this.s.now(), auto: null });
      if (before.auto) this.record(null, RECORDING_RETENTION_ENTITY, p.kind, 'auto_disabled', `Conservation — ${RETENTION_LABELS[p.kind]} : application automatique désactivée (règle modifiée)`);
      this.record(
        null,
        RECORDING_RETENTION_ENTITY,
        p.kind,
        'rule_set',
        p.days === null
          ? `Conservation — ${RETENTION_LABELS[p.kind]} : aucune règle (rien n’est supprimé)`
          : `Conservation — ${RETENTION_LABELS[p.kind]} : ${plural(p.days, 'jour', 'jours')} — justification : « ${p.justification!.trim()} »`,
        { days: p.days },
      );
    });
    return this.settings();
  }

  private retentionItems(kind: RetentionKind): { id: string; meetingTitle: string; label: string; createdAt: string; deletedAt: string | null; projectId: string }[] {
    const title = (meetingId: string) => {
      try {
        return this.s.items.get(meetingId).title;
      } catch {
        return meetingId;
      }
    };
    if (kind === 'audio') {
      // Une transcription importée n'a pas de son : jamais candidate (aucune purge à réessayer pour elle, RD-1e).
      return this.s.db
        .all<RecordingRow>("SELECT * FROM recordings WHERE source_kind IS NULL OR source_kind <> 'transcript' ORDER BY created_at")
        .map((r) => ({ id: r.id, meetingTitle: title(r.meeting_id), label: r.file_name, createdAt: r.created_at, deletedAt: r.audio_deleted_at, projectId: r.project_id }));
    }
    return this.s.db
      .all<TranscriptRow>('SELECT * FROM recording_transcripts ORDER BY created_at')
      .map((t) => ({ id: t.id, meetingTitle: title(t.meeting_id), label: `Transcription v${t.version} (${t.characters} caractères)`, createdAt: t.created_at, deletedAt: t.deleted_at, projectId: t.project_id }));
  }

  previewRetention(kind: RetentionKind): RetentionPreview {
    const rule = this.rule(kind);
    const candidates = retentionCandidates(this.retentionItems(kind), rule.days, new Date(this.s.now())).map(({ id, meetingTitle, label, createdAt }) => ({ id, meetingTitle, label, createdAt }));
    return { kind, rule, candidates, fingerprint: checksumOf({ kind, days: rule.days, ids: candidates.map((c) => c.id) }) };
  }

  /**
   * Activation (avec l'empreinte de l'aperçu courant) ou désactivation de l'application automatique d'une règle ;
   * jamais activée par défaut (R-31).
   */
  setAutoRetention(p: { kind: RetentionKind; enabled: boolean; fingerprint?: string | undefined }): RecordingSettings {
    const rule = this.rule(p.kind);
    if (p.enabled) {
      if (rule.days === null) throw new PosError('VALIDATION', `Aucune règle de conservation n’est réglée pour « ${RETENTION_LABELS[p.kind]} » : rien à appliquer automatiquement.`);
      const preview = this.previewRetention(p.kind);
      if (!p.fingerprint || preview.fingerprint !== p.fingerprint) {
        throw new PosError('CONFLICT', 'Revoyez l’aperçu de ce qui serait supprimé maintenant avant d’activer l’application automatique : rien n’a été modifié.');
      }
      this.s.tx(() => {
        this.putRule(p.kind, { ...rule, auto: { enabledBy: this.s.actor.name, enabledAt: this.s.now() } });
        this.record(
          null,
          RECORDING_RETENTION_ENTITY,
          p.kind,
          'auto_enabled',
          `Conservation — ${RETENTION_LABELS[p.kind]} : application automatique activée (règle de ${plural(rule.days ?? 0, 'jour', 'jours')}, à chaque ouverture de l’espace ; aperçu vu : ${plural(preview.candidates.length, 'élément', 'éléments')})`,
          { days: rule.days, previewed: preview.candidates.length },
        );
      });
    } else if (rule.auto) {
      this.s.tx(() => {
        this.putRule(p.kind, { ...rule, auto: null });
        this.record(null, RECORDING_RETENTION_ENTITY, p.kind, 'auto_disabled', `Conservation — ${RETENTION_LABELS[p.kind]} : application automatique désactivée`);
      });
    }
    return this.settings();
  }

  /**
   * Application automatique des règles activées (à l'ouverture de l'espace) : même suppression et même trace qu'une
   * application confirmée, auteur « Conservation automatique (activée par …) ». Rien si aucune règle n'est activée.
   */
  applyAutomaticRetention(): RetentionRun[] {
    const runs: RetentionRun[] = [];
    for (const kind of ['audio', 'transcript'] as const) {
      const rule = this.rule(kind);
      if (!rule.auto || rule.days === null) continue;
      const preview = this.previewRetention(kind);
      if (!preview.candidates.length) continue;
      runs.push(this.performRetention(kind, preview, `Conservation automatique (activée par ${rule.auto.enabledBy} le ${rule.auto.enabledAt.slice(0, 10)})`, true));
    }
    return runs;
  }

  retryAudioPurges(): void {
    retryAudioPurges(this.s);
  }

  applyRetention(p: { kind: RetentionKind; fingerprint: string }): RetentionRun {
    const preview = this.previewRetention(p.kind);
    if (preview.rule.days === null) throw new PosError('VALIDATION', `Aucune règle de conservation n’est réglée pour « ${RETENTION_LABELS[p.kind]} » : rien n’est supprimé.`);
    if (preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'Les éléments concernés ont changé depuis l’aperçu : rien n’a été supprimé. Revoyez l’aperçu.');
    return this.performRetention(p.kind, preview, this.s.actor.name, false);
  }

  private performRetention(kind: RetentionKind, preview: RetentionPreview, who: string, automatic: boolean): RetentionRun {
    const p = { kind };
    const id = newId();
    const now = this.s.now();
    const days = preview.rule.days!;
    this.s.tx(() => {
      for (const c of preview.candidates) {
        if (p.kind === 'audio') {
          this.s.db.run('INSERT INTO recording_audio_purges (recording_id, run_id, requested_at) VALUES (?, ?, ?)', c.id, id, now);
          this.s.db.run('UPDATE recordings SET audio_deleted_at = ?, audio_deleted_by = ?, retention_run_id = ? WHERE id = ?', now, who, id, c.id);
        } else {
          this.s.db.run("UPDATE recording_transcripts SET text = '', segments = '[]', deleted_at = ?, deleted_by = ?, retention_run_id = ? WHERE id = ?", now, who, id, c.id);
          // Citations des actions extraites, dérivées du texte : retirées avec lui (R-31, MC30-M-2, choix prudent de la
          // coordination, réversible), même transaction et même trace.
          for (const proposalId of this.extractedProposalIds(c.id)) this.s.db.run('DELETE FROM recording_excerpts WHERE proposal_id = ?', proposalId);
        }
      }
      this.s.db.run(
        'INSERT INTO recording_retention_runs (id, kind, days, justification, deleted_ids, at, by_name) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id,
        p.kind,
        days,
        preview.rule.justification ?? '',
        JSON.stringify(kind === 'audio' ? [] : preview.candidates.map((c) => c.id)),
        now,
        who,
      );
      if (kind === 'audio') {
        this.record(null, RECORDING_RETENTION_ENTITY, id, 'purge_requested',
          `Conservation audio : ${plural(preview.candidates.length, 'retrait demandé', 'retraits demandés')} ; suppression physique à vérifier`,
          { kind, requested: preview.candidates.length, automatic });
      } else {
        this.record(null, RECORDING_RETENTION_ENTITY, id, automatic ? 'applied_auto' : 'applied',
          `Conservation appliquée${automatic ? ' automatiquement' : ''} — ${RETENTION_LABELS[kind]} : ${plural(preview.candidates.length, 'élément supprimé', 'éléments supprimés')} (règle de ${plural(days, 'jour', 'jours')}) ; les sauvegardes déjà faites ne sont pas modifiées`,
          { kind, deleted: preview.candidates.length, automatic });
        if (automatic) this.putRule(kind, { ...this.rule(kind), lastAutoRun: { at: now, deleted: preview.candidates.length } });
      }
    });
    if (kind === 'transcript') return { id, kind, days, at: now, by: who, deleted: preview.candidates.length };
    // La décision est durable avant le retrait des fichiers. Toute panne laisse une entrée à reprendre.
    // Réessayer aussi les décisions antérieures, même si l'aperçu courant n'a plus de candidat.
    this.retryAudioPurges();
    const pending = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_audio_purges WHERE completed_at IS NULL')!.n);
    const deleted = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_audio_purges WHERE run_id = ? AND completed_at IS NOT NULL', id)!.n);
    this.s.tx(() => {
      this.record(null, RECORDING_RETENTION_ENTITY, id, automatic ? 'applied_auto' : 'applied',
        `Conservation appliquée${automatic ? ' automatiquement' : ''} — ${RETENTION_LABELS[kind]} : ${plural(deleted, 'élément supprimé', 'éléments supprimés')} (règle de ${plural(days, 'jour', 'jours')})${pending ? ` ; ${plural(pending, 'suppression physique encore en attente', 'suppressions physiques encore en attente')} sur ce poste` : ''} ; les sauvegardes déjà faites ne sont pas modifiées`,
        { kind, deleted, pending, automatic });
      if (automatic) this.putRule(kind, { ...this.rule(kind), lastAutoRun: { at: now, deleted } });
    });
    return { id, kind, days, at: now, by: who, deleted, pending };
  }

  /* ---------------------------------------------------------------------------------- Réunion */

  /** Réunion lue par le dispatcher (contrôles compris) : projet, titre, date, participants. */
  /** Un projet clôturé ou archivé est en lecture seule, enregistrements compris (UC-22) : même refus que les autres modules. */
  private assertProjectWritable(projectId: string): void {
    this.s.projects.assertWritable(this.s.projects.get(projectId));
  }

  private async meetingInfo(meetingId: string) {
    const m = await this.call('meetings.get', { meetingId });
    return {
      id: m.meeting.id,
      title: m.meeting.title,
      projectId: m.meeting.projectId,
      date: m.date,
      participants: m.participants.map((x) => ({ name: x.name, role: x.role })),
    };
  }

  private toConsent(r: ConsentRow): RecordingConsent {
    return {
      id: r.id,
      meetingId: r.meeting_id,
      kind: r.kind,
      decision: r.decision,
      participantsInformed: r.participants_informed === 1,
      note: r.note,
      recordingId: r.recording_id,
      configId: r.config_id,
      destination: r.destination,
      dataSent: parseJson(r.data_sent, []),
      used: !!r.used_at,
      at: r.at,
      by: r.by_name,
    };
  }

  /**
   * Dernière décision d'enregistrement de la réunion, dans l'ordre d'enregistrement (`rowid`), jamais selon l'heure du
   * poste, qui peut reculer (M2R1-M-5). En mode équipe, l'ordre suivra le modèle de synchronisation de K.
   */
  private lastRecordingDecision(meetingId: string): ConsentRow | null {
    return this.s.db.get<ConsentRow>("SELECT * FROM recording_consents WHERE meeting_id = ? AND kind = 'recording' ORDER BY rowid DESC LIMIT 1", meetingId) ?? null;
  }

  /** Accord d'enregistrement en vigueur : la dernière décision de la réunion, si elle est « accordé ». */
  private currentRecordingConsent(meetingId: string): ConsentRow | null {
    const last = this.lastRecordingDecision(meetingId);
    return last && last.decision === 'granted' ? last : null;
  }

  /** État de l'accord d'enregistrement de la réunion (dernière décision), affiché dans les aperçus d'envoi. */
  private recordingConsentState(meetingId: string): RecordingConsentState {
    const last = this.lastRecordingDecision(meetingId);
    return { inForce: last?.decision === 'granted', decision: last?.decision ?? null, at: last?.at ?? null, by: last?.by_name ?? null };
  }

  /**
   * Décision M2-M-5 (coordination, suite de R-31) : tant que l'accord d'enregistrement de la réunion n'est pas en
   * vigueur (retiré, ou refusé ensuite), aucun envoi de son audio ni de sa transcription, même avec un accord d'envoi,
   * et quel que soit le moteur ou l'assistant (même sur ce poste).
   */
  private requireRecordingConsent(meetingId: string): void {
    const stop = this.sendRefusal(meetingId);
    if (stop) throw new PosError('VALIDATION', stop.message, { cause: stop.cause });
  }

  private sendRefusal(meetingId: string): SendStop | null {
    const st = this.recordingConsentState(meetingId);
    if (st.inForce) return null;
    const why = st.decision === 'withdrawn' ? 'retiré' : st.decision === 'refused' ? 'refusé' : 'absent';
    return {
      cause: st.decision === 'withdrawn' ? 'accord d’enregistrement retiré' : st.decision === 'refused' ? 'accord d’enregistrement refusé' : 'accord d’enregistrement absent',
      message: `L’accord d’enregistrement de cette réunion est ${why}${st.at ? ` (${st.at.slice(0, 16).replace('T', ' ')}, ${st.by})` : ''} : aucun envoi de son audio ni de sa transcription tant qu’il n’est pas de nouveau accordé.`,
    };
  }

  /**
   * Retrait (ou refus) de l'accord d'enregistrement enregistré après la décision ou l'accord d'envoi `markerId`, dans
   * l'ordre d'enregistrement : même redonné ensuite, le résultat d'un envoi commencé avant n'est pas conservé
   * (décision M2R2-M-2) ; le nouvel accord vaut pour les envois suivants.
   */
  private withdrawnSince(meetingId: string, markerId: string): SendStop | null {
    // Repère inconnu ou pris dans une autre réunion : refus, jamais « permis » (M2R3-M-1).
    // Le repère doit être un accord (d'enregistrement ou d'envoi) « accordé » de cette réunion (M2R3-M-1, M2R4-M-3).
    const marker = this.s.db.get<{ meeting_id: string; decision: string }>('SELECT meeting_id, decision FROM recording_consents WHERE id = ?', markerId);
    if (!marker || marker.meeting_id !== meetingId || marker.decision !== 'granted') return { cause: 'repère de l’envoi introuvable', message: 'Repère de l’envoi introuvable pour cette réunion.' };
    const w = this.s.db.get<ConsentRow>(
      `SELECT * FROM recording_consents WHERE meeting_id = ? AND kind = 'recording' AND decision <> 'granted'
         AND rowid > (SELECT rowid FROM recording_consents WHERE id = ?) ORDER BY rowid LIMIT 1`,
      meetingId,
      markerId,
    );
    if (!w) return null;
    return {
      cause: w.decision === 'withdrawn' ? 'accord d’enregistrement retiré pendant l’envoi' : 'accord d’enregistrement refusé pendant l’envoi',
      message: `L’accord d’enregistrement de cette réunion a été ${w.decision === 'withdrawn' ? 'retiré' : 'refusé'} (${w.at.slice(0, 16).replace('T', ' ')}, ${w.by_name}) pendant l’envoi : même redonné depuis, il ne couvre que les envois suivants.`,
    };
  }

  /** Relu par `providers.run` avant chaque partie d'une extraction et avant de conserver les propositions. */
  sendAllowed(p: { transcriptId: string; consentId: string }): { allowed: boolean; reason: string | null } {
    const t = this.transcriptRow(p.transcriptId);
    // Transcription supprimée par la conservation pendant l'envoi : arrêt (M2R2-M-3).
    const stop = t.deleted_at
      ? { cause: 'transcription supprimée (conservation)', message: `La transcription a été supprimée (conservation) le ${t.deleted_at.slice(0, 16).replace('T', ' ')} pendant l’envoi.` }
      : (this.sendRefusal(t.meeting_id) ?? this.withdrawnSince(t.meeting_id, p.consentId));
    return { allowed: !stop, reason: stop?.message ?? null };
  }

  private transcripts(recordingId: string): TranscriptSummary[] {
    return this.s.db
      .all<TranscriptRow>('SELECT * FROM recording_transcripts WHERE recording_id = ? ORDER BY version', recordingId)
      .map((t) => this.toTranscriptSummary(t));
  }

  private toTranscriptSummary(t: TranscriptRow): TranscriptSummary {
    const extractions = this.s.db
      .all<{ id: string; at: string; by_name: string; proposal_ids: string; state: string; drafts: string | null }>('SELECT * FROM recording_extractions WHERE transcript_id = ? AND text_sha256 = ? ORDER BY at', t.id, t.text_sha256)
      .map((e) => ({
        id: e.id,
        at: e.at,
        by: e.by_name,
        proposals: parseJson<string[]>(e.proposal_ids, []).length,
        state: (e.state || 'created') as 'created' | 'to_publish' | 'published',
        drafts: e.state === 'to_publish' ? parseJson<RecordingExtractionInfo['drafts']>(e.drafts ?? '[]', []) : [],
      }));
    return {
      id: t.id,
      recordingId: t.recording_id,
      version: Number(t.version),
      language: t.language,
      providerLabel: t.provider_label,
      model: t.model,
      destination: t.destination,
      characters: Number(t.characters),
      textSha256: t.text_sha256,
      createdAt: t.created_at,
      createdBy: t.created_by,
      deletedAt: t.deleted_at,
      correctedFrom: t.corrected_from === null || t.corrected_from === undefined ? null : Number(t.corrected_from),
      extractions,
      ...this.partialOf(t),
    };
  }

  private toSummary(r: RecordingRow, meetingTitle?: string): RecordingSummary {
    let title = meetingTitle;
    if (title === undefined) {
      try {
        title = this.s.items.get(r.meeting_id).title;
      } catch {
        title = r.meeting_id;
      }
    }
    return {
      id: r.id,
      meetingId: r.meeting_id,
      meetingTitle: title,
      projectId: r.project_id,
      fileName: r.file_name,
      mimeType: r.mime_type,
      size: Number(r.size),
      sha256: r.sha256,
      createdAt: r.created_at,
      createdBy: r.created_by,
      audioDeletedAt: isTranscriptSource(r) ? null : r.audio_deleted_at,
      audioPurgePending: audioPurgePending(this.s, r.id),
      transcripts: this.transcripts(r.id),
      source: isTranscriptSource(r) ? 'transcript' : 'audio',
      gaps: this.recordingGaps(r.id),
      audioDeletedBy: isTranscriptSource(r) || !r.audio_deleted_at ? null : r.retention_run_id ? 'retention' : 'after_transcription',
      provenance: isTranscriptSource(r) ? { platform: r.source_platform ?? '', authorizedBy: r.authorized_by ?? '', authorizedOn: r.authorized_on ?? null } : null,
    };
  }

  /** Intervalles non recueillis de la capture qui a produit l'enregistrement (`null` : aucune capture ou aucun relevé). */
  private recordingGaps(recordingId: string): RecordingSummary['gaps'] {
    const c = this.s.db.get<{ gaps: string | null }>('SELECT gaps FROM recording_captures WHERE recording_id = ? LIMIT 1', recordingId);
    return c ? parseGaps(c.gaps) : null;
  }

  /** Relevé des intervalles d'une capture, réécrit seulement s'il existe (une capture ancienne sans relevé reste `NULL`). */
  private writeGaps(c: CaptureRow, change: (gaps: NonNullable<ReturnType<typeof parseGaps>>) => ReturnType<typeof parseGaps>): void {
    const gaps = parseGaps(c.gaps);
    if (gaps === null) return;
    this.s.db.run('UPDATE recording_captures SET gaps = ? WHERE id = ?', JSON.stringify(change(gaps)), c.id);
  }

  async meeting(meetingId: string): Promise<MeetingRecordingState> {
    const m = await this.meetingInfo(meetingId);
    const current = this.currentRecordingConsent(meetingId);
    return {
      meeting: { id: m.id, title: m.title, projectId: m.projectId, date: m.date },
      participants: m.participants,
      notice: this.notice(),
      recordingConsent: current ? this.toConsent(current) : null,
      consents: this.s.db.all<ConsentRow>('SELECT * FROM recording_consents WHERE meeting_id = ? ORDER BY rowid', meetingId).map((c) => this.toConsent(c)),
      recordings: this.s.db.all<RecordingRow>('SELECT * FROM recordings WHERE meeting_id = ? ORDER BY created_at', meetingId).map((r) => this.toSummary(r, m.title)),
      captures: this.captures(meetingId),
    };
  }

  /* ----------------------------------------------------------------------------- Capture du micro */

  private captureRow(id: string): CaptureRow {
    const c = this.s.db.get<CaptureRow>('SELECT * FROM recording_captures WHERE id = ?', id);
    if (!c) throw new PosError('NOT_FOUND', `Capture introuvable : ${id}`);
    return c;
  }

  private activeMs(c: CaptureRow): number {
    return Number(c.active_ms) + (c.active_since ? Math.max(0, new Date(this.s.now()).getTime() - new Date(c.active_since).getTime()) : 0);
  }

  private toCapture(c: CaptureRow): CaptureSummary {
    // Une capture ouverte sans écrivain (session rouverte, arrêt brutal) est présentée comme interrompue.
    const status: CaptureStatus = (c.status === 'active' || c.status === 'paused') && !this.writers.has(c.id) ? 'interrupted' : c.status;
    return {
      id: c.id,
      meetingId: c.meeting_id,
      status,
      mimeType: c.mime_type,
      bytes: Number(c.bytes),
      chunks: Number(c.chunks),
      seconds: Math.round(this.activeMs(c) / 1000),
      startedAt: c.started_at,
      startedBy: c.started_by,
      endedAt: c.ended_at,
      recordingId: c.recording_id,
      note: c.note,
      keepable: status === 'interrupted' && Number(c.bytes) > 0 && this.consentStillHolds(c),
      gaps: parseGaps(c.gaps),
      ...(this.writers.has(c.id) && this.sources.has(c.id) ? { audioSource: this.sources.get(c.id) } : {}),
    };
  }

  captures(meetingId: string): CaptureSummary[] {
    return this.s.db.all<CaptureRow>('SELECT * FROM recording_captures WHERE meeting_id = ? ORDER BY started_at, rowid', meetingId).map((c) => this.toCapture(c));
  }

  /**
   * Test du micro avant la séance (r3-micro ; D-304) : **aucun accord d'enregistrement** exigé, car rien n'est
   * enregistré ni écrit (ni ligne, ni fichier, ni événement). `start` : projet modifiable, aucune capture en cours ou en
   * pause, aucun test en cours ; arme le micro pour un identifiant neuf, `MICROPHONE_TEST_MAX_MS` au plus, jamais
   * renouvelé. `stop` : désarme ce test seulement. L'échéance de la garde le désarme seule.
   */
  async testMicrophone(p: ApiParams<'recordings.testMicrophone'>): Promise<MicrophoneTestState> {
    const media = this.requireMedia();
    if (p.action === 'stop') {
      if (!p.testId) throw new PosError('VALIDATION', 'Identifiant du test du micro manquant : rien n’est arrêté.');
      // Seul le test de cette réunion est arrêté (l'identifiant et la réunion doivent correspondre).
      if (microphoneTests.get(media)?.meetingId === p.meetingId) endMicrophoneTest(media, p.testId);
      return { testId: p.testId, until: new Date().toISOString() };
    }
    if (p.testId) throw new PosError('VALIDATION', 'Un test du micro ne se renouvelle pas : lancez un nouveau test.');
    const m = await this.meetingInfo(p.meetingId);
    this.assertProjectWritable(m.projectId);
    const live = this.s.db.get<{ id: string }>("SELECT id FROM recording_captures WHERE status IN ('active', 'paused') LIMIT 1");
    if (live) throw new PosError('CONFLICT', 'Une autre capture utilise déjà le micro : le test est refusé pendant une capture.');
    const current = microphoneTests.get(media);
    if (current) {
      const left = current.until - Date.now();
      if (left > 0) {
        const seconds = Math.ceil(left / 1000);
        throw new PosError('CONFLICT', `Un test du micro est déjà en cours (encore ${plural(seconds, 'seconde', 'secondes')}) : il ne se renouvelle pas.`);
      }
      endMicrophoneTest(media, current.id);
    }
    const id = newId();
    // La garde refuse si une capture est armée (« Une autre capture utilise déjà le micro. »).
    media.armMicrophone(id, MICROPHONE_TEST_MAX_MS);
    const until = Date.now() + MICROPHONE_TEST_MAX_MS;
    microphoneTests.set(media, { id, meetingId: m.id, until });
    return { testId: id, until: new Date(until).toISOString() };
  }

  /** Les opérations d'une même capture s'enchaînent (ordre des morceaux, arrêt après le dernier morceau). */
  private serial<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(id) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.queues.set(
      id,
      next.catch(() => undefined),
    );
    return next;
  }

  /**
   * Fermeture de l'espace (`WorkspaceSession.close` → `disposeServices`, D229-CAPTURE-FERMETURE) : chaque capture en
   * cours ou en pause perd aussitôt l'armement du micro (R-31) et son écrivain est fermé en gardant le fichier partiel ;
   * à la réouverture, `markInterruptedCaptures` la présente « interrompue », à reprendre ou supprimer. Synchrone : la
   * fermeture du descripteur part ici (pas de `closeSync`, le descripteur appartient à l'écrivain).
   */
  dispose(): void {
    for (const [id, writer] of this.writers) {
      this.media?.disarmMicrophone(id);
      void writer.abort({ keepPartial: true }).catch(() => undefined);
    }
    this.writers.clear();
    this.pausedAt.clear();
    this.sources.clear();
  }

  private requireMedia(): MediaGate {
    if (!this.media) throw new PosError('INTERNAL', 'Micro indisponible pour ce module.');
    return this.media;
  }

  /** Fin d'une capture sans enregistrement (abandon, accord retiré) : écrivain abandonné, micro désarmé, trace. */
  private async endWithoutRecording(c: CaptureRow, status: 'aborted' | 'discarded', note: string): Promise<void> {
    const writer = this.writers.get(c.id);
    this.writers.delete(c.id);
    this.pausedAt.delete(c.id);
    this.sources.delete(c.id);
    this.media?.disarmMicrophone(c.id);
    if (writer) await writer.abort();
    else rmSync(`${join(this.s.info.directory, c.file_path)}.project-os-partial`, { force: true });
    const ms = this.activeMs(c);
    this.s.tx(() => {
      this.s.db.run('UPDATE recording_captures SET status = ?, active_ms = ?, active_since = NULL, ended_at = ?, note = ? WHERE id = ?', status, ms, this.s.now(), note, c.id);
      this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, status, `Capture du micro ${status === 'aborted' ? 'abandonnée' : 'non conservée'} : ${note}`, { meetingId: c.meeting_id });
    });
  }

  /** L'accord d'enregistrement de départ doit rester le même, en vigueur (comme pour un import, M2-M-2). */
  private consentStillHolds(c: CaptureRow): boolean {
    return this.currentRecordingConsent(c.meeting_id)?.id === c.consent_id;
  }

  async startCapture(p: { meetingId: string; mimeType: CaptureMimeType; audioSource?: CaptureAudioSource | undefined }): Promise<CaptureStarted> {
    const source: CaptureAudioSource = p.audioSource ?? 'microphone';
    const what = source === 'microphone+system' ? 'Capture du micro et du son du poste' : 'Capture du micro';
    this.assertProjectWritable((await this.meetingInfo(p.meetingId)).projectId);
    const media = this.requireMedia();
    // Capture laissée ouverte par une session précédente (fermeture, arrêt brutal) : son armement est retiré.
    for (const stale of this.s.db.all<{ id: string }>("SELECT id FROM recording_captures WHERE status IN ('active', 'paused', 'interrupted')")) {
      if (!this.writers.has(stale.id)) media.disarmMicrophone(stale.id);
    }
    const m = await this.meetingInfo(p.meetingId);
    assertMeetingDirId(m.id);
    const consent = this.currentRecordingConsent(p.meetingId);
    if (!consent) throw new PosError('VALIDATION', `Aucun accord d’enregistrement en vigueur pour la réunion « ${m.title} » : rien n’est enregistré sans accord (R-31).`);
    const id = newId();
    const ext = p.mimeType === 'audio/ogg' ? '.ogg' : '.webm';
    const stamp = this.s.now().slice(0, 19).replace(/[:T]/g, '-');
    const rel = join('files', 'recordings', m.id, `${id}-capture-${stamp}${ext}`);
    const writer = await createAppendWriter(join(this.s.info.directory, rel), { failure: 'La capture ne peut pas être écrite dans l’espace : rien n’est enregistré.', maxBytes: RECORDING_MAX_BYTES });
    try {
      media.armMicrophone(id, CAPTURE_ARM_MS, { systemAudio: source === 'microphone+system' });
    } catch (e) {
      await writer.abort();
      throw e;
    }
    const now = this.s.now();
    try {
      this.s.tx(() => {
        // Accord relu dans la transaction (LM3-1) : un retrait ou un refus enregistré pendant la préparation l'emporte.
        if (this.currentRecordingConsent(p.meetingId)?.id !== consent.id) {
          throw new PosError('VALIDATION', `L’accord d’enregistrement de la réunion « ${m.title} » a changé pendant le démarrage : rien n’est enregistré (R-31).`);
        }
        this.s.db.run(
          `INSERT INTO recording_captures (id, meeting_id, project_id, consent_id, file_path, mime_type, status, active_since, started_at, started_by, gaps)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, '[]')`,
          id,
          m.id,
          m.projectId,
          consent.id,
          rel.split('\\').join('/'),
          p.mimeType,
          now,
          now,
          this.s.actor.name,
        );
        this.record(m.projectId, RECORDING_CAPTURE_ENTITY, id, 'started', `${what} démarrée pour la réunion « ${m.title} » (accord du ${consent.at.slice(0, 10)} par ${consent.by_name})`, { meetingId: m.id });
      });
    } catch (e) {
      media.disarmMicrophone(id);
      await writer.abort();
      if (e instanceof PosError && e.code === 'VALIDATION') {
        this.s.tx(() => this.record(m.projectId, RECORDING_CAPTURE_ENTITY, id, 'discarded', `${what} non démarrée : ${e.message}`, { meetingId: m.id }));
      }
      throw e;
    }
    this.writers.set(id, writer);
    this.sources.set(id, source);
    return { ...this.toCapture(this.captureRow(id)), limits: { chunkMaxBytes: CAPTURE_CHUNK_MAX_BYTES, maxBytes: RECORDING_MAX_BYTES, maxSeconds: CAPTURE_MAX_SECONDS, armMs: CAPTURE_ARM_MS } };
  }

  appendCapture(p: { captureId: string; seq: number; chunk: Uint8Array }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      this.assertProjectWritable(c.project_id);
      const writer = this.writers.get(c.id);
      // En pause : un morceau livré en retard par l'enregistreur (audio d'avant la pause) est accepté, sans réarmer le
      // micro (M3-M-6, course entre la dernière livraison et la pause).
      if ((c.status !== 'active' && c.status !== 'paused') || !writer) throw new PosError('VALIDATION', 'Cette capture n’est pas en cours : le morceau n’est pas écrit.');
      if (!this.consentStillHolds(c)) {
        await this.endWithoutRecording(c, 'discarded', 'accord d’enregistrement retiré pendant la capture ; rien n’est conservé');
        throw new PosError('VALIDATION', 'L’accord d’enregistrement de cette réunion a été retiré : la capture est arrêtée et rien n’est conservé.');
      }
      if (p.seq <= Number(c.last_seq)) return this.toCapture(c); // morceau déjà reçu (renvoi)
      if (c.status === 'paused') {
        const t = this.pausedAt.get(c.id);
        const ecart = t === undefined ? Number.NaN : Date.parse(this.s.now()) - t;
        // Écart négatif (horloge reculée) ou hors de la fenêtre : refus (LM4-3, LM5-2).
        if (ecart < 0) {
          // Message distinct (LM6-1) : l'horloge du poste a reculé depuis la pause, l'écart ne peut pas être mesuré.
          throw new PosError('VALIDATION', 'Capture en pause : morceau refusé (horloge du poste reculée depuis la pause).');
        }
        if (!(ecart <= CAPTURE_LATE_MS)) {
          throw new PosError('VALIDATION', `Capture en pause : morceau refusé (reçu plus de ${CAPTURE_LATE_MS / 1000} s après la pause).`);
        }
      }
      if (p.seq !== Number(c.last_seq) + 1) throw new PosError('CONFLICT', `Morceau manquant (attendu : ${Number(c.last_seq) + 1}, reçu : ${p.seq}) : arrêtez la capture ; ce qui est écrit est conservé.`);
      if (this.activeMs(c) > CAPTURE_MAX_SECONDS * 1000) throw new PosError('VALIDATION', `Durée maximale d’une capture atteinte (${CAPTURE_MAX_SECONDS / 3600} h) : arrêtez-la pour la conserver.`);
      if (p.seq === 0) {
        const sig = CAPTURE_SIGNATURES[c.mime_type];
        if (p.chunk.length < sig.length || sig.some((b, i) => p.chunk[i] !== b)) {
          throw new PosError('VALIDATION', `Le premier morceau n’est pas un flux ${c.mime_type === 'audio/ogg' ? 'Ogg' : 'WebM'} : rien n’est écrit.`);
        }
      }
      // Armement (ou son renouvellement) avant toute écriture : un refus ne laisse aucun octet écrit (M3-M-2).
      if (c.status === 'active') this.requireMedia().armMicrophone(c.id, CAPTURE_ARM_MS, this.armOptions(c.id));
      await writer.append(p.chunk);
      this.s.tx(() => this.s.db.run('UPDATE recording_captures SET bytes = ?, chunks = chunks + 1, last_seq = ? WHERE id = ?', writer.size, p.seq, c.id));
      return this.toCapture(this.captureRow(c.id));
    });
  }

  pauseCapture(p: { captureId: string; cause?: 'device' | undefined }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      this.assertProjectWritable(c.project_id);
      // Panne du micro pendant une pause (suite de r1-panne, passage 1) : la pause se ferme et une panne s'ouvre à la même
      // heure, sans changer le statut ni l'armement (déjà retiré) ; la salle lit « interrompu ». Une panne déjà ouverte
      // (second signal : arrêt de l'enregistreur puis envoi refusé) ne change rien.
      if (p.cause === 'device' && c.status === 'paused' && this.writers.has(c.id)) {
        if (parseGaps(c.gaps)?.findLast((g) => g.to === null && g.kind !== 'interruption')?.kind === 'panne') return this.toCapture(c);
        this.s.tx(() => {
          const at = this.s.now();
          this.writeGaps(c, (g) => openGap(closeGap(g, at), 'panne', at, this.activeMs(c)));
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'paused', 'Capture du micro en pause (arrêt du micro pendant la pause)', { meetingId: c.meeting_id });
        });
        return this.toCapture(this.captureRow(c.id));
      }
      if (c.status !== 'active' || !this.writers.has(c.id)) throw new PosError('VALIDATION', 'Cette capture n’est pas en cours.');
      this.requireMedia().disarmMicrophone(c.id);
      this.pausedAt.set(c.id, Date.parse(this.s.now()));
      this.s.tx(() => {
        const ms = this.activeMs(c);
        this.s.db.run("UPDATE recording_captures SET status = 'paused', active_ms = ?, active_since = NULL WHERE id = ?", ms, c.id);
        // Intervalle non recueilli mesuré (RD-4f) : heure de la pause et durée déjà captée ; « panne » si le périphérique s'est arrêté.
        this.writeGaps(c, (g) => openGap(g, p.cause === 'device' ? 'panne' : 'pause', this.s.now(), ms));
        this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'paused', p.cause === 'device' ? 'Capture du micro en pause (arrêt du micro)' : 'Capture du micro en pause (micro désarmé)', { meetingId: c.meeting_id });
      });
      return this.toCapture(this.captureRow(c.id));
    });
  }

  resumeCapture(p: { captureId: string }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      this.assertProjectWritable(c.project_id);
      if (c.status !== 'paused' || !this.writers.has(c.id)) throw new PosError('VALIDATION', 'Cette capture n’est pas en pause.');
      if (!this.consentStillHolds(c)) {
        await this.endWithoutRecording(c, 'discarded', 'accord d’enregistrement retiré pendant la pause ; rien n’est conservé');
        throw new PosError('VALIDATION', 'L’accord d’enregistrement de cette réunion a été retiré : la capture est arrêtée et rien n’est conservé.');
      }
      this.requireMedia().armMicrophone(c.id, CAPTURE_ARM_MS, this.armOptions(c.id));
      this.pausedAt.delete(c.id);
      this.s.tx(() => {
        this.s.db.run("UPDATE recording_captures SET status = 'active', active_since = ? WHERE id = ?", this.s.now(), c.id);
        this.writeGaps(c, (g) => closeGap(g, this.s.now()));
        this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'resumed', 'Capture du micro reprise', { meetingId: c.meeting_id });
      });
      return this.toCapture(this.captureRow(c.id));
    });
  }

  /** Enregistrement créé à partir d'un fichier de capture publié (arrêt normal ou reprise d'un partiel). */
  private insertCaptured(c: CaptureRow, size: number, digest: string, partial: boolean, source?: CaptureAudioSource): string {
    const id = newId();
    const title = (() => {
      try {
        return this.s.items.get(c.meeting_id).title;
      } catch {
        return c.meeting_id;
      }
    })();
    const name = `capture-${c.started_at.slice(0, 16).replace(/[:T]/g, '-')}${partial ? '-partielle' : ''}${c.mime_type === 'audio/ogg' ? '.ogg' : '.webm'}`;
    this.s.db.run(
      `INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by, created_by_account_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      c.meeting_id,
      c.project_id,
      c.consent_id,
      c.file_path,
      name,
      c.mime_type,
      size,
      digest,
      this.s.now(),
      this.s.actor.name,
      this.s.actor.id,
    );
    this.record(c.project_id, RECORDING_ENTITY, id, partial ? 'captured_partial' : 'captured', `Audio capté pour la réunion « ${title} » (${source === 'microphone+system' ? 'micro et son du poste, ' : ''}${Math.round(this.activeMs(c) / 1000)} s, ${Math.ceil(size / 1024)} Ko${partial ? ', capture interrompue : partie synchronisée conservée' : ''})`, {
      meetingId: c.meeting_id,
      captureId: c.id,
    });
    return id;
  }

  stopCapture(p: { captureId: string }): Promise<RecordingSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      this.assertProjectWritable(c.project_id);
      const writer = this.writers.get(c.id);
      if ((c.status !== 'active' && c.status !== 'paused') || !writer) throw new PosError('VALIDATION', 'Cette capture n’est pas en cours.');
      this.media?.disarmMicrophone(c.id);
      if (!this.consentStillHolds(c)) {
        await this.endWithoutRecording(c, 'discarded', 'accord d’enregistrement retiré avant l’arrêt ; rien n’est conservé');
        throw new PosError('VALIDATION', 'L’accord d’enregistrement de cette réunion a été retiré : rien n’est conservé.');
      }
      if (writer.size === 0) {
        await this.endWithoutRecording(c, 'aborted', 'aucun son reçu');
        throw new PosError('VALIDATION', 'Aucun son n’a été reçu : rien n’est enregistré.');
      }
      this.writers.delete(c.id);
      this.pausedAt.delete(c.id);
      const source = this.sources.get(c.id);
      this.sources.delete(c.id);
      const done = await writer.finish();
      const abs = join(this.s.info.directory, c.file_path);
      let recordingId = '';
      let withdrawn = false;
      try {
        this.s.tx(() => {
          if (!this.consentStillHolds(c)) {
            withdrawn = true;
            throw new PosError('VALIDATION', 'L’accord d’enregistrement de cette réunion a été retiré : rien n’est conservé.');
          }
          recordingId = this.insertCaptured(c, done.size, done.sha256, false, source);
          this.s.db.run("UPDATE recording_captures SET status = 'finished', bytes = ?, active_ms = ?, active_since = NULL, ended_at = ?, recording_id = ? WHERE id = ?", done.size, this.activeMs(c), this.s.now(), recordingId, c.id);
          // Arrêt pendant une pause ou une panne : l'intervalle se ferme à l'arrêt.
          this.writeGaps(c, (g) => closeGap(g, this.s.now()));
        });
      } catch (e) {
        if (!withdrawn) {
          // Échec sans retrait d'accord (espace fermé pendant l'arrêt, base indisponible ; D229-CAPTURE-ARRET) : le
          // fichier publié reprend son nom de fichier partiel et la capture reste ouverte en base : elle est présentée
          // « interrompue », à reprendre ou supprimer (R-31, sans perte).
          returnToPartial(abs);
          throw e;
        }
        rmSync(abs, { force: true });
        const note = errorMessages(e).join(' ');
        this.s.tx(() => {
          this.s.db.run("UPDATE recording_captures SET status = 'discarded', active_since = NULL, ended_at = ?, note = ? WHERE id = ?", this.s.now(), note, c.id);
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'discarded', `Capture du micro non conservée : ${note}`, { meetingId: c.meeting_id });
        });
        throw e;
      }
      return this.toSummary(this.row(recordingId));
    });
  }

  abortCapture(p: { captureId: string }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      if (c.status !== 'active' && c.status !== 'paused') throw new PosError('VALIDATION', 'Cette capture n’est pas en cours.');
      await this.endWithoutRecording(c, 'aborted', 'abandonnée par l’utilisateur, fichier partiel retiré');
      return this.toCapture(this.captureRow(c.id));
    });
  }

  /** Capture interrompue : garder la partie synchronisée (accord de départ en vigueur) ou la supprimer. */
  recoverCapture(p: { captureId: string; keep: boolean }): Promise<CaptureSummary> {
    return this.serial(p.captureId, async () => {
      const c = this.captureRow(p.captureId);
      if (this.toCapture(c).status !== 'interrupted') throw new PosError('VALIDATION', 'Cette capture n’est pas interrompue.');
      if (p.keep) this.assertProjectWritable(c.project_id); // supprimer la partie reste permis : rien n'est écrit
      this.media?.disarmMicrophone(c.id);
      const abs = join(this.s.info.directory, c.file_path);
      if (!p.keep) {
        rmSync(`${abs}.project-os-partial`, { force: true });
        this.s.tx(() => {
          this.s.db.run("UPDATE recording_captures SET status = 'discarded', active_since = NULL, ended_at = ?, note = ? WHERE id = ?", this.s.now(), 'capture interrompue supprimée', c.id);
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'discarded', 'Capture interrompue supprimée (fichier partiel retiré)', { meetingId: c.meeting_id });
        });
        return this.toCapture(this.captureRow(c.id));
      }
      if (!this.consentStillHolds(c)) throw new PosError('VALIDATION', 'L’accord d’enregistrement de départ n’est plus en vigueur : la partie captée ne peut pas être conservée ; supprimez-la.');
      const partial = `${abs}.project-os-partial`;
      if (!existsSync(partial) || statSync(partial).size === 0) throw new PosError('VALIDATION', 'Aucun son n’a été écrit avant l’interruption : rien ne peut être conservé ; supprimez la capture.');
      const done = await publishPartialFile(abs, { failure: 'La capture interrompue ne peut pas être reprise.' });
      let withdrawn = false;
      try {
        this.s.tx(() => {
          // Accord relu dans la transaction (LM3-1) : un retrait enregistré pendant la publication l'emporte.
          if (!this.consentStillHolds(c)) {
            withdrawn = true;
            throw new PosError('VALIDATION', 'L’accord d’enregistrement de départ n’est plus en vigueur : la partie captée n’est pas conservée.');
          }
          const recordingId = this.insertCaptured(c, done.size, done.sha256, true);
          this.s.db.run("UPDATE recording_captures SET status = 'recovered', bytes = ?, active_since = NULL, ended_at = ?, recording_id = ? WHERE id = ?", done.size, this.s.now(), recordingId, c.id);
        });
      } catch (e) {
        // Même règle que l'arrêt (revue de D229-CAPTURE-ARRET, R1) : seul un accord retiré efface ; espace fermé pendant
        // la reprise (empreinte du partiel en cours de calcul) ou base indisponible : le fichier reprend son nom partiel,
        // la capture reste « interrompue », à reprendre.
        if (!withdrawn) {
          returnToPartial(abs);
          throw e;
        }
        rmSync(abs, { force: true });
        const note = errorMessages(e).join(' ');
        this.s.tx(() => {
          this.s.db.run("UPDATE recording_captures SET status = 'discarded', active_since = NULL, ended_at = ?, note = ? WHERE id = ?", this.s.now(), note, c.id);
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'discarded', `Capture interrompue non conservée : ${note}`, { meetingId: c.meeting_id });
        });
        throw e;
      }
      return this.toCapture(this.captureRow(c.id));
    });
  }

  /**
   * À l'ouverture de l'espace : les captures restées ouvertes sont interrompues (leur partiel reste sur le disque, leur
   * armement éventuel est retiré) ; une capture interrompue dont l'accord de départ n'est plus en vigueur perd son
   * partiel (R-31, M3-M-1), avec une trace.
   */
  markInterruptedCaptures(): void {
    const open = this.s.db.all<CaptureRow>("SELECT * FROM recording_captures WHERE status IN ('active', 'paused', 'interrupted')");
    if (!open.length) return;
    for (const c of open) if (!this.writers.has(c.id)) this.media?.disarmMicrophone(c.id);
    const purge = open.filter((c) => !this.writers.has(c.id) && !this.consentStillHolds(c));
    for (const c of purge) rmSync(`${join(this.s.info.directory, c.file_path)}.project-os-partial`, { force: true });
    // Compteur recalé sur la taille réelle du partiel (F5, D229-CAPTURE-ARRET) : un morceau écrit et synchronisé dont la
    // mise à jour en base n'a pas eu lieu (fermeture pendant un ajout) est compté ; partiel illisible : compteur inchangé.
    // Début de l'interruption d'une capture en cours (RD-4f) : heure de la dernière écriture du fichier partiel, mesurée
    // par le système de fichiers ; jamais une heure inventée (fichier absent ou heure antérieure à la reprise : `null`).
    const lastWrite = (c: CaptureRow): { from: string; atMs: number } | null => {
      if (c.status !== 'active' || !c.active_since) return null;
      try {
        const t = statSync(`${join(this.s.info.directory, c.file_path)}${PARTIAL_SUFFIX}`).mtimeMs;
        const since = Date.parse(c.active_since);
        return Number.isFinite(since) && t >= since ? { from: new Date(t).toISOString(), atMs: Number(c.active_ms) + Math.round(t - since) } : null;
      } catch {
        return null;
      }
    };
    const partialBytes = (c: CaptureRow): number | null => {
      try {
        return statSync(`${join(this.s.info.directory, c.file_path)}${PARTIAL_SUFFIX}`).size;
      } catch {
        return null;
      }
    };
    this.s.tx(() => {
      for (const c of open) {
        if (this.writers.has(c.id)) continue;
        if (purge.includes(c)) {
          const note = 'accord d’enregistrement de départ plus en vigueur ; partie captée retirée à l’ouverture';
          this.s.db.run("UPDATE recording_captures SET status = 'discarded', active_since = NULL, ended_at = ?, note = ? WHERE id = ?", this.s.now(), note, c.id);
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'discarded', `Capture du micro non conservée : ${note}`, { meetingId: c.meeting_id });
        } else if (c.status !== 'interrupted') {
          this.s.db.run("UPDATE recording_captures SET status = 'interrupted', active_ms = ?, active_since = NULL, bytes = COALESCE(?, bytes), note = ? WHERE id = ?", Number(c.active_ms), partialBytes(c), 'capture interrompue (fermeture ou arrêt brutal) ; partie synchronisée conservée sur le disque', c.id);
          this.writeGaps(c, (g) => {
            const last = lastWrite(c);
            return interruptGaps(g, last?.atMs ?? Number(c.active_ms), last?.from ?? null);
          });
          this.record(c.project_id, RECORDING_CAPTURE_ENTITY, c.id, 'interrupted', 'Capture du micro interrompue : la partie déjà écrite est conservée, à reprendre ou supprimer', { meetingId: c.meeting_id });
        }
      }
    });
  }

  /**
   * Retrait ou refus d'accord : toutes les captures ouvertes de la réunion se terminent aussitôt (en cours, en pause ou
   * interrompue) : micro désarmé, partiel retiré, trace `discarded` (R-31, M3-M-1).
   */
  private async endCapturesOf(meetingId: string, decision: 'refused' | 'withdrawn'): Promise<void> {
    const ids = this.s.db.all<{ id: string }>("SELECT id FROM recording_captures WHERE meeting_id = ? AND status IN ('active', 'paused', 'interrupted')", meetingId);
    const note = `accord d’enregistrement ${decision === 'refused' ? 'refusé' : 'retiré'} ; capture arrêtée, rien n’est conservé`;
    for (const { id } of ids) {
      await this.serial(id, async () => {
        const c = this.captureRow(id);
        if (c.status === 'active' || c.status === 'paused' || c.status === 'interrupted') await this.endWithoutRecording(c, 'discarded', note);
      });
    }
  }

  async recordConsent(p: { meetingId: string; decision: 'granted' | 'refused' | 'withdrawn'; participantsInformed: boolean; note?: string | undefined }): Promise<MeetingRecordingState> {
    const m = await this.meetingInfo(p.meetingId);
    this.assertProjectWritable(m.projectId);
    const notice = this.notice();
    if (p.decision === 'granted') {
      if (!notice) throw new PosError('VALIDATION', 'Renseignez d’abord la notice aux participants (rubrique « Enregistrements », réglages, ou panneau « Transcription » de la réunion) : elle est affichée avant tout accord.');
      if (!p.participantsInformed) throw new PosError('VALIDATION', 'Confirmez que les participants ont reçu l’information (notice) avant d’accorder l’enregistrement.');
    }
    const id = newId();
    this.s.tx(() => {
      // Contrôles dans la transaction : deux gestes simultanés ne passent pas tous les deux.
      const current = this.currentRecordingConsent(p.meetingId);
      if (p.decision === 'withdrawn' && !current) throw new PosError('VALIDATION', 'Aucun accord d’enregistrement en vigueur à retirer pour cette réunion.');
      // RW3-M-1 (choix réversible de la coordination, R-42) : un nouvel « accordé » remplacerait l'accord de départ
      // d'une capture ou d'un import en cours, qui serait alors perdu comme si l'accord avait été retiré.
      if (p.decision === 'granted' && current) {
        throw new PosError(
          'VALIDATION',
          `Un accord d’enregistrement est déjà en vigueur pour la réunion « ${m.title} » (donné le ${new Date(current.at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })} par ${current.by_name}). Retirez-le avant d’en consigner un nouveau.`,
        );
      }
      this.s.db.run(
        `INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, notice, note, data_sent, at, by_name)
         VALUES (?, ?, ?, 'recording', ?, ?, ?, ?, '[]', ?, ?)`,
        id,
        m.id,
        m.projectId,
        p.decision,
        p.participantsInformed ? 1 : 0,
        notice ? JSON.stringify(notice) : null,
        p.note?.trim() || null,
        this.s.now(),
        this.s.actor.name,
      );
      const verb = p.decision === 'granted' ? 'accordé' : p.decision === 'refused' ? 'refusé' : 'retiré (l’audio déjà importé est conservé ; sa suppression suit la règle de conservation)';
      // « Refusé » après un accord en vigueur lève l'accord comme « retiré » (AUD-7.9) : les partages actifs sont marqués aussi.
      if (p.decision !== 'granted') enqueueConsentWithdrawn(this.s, m.id);
      this.record(m.projectId, RECORDING_CONSENT_ENTITY, id, `recording_${p.decision}`, `Enregistrement de la réunion « ${m.title} » ${verb}${p.participantsInformed ? ' — participants informés' : ''}`, { meetingId: m.id });
    });
    if (p.decision !== 'granted') await this.endCapturesOf(m.id, p.decision);
    return this.meeting(p.meetingId);
  }

  /* ----------------------------------------------------------------------------- Enregistrements */

  async importAudio(p: { meetingId: string; sourcePath: string }): Promise<RecordingSummary> {
    const m = await this.meetingInfo(p.meetingId);
    assertMeetingDirId(m.id);
    this.assertProjectWritable(m.projectId);
    const consent = this.currentRecordingConsent(p.meetingId);
    if (!consent) throw new PosError('VALIDATION', `Aucun accord d’enregistrement en vigueur pour la réunion « ${m.title} » : rien n’est enregistré sans accord (R-31).`);
    const ext = extname(p.sourcePath).toLowerCase();
    const mime = RECORDING_AUDIO_TYPES[ext];
    if (!mime) throw new PosError('VALIDATION', `Format audio non accepté (${ext || 'sans extension'}) : ${Object.keys(RECORDING_AUDIO_TYPES).join(', ')}.`);
    // Contenu conforme à l'extension (signature du format ; M2-M-7), lu avant toute copie.
    const head = new Uint8Array(AUDIO_SIGNATURE_BYTES);
    let fd: number | null = null;
    try {
      fd = openSync(p.sourcePath, 'r');
      readSync(fd, head, 0, head.length, 0);
    } catch {
      throw new PosError('VALIDATION', 'Le fichier audio n’a pas pu être lu : rien n’a été enregistré.');
    } finally {
      if (fd !== null) closeSync(fd);
    }
    const signature = audioSignatureProblem(ext, head);
    if (signature) throw new PosError('VALIDATION', signature);
    const id = newId();
    const name = audioStoredName(p.sourcePath.split(/[\\/]/).pop() ?? 'audio', ext, 120);
    const rel = join('files', 'recordings', m.id, `${id}-${name}`);
    const target = join(this.s.info.directory, rel);
    const copied = await copyFileAtomic(p.sourcePath, target, { failure: 'Le fichier audio n’a pas pu être copié dans l’espace : rien n’a été enregistré.', maxBytes: RECORDING_MAX_BYTES });
    try {
      this.s.tx(() => {
        // L'accord peut avoir été retiré pendant la copie (M2-M-2) : il est relu, le même, dans la transaction.
        if (this.currentRecordingConsent(p.meetingId)?.id !== consent.id) {
          throw new PosError('CONFLICT', `L’accord d’enregistrement de la réunion « ${m.title} » a changé pendant l’import : rien n’a été enregistré.`);
        }
        this.s.db.run(
          `INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by, created_by_account_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          m.id,
          m.projectId,
          consent.id,
          rel.split('\\').join('/'),
          name,
          mime,
          copied.size,
          copied.sha256,
          this.s.now(),
          this.s.actor.name,
          this.s.actor.id,
        );
        this.record(m.projectId, RECORDING_ENTITY, id, 'imported', `Audio « ${name} » importé pour la réunion « ${m.title} » (accord du ${consent.at.slice(0, 10)} par ${consent.by_name})`, { meetingId: m.id });
      });
    } catch (e) {
      rmSync(target, { force: true });
      throw e;
    }
    return this.toSummary(this.row(id), m.title);
  }

  /**
   * Import d'une transcription fournie par un tiers (mandat D-288, point 1 ; RD-1e) : même accord que l'import d'un son
   * (en vigueur, relu dans la transaction), plus la provenance saisie. Aucune copie du fichier : nom, taille et empreinte
   * seulement. Une ligne `recordings` sans son et sa transcription version 1, dans une seule transaction ; aucun accord
   * d'envoi créé (rien ne quitte le poste).
   */
  async importTranscript(p: { meetingId: string; sourcePath: string; platform: string; authorizedBy: string; authorizedOn?: string | null | undefined; language?: string | undefined }): Promise<RecordingSummary> {
    const m = await this.meetingInfo(p.meetingId);
    this.assertProjectWritable(m.projectId);
    const consent = this.currentRecordingConsent(p.meetingId);
    if (!consent) throw new PosError('VALIDATION', `Aucun accord d’enregistrement en vigueur pour la réunion « ${m.title} » : rien n’est importé sans accord (R-31).`);
    const platform = p.platform.trim();
    const authorizedBy = p.authorizedBy.trim();
    if (!platform || !authorizedBy) throw new PosError('VALIDATION', 'Indiquez la plateforme de la séance et qui a autorisé la collecte : rien n’a été importé.');
    let bytes: Uint8Array;
    try {
      const st = statSync(p.sourcePath);
      if (!st.isFile()) throw new Error('pas un fichier');
      if (st.size > TRANSCRIPT_IMPORT_MAX_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse ${TRANSCRIPT_IMPORT_MAX_BYTES / 1024 / 1024} Mio : rien n’a été importé.`);
      bytes = new Uint8Array(readFileSync(p.sourcePath));
    } catch (e) {
      if (e instanceof PosError) throw e;
      throw new PosError('VALIDATION', 'Le fichier n’a pas pu être lu : rien n’a été importé.');
    }
    const original = p.sourcePath.split(/[\\/]/).pop() ?? 'transcription';
    const parsed = parseTranscriptFile(original, bytes);
    if (!parsed.ok) throw new PosError('VALIDATION', parsed.message, parsed.line === null ? undefined : { line: parsed.line });
    const name = audioStoredName(original, extname(original), 120);
    const id = newId();
    const transcriptId = newId();
    const now = this.s.now();
    this.s.tx(() => {
      if (this.currentRecordingConsent(p.meetingId)?.id !== consent.id) {
        throw new PosError('CONFLICT', `L’accord d’enregistrement de la réunion « ${m.title} » a changé pendant l’import : rien n’a été enregistré.`);
      }
      this.s.db.run(
        // Aucun son n'est conservé pour cette ligne : `audio_deleted_at` est posé dès l'import (marque interne, jamais
        // montrée : `toSummary` rend `audioDeletedAt: null`). Ainsi le contrôle des fichiers conservés de l'espace
        // (`workspace/integrity.ts`, ouverture et sauvegarde) n'exige aucun fichier pour ce chemin vide.
        `INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by, created_by_account_id, source_kind, source_platform, authorized_by, authorized_on, audio_deleted_at, audio_deleted_by)
         VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, 'transcript', ?, ?, ?, ?, ?)`,
        id,
        m.id,
        m.projectId,
        consent.id,
        name,
        parsed.mimeType,
        bytes.byteLength,
        sha256(bytes),
        now,
        this.s.actor.name,
        this.s.actor.id,
        platform,
        authorizedBy,
        p.authorizedOn ?? null,
        now,
        'transcription importée (sans son)',
      );
      this.s.db.run(
        `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by, created_by_account_id)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        transcriptId,
        id,
        m.id,
        m.projectId,
        parsed.text,
        JSON.stringify(parsed.segments),
        p.language ?? null,
        `Import (${platform})`,
        parsed.format,
        'aucune (fichier importé)',
        consent.id,
        sha256(parsed.text),
        parsed.text.length,
        now,
        this.s.actor.name,
        this.s.actor.id,
      );
      this.record(m.projectId, RECORDING_ENTITY, id, 'imported', `Transcription « ${name} » importée (${platform}, autorisée par ${authorizedBy})`, { meetingId: m.id });
    });
    return this.toSummary(this.row(id), m.title);
  }

  /** Chemins du son (envoi, lecture, remise, partage) : refusés pour une transcription importée (RD-1e). */
  private assertHasSound(r: RecordingRow, cause = false): void {
    if (isTranscriptSource(r)) throw new PosError('VALIDATION', NO_SOUND_MESSAGE, cause ? { cause: 'source sans son' } : undefined);
  }

  private row(id: string): RecordingRow {
    const r = this.s.db.get<RecordingRow>('SELECT * FROM recordings WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', `Enregistrement introuvable : ${id}`);
    return r;
  }

  list(p: { projectId?: string | undefined; meetingId?: string | undefined } = {}): RecordingSummary[] {
    // Sans filtre, les enregistrements d'un projet supprimé ne sont pas listés (A5, Q3) ; par projet ou par réunion, la
    // lecture par identifiant reste permise, et la règle de conservation les voit toujours (elle ne passe pas par ici).
    const unfiltered = !p.projectId && !p.meetingId;
    return this.s.db
      .all<RecordingRow>(
        `SELECT * FROM recordings WHERE (? IS NULL OR project_id = ?) AND (? IS NULL OR meeting_id = ?)
           AND (? = 0 OR NOT EXISTS (SELECT 1 FROM projects pr WHERE pr.id = recordings.project_id AND pr.deleted_at IS NOT NULL)) ORDER BY created_at`,
        p.projectId ?? null,
        p.projectId ?? null,
        p.meetingId ?? null,
        p.meetingId ?? null,
        unfiltered ? 1 : 0,
      )
      .map((r) => this.toSummary(r));
  }

  /* ------------------------------------------------------------------------------- Transcription */

  private async sendContext(p: { recordingId: string; configId: string; language?: string | undefined }) {
    const r = this.row(p.recordingId);
    this.assertHasSound(r);
    if (r.audio_deleted_at && audioPurgePending(this.s, r.id)) throw new PosError('VALIDATION', 'L’audio est inaccessible : sa suppression physique est encore en attente sur ce poste.');
    if (r.audio_deleted_at) throw new PosError('VALIDATION', `L’audio de cet enregistrement a été supprimé ${goneBy(r).words} : plus rien à transcrire.`);
    const recordingConsent = this.recordingConsentState(r.meeting_id);
    const config = await this.call('providers.get', { id: p.configId });
    if (config.capability !== 'transcription') throw new PosError('VALIDATION', `« ${config.label} » n’est pas un moteur de transcription.`);
    if (!config.enabled) throw new PosError('VALIDATION', `La connexion « ${config.label} » n’est pas activée : activez-la dans « Fournisseurs » avant tout envoi.`);
    if (Number(r.size) > TRANSCRIPTION_MAX_UPLOAD_BYTES) throw new PosError('VALIDATION', `L’audio dépasse la taille maximale d’envoi (${TRANSCRIPTION_MAX_UPLOAD_BYTES / 1024 / 1024} Mo) : il ne peut pas être envoyé.`);
    const dataSent = config.embedded
      ? [`le fichier audio « ${r.file_name} » (${Math.ceil(Number(r.size) / 1024)} Ko), préparé et transcrit sur ce poste`, `la langue demandée${p.language ? ` (${p.language})` : ' si elle est choisie'}`, 'aucune donnée ne quitte le poste : le moteur de transcription est inclus dans l’application']
      : [`le fichier audio « ${r.file_name} » (${Math.ceil(Number(r.size) / 1024)} Ko)`, `son type (${r.mime_type})${p.language ? ` et la langue demandée (${p.language})` : ''}`];
    const preview: SendPreview = {
      recording: { id: r.id, fileName: r.file_name, mimeType: r.mime_type, size: Number(r.size) },
      recordingConsent,
      config: { id: config.id, label: config.label, providerLabel: config.providerLabel, model: config.model ?? '', destination: config.destination, sendsOutside: config.sendsOutside, embedded: config.embedded },
      language: p.language ?? null,
      dataSent,
      url: config.embedded ? 'aucune adresse — moteur de transcription sur ce poste' : `${(config.baseUrl ?? '').replace(/\/+$/, '')}/audio/transcriptions`,
      maxUploadBytes: TRANSCRIPTION_MAX_UPLOAD_BYTES,
      fingerprint: checksumOf({ recording: [r.id, r.sha256], config: [config.id, config.rev, config.baseUrl, config.model], language: p.language ?? null }),
    };
    return { r, config, preview };
  }

  async previewSend(p: { recordingId: string; configId: string; language?: string | undefined }): Promise<SendPreview> {
    return (await this.sendContext(p)).preview;
  }

  async transcribe(p: { recordingId: string; configId: string; language?: string | undefined; fingerprint: string; consent: true; decodedWav?: Uint8Array | undefined; decodeMs?: number | undefined; dropAudio?: true | undefined }): Promise<TranscriptDetail> {
    const { r, preview } = await this.sendContext(p);
    this.assertProjectWritable(r.project_id);
    if (preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'L’audio ou le réglage du moteur a changé depuis l’aperçu : rien n’a été envoyé. Revoyez l’aperçu.');
    this.requireRecordingConsent(r.meeting_id);
    if (p.consent !== true) throw new PosError('VALIDATION', 'L’accord explicite pour cet envoi est obligatoire.');
    // Son non gardé (RD-4d) : refusé avant l'envoi si le son de cet enregistrement est partagé avec l'équipe.
    if (p.dropAudio && this.s.db.get("SELECT 1 FROM recording_shares WHERE recording_id = ? AND kind = 'audio' AND state = 'active' LIMIT 1", r.id)) {
      throw new PosError('VALIDATION', 'Le son de cet enregistrement est partagé avec l’équipe : arrêtez d’abord ce partage pour ne pas garder le son. Rien n’a été envoyé.');
    }
    // Moteur embarqué (R-34) : l'audio décodé par l'écran (WAV 16 kHz mono, borné) est écrit dans le dossier des
    // enregistrements le temps de la transcription, puis effacé ; pour un moteur externe il est refusé.
    const embedded = preview.config.embedded;
    let wavPath: string | null = null;
    if (embedded) {
      if (!(p.decodedWav instanceof Uint8Array) || p.decodedWav.byteLength === 0) throw new PosError('VALIDATION', 'Le son préparé est exigé par le moteur du poste : relancez la transcription depuis l’écran de la réunion.');
      if (p.decodedWav.byteLength > LOCAL_STT_MAX_WAV_BYTES) throw new PosError('VALIDATION', `Le son préparé dépasse la borne du moteur (${Math.round(LOCAL_STT_MAX_WAV_BYTES / 1024 / 1024)} Mio) : rien n’a été transcrit.`);
      const problem = localWavProblem(p.decodedWav);
      if (problem) throw new PosError('VALIDATION', `Le son préparé est refusé (${problem}).`);
      const dir = join(this.s.info.directory, 'files', 'recordings', '.local-stt');
      mkdirSync(dir, { recursive: true });
      wavPath = join(dir, `${newId()}.wav`);
      writeFileSync(wavPath, p.decodedWav);
    } else if (p.decodedWav !== undefined) {
      throw new PosError('VALIDATION', 'Le son préparé ne se remet qu’au moteur du poste : rien n’a été envoyé.');
    }
    // Mode de mesure (facultatif) : seulement des nombres et des genres d'erreur de la liste fermée (`transcription-measure.ts`).
    const startedAt = Date.now();
    let engineMs: number | null = null;
    let produced: { text: string; passages: number } | null = null;
    let failure: unknown = null;
    const audioSeconds = embedded && p.decodedWav ? Math.max(0, p.decodedWav.byteLength - 44) / 32000 : null;
    try {
    // Accord d'envoi tracé pour CET envoi : jeton à usage unique, seulement son empreinte est conservée.
    const token = randomBytes(32).toString('hex');
    const consentId = newId();
    const title = this.toSummary(r).meetingTitle;
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, recording_id, config_id, destination, data_sent, language, token_sha256, expires_at, at, by_name)
         VALUES (?, ?, ?, 'external_send', 'granted', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        consentId,
        r.meeting_id,
        r.project_id,
        r.id,
        p.configId,
        preview.config.destination,
        JSON.stringify(preview.dataSent),
        preview.language,
        tokenHash(token, this.s.actor.id),
        new Date(new Date(this.s.now()).getTime() + SEND_TOKEN_MINUTES * 60_000).toISOString(),
        this.s.now(),
        this.s.actor.name,
      );
      this.record(
        r.project_id,
        RECORDING_CONSENT_ENTITY,
        consentId,
        'send_granted',
        embedded
          ? `Transcription locale de « ${r.file_name} » (réunion « ${title} ») accordée (${preview.config.label}, modèle ${preview.config.model}) : aucune donnée ne quitte le poste`
          : `Envoi de l’audio « ${r.file_name} » (réunion « ${title} ») accordé vers ${preview.config.destination} (${preview.config.label}, modèle ${preview.config.model})`,
        { recordingId: r.id },
      );
    });
    let out;
    const engineStart = Date.now();
    try {
      out = await this.call('providers.transcribe', { recordingId: r.id, configId: p.configId, consentToken: token, ...(wavPath ? { localWavPath: wavPath } : {}) });
    } catch (e) {
      const text = errorMessages(e).join(' ');
      // Cause en donnée (M2R5-M-4), comme la trace `discarded` : celle du refus à la remise, sinon échec de l'envoi.
      const details = e instanceof PosError ? (e.details as { cause?: unknown } | undefined) : undefined;
      const cause = typeof details?.cause === 'string' && SEND_CAUSES.has(details.cause) ? details.cause : GENERIC_SEND_CAUSE;
      // Annulation demandée par la personne : tracée comme telle (`cancelled`), pas comme un échec.
      const cancelled = e instanceof PosError && e.code === 'CANCELLED';
      // Mandat D-288, rd-4g (RD-4g) : passages déjà reçus du moteur du poste gardés comme transcription partielle, dans la
      // même transaction que la trace de l'arrêt ; rien sans passage reçu, ni si l'envoi a été arrêté entre-temps.
      const passages = wavPath ? this.receivedPassages(wavPath) : [];
      let longerPartial: { version: number; untilMs: number } | null = null;
      const kept = this.s.tx(() => {
        // Une transcription complète déjà là (non supprimée) n'est jamais devancée par une partielle : rien n'est gardé.
        const complete = this.s.db.get('SELECT 1 AS x FROM recording_transcripts WHERE recording_id = ? AND partial_until_ms IS NULL AND deleted_at IS NULL LIMIT 1', r.id);
        // Relance 2 : une partielle précédente qui va plus loin reste la seule gardée ; la nouvelle ne la remplace que si elle va au moins aussi loin.
        const previous = this.s.db.get<{ version: number; partial_until_ms: number | null }>('SELECT version, partial_until_ms FROM recording_transcripts WHERE recording_id = ? AND deleted_at IS NULL ORDER BY version DESC LIMIT 1', r.id);
        const newUntil = passages.reduce((m, x) => Math.max(m, x.endMs), 0);
        const longer = previous && previous.partial_until_ms !== null && Number(previous.partial_until_ms) > newUntil ? { version: Number(previous.version), untilMs: Number(previous.partial_until_ms) } : null;
        const partial = passages.length && !complete && !longer && !this.stoppedDuringSend(r.id, r.meeting_id, consentId) ? this.insertPartial(r, consentId, title, passages, { providerLabel: preview.config.providerLabel, model: preview.config.model, destination: preview.config.destination, language: preview.language }) : null;
        if (!partial && passages.length && longer) longerPartial = longer;
        const keptWords = partial
          ? `passages reçus gardés comme transcription partielle v${partial.version} (${partialUntilLabel(partial.untilMs)})`
          : passages.length && longer
            ? `passages reçus non gardés : la transcription partielle v${longer.version} va plus loin (${partialUntilLabel(longer.untilMs)})`
            : 'rien n’a été enregistré';
        if (cancelled) this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, consentId, 'cancelled', `Transcription de « ${r.file_name} » annulée à la demande, ${keptWords}`, { recordingId: r.id, cause: 'annulée' });
        else this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, consentId, 'failed', `Transcription de « ${r.file_name} » échouée, ${keptWords} : ${text}`, { recordingId: r.id, cause });
        return partial;
      });
      const longerKept = longerPartial as { version: number; untilMs: number } | null;
      if (!kept && longerKept) {
        const words = `la transcription partielle n° ${longerKept.version}, qui va plus loin (${partialUntilLabel(longerKept.untilMs)}), reste gardée ; les passages reçus cette fois ne le sont pas.`;
        const base = e instanceof PosError ? e : null;
        throw new PosError(base?.code ?? 'CONFLICT', cancelled ? `Transcription annulée : ${words}` : `${text} ${words.charAt(0).toUpperCase()}${words.slice(1)}`, (base?.details as Record<string, unknown> | undefined) ?? { kind: 'failed' });
      }
      if (kept) {
        const extra: PartialTranscriptKept = { partialTranscriptId: kept.id, partialVersion: kept.version, partialUntilMs: kept.untilMs };
        const words = `les passages reçus sont gardés comme transcription partielle n° ${kept.version} (${partialUntilLabel(kept.untilMs)}). Relancez la transcription pour obtenir le texte complet.`;
        const message = cancelled ? `Transcription annulée : ${words}` : `${text} Avant l’arrêt, ${words}`;
        const base = e instanceof PosError ? e : null;
        throw new PosError(base?.code ?? 'CONFLICT', message, { ...((base?.details as Record<string, unknown> | undefined) ?? { kind: 'failed' }), ...extra });
      }
      throw e;
    }
    engineMs = Date.now() - engineStart;
    produced = { text: out.result.text, passages: out.result.segments.length };
    // Envoi arrêté avant la réception (retrait, refus, audio supprimé par la conservation) : résultat non conservé,
    // tracé avec sa cause (M2R1-M-2, M2R2-M-2, décision M2R3-M-4).
    const late = this.stoppedDuringSend(r.id, r.meeting_id, consentId);
    if (late) {
      this.s.tx(() => this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, consentId, 'discarded', `Transcription de « ${r.file_name} » reçue après l’arrêt de l’envoi (${late.cause}) : non conservée`, { recordingId: r.id, cause: late.cause }));
      throw new PosError('CONFLICT', `${late.message} Reçu après l’arrêt de l’envoi : non conservé.`);
    }
    const id = newId();
    this.s.tx(() => {
      const version = (this.s.db.get<{ n: number }>('SELECT COALESCE(MAX(version), 0) AS n FROM recording_transcripts WHERE recording_id = ?', r.id)?.n ?? 0) + 1;
      this.s.db.run(
        `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by, created_by_account_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        r.id,
        r.meeting_id,
        r.project_id,
        version,
        out.result.text,
        JSON.stringify(out.result.segments),
        out.result.language,
        out.providerLabel,
        out.model,
        out.destination,
        consentId,
        sha256(out.result.text),
        out.result.text.length,
        this.s.now(),
        this.s.actor.name,
        this.s.actor.id,
      );
      this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, id, 'created', `Transcription v${version} de « ${r.file_name} » (réunion « ${title} ») par ${out.configLabel} : ${out.result.text.length} caractères`, { recordingId: r.id });
    });
    // Son non gardé (RD-4d) : seulement ici, après la transaction qui a enregistré la transcription réussie ; jamais
    // après un échec, une annulation ou un résultat non conservé (sorties plus haut). Demande de purge durable (sans
    // règle de conservation : `run_id` NULL), puis suppression physique (`retryAudioPurges`, reprise à l'ouverture).
    if (p.dropAudio && !out.result.text.trim()) {
      // Aucun propos reconnu (texte vide) : ce n'est pas une transcription réussie ; le son est gardé pour recommencer
      // (autre langue, autre moteur). Règle « vide » de `transcription-measure.ts`.
      this.s.tx(() => this.record(r.project_id, RECORDING_ENTITY, r.id, 'audio_kept', 'Son gardé : aucun propos reconnu', { meetingId: r.meeting_id }));
    } else if (p.dropAudio) {
      const at = this.s.now();
      const dropped = this.s.tx(() => {
        // Partage du son publié pendant la transcription : le son est gardé (relu dans la transaction de la suppression).
        if (this.s.db.get("SELECT 1 FROM recording_shares WHERE recording_id = ? AND kind = 'audio' AND state = 'active' LIMIT 1", r.id)) {
          this.record(r.project_id, RECORDING_ENTITY, r.id, 'audio_kept', 'Son gardé : il a été partagé avec l’équipe pendant la transcription', { meetingId: r.meeting_id });
          return false;
        }
        this.s.db.run('INSERT INTO recording_audio_purges (recording_id, run_id, requested_at) VALUES (?, NULL, ?) ON CONFLICT (recording_id) DO NOTHING', r.id, at);
        this.s.db.run('UPDATE recordings SET audio_deleted_at = ?, audio_deleted_by = ? WHERE id = ? AND audio_deleted_at IS NULL', at, this.s.actor.name, r.id);
        this.record(r.project_id, RECORDING_ENTITY, r.id, 'audio_dropped', 'Son supprimé après la transcription (choix de la personne)', { meetingId: r.meeting_id });
        return true;
      });
      // Suppression physique : une panne n'efface pas le succès de la transcription ; la purge reste en attente, reprise à l'ouverture.
      if (dropped) {
        try {
          this.retryAudioPurges();
        } catch {
          /* purge en attente, tracée par `retryAudioPurges` ou reprise à l'ouverture de l'espace */
        }
      }
    }
    return this.transcript(id);
    } catch (e) {
      failure = e;
      throw e;
    } finally {
      // Fichier de travail du moteur embarqué : toujours effacé (succès, refus, panne), jamais laissé dans l'espace ;
      // le relevé des passages reçus (rd-4g) avec lui.
      if (wavPath) {
        rmSync(wavPath, { force: true });
        rmSync(wavPath + LOCAL_STT_PASSAGES_SUFFIX, { force: true });
      }
      const failed = failure !== null;
      const kind = failed ? ((failure as { code?: string; details?: { kind?: unknown } }).code === 'CANCELLED' ? 'cancelled' : (failure as { details?: { kind?: unknown } }).details?.kind) : null;
      this.recordMeasure({
        at: this.s.now(),
        engine: embedded ? 'poste' : 'service',
        audioSeconds,
        decodeMs: p.decodeMs ?? null,
        engineMs: embedded ? engineMs : null,
        totalMs: Date.now() - startedAt,
        passages: produced?.passages ?? null,
        characters: produced?.text.length ?? null,
        outcome: failed ? measureOutcome({ error: failure }) : measureOutcome({ text: produced?.text ?? '' }),
        errorKind: typeof kind === 'string' ? kind : null,
      });
    }
  }

  /**
   * Arrêt de l'envoi survenu pendant la transcription (audio supprimé, accord refusé ou retiré depuis l'accord d'envoi) :
   * **une seule règle** pour le résultat complet et pour la partielle (rd-4g) ; `null` si rien ne l'arrête.
   */
  private stoppedDuringSend(recordingId: string, meetingId: string, consentId: string): SendStop | null {
    const after = this.row(recordingId);
    const audioDeletedAt = after.audio_deleted_at;
    return audioDeletedAt
      ? { cause: goneBy(after).cause, message: `L’audio a été supprimé ${goneBy(after).words} le ${audioDeletedAt.slice(0, 16).replace('T', ' ')} pendant sa transcription.` }
      : (this.sendRefusal(meetingId) ?? this.withdrawnSince(meetingId, consentId));
  }

  /**
   * Mandat D-288, rd-4g : passages reçus du moteur du poste avant l'arrêt (relevé écrit par `localEngine.ts`), contrôlés
   * champ par champ, dans l'ordre et sans doublon d'instant ; une ligne mal formée (écriture coupée) est écartée.
   */
  private receivedPassages(wavPath: string): TranscriptionSegment[] {
    let raw: string;
    try {
      raw = readFileSync(wavPath + LOCAL_STT_PASSAGES_SUFFIX, 'utf8');
    } catch {
      return [];
    }
    const out: TranscriptionSegment[] = [];
    for (const line of raw.split('\n').slice(0, PARTIAL_MAX_PASSAGES)) {
      if (!line.trim()) continue;
      let x: unknown;
      try {
        x = JSON.parse(line);
      } catch {
        continue;
      }
      if (!x || typeof x !== 'object') continue;
      const { startMs, endMs, text } = x as Record<string, unknown>;
      if (typeof text !== 'string' || !text.trim() || typeof startMs !== 'number' || typeof endMs !== 'number' || !Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs < startMs) continue;
      // Dans l'ordre du son, sans doublon : un passage qui ne commence pas après le précédent est écarté.
      if (out.length && startMs <= out[out.length - 1]!.startMs) continue;
      out.push({ startMs, endMs, text: text.trim(), speaker: null });
    }
    return out;
  }

  /** Mandat D-288, rd-4g : écrit la transcription partielle (nouvelle version), dans la transaction de l'appelant. */
  private insertPartial(r: RecordingRow, consentId: string, title: string, segments: TranscriptionSegment[], engine: { providerLabel: string; model: string; destination: string; language: string | null }): { id: string; version: number; untilMs: number } {
    const id = newId();
    const text = segments.map((x) => x.text).join(' ');
    const untilMs = Math.round(segments.reduce((m, x) => Math.max(m, x.endMs), 0));
    const version = (this.s.db.get<{ n: number }>('SELECT COALESCE(MAX(version), 0) AS n FROM recording_transcripts WHERE recording_id = ?', r.id)?.n ?? 0) + 1;
    this.s.db.run(
      `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by, created_by_account_id, partial_until_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      r.id,
      r.meeting_id,
      r.project_id,
      version,
      text,
      JSON.stringify(segments),
      engine.language,
      engine.providerLabel,
      engine.model,
      engine.destination,
      consentId,
      sha256(text),
      text.length,
      this.s.now(),
      this.s.actor.name,
      this.s.actor.id,
      untilMs,
    );
    this.record(r.project_id, RECORDING_TRANSCRIPT_ENTITY, id, 'partial', `Transcription partielle v${version} de « ${r.file_name} » (réunion « ${title} ») gardée, ${partialUntilLabel(untilMs)} : ${plural(segments.length, 'passage reçu', 'passages reçus')}, ${text.length} caractères`, { recordingId: r.id });
    return { id, version, untilMs };
  }

  /** Mandat D-288, rd-4g : fin de la partielle et version complète plus récente qui la remplace (aucune pour une complète). */
  private partialOf(t: TranscriptRow): { partialUntilMs: number | null; replacedBy: number | null; replacedByPartial: boolean } {
    if (t.partial_until_ms === null || t.partial_until_ms === undefined) return { partialUntilMs: null, replacedBy: null, replacedByPartial: false };
    // Remplaçante : la première version plus récente, non supprimée, rendue par le moteur (pas une correction), complète ou
    // partielle allant au moins aussi loin (relance 2).
    const next = this.s.db.get<{ version: number; partial_until_ms: number | null }>(
      'SELECT version, partial_until_ms FROM recording_transcripts WHERE recording_id = ? AND version > ? AND deleted_at IS NULL AND corrected_from IS NULL AND (partial_until_ms IS NULL OR partial_until_ms >= ?) ORDER BY version LIMIT 1',
      t.recording_id,
      t.version,
      t.partial_until_ms,
    );
    return { partialUntilMs: Number(t.partial_until_ms), replacedBy: next ? Number(next.version) : null, replacedByPartial: !!next && next.partial_until_ms !== null };
  }

  /** Avancement de la transcription du poste en cours pour ce compte et cet enregistrement (`null` sinon). */
  transcriptionProgress(p: { recordingId: string }): TranscriptionProgress | null {
    return readTranscriptionRun(this.s.actor.id, p.recordingId);
  }

  /** Arrête le moteur du poste : rien n'est conservé ; la trace `cancelled` est écrite par la transcription interrompue. */
  cancelTranscription(p: { recordingId: string }): { cancelled: boolean } {
    return { cancelled: cancelTranscriptionRun(this.s.actor.id, p.recordingId) };
  }

  /**
   * Fichiers de travail du moteur laissés par un arrêt brutal (la voix de la réunion ne doit pas rester sur le disque) :
   * effacés à l'ouverture de l'espace, sauf pendant qu'une transcription du poste tourne. Les enregistrements ordinaires
   * voisins ne sont pas touchés.
   */
  cleanEngineWorkDir(): void {
    if (activeTranscriptionRun()) return;
    const dir = join(this.s.info.directory, 'files', 'recordings', '.local-stt');
    if (!existsSync(dir)) return;
    for (const f of readdirSync(dir)) rmSync(join(dir, f), { recursive: true, force: true });
  }

  /* --------------------------------------------------------------------------------- Mode de mesure */

  private measureState(): { enabled: boolean; rows: TranscriptionMeasure[] } {
    const v = this.setting<{ enabled?: boolean; rows?: TranscriptionMeasure[] }>('transcription_measures')?.value;
    return { enabled: v?.enabled === true, rows: Array.isArray(v?.rows) ? v!.rows!.slice(-MEASURE_MAX_ROWS) : [] };
  }

  /** Mode de mesure : réglage et lignes (désactivé et vide par défaut) ; description du poste comme la trousse de mesure de M. */
  measures(): TranscriptionMeasures {
    const st = this.measureState();
    return { enabled: st.enabled, rows: st.rows, medianRatio: medianRatio(st.rows), station: { system: `${platform()} ${release()}`, cores: cpus().length, memoryMb: Math.round(totalmem() / 1024 / 1024) } };
  }

  /** Active ou désactive la mesure (trace au Journal), ou efface les lignes ; désactiver garde les lignes. */
  setMeasure(p: { enabled?: boolean | undefined; clear?: true | undefined }): TranscriptionMeasures {
    if (p.enabled === undefined && !p.clear) throw new PosError('VALIDATION', 'Choisissez d’activer ou de désactiver la mesure, ou d’effacer les mesures.');
    const st = this.measureState();
    this.s.tx(() => {
      const enabled = p.enabled ?? st.enabled;
      this.putSetting('transcription_measures', { enabled, rows: p.clear ? [] : st.rows });
      const what = [p.enabled === undefined ? null : p.enabled ? 'mode de mesure activé' : 'mode de mesure désactivé', p.clear ? 'mesures effacées' : null].filter(Boolean).join(' ; ');
      this.record(null, RECORDING_CONSENT_ENTITY, 'measure', 'measure_set', `Mesure de la transcription : ${what}`);
    });
    return this.measures();
  }

  /** Une ligne par transcription quand la mesure est activée ; une erreur d'écriture ne gêne jamais la transcription. */
  private recordMeasure(input: MeasureInput): void {
    try {
      const st = this.measureState();
      if (!st.enabled) return;
      this.s.tx(() => this.putSetting('transcription_measures', { enabled: true, rows: appendMeasure(st.rows, buildMeasure(input)) }));
    } catch {
      /* la mesure est facultative : aucune erreur ne remonte */
    }
  }

  /**
   * Octets de l'audio (décodage pour le moteur embarqué, R-34) : mêmes contrôles de dossier, de taille et d'empreinte
   * qu'à la remise au moteur ; l'accord d'envoi reste exigé à la transcription (`recordings.transcribe`).
   */
  audioData(p: { recordingId: string }): RecordingAudioData {
    const r = this.row(p.recordingId);
    this.assertHasSound(r);
    if (r.audio_deleted_at && audioPurgePending(this.s, r.id)) throw new PosError('VALIDATION', 'L’audio est inaccessible : sa suppression physique est encore en attente sur ce poste.');
    if (r.audio_deleted_at) throw new PosError('VALIDATION', `L’audio de cet enregistrement a été supprimé ${goneBy(r).words} : rien à lire.`);
    const abs = join(this.s.info.directory, r.file_path);
    if (!existsSync(abs)) throw new PosError('NOT_FOUND', 'Le fichier audio de cet enregistrement est introuvable dans l’espace.');
    const root = realpathSync(join(this.s.info.directory, 'files', 'recordings'));
    const real = realpathSync(abs);
    const rel = relative(root, real);
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new PosError('VALIDATION', 'Audio hors du dossier des enregistrements de l’espace : refusé.');
    if (statSync(real).size > RECORDING_MAX_BYTES) throw new PosError('VALIDATION', 'Audio au-delà de la taille maximale d’un enregistrement : refusé.');
    const data = new Uint8Array(readFileSync(real));
    if (sha256(data) !== r.sha256) throw new PosError('CONFLICT', 'L’audio a changé depuis son import : lecture refusée.');
    return { fileName: r.file_name, mimeType: r.mime_type, size: Number(r.size), sha256: r.sha256, data };
  }

  /** Remise de l'audio contre le jeton d'un accord d'envoi (appelée par `providers.transcribe`) : une seule fois. */
  async redeemSendConsent(p: { recordingId: string; configId: string; consentToken: string }): Promise<RedeemedSend> {
    // Refus commun d'un jeton non valable : un jeton qui ne vaut pas pour ce compte n'apprend rien de plus (M2R5-M-3).
    const refused = () =>
      new PosError(
        'VALIDATION',
        'Aucun accord d’envoi valable pour cet enregistrement et ce moteur (accord absent, déjà utilisé, expiré ou émis par un autre compte) : rien n’est envoyé. L’envoi se demande depuis la rubrique « Enregistrements » ou l’écran de la réunion, après l’aperçu et votre accord.',
        { cause: 'accord d’envoi non valable' },
      );
    const tokenSha = tokenHash(p.consentToken, this.s.actor.id);
    // Contrôles synchrones, refaits après la lecture du fichier (l'état a pu changer pendant ce temps).
    const check = () => {
      const c = this.s.db.get<ConsentRow>(
        "SELECT * FROM recording_consents WHERE kind = 'external_send' AND decision = 'granted' AND recording_id = ? AND config_id = ? AND token_sha256 = ?",
        p.recordingId,
        p.configId,
        tokenSha,
      );
      if (!c || c.used_at || !c.expires_at || new Date(c.expires_at).getTime() < new Date(this.s.now()).getTime()) throw refused();
      const r = this.row(p.recordingId);
      // Transcription importée : aucun son à remettre (contrôlé après le jeton : un jeton non valable reçoit le refus commun).
      this.assertHasSound(r, true);
      // Audio supprimé entre l'émission du jeton et sa remise : cause exacte, comme la trace (M2R4-M-1).
      if (r.audio_deleted_at && audioPurgePending(this.s, r.id)) throw new PosError('VALIDATION', 'L’audio est inaccessible : sa suppression physique est encore en attente sur ce poste.', { cause: goneBy(r).cause });
      if (r.audio_deleted_at) throw new PosError('VALIDATION', `L’audio a été supprimé ${goneBy(r).words} le ${r.audio_deleted_at.slice(0, 16).replace('T', ' ')} : rien n’est envoyé.`, { cause: goneBy(r).cause });
      this.requireRecordingConsent(r.meeting_id);
      // Jeton émis avant un retrait : caduc, même si l'accord a été redonné depuis (M2R1-M-6, M2R2-M-2).
      const since = this.withdrawnSince(r.meeting_id, c.id);
      if (since) throw new PosError('VALIDATION', since.message, { cause: since.cause });
      return { c, r };
    };
    const { r } = check();
    const abs = join(this.s.info.directory, r.file_path);
    if (!existsSync(abs)) throw new PosError('NOT_FOUND', 'Le fichier audio de cet enregistrement est introuvable dans l’espace : rien n’est envoyé.', { cause: 'fichier audio introuvable' });
    // Fichier remis contrôlé ici, avant de consommer le jeton (M2R6-M-3) : dans le dossier des enregistrements, taille
    // d'envoi, contenu inchangé depuis l'import. `providers.transcribe` refait ces contrôles (défense en profondeur).
    const root = realpathSync(join(this.s.info.directory, 'files', 'recordings'));
    const real = realpathSync(abs);
    const rel = relative(root, real);
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new PosError('VALIDATION', 'Audio hors du dossier des enregistrements de l’espace : refusé.', { cause: 'fichier audio hors du dossier' });
    if (statSync(real).size > TRANSCRIPTION_MAX_UPLOAD_BYTES) {
      throw new PosError('VALIDATION', `L’audio dépasse la taille maximale d’envoi (${TRANSCRIPTION_MAX_UPLOAD_BYTES / 1024 / 1024} Mo) : rien n’a été envoyé.`, { cause: 'audio trop grand' });
    }
    if ((await sha256File(real)) !== r.sha256) throw new PosError('CONFLICT', 'L’audio a changé depuis son import : rien n’a été envoyé.', { cause: 'fichier audio modifié' });
    const again = check();
    // Consommation atomique : un seul appel remet l'audio pour un jeton.
    const used = this.s.tx(() => this.s.db.run('UPDATE recording_consents SET used_at = ? WHERE id = ? AND used_at IS NULL', this.s.now(), again.c.id).changes);
    if (used !== 1) throw refused();
    return { recordingId: r.id, audioPath: abs, fileName: r.file_name, mimeType: r.mime_type, sizeBytes: Number(r.size), sha256: r.sha256, language: again.c.language };
  }

  transcript(id: string): TranscriptDetail {
    const t = this.s.db.get<TranscriptRow>('SELECT * FROM recording_transcripts WHERE id = ?', id);
    if (!t) throw new PosError('NOT_FOUND', `Transcription introuvable : ${id}`);
    return { ...this.toTranscriptSummary(t), text: t.text, segments: parseJson(t.segments, []), excerpts: t.deleted_at ? [] : this.excerptsOf(t.id) };
  }

  /**
   * Correction à la main d'un texte transcrit (C1) : **nouvelle version** de la transcription, jamais une écriture sur
   * place. L'original est gardé (les extractions d'actions et son empreinte restent vraies) ; le texte de la nouvelle
   * version est reconstruit des passages (un espace entre passages), instants et locuteurs repris de l'original.
   */
  correctTranscript(p: { transcriptId: string; segments: { index: number; text: string }[] }): TranscriptDetail {
    const t = this.s.db.get<TranscriptRow>('SELECT * FROM recording_transcripts WHERE id = ?', p.transcriptId);
    if (!t) throw new PosError('NOT_FOUND', `Transcription introuvable : ${p.transcriptId}`);
    if (t.deleted_at) throw new PosError('IMMUTABLE', 'Ce texte a été supprimé par la durée de conservation : il ne peut plus être corrigé.');
    this.assertProjectWritable(t.project_id);
    // Mandat D-288, rd-4g : une partielle remplacée par une transcription complète ne se corrige plus (sa correction passerait devant la complète).
    const { replacedBy, replacedByPartial } = this.partialOf(t);
    if (replacedBy) throw new PosError('VALIDATION', `Cette transcription partielle est remplacée par la transcription ${replacedByPartial ? 'partielle' : 'complète'} n° ${replacedBy} : corrigez celle-ci. Rien n’a été enregistré.`);
    const original = parseJson<TranscriptionSegment[]>(t.segments, []);
    const indexes = new Set(p.segments.map((x) => x.index));
    if (p.segments.length !== original.length || indexes.size !== original.length || original.some((_, i) => !indexes.has(i))) {
      throw new PosError('VALIDATION', `La correction doit reprendre les ${original.length} passages du texte, ni plus ni moins : rien n’a été enregistré.`);
    }
    const byIndex = new Map(p.segments.map((x) => [x.index, x.text]));
    const segments: TranscriptionSegment[] = original.map((seg, i) => ({ ...seg, text: byIndex.get(i)! }));
    const text = segments.map((x) => x.text.trim()).filter(Boolean).join(' ');
    const id = newId();
    const title = this.toSummary(this.row(t.recording_id)).meetingTitle;
    const fileName = this.row(t.recording_id).file_name;
    this.s.tx(() => {
      const version = (this.s.db.get<{ n: number }>('SELECT COALESCE(MAX(version), 0) AS n FROM recording_transcripts WHERE recording_id = ?', t.recording_id)?.n ?? 0) + 1;
      this.s.db.run(
        `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by, created_by_account_id, corrected_from, partial_until_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        t.recording_id,
        t.meeting_id,
        t.project_id,
        version,
        text,
        JSON.stringify(segments),
        t.language,
        t.provider_label,
        t.model,
        t.destination,
        t.send_consent_id,
        sha256(text),
        text.length,
        this.s.now(),
        this.s.actor.name,
        this.s.actor.id,
        t.version,
        // Mandat D-288, rd-4g : la correction d'une partielle reste partielle (mêmes passages, même fin).
        t.partial_until_ms ?? null,
      );
      this.record(t.project_id, RECORDING_TRANSCRIPT_ENTITY, id, 'created', `Transcription v${version} de « ${fileName} » (réunion « ${title} ») corrigée à la main, à partir de la v${t.version} : ${text.length} caractères`, { recordingId: t.recording_id, correctedFrom: t.version });
    });
    return this.transcript(id);
  }

  /** Propositions de toutes les extractions d'une transcription (citations propres au poste, Q3, ADK9-6). */
  private extractedProposalIds(transcriptId: string): string[] {
    return this.s.db
      .all<{ proposal_ids: string }>('SELECT proposal_ids FROM recording_extractions WHERE transcript_id = ? ORDER BY at', transcriptId)
      .flatMap((e) => parseJson<string[]>(e.proposal_ids, []));
  }

  /** Citations propres au poste des actions extraites (rendues seulement avec la transcription, MC30-M-1). */
  private excerptsOf(transcriptId: string): TranscriptDetail['excerpts'] {
    return this.extractedProposalIds(transcriptId).flatMap((id) => {
      const x = this.s.db.get<{ proposal_id: string; excerpt: string; created_at: string }>('SELECT * FROM recording_excerpts WHERE proposal_id = ?', id);
      return x ? [{ proposalId: x.proposal_id, excerpt: x.excerpt, createdAt: x.created_at }] : [];
    });
  }

  /* --------------------------------------------------------------------------------- Extraction */

  private extractionInput(t: TranscriptRow, p: { configId: string; targetTypeKey: string }) {
    if (t.deleted_at) throw new PosError('VALIDATION', 'Cette transcription a été supprimée (conservation) : rien à envoyer.');
    return { configId: p.configId, projectId: t.project_id, assistant: 'meeting-actions' as const, targetTypeKey: p.targetTypeKey, text: t.text, sourceItemId: t.meeting_id };
  }

  private transcriptRow(id: string): TranscriptRow {
    const t = this.s.db.get<TranscriptRow>('SELECT * FROM recording_transcripts WHERE id = ?', id);
    if (!t) throw new PosError('NOT_FOUND', `Transcription introuvable : ${id}`);
    return t;
  }

  async previewExtraction(p: { transcriptId: string; configId: string; targetTypeKey: string }): Promise<ExtractionPreview> {
    const t = this.transcriptRow(p.transcriptId);
    const assistant = await this.call('providers.preview', this.extractionInput(t, p));
    const summary = this.toTranscriptSummary(t);
    return {
      assistant,
      transcript: { id: t.id, version: Number(t.version), characters: Number(t.characters), textSha256: t.text_sha256 },
      previous: summary.extractions,
      recordingConsent: this.recordingConsentState(t.meeting_id),
    };
  }

  async extractActions(p: { transcriptId: string; configId: string; targetTypeKey: string; fingerprint: string; confirmRepeat?: boolean | undefined }): Promise<AssistantRunResult> {
    const t = this.transcriptRow(p.transcriptId);
    this.assertProjectWritable(t.project_id);
    this.requireRecordingConsent(t.meeting_id);
    const consentAtStart = this.currentRecordingConsent(t.meeting_id)!;
    const previous = this.toTranscriptSummary(t).extractions;
    if (previous.length && p.confirmRepeat !== true) {
      throw new PosError('VALIDATION', `Des actions ont déjà été extraites de cette version de la transcription (${previous.map((x) => `${x.at.slice(0, 16).replace('T', ' ')} par ${x.by}, ${plural(x.proposals, 'proposition', 'propositions')}`).join(' ; ')}) : confirmez pour recommencer (risque de doublons).`);
    }
    // Mode équipe (EC-54) : cet appel n'est pas capté — les propositions n'y sont pas créées mais présentées
    // (brouillons propres au poste), puis publiées par l'appel capté `recordingShares.publishProposals`.
    // Mode individuel : propositions créées tout de suite, comme avant.
    const team = (await this.call('access.status', undefined)).team;
    const result = await this.call('providers.run', { ...this.extractionInput(t, p), fingerprint: p.fingerprint, recordingGuard: { transcriptId: t.id, consentId: consentAtStart.id, defer: team } });
    if (result.run.outcome === 'proposed' || result.run.outcome === 'drafted') {
      const drafted = result.run.outcome === 'drafted';
      this.s.tx(() => {
        const id = newId();
        this.s.db.run(
          'INSERT INTO recording_extractions (id, transcript_id, text_sha256, run_id, proposal_ids, at, by_name, state, drafts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          id,
          t.id,
          t.text_sha256,
          result.run.id,
          JSON.stringify(drafted ? result.drafts.map((d) => d.proposalId) : result.run.proposalIds),
          this.s.now(),
          this.s.actor.name,
          drafted ? 'to_publish' : 'created',
          drafted ? JSON.stringify(result.drafts.map((d) => ({ proposalId: d.proposalId, targetTypeKey: p.targetTypeKey, title: d.title, fields: d.fields }))) : null,
        );
        this.record(
          t.project_id,
          RECORDING_TRANSCRIPT_ENTITY,
          t.id,
          'actions_extracted',
          drafted
            ? `Actions extraites de la transcription v${t.version} : ${plural(result.drafts.length, 'proposition', 'propositions')} à publier dans l’équipe${previous.length ? ' (extraction répétée, confirmée)' : ''}`
            : `Actions extraites de la transcription v${t.version} : ${plural(result.run.proposalIds.length, 'proposition', 'propositions')} à valider${previous.length ? ' (extraction répétée, confirmée)' : ''}`,
          { runId: result.run.id },
        );
      });
    }
    return result;
  }
}

/** Cible d'accès d'un appel `recordings.*` sur les tables du module (D2-2) : enregistrement, transcription, réunion. */
export function resolveRecordingsAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): { projectId: string | null; objectId?: string } | undefined {
  if (call.method.startsWith('recordingShares.')) return resolveRecordingSharesAccessTarget(call.params, session);
  if (!call.method.startsWith('recordings.') || typeof call.params !== 'object' || call.params === null) return undefined;
  const p = call.params as Record<string, unknown>;
  const str = (k: string) => (typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined);
  const recordingId = str('recordingId');
  if (recordingId) {
    const r = session.db.get<{ project_id: string; meeting_id: string }>('SELECT project_id, meeting_id FROM recordings WHERE id = ?', recordingId);
    return r ? { projectId: r.project_id, objectId: r.meeting_id } : undefined;
  }
  const captureId = str('captureId');
  if (captureId) {
    const c = session.db.get<{ project_id: string; meeting_id: string }>('SELECT project_id, meeting_id FROM recording_captures WHERE id = ?', captureId);
    return c ? { projectId: c.project_id, objectId: c.meeting_id } : undefined;
  }
  const transcriptId = str('transcriptId') ?? (call.method === 'recordings.transcript' ? str('id') : undefined);
  if (transcriptId) {
    const t = session.db.get<{ project_id: string; meeting_id: string }>('SELECT project_id, meeting_id FROM recording_transcripts WHERE id = ?', transcriptId);
    return t ? { projectId: t.project_id, objectId: t.meeting_id } : undefined;
  }
  const meetingId = str('meetingId');
  if (meetingId) {
    const r = session.db.get<{ project_id: string }>('SELECT project_id FROM recordings WHERE meeting_id = ? UNION SELECT project_id FROM recording_consents WHERE meeting_id = ? LIMIT 1', meetingId, meetingId);
    if (r) return { projectId: r.project_id, objectId: meetingId };
    try {
      return { projectId: session.items.get(meetingId).projectId, objectId: meetingId };
    } catch {
      return undefined;
    }
  }
  const projectId = str('projectId');
  return projectId ? { projectId } : undefined;
}

/**
 * Cible d'accès des méthodes `recordingShares.*` (docs/CONTRACTS.md §9.4 point 5, MC31-K14C-9) : seuls les paramètres
 * des règles `moduleEntity` du catalogue arrivent ici (`resolveCallTarget`) : `shareId` → projet de la ligne répliquée
 * (présente sur tous les postes) ; `recordingId` → projet de l'enregistrement (`preview`). Les branches `grantId` et
 * `projectId` sont retirées (MC32-M-8) : `decideGrant` est une méthode d'administration de l'espace, `publish` et
 * `requestGrant` suivent la règle `project()` (projet donné, l'appartenance de l'enregistrement est vérifiée par le
 * gestionnaire à l'origine, MC31-K14C-8). Sinon : aucune cible propre, règle du catalogue.
 */
export function resolveRecordingSharesAccessTarget(params: unknown, session: WorkspaceSession): { projectId: string | null } | undefined {
  if (typeof params !== 'object' || params === null) return undefined;
  const p = params as Record<string, unknown>;
  const str = (k: string) => (typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined);
  const shareId = str('shareId');
  if (shareId) {
    const s = session.db.get<{ project_id: string }>('SELECT project_id FROM recording_shares WHERE id = ?', shareId);
    return s ? { projectId: s.project_id } : undefined;
  }
  const recordingId = str('recordingId');
  if (recordingId) {
    const r = session.db.get<{ project_id: string }>('SELECT project_id FROM recordings WHERE id = ?', recordingId);
    return r ? { projectId: r.project_id } : undefined;
  }
  return undefined;
}
import { activeTranscriptionRun, cancelTranscriptionRun, readTranscriptionRun } from '../../util/transcription-run';
import type { PartialTranscriptKept, TranscriptionMeasure, TranscriptionMeasures, TranscriptionProgress } from '../../../core/contracts/api/recordings';
import { LOCAL_STT_PASSAGES_SUFFIX, partialUntilLabel } from '../../../core/contracts/api/recordings';
import { MEASURE_MAX_ROWS, appendMeasure, buildMeasure, measureOutcome, medianRatio, type MeasureInput } from '../../../core/recordings/transcription-measure';
import { cpus, platform, release, totalmem } from 'node:os';
import { NOTICE_FIELD_LABELS, noticePlaceholders } from '../../../core/recordings/notice-default';
