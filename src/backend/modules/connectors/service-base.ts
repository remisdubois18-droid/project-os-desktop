/**
 * Connecteurs — socle du service : lignes, source distante, secrets, politique d'écriture, état lu, relevés de synchronisation (US-053).
 */
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { createHmac, randomBytes } from 'node:crypto';
import { relative } from 'node:path';
import type { ConnectorPolicy, ConnectorSummary, ConnectorSync, ConnectorSyncCounts, ConnectorSyncDetail, ConnectorSyncRow, RemoteConfig } from '../../../core/contracts/api/connectors';
import { CONNECTOR_MAX_BYTES } from '../../../core/contracts/api/connectors';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { calendarStateKey, parseIcs, type CalendarLinkBase } from '../../../core/connectors';
import { OWN_UID_SUFFIX } from './caldav';
import { usageProblem, type UsageContext } from './usable';
import { usageContextFor } from './descriptor-source';
import { sourceOf, type SourceReadContext } from './sources/index';
import { toolAddress } from '../../../core/connectors/descriptor';
import { comparisonText } from '../../../core/connectors/values';
import { failureCause } from '../../../core/connectors/failure-cause';
import { findType } from '../../../core/domain/method-model';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import { hostOf, originOf } from '../../../core/providers/endpoint';
import { SECRET_OTHER_ADDRESS, rawSecret, readBoundSecret, type BoundSecret } from '../../../core/providers/secret-binding';
import { secretsToMask, unpackKeyToken } from '../../../core/connectors/key-token';
import { resumeWatch } from './health/store';
import { ToolLogins, type ToolTarget } from './tool-login';
import { unpackSessionKey } from '../../../core/connectors/session-key';
import { scrubSecrets } from '../../../core/providers/transport';
import { remoteGet, remoteProblems } from './remote';
import { plural } from '../../../core/domain/text';
import { LIVE_PROJECT } from './trashed';
import { type Analysis, CONNECTOR_ENTITY, CONNECTOR_SYNC_ENTITY, type Config, type ConnectionRow, EMPTY_COUNTS, type Fingerprint, HASHED_PREFIX, type LinkRow, POLICY_WITHOUT_ACCOUNT, SOURCE_READ_BUDGET_MS, type Snapshot, type StoredPolicy, type SyncRow, type WriteAccount, accountOf, blankConfig, brokenConfigText, causeOf, fileNameOf, fileOutcomeOf, incomingCalendar, isSourceKind, linkKeyId, linkKeyName, storedConfig } from './service-support';

/** Un seul verrou par connexion et par espace ouvert : la lecture et le renvoi vers l'outil ne se croisent jamais. */
const IN_FLIGHT = new WeakMap<WorkspaceSession, Set<string>>();
function inFlightOf(s: WorkspaceSession): Set<string> {
  let set = IN_FLIGHT.get(s);
  if (!set) IN_FLIGHT.set(s, (set = new Set()));
  return set;
}

const AWAITED_CREATION = "settled = 0 AND kind = 'create' AND outcome IN ('pending', 'unknown')";

/** Socle commun des couches du service des connecteurs (voir `service.ts`). */
export abstract class ConnectorServiceBase {
  /** Échanges distants en cours (un à la fois par connexion). */
  protected readonly inFlight: Set<string>;

  constructor(
    protected readonly s: WorkspaceSession,
    protected readonly secrets: SecretStore,
    /**
     * Accès de la règle d'usage au catalogue et aux descripteurs (fiche `connecteurs-familles` §2.18, §2.4) ; le même
     * contexte sert à la règle (règles 5 et 6) et à la lecture d'une source. Remplaçable dans les essais du moteur.
     */
    protected readonly usage: UsageContext = usageContextFor(s),
  ) {
    this.inFlight = inFlightOf(s);
    this.toolLogins = new ToolLogins(
      secrets,
      () => Date.parse(this.s.clockNow()),
      (id, connected) => {
        if (!connected || this.s.isClosed) return;
        const r = this.row(id);
        resumeWatch(this.s, 'connection', id);
        this.s.tx(() => this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action: 'secret_set', data: { ref: 'Connecteur', title: r.label, summary: `Connexion « ${r.label} » reliée par la page de l’outil : jetons gardés dans le coffre du poste, jamais dans l’Espace de travail` } }));
      },
    );
  }

  /** Connexions par la page de l'outil (D-585). */
  protected readonly toolLogins: ToolLogins;

  /** Fermeture de l'espace : connexions en attente abandonnées. */
  dispose(): void {
    this.toolLogins.dispose();
  }

  /** Connexion reliée par la page de l'outil ; `null` pour toute autre authentification. */
  protected toolTarget(r: ConnectionRow): ToolTarget | null {
    const remote = this.remoteOf(r);
    if (remote?.auth !== 'oauth2' || !remote.source) return null;
    const oauth = this.usage.descriptorOf?.(remote.source.descriptor)?.descriptor.oauth;
    return oauth ? { id: r.id, remote, oauth, clientSecret: this.boundSecret(r).secret } : null;
  }

  /** Serveur saisi, à l'adresse gardée : sans espace autour, ni la page de l'outil copiée avec elle (D-1267). `null` : aucun. */
  protected enteredRemote(remote: RemoteConfig | undefined): RemoteConfig | null {
    if (!remote) return null;
    return { ...remote, url: toolAddress(remote.url, remote.source ? this.usage.descriptorOf?.(remote.source.descriptor)?.descriptor : undefined) };
  }

  /** Secret à employer pour lire : celui du coffre, ou un jeton d'accès renouvelé au besoin. */
  protected async accessOf(r: ConnectionRow): Promise<string | null> {
    const t = this.toolTarget(r);
    return t ? this.toolLogins.accessToken(t) : this.secretOf(r);
  }

  /** Objets reliés à une autre connexion active du même projet → nom de cette connexion (D-310 Q9, mandat D-288 x-c-titre). */
  protected followedElsewhere(r: ConnectionRow): Map<string, string> {
    const rows = this.s.db.all<{ item_id: string; label: string }>(
      `SELECT l.item_id, c.label FROM connector_links l JOIN connector_connections c ON c.id = l.connection_id
       WHERE c.project_id = ? AND c.id <> ? AND c.archived_at IS NULL AND l.item_id IS NOT NULL ORDER BY c.created_at, c.id`,
      r.project_id,
      r.id,
    );
    const out = new Map<string, string>();
    for (const x of rows) if (!out.has(x.item_id)) out.set(x.item_id, x.label);
    return out;
  }

  /** Éléments envoyés vers l'outil pour y être créés, sans réponse (D-1268). */
  protected awaitedCreations(connectionId: string): Set<string> {
    return new Set(this.s.db.all<{ item_id: string }>(`SELECT item_id FROM connector_writeback_sends WHERE connection_id = ? AND ${AWAITED_CREATION}`, connectionId).map((r) => r.item_id));
  }

  /** Création sans réponse d'un élément relié depuis : réglée. */
  protected settleAwaited(connectionId: string): void {
    this.s.db.run(
      `UPDATE connector_writeback_sends SET settled = 1 WHERE connection_id = ? AND ${AWAITED_CREATION} AND item_id IN (SELECT item_id FROM connector_links WHERE connection_id = ? AND item_id IS NOT NULL)`,
      connectionId,
      connectionId,
    );
  }

  /** Libellé d'une source : celui de son descripteur, sinon l'hôte de l'outil. */
  protected sourceLabel(r: ConnectionRow): string {
    const remote = this.remoteOf(r);
    return (remote?.source ? this.usage.descriptorOf?.(remote.source.descriptor)?.descriptor.label : undefined) ?? hostOf(r.file_path);
  }

  /**
   * Comparaison d'une source entrante (D-CF-12 = B2, S1 ; tranche CF-Ta de la fiche `connecteurs-familles`, §3.5) : la
   * base des liens garde des empreintes HMAC-SHA-256 sous une clé propre à la connexion, rangée au coffre du poste, jamais
   * dans l'espace. Chaque état du coffre a son issue, dans cet ordre, et jamais une comparaison silencieuse :
   * a. aucun coffre en service → refus `vaultUnavailable` ;
   * b. lecture de la clé : coffre verrouillé → `vaultLocked` tel quel (l'écran ouvre l'invite et rejoue) ; clé
   *    indéchiffrable sur ce poste → refus `linkKeyMissing` et `linkKeyUnreadable` ; toute autre erreur (fichier du coffre
   *    illisible) remonte telle quelle, jamais lue comme une clé absente ;
   * c. clé absente et liens en empreinte → refus `linkKeyMissing` ;
   * d. clé absente, aucun lien en empreinte : clé tirée si la lecture de la source a réussi (`canDraw`) ; sinon ni clé ni
   *    empreinte (l'analyse montre le problème de lecture, aucune ligne) ;
   * e. clé présente, mais une base en empreinte porte un autre identifiant de clé (coffre applicatif créé puis secrets
   *    migrés, déclaration retirée, deux copies locales de l'espace) → refus `linkKeyMissing` et `linkKeyMismatch` : une
   *    autre clé verrait « tout a changé ».
   * Rend la fonction d'empreinte, ou `undefined` dans le cas d sans lecture réussie.
   */
  protected linkFingerprint(conn: ConnectionRow, links: readonly LinkRow[], canDraw: boolean): Fingerprint | undefined {
    const name = linkKeyName(conn.id);
    if (!this.secrets.available())
      throw new PosError(
        'VALIDATION',
        'Aucun coffre à mots de passe n’est en service sur ce poste : la comparaison d’une source garde sa clé dans ce coffre. Ouvrez « Protection et mots de passe » pour en créer ou en déclarer un, puis relancez l’analyse. Rien n’est comparé ni écrit.',
        { vaultUnavailable: true },
      );
    let key: string | null;
    try {
      key = this.secrets.get(name);
    } catch (e) {
      if (PosError.is(e) && e.code === 'INTERNAL' && (e.details as { key?: unknown } | undefined)?.key === name)
        throw new PosError(
          'VALIDATION',
          'La clé de comparaison de cette connexion ne peut pas être déchiffrée sur ce poste (autre session ou autre poste) : les liens ne peuvent plus être comparés. Rien n’est comparé ni écrit.',
          { linkKeyMissing: true, linkKeyUnreadable: true },
        );
      throw e;
    }
    const hashedBases = links.flatMap((l) => Object.values(parseJson<Record<string, unknown>>(l.base, {})).filter((v): v is string => typeof v === 'string' && v.startsWith(HASHED_PREFIX)));
    if (!key) {
      const hashed = hashedBases.length > 0;
      if (hashed)
        throw new PosError('VALIDATION', 'Clé de comparaison absente sur ce poste : les liens de cette connexion sont gardés en empreinte. Rien n’est comparé ni écrit.', { linkKeyMissing: true });
      if (!canDraw) return undefined;
      key = randomBytes(32).toString('base64url');
      this.secrets.set(name, key);
    }
    const k = key;
    const own = `${HASHED_PREFIX}${linkKeyId(k)}:`;
    if (hashedBases.some((v) => !v.startsWith(own)))
      throw new PosError(
        'VALIDATION',
        'La clé de comparaison rangée sur ce poste n’est pas celle des liens de cette connexion (coffre des secrets créé, migré ou retiré depuis la dernière synchronisation) : les liens ne peuvent pas être comparés. Rien n’est comparé ni écrit.',
        { linkKeyMissing: true, linkKeyMismatch: true },
      );
    return (target, value) => `${own}${createHmac('sha256', k).update(comparisonText(target, value)).digest('base64url')}`;
  }

  /**
   * Lignes de trace d'une source, sans valeur reçue (D-CF-12, §2.20) : titre remplacé par l'identifiant distant (seule
   * chose citée d'une ligne), statut retiré, erreurs remplacées par leur nombre, avertissements retirés ; dans chaque
   * changement, valeurs vides et note d'une erreur remplacée (elle cite la cellule reçue). Restent le champ, le sens et
   * l'issue.
   */
  protected withheldRows(rows: readonly ConnectorSyncRow[], a: Analysis): ConnectorSyncRow[] {
    const uids = a.sheet?.incomingUids;
    const uidOf = new Map((a.sheet?.rows ?? []).map((r) => [r.id, r.fileIndex !== null && uids ? (uids[r.fileIndex] ?? null) : null]));
    return rows.map((r) => {
      const uid = uidOf.get(r.id) ?? null;
      return {
        ...r,
        title: uid ? `Identifiant distant « ${uid} »` : '',
        state: null,
        errors: r.errors.length ? [`${plural(r.errors.length, 'valeur reçue illisible : non conservée', 'valeurs reçues illisibles : non conservées')}.`] : [],
        warnings: [],
        changes: r.changes.map((c) => ({ ...c, base: null, project: '', file: '', result: '', note: c.direction === 'error' ? 'Valeur reçue illisible : non conservée.' : c.note })),
      };
    });
  }

  /** Connexion à une source d'enregistrements (genre réseau de source), d'après la forme rangée. */
  protected isSource(r: ConnectionRow): boolean {
    return r.transport === 'webdav' && isSourceKind(this.remoteOf(r)?.kind);
  }

  /**
   * Contexte de lecture d'une source (§3.2, CF1a, point 6) : descripteur jugé par la règle d'usage (`this.usage`),
   * valeurs rangées, colonnes reliées, budget. Descripteur introuvable (impossible après `assertUsable`) : `INTERNAL`.
   */
  protected sourceContext(r: ConnectionRow, remote: RemoteConfig, secret: string | null): SourceReadContext {
    const available = remote.kind === 'rest' && remote.source ? (this.usage.descriptorOf?.(remote.source.descriptor) ?? null) : null;
    if (!available || !remote.source) throw new PosError('INTERNAL', 'Descripteur de la source introuvable : rien n’est lu ni écrit.');
    const cfg = this.config(r);
    const tool = secret === null ? null : this.toolTarget(r);
    return {
      remote,
      secret,
      ...(tool ? { renew: (refused: string) => this.toolLogins.renewAccess(tool, refused) } : {}),
      descriptor: available.descriptor,
      values: { params: remote.source.params, ...(remote.source.filters ? { filters: remote.source.filters } : {}) },
      linked: 'spreadsheet' in cfg ? cfg.spreadsheet.fields.map((f) => f.column) : [],
      budget: { maxBytes: CONNECTOR_MAX_BYTES, deadline: Date.now() + SOURCE_READ_BUDGET_MS },
    };
  }

  /**
   * Règle d'usage (tranche CF0, `usable.ts`) sur la connexion **telle que rangée** : JSON de la base lu sans
   * validation, pour qu'une forme nouvelle (genre, sens, source) ne soit jamais lue comme une ancienne. Appelée avant
   * toute lecture réseau et toute écriture ; refus `VALIDATION` avec le motif précis.
   */
  protected assertUsable(r: ConnectionRow): void {
    const remote = r.transport === 'webdav' ? (parseJson<unknown>(r.remote ?? 'null', null) ?? {}) : null;
    const problem = usageProblem(r.kind, remote, parseJson<unknown>(r.config, null), this.usage);
    if (problem) throw new PosError('VALIDATION', problem);
    if (!storedConfig(r)) throw new PosError('VALIDATION', brokenConfigText(r.label));
  }

  /* ------------------------------------------------------------------------ Catalogue, réseau, politique */

  protected remoteOf(r: ConnectionRow): RemoteConfig | null {
    return r.transport === 'webdav' ? parseJson<RemoteConfig | null>(r.remote ?? 'null', null) : null;
  }

  /** Valeur du coffre, `null` si absente ou coffre illisible. */
  protected storedSecret(id: string): string | null {
    try {
      return this.secrets.get(`connectors/${id}`);
    } catch {
      return null;
    }
  }

  /** Secret lié à l'origine et à l'identifiant actuels (R1-M-1) ; lié ailleurs : jamais envoyé, à ressaisir. */
  protected boundSecret(r: ConnectionRow): BoundSecret {
    const remote = this.remoteOf(r);
    return readBoundSecret(this.storedSecret(r.id), remote ? originOf(remote.url) : null, remote ? accountOf(remote) : '');
  }

  protected secretOf(r: ConnectionRow): string | null {
    const remote = this.remoteOf(r);
    if (!remote || remote.auth === 'none') return null;
    const b = readBoundSecret(this.secrets.get(`connectors/${r.id}`), originOf(remote.url), accountOf(remote));
    if (b.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    return b.secret;
  }

  /** Message conservé sans le secret de la connexion ni aucun fragment reconnaissable (revue du moment C, C3). */
  protected scrub(id: string, text: string): string {
    // « Clé et jeton » (CONN-JT2) : chacune des deux parties est masquée, jamais la seule valeur rangée.
    return scrubSecrets(text, [...secretsToMask(rawSecret(this.storedSecret(id))), ...this.toolLogins.secretsOf(id)]);
  }

  /** Périmètre accordé à une politique : fichier ou serveur, genre, correspondances. */
  protected scopeOf(r: ConnectionRow): string {
    // Le délai d'attente ne change pas le périmètre accordé (R1-M-7).
    const remote = parseJson<Record<string, unknown> | null>(r.remote ?? 'null', null);
    if (remote) delete remote.timeoutSeconds;
    return checksumOf({ kind: r.kind, file: r.file_path, transport: r.transport, remote, config: r.config });
  }

  protected storedPolicy(r: ConnectionRow): StoredPolicy | null {
    return parseJson<StoredPolicy | null>(r.policy ?? 'null', null);
  }

  protected policyOf(r: ConnectionRow): ConnectorPolicy {
    const p = this.storedPolicy(r);
    if (!p) return { mode: 'confirm' };
    const { scope, ...rest } = p;
    return { ...rest, current: scope === this.scopeOf(r) };
  }

  /** Auteur de la politique ; `null` pour une politique ancienne, enregistrée sans lui (à reconfirmer). */
  protected policyAccount(stored: StoredPolicy | null): WriteAccount | null {
    return stored?.configuredById ? { accountId: stored.configuredById, accountName: stored.configuredBy } : null;
  }

  /** Auteur d'une application : celui de la politique, ou la personne qui confirme. */
  protected writeAccount(r: ConnectionRow, mode: 'confirmed' | 'policy'): WriteAccount {
    if (mode === 'policy') {
      const account = this.policyAccount(this.storedPolicy(r));
      if (!account) throw new PosError('VALIDATION', POLICY_WITHOUT_ACCOUNT);
      return account;
    }
    return { accountId: this.s.actor.id, accountName: this.s.actor.name };
  }

  /** Mode d'application et provenance de la politique appliquée (trace des réussites et des échecs, RC-04). */
  protected howOf(r: ConnectionRow, mode: 'confirmed' | 'policy'): { mode: 'confirmed' | 'policy'; policy: { configuredBy: string; configuredAt: string } | null } {
    const stored = mode === 'policy' ? this.storedPolicy(r) : null;
    return { mode, policy: stored ? { configuredBy: stored.configuredBy, configuredAt: stored.configuredAt } : null };
  }

  /**
   * Empreinte du fichier d'échange : octets, sauf pour un agenda CalDAV (collection relue et assemblée), réduit à l'état
   * des événements de Project OS (`calendarStateKey`) : l'horodatage d'export et les événements d'autres sources ne
   * comptent pas.
   */
  protected stateSha(conn: ConnectionRow, bytes: Uint8Array): string {
    return this.remoteOf(conn)?.kind === 'caldav' ? sha256(new TextEncoder().encode(calendarStateKey(new TextDecoder().decode(bytes)))) : sha256(bytes);
  }

  /**
   * Rapport de lecture de l'agenda (import `.ics` et CalDAV, mission 4) : événements de Project OS modifiés dans l'agenda
   * depuis le dernier export (Project OS reste maître : non repris), événements d'autres sources (CalDAV : jamais modifiés
   * ni supprimés ; fichier : remplacés avec le fichier, version conservée). Aucun objet n'est créé ni modifié.
   */
  protected agendaReport(conn: ConnectionRow, bytes: Uint8Array, previous: Map<string, CalendarLinkBase>): string[] {
    const parsed = parseIcs(new TextDecoder().decode(bytes));
    const out: string[] = [];
    const changed = parsed.events.filter((e) => {
      const base = e.uid.endsWith(OWN_UID_SUFFIX) ? previous.get(e.uid) : undefined;
      return !!base && (base.date !== e.date || base.summary !== e.summary);
    });
    if (changed.length) {
      out.push(
        `${plural(changed.length, 'événement de Project OS modifié', 'événements de Project OS modifiés')} dans l’agenda depuis le dernier export (${changed
          .slice(0, 5)
          .map((e) => `« ${e.summary} » le ${e.date}`)
          .join(', ')}${changed.length > 5 ? '…' : ''}) : Project OS reste maître de l’agenda, ces modifications ne sont pas reprises et seront remplacées.`,
      );
    }
    const foreign = parsed.events.filter((e) => !e.uid.endsWith(OWN_UID_SUFFIX)).length;
    if (foreign) {
      out.push(
        this.remoteOf(conn)?.kind === 'caldav'
          ? `${plural(foreign, 'événement d’une autre source', 'événements d’autres sources')} dans l’agenda : lus, jamais modifiés ni supprimés.`
          : `${plural(foreign, 'événement d’une autre source', 'événements d’autres sources')} dans le fichier : il est remplacé par l’agenda de Project OS (la version actuelle est conservée dans l’Espace de travail).`,
      );
    }
    if (parsed.problems.length) out.push(`Lecture de l’agenda : ${parsed.problems.slice(0, 3).join(' ')}`);
    return out;
  }

  /**
   * Lecture du fichier distant (ou de la source) avant l'analyse ; une lecture impossible devient un problème lisible de
   * l'analyse. Une source est lue par son module, avec le descripteur que la règle d'usage a jugé.
   */
  protected async snapshot(r: ConnectionRow): Promise<Snapshot | undefined> {
    const remote = this.remoteOf(r);
    if (!remote) return undefined;
    const source = this.isSource(r);
    if (source) this.sourceContext(r, remote, null);
    try {
      const problems = remoteProblems(remote);
      if (problems.length) return { error: problems.join(' ') };
      if (source) return { source: await sourceOf(remote.kind)!.read(this.sourceContext(r, remote, await this.accessOf(r))) };
      return await remoteGet(remote, this.secretOf(r));
    } catch (e) {
      return { error: this.scrub(r.id, errorMessages(e).join(' ')), ...(PosError.is(e) ? { code: e.code } : {}) };
    }
  }

  protected row(id: string): ConnectionRow {
    const r = this.s.db.get<ConnectionRow>('SELECT * FROM connector_connections WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', `Connexion introuvable : ${id}`);
    return r;
  }

  /** Réglages rangés ; illisibles (D-854) : ceux d'une connexion vide, que `assertUsable` refuse d'employer. */
  protected config(r: ConnectionRow): Config {
    return storedConfig(r) ?? blankConfig(r);
  }

  protected lastSync(connectionId: string, outcome?: 'applied'): SyncRow | undefined {
    return this.s.db.get<SyncRow>(
      `SELECT * FROM connector_syncs WHERE connection_id = ? ${outcome ? 'AND outcome = ?' : ''} ORDER BY at DESC, rowid DESC LIMIT 1`,
      ...(outcome ? [connectionId, outcome] : [connectionId]),
    );
  }

  protected summary(r: ConnectionRow): ConnectorSummary {
    const project = this.s.projects.get(r.project_id);
    // Une seule lecture déchiffrée du coffre par résumé (R2-M-7).
    const secret = this.boundSecret(r);
    // « Clé et jeton » (CONN-JT2, relance 1) : une valeur liée à la bonne adresse mais qui n'a pas la forme attendue (les
    // deux parties) ne serait jamais envoyée : elle est « à ressaisir », jamais « dans le coffre ».
    const auth = this.remoteOf(r)?.auth;
    const wrongForm = secret.state === 'ok' && ((auth === 'key-token' && unpackKeyToken(secret.secret) === null) || (auth === 'session-key' && unpackSessionKey(secret.secret) === null));
    const tool = r.archived_at ? null : this.toolTarget(r);
    const cfg = this.config(r);
    const spreadsheet = 'spreadsheet' in cfg ? cfg.spreadsheet : null;
    const typeKey = spreadsheet?.typeKey ?? incomingCalendar(cfg)?.typeKey ?? null;
    let typeLabel: string | null = null;
    if (typeKey) {
      try {
        typeLabel = findType(this.s.projects.methodOf(project), typeKey)?.label ?? typeKey;
      } catch {
        typeLabel = typeKey;
      }
    }
    const last = this.lastSync(r.id);
    const applied = last?.outcome === 'applied' ? last : this.lastSync(r.id, 'applied');
    const linked = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_links WHERE connection_id = ? AND base <> \'{}\'', r.id)?.n ?? 0;
    return {
      id: r.id,
      projectId: r.project_id,
      projectName: project.name,
      kind: r.kind,
      label: r.label,
      transport: r.transport ?? 'file',
      filePath: r.file_path,
      fileName: fileNameOf(r.file_path),
      remote: this.remoteOf(r),
      hasSecret: secret.state === 'ok' && !wrongForm,
      login: tool ? this.toolLogins.summary(tool) : null,
      secretToReEnter: secret.state === 'other-address' || wrongForm,
      policy: this.policyOf(r),
      typeKey,
      typeLabel,
      spreadsheet,
      calendar: 'calendar' in cfg ? cfg.calendar : null,
      rev: Number(r.rev),
      createdAt: r.created_at,
      createdBy: r.created_by,
      updatedAt: r.updated_at,
      archivedAt: r.archived_at,
      archivedBy: r.archived_by,
      archiveReason: r.archive_reason,
      lastSync: last ? { id: last.id, at: last.at, by: last.by_name, outcome: last.outcome, fileOutcome: fileOutcomeOf(last), error: last.error, counts: parseJson(last.counts, EMPTY_COUNTS), ...(last.outcome === 'failed' ? { cause: causeOf(last)! } : {}) } : null,
      lastAppliedAt: applied?.at ?? null,
      linked: Number(linked),
      pendingConflicts: applied ? Number(applied.pending_conflicts) : 0,
    };
  }

  list(p: { projectId?: string | undefined; includeArchived?: boolean | undefined; followingItemId?: string | undefined } = {}): ConnectorSummary[] {
    if (p.projectId) this.s.projects.get(p.projectId);
    if (p.followingItemId) {
      // Fiche d'un élément (x-c-titre, D-310 Q9) : sources actives qui le suivent aujourd'hui, avec son numéro dans l'outil.
      const rows = this.s.db.all<ConnectionRow & { following_key: string | null }>(
        `SELECT c.*, l.row_key AS following_key FROM connector_connections c JOIN connector_links l ON l.connection_id = c.id
         WHERE l.item_id = ? AND c.archived_at IS NULL AND c.${LIVE_PROJECT} AND (? IS NULL OR c.project_id = ?) ORDER BY c.created_at, c.id`,
        p.followingItemId,
        p.projectId ?? null,
        p.projectId ?? null,
      );
      return rows
        .filter((r) => this.isSource(r) && r.following_key)
        .map(({ following_key, ...r }) => ({ ...this.summary(r), following: { tool: this.sourceLabel(r), key: following_key! } }));
    }
    return this.s.db
      .all<ConnectionRow>(
        `SELECT * FROM connector_connections WHERE ${LIVE_PROJECT} AND (? IS NULL OR project_id = ?) AND (? = 1 OR archived_at IS NULL) ORDER BY created_at, id`,
        p.projectId ?? null,
        p.projectId ?? null,
        p.includeArchived ? 1 : 0,
      )
      .map((r) => this.summary(r));
  }

  get(id: string): ConnectorSummary {
    return this.summary(this.row(id));
  }

  protected summaryText(a: Analysis, c: ConnectorSyncCounts, pending: number): string {
    const file = a.public.file.fileName;
    if (a.calendar) return `Agenda « ${a.conn.label} » exporté dans « ${file} » : ${plural(a.public.file.dataRows, 'événement', 'événements')}, ${plural(c.toFile, 'changement', 'changements')}`;
    return (
      `Synchronisation « ${a.conn.label} » (${file}) : ${plural(c.toProject, 'ligne reportée', 'lignes reportées')} dans le projet, ${c.toFile} dans le fichier, ` +
      `${plural(c.conflicts, 'conflit', 'conflits')}${pending ? ` dont ${pending} en attente` : ''}, ${c.errors} en erreur, ${plural(c.signals, 'signalée', 'signalées')}`
    );
  }

  protected insertSync(r: SyncRow): void {
    this.s.db.run(
      `INSERT INTO connector_syncs (id, connection_id, project_id, at, by_name, outcome, error, file_name, file_before, file_after, previous_copy, counts, pending_conflicts, details, decision_confirmation, mode, policy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.id,
      r.connection_id,
      r.project_id,
      r.at,
      r.by_name,
      r.outcome,
      r.error,
      r.file_name,
      r.file_before,
      r.file_after,
      r.previous_copy,
      r.counts,
      r.pending_conflicts,
      r.details,
      r.decision_confirmation,
      r.mode,
      r.policy,
    );
  }

  /** Trace d'une application échouée (rien n'a été modifié), avec sa cause. */
  protected relativeCopy(path: string): string {
    return relative(this.s.info.directory, path).split('\\').join('/');
  }

  protected recordFailure(
    a: Analysis,
    syncId: string,
    cause: string,
    file: { fileAfter: string; previousCopy: string | null } | null = null,
    how: { mode: 'confirmed' | 'policy'; policy: { configuredBy: string; configuredAt: string } | null } = { mode: 'confirmed', policy: null },
    /** Erreur d'origine (S35-c) : son code classe un refus de la décision d'accès ; le texte classe le reste. */
    origin?: unknown,
  ): void {
    cause = this.scrub(a.conn.id, cause);
    // Cause classée sur l'erreur d'origine seule (jamais sur un texte composé de deux erreurs) ; un fichier réécrit et non
    // remis en état demande toujours une action : jamais « temporaire ».
    const basis = origin === undefined ? cause : this.scrub(a.conn.id, errorMessages(origin).join(' ; '));
    let classified = failureCause(basis, PosError.is(origin) ? origin.code : null);
    if (file && classified.transient === true) classified = { ...classified, transient: false };
    try {
      this.s.tx(() => {
        this.insertSync({
          id: syncId,
          connection_id: a.conn.id,
          project_id: a.project.id,
          at: this.s.now(),
          by_name: this.s.actor.name,
          outcome: 'failed',
          error: cause,
          file_name: a.public.file.fileName,
          file_before: a.fileSha,
          file_after: file?.fileAfter ?? null,
          previous_copy: file?.previousCopy ?? null,
          counts: JSON.stringify(a.public.counts),
          pending_conflicts: 0,
          details: JSON.stringify(
            a.sheet?.incomingKind === 'source'
              ? { rows: this.withheldRows(a.public.rows, a), warnings: a.public.warnings, valuesWithheld: true, cause: classified }
              : { rows: a.public.rows, warnings: a.public.warnings, cause: classified },
          ),
          decision_confirmation: null,
          mode: how.mode,
          policy: how.policy ? JSON.stringify(how.policy) : null,
        });
        this.s.record({
          projectId: a.project.id,
          entityKind: CONNECTOR_SYNC_ENTITY,
          entityId: syncId,
          action: 'created',
          data: { ref: 'Connecteur', title: a.conn.label, summary: (file
              ? `Synchronisation « ${a.conn.label} » échouée : Project OS inchangé, mais le fichier « ${fileNameOf(a.conn.file_path)} » ${file.previousCopy ? 'réécrit' : 'créé'} n’a pas pu être remis en état — ${cause}`
              : `Synchronisation « ${a.conn.label} » échouée, rien n’a été modifié : ${cause}`) + (how.policy ? ` — application par la politique configurée par ${how.policy.configuredBy} le ${formatDateFr(toIsoDate(new Date(how.policy.configuredAt)))}` : ''), connectionId: a.conn.id, error: cause, cause: classified, mode: how.mode },
          correlationId: syncId,
        });
      });
    } catch {
      /* la cause est rendue à l'appelant même si la trace n'a pas pu être écrite */
    }
  }

  /* ---------------------------------------------------------------------------------- Historique */

  protected toSync(r: SyncRow): ConnectorSync {
    return {
      fileOutcome: fileOutcomeOf(r),
      id: r.id,
      connectionId: r.connection_id,
      projectId: r.project_id,
      at: r.at,
      by: r.by_name,
      outcome: r.outcome,
      error: r.error,
      ...(r.outcome === 'failed' ? { cause: causeOf(r)! } : {}),
      fileName: r.file_name,
      fileBefore: r.file_before,
      fileAfter: r.file_after,
      previousCopy: r.previous_copy,
      counts: parseJson(r.counts, EMPTY_COUNTS),
      decisionConfirmation: parseJson(r.decision_confirmation ?? 'null', null),
      mode: r.mode ?? 'confirmed',
      policy: parseJson(r.policy ?? 'null', null),
    };
  }

  syncs(connectionId: string): ConnectorSync[] {
    this.row(connectionId);
    return this.s.db.all<SyncRow>('SELECT * FROM connector_syncs WHERE connection_id = ? ORDER BY at DESC, rowid DESC', connectionId).map((r) => this.toSync(r));
  }

  getSync(id: string): ConnectorSyncDetail {
    const r = this.s.db.get<SyncRow>('SELECT * FROM connector_syncs WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', `Synchronisation introuvable : ${id}`);
    const details = parseJson<{ rows: ConnectorSyncRow[]; warnings: string[]; valuesWithheld?: true }>(r.details, { rows: [], warnings: [] });
    return { ...this.toSync(r), rows: details.rows, warnings: details.warnings, ...(details.valuesWithheld ? { valuesWithheld: true as const } : {}) };
  }
}
