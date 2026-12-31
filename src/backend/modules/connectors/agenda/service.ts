/**
 * Agenda dans les deux sens (D-586, UC-39) : liaisons d'un projet avec un agenda, analyse sans écriture, application.
 *
 * - l'analyse lit l'agenda et le projet, et ne garde rien ; l'application la refait et n'écrit que si son empreinte est celle
 *   que la personne a vue ;
 * - **chaque événement est une unité** : l'agenda d'abord (écriture conditionnelle), puis le projet, puis le dernier état
 *   échangé, gardé aussitôt. Un échec est dit sur sa ligne et n'annule pas les autres ;
 * - une coupure entre l'agenda et le projet ne crée pas de doublon : l'événement porte sa clé (`ownKey`), que l'analyse
 *   suivante retrouve ;
 * - toute écriture dans le projet passe par les services du noyau et l'API des réunions ; rien n'est jamais supprimé ici.
 */
import type { AgendaAnalysis, AgendaConnection, AgendaOutcome, AgendaRun, AgendaProgress, AgendaRunCounts, AgendaRunLine, AgendaServer } from '../../../../core/contracts/api/connectors-agenda';
import { AGENDA_MAX_DAYS } from '../../../../core/contracts/api/connectors-agenda';
import { meetingHoursOfRow, type MeetingHours, type MeetingHoursColumns } from '../../../../core/contracts/api/meetings';
import type { FieldValues, Item, Project } from '../../../../core/contracts/entities';
import { PosError, errorMessages } from '../../../../core/contracts/errors';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { isKnownTimeZone } from '../../../../core/connectors/ics';
import { OWN_SUFFIX } from '../../../../core/connectors/agenda/ics-resource';
import { hasHours, whenKey } from '../../../../core/connectors/agenda/moments';
import {
  PRIVATE_TITLE,
  UNTITLED,
  choicesProblem,
  createdTitle,
  createdWhen,
  decisionOf,
  editedDraft,
  equalFields,
  fieldsToWrite,
  linksToCheck,
  newDraft,
  nextBase,
  planAgenda,
  pulled,
  type AgendaBase,
  type AgendaChoices,
  type AgendaDecision,
  type AgendaField,
  type AgendaGone,
  type AgendaInclude,
  type AgendaLink,
  type AgendaObject,
  type AgendaPlan,
  type AgendaRow,
  type AgendaRowSource,
} from '../../../../core/connectors/agenda/plan';
import { AgendaConflictError, AgendaExistsError, AgendaRefusedError, AgendaUnknownOutcomeError, AgendaUnreadError, type AgendaCalendar, type AgendaEvent, type AgendaPort, type AgendaProvider, type AgendaUnread } from '../../../../core/connectors/agenda/port';
import { meetingPlaceField } from '../../../../core/meetings/place';
import { addDays, toIsoDate } from '../../../../core/domain/dates';
import { newId } from '../../../../core/domain/ids';
import { findState, findType, findWorkflow, roleDate, typesWithTrait } from '../../../../core/domain/method-model';
import { oneLine } from '../../../../core/connectors/channels/text';
import { plural, receivedTitle } from '../../../../core/domain/text';
import { originOf } from '../../../../core/providers/endpoint';
import { SECRET_OTHER_ADDRESS, bindSecret, rawSecret, readBoundSecret } from '../../../../core/providers/secret-binding';
import { scrubSecrets } from '../../../../core/providers/transport';
import { isVaultLockedError, type SecretStore } from '../../../app/secrets';
import type { AppSettingsStore } from '../../../app/settings';
import { connectorChosenHere, forgetConnectorPlace, otherStationRefusal, recordConnectorPlace, type ConnectorContact } from '../places';
import { checksumOf } from '../../../util/hash';
import { parseJson } from '../../../util/json';
import { meetingHoursOf } from '../../../workspace/meeting-hours';
import type { WorkspaceSession } from '../../../workspace/session';
import { requireRev } from '../../core/errors';
import { remoteProblems } from '../remote';
import { CONNECTOR_ENTITY, CONNECTOR_SYNC_ENTITY } from '../service-support';
import { accountNamed } from '../account-uses';
import { LIVE_PROJECT, ofTrashedProject } from '../trashed';
import { outgoingAgendaAt } from './places';
import { AGENDA_PORTS, stationZone } from './ports';

/** Écritures d'une réunion, toujours par l'API du module réunions. */
export interface AgendaMeetings {
  schedule(p: { projectId: string; title: string; date: string; hours?: MeetingHours; fields?: FieldValues }): Promise<string>;
  setHours(meetingId: string, hours: MeetingHours | null): Promise<void>;
}

interface ConnectionRow {
  id: string;
  project_id: string;
  provider: AgendaProvider;
  label: string;
  server: string | null;
  account_id: string | null;
  owner_id: string;
  calendar_id: string;
  calendar_label: string;
  include: string;
  propose_new: number;
  back_days: number;
  ahead_days: number;
  rev: number;
  created_at: string;
  created_by: string;
  archived_at: string | null;
}

interface LinkRow {
  own_key: string;
  item_id: string | null;
  event_id: string | null;
  event_uid: string | null;
  origin: 'project' | 'agenda';
  state: 'followed' | 'unfollowed';
  base: string | null;
}

interface RunRow {
  id: string;
  at: string;
  by_name: string;
  counts: string;
  lines: string;
}

type Source = { provider: AgendaProvider; accountId?: string | undefined; server?: AgendaServer | undefined; secret?: string | undefined };
type Settings = { include: AgendaInclude; proposeNew: boolean; backDays: number; aheadDays: number };

interface Prepared {
  row: ConnectionRow;
  port: AgendaPort;
  project: Project;
  def: MethodDefinition;
  /** Éléments lus pour l'analyse : leur révision garde l'écriture. */
  items: Map<string, Item>;
  plan: AgendaPlan;
  zone: string;
  analysis: AgendaAnalysis;
  /** Refus d'écrire dans le projet, tel que le noyau le dit ; `null` : le projet s'écrit. */
  refusal: unknown;
}

/** Résultat d'une unité ; `message` : ce que la personne doit savoir. */
interface UnitResult {
  outcome: AgendaOutcome;
  message: string | null;
}

/** Issues sans réponse de suite avant d'arrêter : au-delà, l'agenda est injoignable, insister ne ferait qu'attendre. */
const MAX_SILENT = 3;
const NO_COUNTS: AgendaRunCounts = { done: 0, changed: 0, unknown: 0, failed: 0 };
const UNKNOWN = 'L’agenda n’a pas répondu : ce changement a pu aboutir ou non. Cliquez sur « Comparer » : la comparaison le dira, sans créer de doublon.';
const CLOSED = 'L’Espace de travail a été fermé pendant ce geste. Rouvrez-le, puis recommencez.';

/** Raison du refus d'écrire dans un projet prêté (`projectfile/lent-guard.ts`, module que celui-ci n'importe pas). */
const LENT_CONFIRMATION_REQUIRED = 'lent_confirmation_required';

const secretKey = (id: string) => `connectors/agenda-${id}`;
const accountOf = (s: AgendaServer) => `${s.auth}:${s.username ?? ''}`;

const WHAT: Readonly<Record<Exclude<AgendaDecision, 'skip'>, string>> = {
  apply: 'Mise à jour',
  send: 'Envoi dans l’agenda',
  create: 'Réunion créée depuis l’agenda',
  link: 'Mise en relation',
  recreate: 'Nouvel envoi dans l’agenda',
  remove: 'Retrait de l’agenda',
  unfollow: 'Arrêt du suivi',
  follow: 'Reprise du suivi',
};

/** Liens dont l'objet n'est plus lu dans le projet : effacé définitivement, étape retirée de la méthode, type qui n'est plus suivi. */
function orphans(project: Project, links: readonly AgendaLink[], known: { objects: readonly AgendaObject[]; gone: readonly AgendaGone[] }): AgendaGone[] {
  const keys = new Set([...known.objects, ...known.gone].map((x) => x.key));
  return links
    .filter((l) => !keys.has(l.key))
    .map((l): AgendaGone => {
      const base = { key: l.key, itemId: l.itemId, ref: null, title: l.base?.title ?? '' };
      if (l.key.startsWith(`${project.id}-`)) return { ...base, kind: 'milestone', reason: 'Cette étape n’existe plus dans la méthode du projet.' };
      // Le lien d'un élément effacé ne garde aucun contenu (`connectors/purge.ts`).
      return { ...base, kind: 'action', erased: true, reason: l.itemId ? 'Cet élément n’est plus suivi dans le projet.' : 'Cet élément a été effacé définitivement du projet.' };
    });
}

export class AgendaService {
  /** Applications en cours : une à la fois par liaison. */
  private readonly running = new Map<string, AgendaProgress>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly meetings: AgendaMeetings,
    private readonly settings: AppSettingsStore,
  ) {}

  /**
   * Un agenda relié par l'adresse d'un serveur (CalDAV) n'est contacté que s'il a été choisi sur CE poste (SEC-N11 étendu aux
   * connecteurs, D-1200 ; étendu aux agendas, D-1475), comme les connexions de `connector_connections`. L'origine retenue est
   * l'adresse du serveur, rangée hors base dans les réglages du poste (`connectorPlaces`). Un agenda relié par un compte Google
   * ou Microsoft 365 passe déjà par un secret du coffre de ce poste avant tout contact et n'a pas besoin de cette garde.
   */
  private serverContact(r: Pick<ConnectionRow, 'provider' | 'server'>): ConnectorContact | null {
    if (r.provider !== 'caldav') return null;
    return { transport: 'webdav', file_path: '', remote: JSON.stringify({ url: this.serverOf(r)?.url ?? '' }) };
  }

  /** Refuse, sans rien contacter, un agenda CalDAV d'une base reçue qui n'a pas été choisi sur ce poste. */
  private assertChosenHere(r: ConnectionRow): void {
    const contact = this.serverContact(r);
    if (contact && !connectorChosenHere(this.settings, this.s.info.id, r.id, contact)) throw otherStationRefusal();
  }

  /** Note qu'un agenda CalDAV vient d'être choisi sur ce poste (création, modification, saisie du mot de passe). */
  private recordChosenHere(r: Pick<ConnectionRow, 'id' | 'provider' | 'server'>): void {
    const contact = this.serverContact(r);
    if (contact) recordConnectorPlace(this.settings, this.s.info.id, r.id, contact, this.s.now());
  }

  /* ---------------------------------------------------------------------------------------- Liaisons */

  private row(id: string): ConnectionRow {
    const r = this.s.db.get<ConnectionRow>('SELECT * FROM connector_agenda_connections WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', 'Agenda relié introuvable.');
    return r;
  }

  private active(id: string): ConnectionRow {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cet agenda n’est plus relié au projet.');
    return r;
  }

  /** Un agenda ne sert qu'à la personne qui l'a relié, comme un compte Google ou Microsoft 365 : c'est son mot de passe. */
  private mine(id: string): ConnectionRow {
    const r = this.active(id);
    if (r.owner_id !== this.s.actor.id) throw new PosError('FORBIDDEN', `Cet agenda a été relié sous un autre profil (${r.created_by}). Détachez-le, puis reliez-le sous votre profil. Rien n’a été lu ni écrit.`);
    return r;
  }

  private serverOf(r: Pick<ConnectionRow, 'server'>): AgendaServer | null {
    return parseJson<AgendaServer | null>(r.server ?? 'null', null);
  }

  private secretOf(r: ConnectionRow): string | null {
    const server = this.serverOf(r);
    if (!server || server.auth === 'none') return null;
    const b = readBoundSecret(this.secrets.get(secretKey(r.id)), originOf(server.url), accountOf(server));
    if (b.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    if (b.state === 'absent') throw new PosError('VALIDATION', 'Le mot de passe de cet agenda n’est pas dans le coffre de ce poste : saisissez-le. Rien n’a été lu ni écrit.');
    return b.secret;
  }

  private secretState(r: ConnectionRow): AgendaConnection['secret'] {
    const server = this.serverOf(r);
    if (!server || server.auth === 'none') return 'none';
    try {
      return readBoundSecret(this.secrets.get(secretKey(r.id)), originOf(server.url), accountOf(server)).state === 'ok' ? 'ok' : 'missing';
    } catch (e) {
      return isVaultLockedError(e) ? 'locked' : 'missing';
    }
  }

  /** Message sans secret, même si le serveur en renvoyait un. */
  private scrub(id: string | null, text: string, extra: string | null = null): string {
    let stored: string | null = null;
    try {
      stored = id ? rawSecret(this.secrets.get(secretKey(id))) : null;
    } catch {
      stored = null;
    }
    return scrubSecrets(text, [stored, extra].filter((x): x is string => !!x));
  }

  private toConnection(r: ConnectionRow): AgendaConnection {
    const last = this.s.db.get<RunRow>('SELECT * FROM connector_agenda_runs WHERE connection_id = ? ORDER BY at DESC, rowid DESC LIMIT 1', r.id);
    const linked = this.s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM connector_agenda_links WHERE connection_id = ? AND state = 'followed' AND event_id IS NOT NULL", r.id);
    return {
      id: r.id,
      projectId: r.project_id,
      projectName: this.s.projects.get(r.project_id).name,
      label: r.label,
      provider: r.provider,
      accountId: r.account_id,
      account: r.provider === 'caldav' || !r.account_id ? null : accountNamed(this.s.db, r.provider, r.account_id),
      server: this.serverOf(r),
      calendarLabel: r.calendar_label,
      include: parseJson<AgendaInclude>(r.include, { actions: false, meetings: false, milestones: false }),
      proposeNew: Number(r.propose_new) === 1,
      backDays: Number(r.back_days),
      aheadDays: Number(r.ahead_days),
      secret: this.secretState(r),
      linked: Number(linked?.n ?? 0),
      lastRun: last ? { at: last.at, by: last.by_name, counts: { ...NO_COUNTS, ...parseJson<Partial<AgendaRunCounts>>(last.counts, {}) } } : null,
      rev: Number(r.rev),
      createdAt: r.created_at,
      createdBy: r.created_by,
    };
  }

  private record(r: ConnectionRow, action: string, summary: string): void {
    this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action, data: { ref: 'Agenda', title: r.label, summary } });
  }

  list(p: { projectId?: string | undefined } = {}): AgendaConnection[] {
    return this.s.db
      .all<ConnectionRow>(`SELECT * FROM connector_agenda_connections WHERE archived_at IS NULL AND ${LIVE_PROJECT} AND (? IS NULL OR project_id = ?) ORDER BY created_at, id`, p.projectId ?? null, p.projectId ?? null)
      .map((r) => this.toConnection(r));
  }

  /** Port d'un compte ou d'un serveur saisi, contrôlé avant tout réseau. */
  private portOf(p: Source): AgendaPort {
    const factory = AGENDA_PORTS[p.provider];
    if (!factory) throw new PosError('UNSUPPORTED', 'Ce service d’agenda n’est pas encore pris en charge.');
    if (p.provider === 'caldav') {
      if (!p.server) throw new PosError('VALIDATION', 'Saisissez l’adresse du serveur d’agenda.');
      const problems = remoteProblems({ kind: 'webdav', ...p.server });
      if (problems.length) throw new PosError('VALIDATION', 'L’adresse de l’agenda est incomplète ou invalide.', problems.map((message) => ({ message })));
      if (p.server.auth !== 'none' && !p.secret) throw new PosError('VALIDATION', 'Saisissez le mot de passe d’application ou le jeton de cet agenda. Rien n’a été lu.');
      return factory(this.s, this.secrets, { accountId: null, server: p.server, secret: p.server.auth === 'none' ? null : p.secret! });
    }
    if (!p.accountId) throw new PosError('VALIDATION', 'Choisissez le compte à utiliser.');
    return factory(this.s, this.secrets, { accountId: p.accountId, server: null, secret: null });
  }

  async calendars(p: Source): Promise<AgendaCalendar[]> {
    try {
      return await this.portOf(p).calendars();
    } catch (e) {
      throw this.readable(null, e, p.secret ?? null);
    }
  }

  private readable(id: string | null, e: unknown, secret: string | null = null): unknown {
    if (isVaultLockedError(e) || !PosError.is(e)) return e;
    const said = new PosError(e.code, this.scrub(id, e.message, secret), e.details);
    return e instanceof AgendaRefusedError ? AgendaRefusedError.of(said) : said;
  }

  private assertSettings(p: Settings): void {
    if (!p.include.actions && !p.include.meetings && !p.include.milestones && !p.proposeNew) throw new PosError('VALIDATION', 'Choisissez au moins ce qui est échangé avec l’agenda.');
    if (p.backDays + p.aheadDays > AGENDA_MAX_DAYS) throw new PosError('VALIDATION', `La période lue dépasse ${AGENDA_MAX_DAYS} jours : réduisez-la.`);
  }

  async create(p: Source & Settings & { projectId: string; label: string; calendarId: string }): Promise<AgendaConnection> {
    this.assertSettings(p);
    this.s.projects.assertWritable(this.s.projects.get(p.projectId));
    const calendar = (await this.calendars(p)).find((c) => c.id === p.calendarId);
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', CLOSED);
    if (!calendar) throw new PosError('NOT_FOUND', 'Cet agenda n’est plus proposé par le service : relancez la recherche des agendas.');
    const server = p.provider === 'caldav' ? p.server! : null;
    const needsSecret = !!server && server.auth !== 'none';
    if (needsSecret && !this.secrets.available()) throw new PosError('UNSUPPORTED', 'Le coffre à mots de passe de ce poste n’est pas utilisable : l’agenda n’est pas relié, car un mot de passe n’est jamais conservé en clair.', { vaultMissing: true });
    const id = newId();
    this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(p.projectId));
      const same = this.s.db
        .all<ConnectionRow>('SELECT * FROM connector_agenda_connections WHERE project_id = ? AND provider = ? AND calendar_id = ? AND archived_at IS NULL', p.projectId, p.provider, calendar.id)
        .find((r) => (server ? originOf(this.serverOf(r)?.url ?? '') === originOf(server.url) : r.account_id === p.accountId));
      if (same) throw new PosError('CONFLICT', `Cet agenda est déjà relié à ce projet (« ${same.label} »).`);
      const outgoing = server ? outgoingAgendaAt(this.s.db, server.url, calendar.id) : null;
      if (outgoing) throw new PosError('CONFLICT', `La connexion « ${outgoing.label} »${ofTrashedProject(this.s, outgoing.project_id)} envoie déjà un agenda à cet endroit, et y retire ce qu’elle ne connaît pas. Retirez-la d’abord, ou choisissez un autre agenda.`);
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO connector_agenda_connections (id, project_id, provider, label, server, account_id, owner_id, calendar_id, calendar_label, include, propose_new, back_days, ahead_days, rev, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
        id,
        p.projectId,
        p.provider,
        p.label.trim(),
        server ? JSON.stringify(server) : null,
        server ? null : p.accountId!,
        this.s.actor.id,
        calendar.id,
        calendar.label,
        JSON.stringify(p.include),
        p.proposeNew ? 1 : 0,
        p.backDays,
        p.aheadDays,
        now,
        who,
        now,
        who,
      );
      this.record(this.row(id), 'created', `Agenda « ${p.label.trim()} » relié au projet dans les deux sens : rien n’a encore été échangé`);
      // Dans la transaction : un coffre qui refuse annule la liaison.
      if (needsSecret) this.secrets.set(secretKey(id), bindSecret(p.secret!, originOf(server.url) ?? '', accountOf(server)));
    });
    this.recordChosenHere(this.row(id));
    return this.toConnection(this.row(id));
  }

  /**
   * Autre compte du même service pour un agenda déjà relié : les liens portent les numéros de ses événements, ils ne valent que pour ce
   * même agenda. Le service dit s'il est visible de ce compte ; sinon refus, sans rien changer.
   */
  private async assertSeenBy(r: ConnectionRow, accountId: string, rev: number): Promise<void> {
    this.mine(r.id);
    requireRev(Number(r.rev), rev);
    this.s.projects.assertWritable(this.s.projects.get(r.project_id));
    if (r.provider === 'caldav') throw new PosError('VALIDATION', 'Cet agenda est relié par l’adresse d’un serveur, pas par un compte. Rien n’a été changé.');
    const seen = (await this.calendars({ provider: r.provider, accountId })).some((c) => c.id === r.calendar_id);
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', CLOSED);
    if (!seen) throw new PosError('VALIDATION', `Ce compte ne voit pas l’agenda « ${r.calendar_label} ». Choisissez un compte avec qui il est partagé, ou reliez un autre agenda. Rien n’a été changé.`);
  }

  async update(p: Settings & { id: string; rev: number; label: string; accountId?: string | undefined }): Promise<AgendaConnection> {
    this.assertSettings(p);
    const before = this.active(p.id);
    const accountId = p.accountId && p.accountId !== before.account_id ? p.accountId : null;
    if (accountId) await this.assertSeenBy(before, accountId, p.rev);
    this.s.tx(() => {
      const r = this.active(p.id);
      requireRev(Number(r.rev), p.rev);
      this.s.projects.assertWritable(this.s.projects.get(r.project_id));
      if (accountId) {
        if (this.running.has(r.id)) throw new PosError('CONFLICT', 'Cet agenda est en cours de mise à jour : attendez la fin. Rien n’a été changé.');
        const same = this.s.db.get<{ label: string }>('SELECT label FROM connector_agenda_connections WHERE id <> ? AND project_id = ? AND provider = ? AND calendar_id = ? AND account_id = ? AND archived_at IS NULL', r.id, r.project_id, r.provider, r.calendar_id, accountId);
        if (same) throw new PosError('CONFLICT', `Cet agenda est déjà relié à ce projet par ce compte (« ${same.label} »). Rien n’a été changé.`);
        this.s.db.run('UPDATE connector_agenda_connections SET account_id = ? WHERE id = ?', accountId, r.id);
      }
      this.s.db.run(
        'UPDATE connector_agenda_connections SET label = ?, include = ?, propose_new = ?, back_days = ?, ahead_days = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
        p.label.trim(),
        JSON.stringify(p.include),
        p.proposeNew ? 1 : 0,
        p.backDays,
        p.aheadDays,
        this.s.now(),
        this.s.actor.name,
        r.id,
      );
      const account = accountId && r.provider !== 'caldav' ? accountNamed(this.s.db, r.provider, accountId) : null;
      this.record(this.row(r.id), 'updated', `Réglages de l’agenda « ${p.label.trim()} » modifiés${account ? ` : relié maintenant par le compte « ${account.label} », liens gardés` : ''}`);
    });
    // Hors de la transaction (comme à la création) : un agenda adopté sur ce poste (réglages enregistrés ici) y est désormais utilisable.
    this.recordChosenHere(this.row(p.id));
    return this.toConnection(this.row(p.id));
  }

  setSecret(p: { id: string; secret: string }): AgendaConnection {
    const r = this.mine(p.id);
    const server = this.serverOf(r);
    if (!server || server.auth === 'none') throw new PosError('VALIDATION', 'Cet agenda ne demande pas de mot de passe ici.');
    this.secrets.set(secretKey(r.id), bindSecret(p.secret, originOf(server.url) ?? '', accountOf(server)));
    this.s.tx(() => this.record(r, 'secret_set', `Mot de passe de l’agenda « ${r.label} » enregistré dans le coffre du poste (jamais dans l’Espace de travail)`));
    this.recordChosenHere(r);
    return this.toConnection(r);
  }

  archive(p: { id: string; rev: number }): { id: string } {
    if (this.running.has(p.id)) throw new PosError('CONFLICT', 'Cet agenda est en cours de mise à jour : attendez la fin.');
    this.s.tx(() => {
      const r = this.active(p.id);
      requireRev(Number(r.rev), p.rev);
      this.s.db.run('UPDATE connector_agenda_connections SET archived_at = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'archived', `Agenda « ${r.label} » détaché du projet : éléments, événements et traces gardés, plus rien n’est échangé`);
    });
    try {
      this.secrets.delete(secretKey(p.id));
    } catch {
      /* coffre verrouillé ou illisible : l'agenda reste détaché, le mot de passe ne sert plus */
    }
    // Un agenda détaché ne garde aucune trace « choisi sur ce poste » (D-1200).
    forgetConnectorPlace(this.settings, this.s.info.id, p.id);
    return { id: p.id };
  }

  /* ----------------------------------------------------------------------------------------- Analyse */

  /** Objets datés du projet, et objets reliés qui n'ont plus leur place dans l'agenda. */
  private dated(project: Project, def: MethodDefinition): { objects: AgendaObject[]; gone: AgendaGone[]; items: Map<string, Item> } {
    const objects: AgendaObject[] = [];
    const gone: AgendaGone[] = [];
    const items = new Map<string, Item>();
    const hours = meetingHoursOf(this.s.db, project.id);
    for (const item of this.s.items.list({ projectId: project.id, includeDeleted: true })) {
      const type = findType(def, item.typeKey);
      const kind = type?.traits.includes('action') ? 'action' : type?.traits.includes('meeting') ? 'meeting' : null;
      if (!type || !kind) continue;
      items.set(item.id, item);
      const base = { key: `${item.id}${OWN_SUFFIX}`, kind, itemId: item.id, ref: item.ref, title: item.title } as const;
      const category = findState(findWorkflow(def, type.key), item.state)?.category;
      const date = kind === 'action' ? roleDate(type, item.fields, 'due') : roleDate(type, item.fields, 'date', 'start');
      const reason = item.deletedAt ? 'Cet élément a été supprimé du projet.' : category === 'cancelled' ? 'Cet élément est annulé dans le projet.' : !date ? 'Cet élément n’a plus de date dans le projet.' : null;
      if (reason || !date) {
        gone.push({ ...base, reason: reason ?? '' });
        continue;
      }
      const h = kind === 'meeting' ? hours.get(item.id) : null;
      const field = kind === 'meeting' ? meetingPlaceField(type) : null;
      const place = field ? item.fields[field] : null;
      objects.push({
        ...base,
        phaseKey: null,
        when: h && isKnownTimeZone(h.timeZone) ? { date, start: h.start, end: h.end, timeZone: h.timeZone } : { date },
        place: field ? (typeof place === 'string' ? place : '') : null,
        done: category === 'done',
      });
    }
    for (const phase of def.phases.length ? this.s.phases.overview(project.id).phases : []) {
      const exit = def.phases.find((x) => x.key === phase.key)?.exit?.label;
      const base = { key: `${project.id}-${phase.key}${OWN_SUFFIX}`, kind: 'milestone', itemId: null, ref: null, title: exit ? `Jalon : ${exit} (fin de l’étape « ${phase.label} »)` : `Jalon : fin de l’étape « ${phase.label} »` } as const;
      if (phase.plannedEnd) objects.push({ ...base, phaseKey: phase.key, when: { date: phase.plannedEnd }, place: null, done: phase.status === 'passed' });
      else gone.push({ ...base, reason: 'Ce jalon n’a plus de date prévue.' });
    }
    return { objects, gone, items };
  }

  /** Événements créés par une invitation envoyée depuis une réunion (Outlook) : reconnus, jamais proposés en double. */
  private invited(r: ConnectionRow): Map<string, string> {
    const out = new Map<string, string>();
    if (r.provider !== 'microsoft') return out;
    for (const x of this.s.db.all<{ meeting_id: string; event_id: string | null; event_ical_uid: string | null }>(
      "SELECT meeting_id, event_id, event_ical_uid FROM connector_m365_sends WHERE project_id = ? AND kind = 'invitation' AND outcome = 'sent' AND meeting_id IS NOT NULL ORDER BY at",
      r.project_id,
    )) {
      if (x.event_id) out.set(x.event_id, `${x.meeting_id}${OWN_SUFFIX}`);
      if (x.event_ical_uid) out.set(x.event_ical_uid, `${x.meeting_id}${OWN_SUFFIX}`);
    }
    return out;
  }

  private async prepare(id: string): Promise<Prepared> {
    const row = this.mine(id);
    this.assertChosenHere(row);
    try {
      const include = parseJson<AgendaInclude>(row.include, { actions: false, meetings: false, milestones: false });
      const port = this.portOf({ provider: row.provider, accountId: row.account_id ?? undefined, server: this.serverOf(row) ?? undefined, secret: this.secretOf(row) ?? undefined });
      const zone = stationZone();
      const today = toIsoDate(new Date(this.s.clockNow()));
      const [from, to] = [addDays(today, -Number(row.back_days)), addDays(today, Number(row.ahead_days) + 1)];
      const calendar = (await port.calendars()).find((c) => c.id === row.calendar_id);
      if (!calendar) throw new AgendaRefusedError('NOT_FOUND', `L’agenda « ${row.calendar_label} » n’existe plus, ou ne vous est plus ouvert. Rien n’a été modifié.`);
      const unread: AgendaUnread[] = [];
      const events = await port.list({ calendarId: row.calendar_id, from, to, unread: (e) => unread.push(e) });
      const read = () => {
        if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', CLOSED);
        const project = this.s.projects.get(row.project_id);
        const def = this.s.projects.methodOf(project);
        const links = this.s.db.all<LinkRow>('SELECT * FROM connector_agenda_links WHERE connection_id = ?', row.id).map(
          (l): AgendaLink => ({ key: l.own_key, itemId: l.item_id, eventId: l.event_id, foreign: l.origin === 'agenda', state: l.state, base: parseJson<AgendaBase | null>(l.base ?? 'null', null) }),
        );
        const dated = this.dated(project, def);
        return { project, def, links, ...dated, gone: [...dated.gone, ...orphans(project, links, dated)] };
      };
      const fetched = new Map<string, AgendaEvent | null>();
      for (const eventId of linksToCheck({ ...read(), events, from, to, include, unread })) {
        try {
          fetched.set(eventId, await port.get({ calendarId: row.calendar_id, id: eventId }));
        } catch (e) {
          if (!(e instanceof AgendaUnreadError)) throw e;
          unread.push(e.event);
        }
      }
      // Le projet est relu après le dernier échange : ce qui est montré est son état du moment.
      const now = read();
      const plan = planAgenda({
        projectName: now.project.name,
        objects: now.objects,
        gone: now.gone,
        links: now.links,
        events,
        fetched,
        unread,
        known: this.invited(row),
        include,
        proposeNew: Number(row.propose_new) === 1,
        from,
        to,
        stationZone: zone,
        writable: calendar.writable,
      });
      let refusal: unknown = null;
      try {
        this.s.projects.assertWritable(now.project);
      } catch (e) {
        refusal = e;
      }
      // Projet prêté : l'accord se demande au moment d'appliquer (la fenêtre rejoue le geste), pas à l'analyse.
      const askable = PosError.is(refusal) && (refusal.details as { reason?: unknown } | undefined)?.reason === LENT_CONFIRMATION_REQUIRED;
      const problem = refusal && !askable ? errorMessages(refusal).join(' ') : null;
      const analysis: AgendaAnalysis = {
        connection: this.toConnection(row),
        from,
        to,
        timeZone: zone,
        writable: calendar.writable,
        rows: plan.rows,
        unchanged: plan.unchanged,
        otherProjects: plan.otherProjects,
        unread: unread.map((u) => ({ title: u.private ? PRIVATE_TITLE : oneLine(receivedTitle(u.title)) || UNTITLED, date: u.date, reason: u.reason })),
        problem,
        fingerprint: checksumOf({ id: row.id, rev: Number(row.rev), from, to, zone, writable: calendar.writable, rows: plan.rows }),
      };
      return { row, port, project: now.project, def: now.def, items: now.items, plan, zone, analysis, refusal };
    } catch (e) {
      throw this.readable(row.id, e);
    }
  }

  async analyse(id: string): Promise<AgendaAnalysis> {
    return (await this.prepare(id)).analysis;
  }

  /* ------------------------------------------------------------------------------------- Application */

  async apply(p: { id: string; fingerprint: string; choices: AgendaChoices }): Promise<AgendaRun> {
    if (this.running.has(p.id)) throw new PosError('CONFLICT', 'Cet agenda est déjà en cours de mise à jour : attendez la fin.');
    const going: AgendaProgress = { done: 0, total: 0, stopping: false };
    this.running.set(p.id, going);
    try {
      const a = await this.prepare(p.id);
      // Avant le refus d'un projet prêté : « Modifier quand même » rejouerait l'envoi que la personne vient d'arrêter.
      if (going.stopping) throw new PosError('CONFLICT', 'Mise à jour arrêtée avant le premier changement : rien n’a été modifié.');
      if (a.refusal) throw a.refusal;
      if (a.analysis.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'Le projet ou l’agenda a changé depuis la comparaison : cliquez sur « Comparer ». Rien n’a été modifié.');
      const wrong = choicesProblem(a.plan.rows, p.choices);
      if (wrong) throw new PosError('VALIDATION', `${wrong} Cliquez sur « Comparer ». Rien n’a été modifié.`);
      const todo = a.plan.rows.filter((r) => {
        const f = fieldsToWrite(r, p.choices);
        const d = decisionOf(r, p.choices);
        return d === 'apply' ? f.toProject.length + f.toAgenda.length > 0 : d !== 'skip';
      });
      if (!todo.length) throw new PosError('VALIDATION', 'Rien n’est choisi : aucun changement à faire.');
      const lines: AgendaRunLine[] = [];
      going.total = todo.length;
      let silent = 0;
      for (const row of todo) {
        // Arrêt demandé : jamais au milieu d'un événement, dont l'issue ne serait pas connue.
        if (going.stopping) break;
        const decision = decisionOf(row, p.choices) as Exclude<AgendaDecision, 'skip'>;
        const result = silent >= MAX_SILENT ? { outcome: 'failed' as const, message: 'Non tenté : l’agenda ne répond plus.' } : await this.unit(a, row, decision, p.choices);
        silent = result.outcome === 'unknown' ? silent + 1 : silent >= MAX_SILENT ? silent : 0;
        lines.push({ itemId: row.itemId, ref: row.ref, title: row.title, what: WHAT[decision], date: row.when, ...result });
        going.done += 1;
        // Espace fermé pendant l'échange : rien ne s'écrit plus ; l'analyse suivante retrouve ce qui a abouti.
        if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', CLOSED);
      }
      return this.trace(a.row, lines, todo.length - lines.length);
    } finally {
      this.running.delete(p.id);
    }
  }

  progress(id: string): AgendaProgress | null {
    this.row(id);
    const p = this.running.get(id);
    return p ? { ...p } : null;
  }

  stop(id: string): { stopping: boolean } {
    this.row(id);
    const p = this.running.get(id);
    if (p) p.stopping = true;
    return { stopping: !!p };
  }

  private async unit(a: Prepared, row: AgendaRow, decision: Exclude<AgendaDecision, 'skip'>, choices: AgendaChoices): Promise<UnitResult> {
    try {
      await this.act(a, row, a.plan.sources.get(row.id)!, decision, choices);
      return { outcome: 'done', message: null };
    } catch (e) {
      if (e instanceof AgendaUnknownOutcomeError) return { outcome: 'unknown', message: UNKNOWN };
      if (e instanceof AgendaConflictError) return { outcome: 'changed', message: this.scrub(a.row.id, e.message) };
      return { outcome: 'failed', message: this.scrub(a.row.id, errorMessages(e).join(' ')).slice(0, 500) };
    }
  }

  private async act(a: Prepared, row: AgendaRow, src: AgendaRowSource, decision: Exclude<AgendaDecision, 'skip'>, choices: AgendaChoices): Promise<void> {
    const { object: o, event: e, link } = src;
    const calendarId = a.row.calendar_id;
    const key = link?.key ?? o?.key;
    switch (decision) {
      case 'send':
      case 'recreate': {
        const w = await a.port.create({ calendarId, draft: newDraft(o!, a.project.name) }).catch((err: unknown) => {
          // Sans dernier état : la comparaison suivante montre les deux valeurs, et la personne choisit.
          if (err instanceof AgendaExistsError) this.keep(a.row.id, { key: o!.key, itemId: o!.itemId, eventId: err.event.id, uid: err.event.uid, foreign: false, state: 'followed', base: null });
          throw err;
        });
        this.keep(a.row.id, { key: o!.key, itemId: o!.itemId, eventId: w.id, uid: w.uid, foreign: false, state: 'followed', base: nextBase(null, o!, [], []) });
        return;
      }
      case 'link':
        this.keep(a.row.id, { key: o!.key, itemId: o!.itemId, eventId: e!.id, uid: e!.uid, foreign: link?.foreign ?? e!.ownKey === null, state: 'followed', base: nextBase(link?.base ?? null, o!, equalFields(o!, e!, a.zone), []) });
        return;
      case 'apply':
        await this.exchange(a, row, src, choices);
        return;
      case 'create':
        await this.createMeeting(a, e!);
        return;
      case 'remove':
        await a.port.remove({ calendarId, id: e!.id, etag: e!.etag! });
        this.forget(a.row.id, key!);
        return;
      case 'unfollow':
        this.keep(a.row.id, { key: key!, itemId: row.itemId, eventId: e?.id ?? null, uid: e?.uid ?? null, foreign: link?.foreign ?? false, state: 'unfollowed', base: link?.base ?? null });
        return;
      case 'follow':
        if (e) this.keep(a.row.id, { key: key!, itemId: row.itemId, eventId: e.id, uid: e.uid, foreign: link?.foreign ?? false, state: 'followed', base: link?.base ?? null });
        else this.forget(a.row.id, key!);
    }
  }

  /** Champs échangés d'un objet relié : l'agenda d'abord, puis le projet ; le dernier état suit chaque étape. */
  private async exchange(a: Prepared, row: AgendaRow, src: AgendaRowSource, choices: AgendaChoices): Promise<void> {
    const [o, e, link] = [src.object!, src.event!, src.link];
    const f = fieldsToWrite(row, choices);
    const differing: AgendaField[] = row.changes.map((c) => c.field);
    const equal = equalFields(o, e, a.zone);
    const kept = { key: o.key, itemId: o.itemId, eventId: e.id, uid: e.uid, foreign: link?.foreign ?? e.ownKey === null, state: 'followed' as const };
    let settled = equal;
    if (f.toAgenda.length) {
      const w = await a.port.update({ calendarId: a.row.calendar_id, id: e.id, etag: e.etag!, draft: editedDraft(o, e, f.toAgenda, a.zone) });
      settled = [...settled, ...f.toAgenda];
      this.keep(a.row.id, { ...kept, eventId: w.id, uid: w.uid, base: nextBase(link?.base ?? null, o, settled, differing) });
    }
    if (f.toProject.length) {
      const next = pulled(o, e, f.toProject, a.zone);
      const base = nextBase(link?.base ?? null, next, [...settled, ...f.toProject], differing);
      try {
        await this.writeObject(a, o, next, f.toProject, () => this.keep(a.row.id, { ...kept, base }));
      } catch (err) {
        if (!f.toAgenda.length) throw err;
        throw new PosError('CONFLICT', `L’agenda a été mis à jour, mais pas le projet : ${errorMessages(err).join(' ')}`);
      }
    }
  }

  /** Écrit les champs repris de l'agenda dans l'objet, par les services du noyau ; `done` part dans la même transaction. */
  private async writeObject(a: Prepared, o: AgendaObject, next: AgendaObject, fields: readonly AgendaField[], done: () => void): Promise<void> {
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', CLOSED);
    if (o.kind === 'milestone') {
      this.s.tx(() => {
        this.s.phases.plan({ projectId: a.project.id, phaseKey: o.phaseKey!, plannedEnd: next.when.date, previousPlannedEnd: o.when.date });
        done();
      });
      return;
    }
    const seen = a.items.get(o.itemId!)!;
    const type = findType(a.def, seen.typeKey)!;
    const patch: FieldValues = {};
    if (fields.includes('when') && next.when.date !== o.when.date) {
      const role = o.kind === 'action' ? 'due' : roleDate(type, seen.fields, 'date') ? 'date' : 'start';
      patch[type.roles![role]!] = next.when.date;
    }
    if (fields.includes('place')) patch[meetingPlaceField(type)!] = next.place;
    const title = fields.includes('title') ? next.title : undefined;
    const hours = (w: AgendaObject['when']): MeetingHours | null => (hasHours(w) ? { start: w.start, end: w.end, timeZone: w.timeZone } : null);
    // Contrôle avant la première écriture : l'élément est celui que l'analyse a montré.
    requireRev(this.s.items.get(seen.id).rev, seen.rev);
    const moved = o.kind === 'meeting' && fields.includes('when') && JSON.stringify(hours(o.when)) !== JSON.stringify(hours(next.when));
    if (moved) {
      const row = this.s.db.get<MeetingHoursColumns>('SELECT start_time, end_time, time_zone FROM meeting_details WHERE meeting_id = ?', seen.id);
      const current = meetingHoursOfRow(row);
      if (whenKey(current && isKnownTimeZone(current.timeZone) ? { date: o.when.date, ...current } : { date: o.when.date }) !== whenKey(o.when)) throw new PosError('CONFLICT', 'Les heures de cette réunion ont changé entre-temps. Cliquez de nouveau sur « Comparer ».');
      await this.meetings.setHours(seen.id, hours(next.when));
    }
    try {
      this.s.tx(() => {
        if (title !== undefined || Object.keys(patch).length) this.s.items.update({ id: seen.id, rev: seen.rev, ...(title !== undefined ? { title } : {}), ...(Object.keys(patch).length ? { fields: patch } : {}) });
        done();
      });
    } catch (e) {
      // Date refusée après les heures : les heures d'avant sont remises, la réunion ne reste pas à moitié déplacée.
      if (moved && !this.s.isClosed) await this.meetings.setHours(seen.id, hours(o.when));
      throw e;
    }
  }

  private async createMeeting(a: Prepared, e: AgendaEvent): Promise<void> {
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', CLOSED);
    const when = createdWhen(e, a.zone);
    const field = meetingPlaceField(typesWithTrait(a.def, 'meeting')[0]);
    const place = field ? (e.private ? '' : e.location.replace(/\s+/gu, ' ').trim().slice(0, 500)) : null;
    const title = createdTitle(e);
    const itemId = await this.meetings.schedule({
      projectId: a.project.id,
      title,
      date: when.date,
      ...(hasHours(when) ? { hours: { start: when.start, end: when.end, timeZone: when.timeZone } } : {}),
      ...(field && place ? { fields: { [field]: place } } : {}),
    });
    this.keep(a.row.id, { key: `${itemId}${OWN_SUFFIX}`, itemId, eventId: e.id, uid: e.uid, foreign: true, state: 'followed', base: { title, when, place } });
  }

  private keep(connectionId: string, l: Omit<AgendaLink, 'eventId'> & { eventId: string | null; uid: string | null }): void {
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', CLOSED);
    this.s.tx(() =>
      this.s.db.run(
        `INSERT INTO connector_agenda_links (connection_id, own_key, item_id, event_id, event_uid, origin, state, base, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (connection_id, own_key) DO UPDATE SET item_id = excluded.item_id, event_id = excluded.event_id, event_uid = excluded.event_uid, origin = excluded.origin, state = excluded.state, base = excluded.base, updated_at = excluded.updated_at`,
        connectionId,
        l.key,
        l.itemId,
        l.eventId,
        l.uid,
        l.foreign ? 'agenda' : 'project',
        l.state,
        l.base ? JSON.stringify(l.base) : null,
        this.s.now(),
      ),
    );
  }

  private forget(connectionId: string, key: string): void {
    this.s.tx(() => this.s.db.run('DELETE FROM connector_agenda_links WHERE connection_id = ? AND own_key = ?', connectionId, key));
  }

  /* ------------------------------------------------------------------------------------------ Traces */

  private trace(r: ConnectionRow, lines: AgendaRunLine[], left: number): AgendaRun {
    const counts: AgendaRunCounts = { ...NO_COUNTS, ...(left ? { left } : {}) };
    for (const l of lines) counts[l.outcome] += 1;
    const run: AgendaRun = { id: newId(), at: this.s.now(), by: this.s.actor.name, counts, lines };
    const parts = [
      plural(counts.done, 'changement fait', 'changements faits'),
      ...(counts.changed ? [plural(counts.changed, 'événement changé entre-temps', 'événements changés entre-temps')] : []),
      ...(counts.unknown ? [plural(counts.unknown, 'issue inconnue', 'issues inconnues')] : []),
      ...(counts.failed ? [plural(counts.failed, 'échec', 'échecs')] : []),
      ...(left ? [`arrêté avant ${plural(left, 'autre changement', 'autres changements')}`] : []),
    ];
    this.s.tx(() => {
      this.s.db.run(
        'INSERT INTO connector_agenda_runs (id, connection_id, project_id, at, by_name, counts, lines) VALUES (?, ?, ?, ?, ?, ?, ?)',
        run.id,
        r.id,
        r.project_id,
        run.at,
        run.by,
        JSON.stringify(counts),
        JSON.stringify(lines.map((l) => ({ ...l, title: null }))),
      );
      this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_SYNC_ENTITY, entityId: run.id, action: 'created', data: { ref: 'Agenda', title: r.label, summary: `Agenda « ${r.label} » mis à jour : ${parts.join(', ')}`, connectionId: r.id, counts } });
    });
    return run;
  }

  /** Dernières traces ; le titre d'un élément est celui d'aujourd'hui. */
  runs(id: string): AgendaRun[] {
    this.row(id);
    const title = (itemId: string | null): string | null => (itemId ? (this.s.db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', itemId)?.title ?? null) : null);
    return this.s.db.all<RunRow>('SELECT * FROM connector_agenda_runs WHERE connection_id = ? ORDER BY at DESC, rowid DESC LIMIT 50', id).map((r) => ({
      id: r.id,
      at: r.at,
      by: r.by_name,
      counts: { ...NO_COUNTS, ...parseJson<Partial<AgendaRunCounts>>(r.counts, {}) },
      lines: parseJson<AgendaRunLine[]>(r.lines, []).map((l) => ({ ...l, title: title(l.itemId) })),
    }));
  }
}

