/**
 * Service des connecteurs (UC-39) : connexions par fichier, analyse sans écriture, application confirmée.
 *
 * - `analyse` lit le fichier et les objets, puis calcule la synchronisation par la logique pure (`core/connectors`) :
 *   aucune écriture, ni en base ni dans le fichier. Une empreinte couvre le fichier lu, les objets (révisions), la
 *   connexion, le dernier état synchronisé et les choix : c'est cette analyse, montrée à un humain, qui s'applique.
 * - `apply` refait l'analyse ; si l'empreinte diffère, refus (CONFLICT). Sinon, une seule transaction : écritures par
 *   les services du noyau (révision optimiste, workflows, contrôles bloquants, `correlationId` = synchronisation),
 *   dernier état synchronisé, trace, événement d'historique, puis **en dernier** le fichier (temporaire puis renommage,
 *   version précédente copiée sous `files/connectors/<connexion>/`). Une erreur annule tout ; l'échec est tracé à part
 *   avec sa cause, et reprendre = relancer l'analyse.
 * - Transport réseau (lot P2, chantier M) : le même fichier d'échange sur un serveur WebDAV (`remote.ts`). Les
 *   transactions SQLite restent synchrones : le fichier distant est lu avant l'analyse ; l'application se fait en deux
 *   temps — un passage à blanc (transaction annulée) calcule le contenu exact à écrire, le fichier distant est écrit
 *   par un PUT conditionnel (ETag), puis la même application est refaite et validée seulement si elle produit le même
 *   contenu ; tout échec après l'écriture distante remet la version précédente en place (sinon la cause est tracée).
 * - Politique d'écriture (RC-01, RC-04) : `run` applique sans confirmation ce que la politique de la connexion
 *   autorise, par le même chemin ; toute opération sensible est rendue à la confirmation (`core/connectors/policy.ts`).
 * - Source d'enregistrements entrante (tranche CF1a, fiche `connecteurs-familles` §2.3 à §2.6) : une connexion de tableur
 *   dont `remote.kind` est un genre de source est lue par son module (`sources/<genre>.ts`) avant l'analyse, en lecture
 *   seule ; le tableau lu passe par le même moteur en mode `incoming` (identifiant distant exact, tous les maîtres « la
 *   source », rien n'est jamais écrit vers la source). L'empreinte de la source est celle de sa forme canonique ; les
 *   champs variables d'une lecture (quota restant, pages) n'entrent pas dans l'empreinte d'application. L'application
 *   relit la source ; son passage à blanc doit rendre « rien à écrire ». Confirmation manuelle seulement (`SOURCE_MANUAL`).
 */
import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative } from 'node:path';
import type {
  CalendarConfig,
  IncomingCalendarConfig,
  OutgoingCalendarConfig,
  ConnectorAnalysis,
  ConnectorFileOutcome,
  ConnectorCatalogEntry,
  ConnectorComparisonReset,
  ConnectorKind,
  ConnectorInspection,
  ConnectorPolicy,
  ConnectorPolicyInput,
  ConnectorPolicyRun,
  ConnectorRemoteTest,
  ConnectorSummary,
  ConnectorSync,
  ConnectorSyncCounts,
  SyncFailureCause,
  ConnectorSyncDetail,
  ConnectorSyncRow,
  RemoteConfig,
  SpreadsheetConfig,
  SyncChoices,
} from '../../../core/contracts/api/connectors';
import { CONNECTOR_MAX_BYTES, SOURCE_REMOTE_KINDS } from '../../../core/contracts/api/connectors';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError, errorMessages, type ErrorCode, type Issue } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import {
  CONNECTOR_CATALOG,
  buildIcs,
  buildSheetFile,
  connectorActivatable,
  connectorStatusLabel,
  policyVerdict,
  serverNotice,
  sheetText,
  configProblems,
  connectorTargets,
  countRows,
  itemValue,
  calendarStateKey,
  parseIcs,
  planCalendar,
  planSheetSync,
  writtenDuplicateKeys,
  settleReferences,
  settleCreations,
  explainCreationClashes,
  columnIndex,
  predictedItem,
  REKEYED_BASE,
  type CalendarLinkBase,
  type PlannedSheetRow,
  type SheetLink,
  type TargetValue,
} from '../../../core/connectors';
import { newId } from '../../../core/domain/ids';
import { OWN_UID_SUFFIX } from './caldav';
import { usageProblem, type UsageContext } from './usable';
import { usageContextFor } from './descriptor-source';
import { sourceOf, type SourceReadContext, type SourceReading } from './sources/index';
import { SOURCE_CELL_MAX, SOURCE_ID_COLUMN, descriptorHeaders } from '../../../core/connectors/descriptor';
import { comparisonText } from '../../../core/connectors/values';
import { failureCause } from '../../../core/connectors/failure-cause';
import { jsonEqual } from '../../../core/domain/canonical';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { importTargets, suggestMapping } from '../../../core/imports';
import { icsTable } from '../../../core/imports/ics';
import { formatCount } from '../../../core/imports/csv';
import { checksumOf, sha256 } from '../../util/hash';
import { isWithinDirectory } from '../../util/paths';
import { parseJson } from '../../util/json';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import { requireRev } from '../core/errors';
import { checkEndpoint, hostOf, originOf } from '../../../core/providers/endpoint';
import { SECRET_OTHER_ADDRESS, bindSecret, rawSecret, readBoundSecret, type BoundSecret } from '../../../core/providers/secret-binding';
import { keyTokenPartsProblem, packKeyToken, secretsToMask, unpackKeyToken } from '../../../core/connectors/key-token';
import { packSessionKey, sessionKeyPartsProblem, unpackSessionKey } from '../../../core/connectors/session-key';
import { scrubSecrets } from '../../../core/providers/transport';
import { remoteGet, remoteProbe, remoteProblems, remotePut, remoteRestore, type RemoteSnapshot } from './remote';
import {
  backupFileName,
  DEFAULT_SHEET_NAME,
  encodeExchange,
  EXCHANGE_FORMAT_MESSAGE,
  exchangeFormat,
  readBytes,
  readExchange,
  readExchangeBytes,
  renderWorkbook,
  truncatedSheetProblem,
  writeExchange,
  type ExchangeFile,
  type ExchangeFormat,
} from './files';
import type { ServiceWriteTarget } from '../types';
import { plural } from '../../../core/domain/text';
import { meetingHoursOfRow, type MeetingHours, type MeetingHoursColumns } from '../../../core/contracts/api/meetings';

/**
 * Tableur rendu : octets, changement d'encodage (CSV) ; classeur (XLSX) : cellules calculées bloquantes, lignes à retirer
 * bloquées, lignes vidées et ajoutées, tableaux mis en forme.
 */
interface RenderedSheet {
  bytes: Uint8Array;
  converted: boolean;
  note: string | null;
  blocked: string[];
  blockedRows: { line: number; cells: string[] }[];
  cleared: number[];
  tables: number;
  appended: number;
}

const cellList = (cells: string[]) => cells.slice(0, 10).join(', ') + (cells.length > 10 ? ` (et ${plural(cells.length - 10, 'autre', 'autres')})` : '');

/** Cellules calculées qu'une synchronisation devrait modifier (EC-30) : problème qui bloque avant confirmation. */
function formulaProblem(sheet: string, cells: string[]): string {
  return `Feuille « ${sheet} » : ${cells.length === 1 ? 'la cellule' : 'les cellules'} ${cellList(cells)} ${cells.length === 1 ? 'contient une formule' : 'contiennent une formule'} (ou un résultat de formule matricielle), que Project OS ne remplace jamais. Rien ne sera écrit : remplacez la formule par une valeur dans votre tableur, ou choisissez le fichier comme maître de cette colonne.`;
}

/** Ligne à retirer qui contient une cellule calculée (NOUVEAU-D-3) : elle n'est pas vidée, l'analyse bloque. */
function removedRowProblem(sheet: string, line: number, cells: string[]): string {
  return `Feuille « ${sheet} » : la ligne ${line} à retirer contient une formule (${cellList(cells)}), que Project OS ne vide jamais. Rien ne sera écrit : gardez cette ligne (décision de la ligne), ou retirez-la vous-même dans votre tableur.`;
}

/** Issue réelle d'une synchronisation pour le fichier (NOUVEAU-J3-1). */
function fileOutcomeOf(r: Pick<SyncRow, 'file_before' | 'file_after'>): ConnectorFileOutcome {
  if (!r.file_after || r.file_after === r.file_before) return 'intact';
  return r.file_before ? 'rewritten' : 'created';
}

/** Partie chemin d'une adresse distante (sans hôte), ou le chemin local tel quel. */
function pathPart(filePath: string): string {
  if (!/^https?:\/\//i.test(filePath)) return filePath;
  let path: string;
  try {
    path = new URL(filePath).pathname;
  } catch {
    return filePath;
  }
  try {
    return decodeURIComponent(path);
  } catch {
    // « % » isolé : refusé par `remoteProblems` ; ici le nom reste lisible sans lever d'erreur.
    return path;
  }
}

/** Nom du fichier (local ou distant). */
function fileNameOf(filePath: string): string {
  if (!/^https?:\/\//i.test(filePath)) return basename(filePath);
  return basename(pathPart(filePath).replace(/\/+$/, '')) || filePath;
}

/** Catalogue des connecteurs d'outils (indépendant de l'espace ouvert). */
export function connectorCatalog(): ConnectorCatalogEntry[] {
  return CONNECTOR_CATALOG.map((d) => ({ ...d, statusLabel: connectorStatusLabel(d), activatable: connectorActivatable(d.id) }));
}

/**
 * Compte auquel un secret WebDAV est lié : mode d'authentification et identifiant (R1-M-1, R2-M-6) ; un changement de
 * l'un ou de l'autre, même fait sur un autre poste, rend le secret « à ressaisir ».
 */
function accountOf(remote: RemoteConfig): string {
  return `${remote.auth}:${remote.username ?? ''}`;
}

export const CONNECTOR_ENTITY = 'connector';
export const CONNECTOR_SYNC_ENTITY = 'connector_sync';

interface ConnectionRow {
  id: string;
  project_id: string;
  kind: ConnectorKind;
  label: string;
  file_path: string;
  config: string;
  rev: number;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  archived_at: string | null;
  archived_by: string | null;
  archive_reason: string | null;
  transport: 'file' | 'webdav';
  remote: string | null;
  policy: string | null;
}

/** Politique enregistrée : choix, auteur, date, périmètre accordé (empreinte de la connexion). */
type StoredPolicy = Extract<ConnectorPolicyInput, { mode: 'policy' }> & {
  configuredBy: string;
  configuredAt: string;
  scope: string;
  /** Compte qui a configuré la politique : les écritures par politique se font en son nom (D3-3, point 7). */
  configuredById?: string;
};

/** Compte au nom duquel une synchronisation écrit dans le projet (décision d'accès des écritures de service, D3-3). */
interface WriteAccount {
  accountId: string;
  accountName: string;
}

/** Motif d'une création refusée à un compte partiel (CONN-S2a) ; ne cite aucun objet que le compte ne lit pas. */
const PARTIAL_CREATE_REFUSED =
  'Création refusée : ce compte ne voit pas tous les objets de ce type dans le projet, aucun objet n’est créé. Les mises à jour des objets qu’il peut modifier restent permises.';

const POLICY_WITHOUT_ACCOUNT = 'La politique a été enregistrée sans le compte qui l’a configurée : reconfirmez-la (ses écritures se font au nom de ce compte).';

/** Annulation volontaire de la simulation des écritures (aucune trace). */
class RollbackSimulation extends Error {}

/** Fichier distant (ou source d'enregistrements) lu avant l'analyse, ou cause lisible d'une lecture impossible. */
/** `code` (S35-c) : code de l'erreur de lecture d'origine, gardé pour classer sa cause (texte seul sinon). */
type Snapshot = RemoteSnapshot | { error: string; code?: string } | { source: SourceReading };

/** Budget de temps de la lecture d'une source pendant une analyse (fiche `connecteurs-familles` §2.5). */
const SOURCE_READ_BUDGET_MS = 5 * 60_000;

/** Passage à blanc d'une application distante : contenu exact à écrire (`null` : fichier inchangé), horodatage de l'agenda. */
class DryRun {
  constructor(
    readonly content: Uint8Array | null,
    readonly analysis: Analysis,
    readonly stamp: string,
  ) {}
}

/** Échec d'une application distante après l'écriture du fichier : la trace est écrite par l'appelant, après la remise en état. */
class DeferredFailure {
  constructor(
    readonly error: unknown,
    readonly analysis: Analysis,
    readonly syncId: string,
    readonly previousCopy: string | null,
  ) {}
}

interface ApplyIo {
  mode: 'confirmed' | 'policy';
  snapshot?: Snapshot;
  dryRun?: boolean;
  /** Contenu écrit sur le serveur par le passage à blanc : l'application doit produire exactement celui-ci. */
  expectContent?: Uint8Array | null;
  stamp?: string;
  deferFailure?: boolean;
}

interface ApplyParams {
  id: string;
  fingerprint: string;
  choices?: SyncChoices | undefined;
  confirmDecisionsTaken?: boolean | undefined;
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

interface LinkRow {
  connection_id: string;
  entry_key: string;
  item_id: string | null;
  row_key: string | null;
  base: string;
  sync_id: string;
}

interface SyncRow {
  id: string;
  connection_id: string;
  project_id: string;
  at: string;
  by_name: string;
  outcome: 'applied' | 'failed';
  error: string | null;
  file_name: string;
  file_before: string | null;
  file_after: string | null;
  previous_copy: string | null;
  counts: string;
  pending_conflicts: number;
  details: string;
  decision_confirmation: string | null;
  mode: 'confirmed' | 'policy';
  policy: string | null;
}

/** Cause classée d'un échec (S35-c) : celle inscrite à l'échec (code d'origine compris), sinon le texte classé. */
function causeOf(r: Pick<SyncRow, 'outcome' | 'error' | 'details'>): SyncFailureCause | undefined {
  if (r.outcome !== 'failed') return undefined;
  const stored = parseJson<{ cause?: SyncFailureCause }>(r.details, {}).cause;
  return stored ?? failureCause(r.error);
}

type Config = { spreadsheet: SpreadsheetConfig } | { calendar: CalendarConfig };

const incomingCalendar = (cfg: Config): IncomingCalendarConfig | null => 'calendar' in cfg && cfg.calendar.direction === 'incoming' ? cfg.calendar : null;
const calendarSheet = (cfg: IncomingCalendarConfig): SpreadsheetConfig => ({ typeKey: cfg.typeKey, idColumn: 'UID', fields: cfg.fields.map((f) => ({ ...f, master: 'file' })), ...(cfg.valueMappings ? { valueMappings: cfg.valueMappings } : {}) });
const INCOMING_MANUAL = 'Un agenda entrant utilise un fichier local et une confirmation manuelle de chaque synchronisation.';
/** Source d'enregistrements entrante (tranche CF1a) : aucune application par politique au premier lot. */
export const SOURCE_MANUAL = 'Une source d’enregistrements se synchronise sur confirmation dans cette version.';
const isSourceKind = (kind: unknown) => typeof kind === 'string' && (SOURCE_REMOTE_KINDS as readonly string[]).includes(kind);

/** Lecture bornée et stricte, par l’unique adaptateur ICS de l’import. Aucune écriture. */
function readIncomingCalendar(path: string) {
  if (extname(path).toLowerCase() !== '.ics') throw new PosError('VALIDATION', 'Choisissez un agenda iCalendar (.ics).');
  const bytes = readBytes(path);
  if (!bytes) throw new PosError('NOT_FOUND', 'Le fichier agenda est introuvable : aucun changement ne peut être déduit de son absence.');
  if (bytes.length > CONNECTOR_MAX_BYTES) throw new PosError('VALIDATION', 'L’agenda dépasse la taille maximale du connecteur.');
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new PosError('VALIDATION', 'Agenda illisible en UTF-8 : réenregistrez-le en iCalendar UTF-8.'); }
  if (text.includes('\0')) throw new PosError('VALIDATION', 'L’agenda contient des caractères nuls : fichier refusé.');
  return { ...icsTable(text), bytes, sha256: sha256(bytes) };
}

/** Analyse complète : résultat public et données d'exécution. */
interface Analysis {
  public: ConnectorAnalysis;
  conn: ConnectionRow;
  project: Project;
  def: MethodDefinition;
  items: Item[];
  /**
   * `incomingUids` : clé exacte de chaque ligne d'un tableau entrant (UID d'un agenda local, identifiant distant d'une
   * source), rangée dans le lien ; `incomingKind` dit lequel.
   */
  sheet?: {
    type: ObjectTypeDef;
    config: SpreadsheetConfig;
    file: ExchangeFile | null;
    rows: PlannedSheetRow[];
    incomingUids?: string[];
    incomingKind?: 'calendar' | 'source';
    /** Source entrante (CF-Ta) : empreinte des valeurs sous la clé de la connexion ; la base des liens n'en garde pas d'autre. */
    fingerprint?: Fingerprint;
  };
  calendar?: { config: OutgoingCalendarConfig; ics: (stamp: string) => string; links: Map<string, CalendarLinkBase & { itemId: string | null }> };
  fileSha: string | null;
  /** Changement d'encodage annoncé par l'analyse (`null` : aucun) ; l'application refuse un encodage réel différent. */
  encodingNote?: string | null;
  /** Avertissement de coupure d'une source (`null` : aucun) : montré, mais hors de l'empreinte d'application. */
  cutWarning?: string | null;
}

const EMPTY_COUNTS: ConnectorSyncCounts = { toProject: 0, toFile: 0, unchanged: 0, conflicts: 0, unresolved: 0, errors: 0, signals: 0 };

/**
 * Empreinte d'une valeur sous la clé de comparaison d'une connexion : `hmac1:<kid>:<mac>`, où `mac` est l'HMAC-SHA-256 en
 * base64url du texte comparé et `kid` l'identifiant de la clé (`linkKeyId`) : rien de la valeur, mais assez pour voir qu'une
 * base vient d'une autre clé.
 */
type Fingerprint = (target: string, value: TargetValue | undefined) => string;

/** Marqueur des bases de liens gardées en empreinte (source entrante, D-CF-12). */
const HASHED_PREFIX = 'hmac1:';

/** Clé de comparaison d'une connexion dans le coffre du poste (`connectors/<id>.link-key` : le motif des clés refuse un second « / »). */
const linkKeyName = (connectionId: string) => `connectors/${connectionId}.link-key`;

/** Identifiant d'une clé de comparaison : huit caractères base64url de `HMAC(clé, « project-os/link-key-id »)`. */
const linkKeyId = (key: string) => createHmac('sha256', key).update('project-os/link-key-id').digest('base64url').slice(0, 8);

/** Ligne publique (sans les données d'exécution). */
function publicRow(r: ConnectorSyncRow & Partial<PlannedSheetRow>): ConnectorSyncRow {
  const { fileIndex: _f, op: _o, fileOp: _fo, linkOp: _l, replacesId: _r, ...row } = r;
  return row;
}

/**
 * Comptes internes passés à la politique (tranche CF-E1a, fiche `connecteurs-familles` §2.11 g et h) : la politique ne
 * voit que l'analyse publique, dont les lignes ne portent ni les écritures prévues ni l'identifiant remplacé ; aucun champ
 * n'est ajouté au contrat partagé. `writes` : lignes qui écriraient un objet, le fichier ou un lien (une base de lien
 * rafraîchie d'une ligne déjà reliée n'en est pas une) ; `replacingCreations` : créations qui remplaceraient dans le
 * fichier un identifiant non vide (R3 h). Tableur sortant seulement ; ailleurs, aucun compte (règle d'avant).
 */
function verdictCounts(a: Analysis): { replacingCreations?: number; writes?: number } {
  if (!a.sheet || a.sheet.incomingUids) return {};
  const rows = a.sheet.rows;
  return {
    replacingCreations: rows.filter((r) => r.replacesId === true && r.op?.kind === 'create').length,
    writes: rows.filter((r) => !!r.op || !!r.fileOp || (!!r.linkOp && (r.linkOp.kind !== 'set' || r.kind === 'matched'))).length,
  };
}

export class ConnectorService {
  /** Applications distantes en cours (une à la fois par connexion). */
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    /**
     * Accès de la règle d'usage au catalogue et aux descripteurs (fiche `connecteurs-familles` §2.18, §2.4) ; le même
     * contexte sert à la règle (règles 5 et 6) et à la lecture d'une source. Remplaçable dans les essais du moteur.
     */
    private readonly usage: UsageContext = usageContextFor(s),
  ) {}

  /** Objets reliés à une autre connexion active du même projet → nom de cette connexion (D-310 Q9, mandat D-288 x-c-titre). */
  private followedElsewhere(r: ConnectionRow): Map<string, string> {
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

  /** Libellé d'une source : celui de son descripteur, sinon l'hôte de l'outil. */
  private sourceLabel(r: ConnectionRow): string {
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
  private linkFingerprint(conn: ConnectionRow, links: readonly LinkRow[], canDraw: boolean): Fingerprint | undefined {
    const name = linkKeyName(conn.id);
    if (!this.secrets.available())
      throw new PosError(
        'VALIDATION',
        'Aucun coffre à mots de passe n’est en service sur ce poste : la comparaison d’une source garde sa clé dans ce coffre. Ouvrez « Coffre à mots de passe » pour en créer ou en déclarer un, puis relancez l’analyse. Rien n’est comparé ni écrit.',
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
  private withheldRows(rows: readonly ConnectorSyncRow[], a: Analysis): ConnectorSyncRow[] {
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
  private isSource(r: ConnectionRow): boolean {
    return r.transport === 'webdav' && isSourceKind(this.remoteOf(r)?.kind);
  }

  /**
   * Contexte de lecture d'une source (§3.2, CF1a, point 6) : descripteur jugé par la règle d'usage (`this.usage`),
   * valeurs rangées, colonnes reliées, budget. Descripteur introuvable (impossible après `assertUsable`) : `INTERNAL`.
   */
  private sourceContext(r: ConnectionRow, remote: RemoteConfig, secret: string | null): SourceReadContext {
    const available = remote.kind === 'rest' && remote.source ? (this.usage.descriptorOf?.(remote.source.descriptor) ?? null) : null;
    if (!available || !remote.source) throw new PosError('INTERNAL', 'Descripteur de la source introuvable : rien n’est lu ni écrit.');
    const cfg = this.config(r);
    return {
      remote,
      secret,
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
  private assertUsable(r: ConnectionRow): void {
    const remote = r.transport === 'webdav' ? (parseJson<unknown>(r.remote ?? 'null', null) ?? {}) : null;
    const problem = usageProblem(r.kind, remote, parseJson<unknown>(r.config, null), this.usage);
    if (problem) throw new PosError('VALIDATION', problem);
  }

  /* ------------------------------------------------------------------------ Catalogue, réseau, politique */

  private remoteOf(r: ConnectionRow): RemoteConfig | null {
    return r.transport === 'webdav' ? parseJson<RemoteConfig | null>(r.remote ?? 'null', null) : null;
  }

  /** Valeur du coffre, `null` si absente ou coffre illisible. */
  private storedSecret(id: string): string | null {
    try {
      return this.secrets.get(`connectors/${id}`);
    } catch {
      return null;
    }
  }

  /** Secret lié à l'origine et à l'identifiant actuels (R1-M-1) ; lié ailleurs : jamais envoyé, à ressaisir. */
  private boundSecret(r: ConnectionRow): BoundSecret {
    const remote = this.remoteOf(r);
    return readBoundSecret(this.storedSecret(r.id), remote ? originOf(remote.url) : null, remote ? accountOf(remote) : '');
  }

  private secretOf(r: ConnectionRow): string | null {
    const remote = this.remoteOf(r);
    if (!remote || remote.auth === 'none') return null;
    const b = readBoundSecret(this.secrets.get(`connectors/${r.id}`), originOf(remote.url), accountOf(remote));
    if (b.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    return b.secret;
  }

  /** Message conservé sans le secret de la connexion ni aucun fragment reconnaissable (revue du moment C, C3). */
  private scrub(id: string, text: string): string {
    // « Clé et jeton » (CONN-JT2) : chacune des deux parties est masquée, jamais la seule valeur rangée.
    return scrubSecrets(text, secretsToMask(rawSecret(this.storedSecret(id))));
  }

  /** Périmètre accordé à une politique : fichier ou serveur, genre, correspondances. */
  private scopeOf(r: ConnectionRow): string {
    // Le délai d'attente ne change pas le périmètre accordé (R1-M-7).
    const remote = parseJson<Record<string, unknown> | null>(r.remote ?? 'null', null);
    if (remote) delete remote.timeoutSeconds;
    return checksumOf({ kind: r.kind, file: r.file_path, transport: r.transport, remote, config: r.config });
  }

  private storedPolicy(r: ConnectionRow): StoredPolicy | null {
    return parseJson<StoredPolicy | null>(r.policy ?? 'null', null);
  }

  private policyOf(r: ConnectionRow): ConnectorPolicy {
    const p = this.storedPolicy(r);
    if (!p) return { mode: 'confirm' };
    const { scope, ...rest } = p;
    return { ...rest, current: scope === this.scopeOf(r) };
  }

  setSecret(p: { id: string; secret: string; apiKey?: string | undefined; appToken?: string | undefined }): ConnectorSummary {
    const r = this.row(p.id);
    if (r.transport !== 'webdav') throw new PosError('VALIDATION', 'Seule une connexion réseau a un secret.');
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée.');
    const remote = this.remoteOf(r)!;
    const origin = originOf(remote.url);
    if (!origin) throw new PosError('VALIDATION', 'Adresse du serveur illisible : corrigez-la avant d’enregistrer le secret.');
    // « Clé et jeton » (CONN-JT2) : la clé d'API est exigée avec le jeton (`secret`) pour ce genre, refusée pour les autres ;
    // les deux parties sont rangées en **une** valeur (une seule entrée au coffre : un effacement efface tout).
    const keyToken = remote.auth === 'key-token';
    if (keyToken && p.apiKey === undefined) throw new PosError('VALIDATION', 'Cette connexion attend deux secrets : la clé d’API et le jeton. Saisissez les deux. Rien n’est enregistré.');
    if (!keyToken && p.apiKey !== undefined) throw new PosError('VALIDATION', 'Seule une connexion « clé d’API et jeton » reçoit une clé d’API. Rien n’est enregistré.');
    // « Clé d'accès personnelle » (D-347) : la clé (`secret`) et le jeton d'application facultatif, en une valeur.
    const sessionKey = remote.auth === 'session-key';
    if (!sessionKey && p.appToken !== undefined) throw new PosError('VALIDATION', 'Seule une connexion « clé d’accès personnelle » reçoit un jeton d’application. Rien n’est enregistré.');
    const partsProblem = keyToken ? keyTokenPartsProblem(p.apiKey!, p.secret) : sessionKey ? sessionKeyPartsProblem(p.secret, p.appToken ?? null) : null;
    if (partsProblem) throw new PosError('VALIDATION', `${partsProblem} Rien n’est enregistré.`);
    const value = keyToken ? packKeyToken(p.apiKey!, p.secret) : sessionKey ? packSessionKey(p.secret, p.appToken ?? null) : p.secret;
    // Refus explicite si le poste ne chiffre pas (coffre du poste) : jamais écrit en clair. Lié à l'origine et à
    // l'identifiant (R1-M-1) : jamais envoyé à un autre serveur ni pour un autre compte.
    this.secrets.set(`connectors/${r.id}`, bindSecret(value, origin, accountOf(remote)));
    this.s.tx(() =>
      this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action: 'secret_set', data: { ref: 'Connecteur', title: r.label, summary: `Secret de la connexion « ${r.label} » enregistré dans le coffre du poste (jamais dans l’espace)` } }),
    );
    return this.get(r.id);
  }

  clearSecret(p: { id: string }): ConnectorSummary {
    const r = this.row(p.id);
    if (this.secrets.delete(`connectors/${r.id}`)) {
      this.s.tx(() => this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action: 'secret_cleared', data: { ref: 'Connecteur', title: r.label, summary: `Secret de la connexion « ${r.label} » effacé du coffre du poste` } }));
    }
    return this.get(r.id);
  }

  async testRemote(id: string): Promise<ConnectorRemoteTest> {
    const r = this.row(id);
    this.assertUsable(r);
    const remote = this.remoteOf(r);
    if (!remote) throw new PosError('VALIDATION', 'Cette connexion utilise un fichier local : aucun serveur à tester.');
    const at = this.s.now();
    const source = this.isSource(r);
    if (source) this.sourceContext(r, remote, null);
    try {
      // Source : un `GET` de la première page (module de la source), jamais `PROPFIND`.
      const raw = source ? await sourceOf(remote.kind)!.probe(this.sourceContext(r, remote, this.secretOf(r))) : await remoteProbe(remote, this.secretOf(r));
      const steps = raw.map((x) => ({ ...x, detail: this.scrub(r.id, x.detail) }));
      const failed = steps.find((x) => !x.ok);
      return { ok: !failed, at, steps, error: failed ? failed.detail : null };
    } catch (e) {
      const message = this.scrub(r.id, errorMessages(e).join(' '));
      return { ok: false, at, steps: [{ label: 'Serveur', ok: false, detail: message }], error: message };
    }
  }

  setPolicy(p: { id: string; rev: number; policy: ConnectorPolicyInput }): ConnectorSummary {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se modifie plus.');
      this.assertUsable(r);
      if (incomingCalendar(this.config(r)) && p.policy.mode !== 'confirm') throw new PosError('VALIDATION', INCOMING_MANUAL);
      if (this.isSource(r) && p.policy.mode !== 'confirm') throw new PosError('VALIDATION', SOURCE_MANUAL);
      const stored: StoredPolicy | null = p.policy.mode === 'policy' ? { ...p.policy, configuredBy: this.s.actor.name, configuredById: this.s.actor.id, configuredAt: this.s.now(), scope: this.scopeOf(r) } : null;
      this.s.db.run('UPDATE connector_connections SET policy = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', stored ? JSON.stringify(stored) : null, this.s.now(), this.s.actor.name, r.id);
      const what = stored
        ? `application par politique — ${[stored.toProject ? `report dans le projet${stored.createItems ? ' (créations comprises)' : ' (sans création)'}` : null, stored.toFile ? 'réécriture du fichier' : null].filter(Boolean).join(', ') || 'aucune écriture'} ; opérations sensibles toujours confirmées`
        : 'confirmation de chaque synchronisation';
      this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action: 'policy_set', data: { ref: 'Connecteur', title: r.label, summary: `Politique d’écriture de « ${r.label} » : ${what}`, policy: stored } });
    });
    return this.get(p.id);
  }

  /**
   * « Réinitialiser la comparaison de cette connexion » (CF-FINALISATION T1 = CF-Tb ; fiche `connecteurs-familles` §2.20 point
   * 5 et §3.5 ; corrections C3 et C4 de la relecture du moment A) : sortie d'une clé de comparaison absente, indéchiffrable sur
   * ce poste ou d'un autre identifiant que les liens (refus `linkKeyMissing` de `linkFingerprint`). Action d'administration
   * (`access/catalog.ts`), confirmée à l'écran. Dans l'ordre, rien n'étant changé avant la transaction sauf l'effacement d'une
   * entrée illisible :
   * 1. source seulement (`VALIDATION`), connexion active (`IMMUTABLE`), règle d'usage ; révision contrôlée **avant** toute
   *    lecture du coffre (`CONFLICT`) ;
   * 2. aucun coffre en service → refus `vaultUnavailable` ; coffre verrouillé → `vaultLocked` tel quel (invite, rejeu) ;
   *    fichier du coffre illisible ou autre erreur → remonte telle quelle ;
   * 3. clé indéchiffrable (`INTERNAL` dont `details.key` est cette clé) → entrée **effacée** : elle n'est jamais nécessaire ;
   * 4. clé lisible : si aucune base n'est d'un autre identifiant de clé → refus `linkKeyPresent` (rien à réinitialiser) ;
   *    sinon (`linkKeyMismatch`) → réinitialisation, la clé présente gardée (C3) ;
   * 5. clé absente sans aucune base en empreinte → refus `nothingToReset` (l'analyse tirera une clé ; choix de la session T1,
   *    à confirmer) ;
   * 6. transaction : révision contrôlée de nouveau ; chaque champ de chaque base marqué `rekeyed` (liens gardés, aucun objet
   *    touché) ; `rev + 1` ; historique par l'action `updated` existante, sans clé, identifiant de clé, empreinte ni valeur (C4).
   * Aucune clé n'est tirée : l'analyse suivante en tire une (aucune base `hmac1:` ne reste). Rend `{ id, rev, reset }`.
   */
  rekeyLinks(p: { id: string; rev: number }): ConnectorComparisonReset {
    const r = this.row(p.id);
    if (!this.isSource(r)) throw new PosError('VALIDATION', 'Seule une source d’enregistrements a une clé de comparaison : rien à réinitialiser.');
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se modifie plus.');
    this.assertUsable(r);
    requireRev(Number(r.rev), p.rev);
    const name = linkKeyName(r.id);
    if (!this.secrets.available())
      throw new PosError(
        'VALIDATION',
        'Aucun coffre à mots de passe n’est en service sur ce poste : la comparaison d’une source garde sa clé dans ce coffre. Ouvrez « Coffre à mots de passe » pour en créer ou en déclarer un. Rien n’est réinitialisé.',
        { vaultUnavailable: true, vaultMissing: true },
      );
    const links = this.s.db.all<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', r.id);
    const hashedBases = links.flatMap((l) => Object.values(parseJson<Record<string, unknown>>(l.base, {})).filter((v): v is string => typeof v === 'string' && v.startsWith(HASHED_PREFIX)));
    let unreadable = false;
    let key: string | null = null;
    try {
      key = this.secrets.get(name);
    } catch (e) {
      if (!(PosError.is(e) && e.code === 'INTERNAL' && (e.details as { key?: unknown } | undefined)?.key === name)) throw e;
      unreadable = true;
    }
    if (key !== null) {
      const own = `${HASHED_PREFIX}${linkKeyId(key)}:`;
      if (!hashedBases.some((v) => !v.startsWith(own)))
        throw new PosError('VALIDATION', 'La clé de comparaison de cette connexion est présente et lisible : rien à réinitialiser.', { linkKeyPresent: true });
    } else if (!unreadable && hashedBases.length === 0) {
      throw new PosError(
        'VALIDATION',
        'Aucun lien de cette connexion n’est gardé en empreinte : la prochaine analyse tirera une clé de comparaison neuve. Rien n’est réinitialisé.',
        { nothingToReset: true },
      );
    }
    // Entrée indéchiffrable sur ce poste : effacée avant la transaction (elle ne sert plus ; une transaction refusée ensuite
    // laisse une clé absente, d'où la même sortie).
    if (unreadable) this.secrets.delete(name);
    return this.s.tx((): ConnectorComparisonReset => {
      const cur = this.row(p.id);
      requireRev(Number(cur.rev), p.rev);
      const now = this.s.now();
      const rows = this.s.db.all<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', cur.id);
      for (const l of rows) {
        const base = parseJson<Record<string, unknown>>(l.base, {});
        const marked = Object.fromEntries(Object.keys(base).map((k) => [k, REKEYED_BASE]));
        this.s.db.run('UPDATE connector_links SET base = ? WHERE connection_id = ? AND entry_key = ?', JSON.stringify(marked), cur.id, l.entry_key);
      }
      this.s.db.run('UPDATE connector_connections SET rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', now, this.s.actor.name, cur.id);
      this.s.record({
        projectId: cur.project_id,
        entityKind: CONNECTOR_ENTITY,
        entityId: cur.id,
        action: 'updated',
        data: {
          ref: 'Connecteur',
          title: cur.label,
          summary: `Comparaison de la connexion « ${cur.label} » réinitialisée : ${plural(rows.length, 'lien à comparer', 'liens à comparer')} de nouveau ; les champs qui diffèrent seront à arbitrer.`,
        },
      });
      return { id: cur.id, rev: Number(cur.rev) + 1, reset: rows.length };
    });
  }

  /** Compte de la politique (celui qui l'a configurée) ; `null` pour une politique enregistrée sans lui (à reconfirmer). */
  private policyAccount(stored: StoredPolicy | null): WriteAccount | null {
    return stored?.configuredById ? { accountId: stored.configuredById, accountName: stored.configuredBy } : null;
  }

  /** Compte d'une application : celui de la politique, ou celui qui confirme. */
  private writeAccount(r: ConnectionRow, mode: 'confirmed' | 'policy'): WriteAccount {
    if (mode === 'policy') {
      const account = this.policyAccount(this.storedPolicy(r));
      if (!account) throw new PosError('VALIDATION', POLICY_WITHOUT_ACCOUNT);
      return account;
    }
    return { accountId: this.s.actor.id, accountName: this.s.actor.name };
  }

  /** Mode d'application et provenance de la politique appliquée (trace des réussites et des échecs, RC-04). */
  private howOf(r: ConnectionRow, mode: 'confirmed' | 'policy'): { mode: 'confirmed' | 'policy'; policy: { configuredBy: string; configuredAt: string } | null } {
    const stored = mode === 'policy' ? this.storedPolicy(r) : null;
    return { mode, policy: stored ? { configuredBy: stored.configuredBy, configuredAt: stored.configuredAt } : null };
  }

  /**
   * Empreinte du fichier d'échange : octets, sauf pour un agenda CalDAV (collection relue et assemblée), réduit à l'état
   * des événements de Project OS (`calendarStateKey`) : l'horodatage d'export et les événements d'autres sources ne
   * comptent pas.
   */
  private stateSha(conn: ConnectionRow, bytes: Uint8Array): string {
    return this.remoteOf(conn)?.kind === 'caldav' ? sha256(new TextEncoder().encode(calendarStateKey(new TextDecoder().decode(bytes)))) : sha256(bytes);
  }

  /**
   * Rapport de lecture de l'agenda (import `.ics` et CalDAV, mission 4) : événements de Project OS modifiés dans l'agenda
   * depuis le dernier export (Project OS reste maître : non repris), événements d'autres sources (CalDAV : jamais modifiés
   * ni supprimés ; fichier : remplacés avec le fichier, version conservée). Aucun objet n'est créé ni modifié.
   */
  private agendaReport(conn: ConnectionRow, bytes: Uint8Array, previous: Map<string, CalendarLinkBase>): string[] {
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
          : `${plural(foreign, 'événement d’une autre source', 'événements d’autres sources')} dans le fichier : il est remplacé par l’agenda de Project OS (la version actuelle est conservée dans l’espace).`,
      );
    }
    if (parsed.problems.length) out.push(`Lecture de l’agenda : ${parsed.problems.slice(0, 3).join(' ')}`);
    return out;
  }

  /**
   * Lecture du fichier distant (ou de la source) avant l'analyse ; une lecture impossible devient un problème lisible de
   * l'analyse. Une source est lue par son module, avec le descripteur que la règle d'usage a jugé.
   */
  private async snapshot(r: ConnectionRow): Promise<Snapshot | undefined> {
    const remote = this.remoteOf(r);
    if (!remote) return undefined;
    const source = this.isSource(r);
    if (source) this.sourceContext(r, remote, null);
    try {
      const problems = remoteProblems(remote);
      if (problems.length) return { error: problems.join(' ') };
      if (source) return { source: await sourceOf(remote.kind)!.read(this.sourceContext(r, remote, this.secretOf(r))) };
      return await remoteGet(remote, this.secretOf(r));
    } catch (e) {
      return { error: this.scrub(r.id, errorMessages(e).join(' ')), ...(PosError.is(e) ? { code: e.code } : {}) };
    }
  }

  async analyseAny(id: string, choices: SyncChoices = {}): Promise<ConnectorAnalysis> {
    const r = this.row(id);
    this.assertUsable(r);
    return this.analyseFull(id, choices, await this.snapshot(r)).public;
  }

  /** Application par politique : rien n'est écrit si une opération est sensible ou hors du périmètre accordé. */
  async run(id: string): Promise<ConnectorPolicyRun> {
    const r = this.row(id);
    this.assertUsable(r);
    if (incomingCalendar(this.config(r))) return { applied: false, reasons: [INCOMING_MANUAL], analysis: this.analyseFull(id, {}).public, sync: null };
    // Source : jamais appliquée par politique (lecture faite pour montrer l'analyse, rien n'est écrit).
    if (this.isSource(r)) return { applied: false, reasons: [SOURCE_MANUAL], analysis: this.analyseFull(id, {}, await this.snapshot(r)).public, sync: null };
    const stored = this.storedPolicy(r);
    const snap = await this.snapshot(r);
    const account = this.policyAccount(stored);
    // S35-c : lecture impossible lors d'une application par politique : inscrite à l'historique (une fois par cause).
    // Seulement si la politique est en vigueur sur le périmètre actuel (sinon rien n'aurait été appliqué de toute façon).
    if (stored?.mode === 'policy' && account && stored.scope === this.scopeOf(r) && snap && 'error' in snap) this.recordReadFailure(r, snap, 'policy');
    const full = this.analyseFull(id, {}, snap, account ?? undefined);
    const analysis = full.public;
    if (stored && !account) return { applied: false, reasons: [POLICY_WITHOUT_ACCOUNT], analysis, sync: null };
    const verdict = policyVerdict(analysis, stored ?? { mode: 'confirm' }, { network: r.transport === 'webdav', scopeCurrent: !!stored && stored.scope === this.scopeOf(r), ...verdictCounts(full) });
    if (!verdict.allowed) {
      // Feuille trop grande pour être réécrite (MC20-M-2) : application par politique refusée, inscrite à l'historique.
      const sheet = full.sheet?.file?.workbook;
      if (stored?.mode === 'policy' && sheet?.blankTail && analysis.problems.includes(truncatedSheetProblem(sheet))) {
        // Un seul refus inscrit par état du fichier (MC21-M-4) : un nouvel appel sur le même fichier ne répète pas la trace.
        const cause = `Synchronisation refusée : ${truncatedSheetProblem(sheet)}`;
        const last = this.lastSync(r.id);
        if (!(last?.outcome === 'failed' && last.error === cause && last.file_before === full.fileSha)) this.recordFailure(full, newId(), cause, null, this.howOf(r, 'policy'));
      }
      return { applied: false, reasons: verdict.reasons, analysis, sync: null };
    }
    const sync = await this.applyAny({ id, fingerprint: analysis.fingerprint }, 'policy');
    return { applied: true, reasons: [], analysis, sync };
  }

  /* ------------------------------------------------------------------------------ Connexions */

  private row(id: string): ConnectionRow {
    const r = this.s.db.get<ConnectionRow>('SELECT * FROM connector_connections WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', `Connexion introuvable : ${id}`);
    return r;
  }

  private config(r: ConnectionRow): Config {
    return parseJson<Config>(r.config, r.kind === 'spreadsheet' ? ({ spreadsheet: { typeKey: '', idColumn: 'Référence', fields: [] } } as Config) : ({ calendar: { calendarName: r.label, include: { actions: true, milestones: true, meetings: true } } } as Config));
  }

  private lastSync(connectionId: string, outcome?: 'applied'): SyncRow | undefined {
    return this.s.db.get<SyncRow>(
      `SELECT * FROM connector_syncs WHERE connection_id = ? ${outcome ? 'AND outcome = ?' : ''} ORDER BY at DESC, rowid DESC LIMIT 1`,
      ...(outcome ? [connectionId, outcome] : [connectionId]),
    );
  }

  private summary(r: ConnectionRow): ConnectorSummary {
    const project = this.s.projects.get(r.project_id);
    // Une seule lecture déchiffrée du coffre par résumé (R2-M-7).
    const secret = this.boundSecret(r);
    // « Clé et jeton » (CONN-JT2, relance 1) : une valeur liée à la bonne adresse mais qui n'a pas la forme attendue (les
    // deux parties) ne serait jamais envoyée : elle est « à ressaisir », jamais « dans le coffre ».
    const auth = this.remoteOf(r)?.auth;
    const wrongForm = secret.state === 'ok' && ((auth === 'key-token' && unpackKeyToken(secret.secret) === null) || (auth === 'session-key' && unpackSessionKey(secret.secret) === null));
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
    const linked = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_links WHERE connection_id = ?', r.id)?.n ?? 0;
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
         WHERE l.item_id = ? AND c.archived_at IS NULL AND (? IS NULL OR c.project_id = ?) ORDER BY c.created_at, c.id`,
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
        `SELECT * FROM connector_connections WHERE (? IS NULL OR project_id = ?) AND (? = 1 OR archived_at IS NULL) ORDER BY created_at, id`,
        p.projectId ?? null,
        p.projectId ?? null,
        p.includeArchived ? 1 : 0,
      )
      .map((r) => this.summary(r));
  }

  get(id: string): ConnectorSummary {
    return this.summary(this.row(id));
  }

  /** Contrôles communs à la création et à la modification d'une connexion. */
  private validate(project: Project, kind: ConnectorKind, filePath: string, cfg: Config, selfId: string | null, remote: RemoteConfig | null = null): void {
    const issues: string[] = [];
    // Source d'enregistrements (CF1a) : ni format de fichier d'échange ni feuille ; identifiant distant et colonnes du descripteur.
    const source = !!remote && isSourceKind(remote.kind);
    if (remote) {
      issues.push(...remoteProblems(remote));
      if (remote.kind === 'caldav' && kind !== 'calendar') issues.push('Une connexion CalDAV porte un agenda, pas un tableur d’échange.');
      if (remote.kind === 'caldav' && !connectorActivatable('caldav')) issues.push('Le connecteur CalDAV n’est pas encore testé : il ne peut pas être utilisé.');
      if (!source && kind === 'spreadsheet' && 'spreadsheet' in cfg && exchangeFormat(filePath) === 'xlsx' && !cfg.spreadsheet.sheet) {
        issues.push('Classeur distant : nommez la feuille synchronisée (elle ne peut pas être lue avant la première analyse).');
      }
    } else if (!isAbsolute(filePath)) issues.push('Choisissez un fichier par son chemin complet.');
    const ext = extname(pathPart(filePath)).toLowerCase();
    if (kind === 'spreadsheet' && !source && !exchangeFormat(filePath)) issues.push(EXCHANGE_FORMAT_MESSAGE);
    if (kind === 'spreadsheet' && 'spreadsheet' in cfg && cfg.spreadsheet.sheet && (source || exchangeFormat(filePath) !== 'xlsx')) {
      issues.push('Le choix d’une feuille ne vaut que pour un classeur Excel (.xlsx) : retirez-le ou choisissez un classeur.');
    }
    if (source && 'spreadsheet' in cfg) {
      if (cfg.spreadsheet.idColumn !== SOURCE_ID_COLUMN) issues.push(`La colonne des identifiants d’une source est « ${SOURCE_ID_COLUMN} » (identifiant distant de chaque enregistrement).`);
      const d = remote!.source ? this.usage.descriptorOf?.(remote!.source.descriptor)?.descriptor : undefined;
      if (d) {
        const headers = descriptorHeaders(d);
        for (const f of cfg.spreadsheet.fields) {
          if (!headers.includes(f.column)) issues.push(`La colonne « ${f.column} » n’est pas lue par ce connecteur (colonnes : ${headers.slice(1).join(', ')}).`);
        }
      }
    }
    if (kind === 'calendar' && remote?.kind !== 'caldav' && ext !== '.ics') issues.push('L’agenda est un fichier iCalendar (extension .ics).');
    if (!remote && isWithinDirectory(this.s.info.directory, filePath)) issues.push('Le fichier d’échange doit être hors du dossier de l’espace (celui-ci est géré par Project OS).');
    const same = this.s.db
      .all<{ id: string; label: string; file_path: string; transport: string; remote: string | null }>('SELECT id, label, file_path, transport, remote FROM connector_connections WHERE archived_at IS NULL')
      // Même fichier : chacun « dans » l'autre, selon la règle commune (chemin réel, casse sous Windows) ; même adresse
      // distante. Source (CF1a) : la **même** source seulement (même adresse de base, même genre, même descripteur et mêmes valeurs).
      .find((c) => {
        if (c.id === selfId) return false;
        if (!remote) return c.transport !== 'webdav' && isWithinDirectory(c.file_path, filePath) && isWithinDirectory(filePath, c.file_path);
        if (c.transport !== 'webdav' || c.file_path !== filePath) return false;
        const other = parseJson<{ kind?: unknown; source?: unknown } | null>(c.remote ?? 'null', null);
        if (!source && !isSourceKind(other?.kind)) return true;
        return other?.kind === remote.kind && jsonEqual(other?.source ?? null, remote.source ?? null);
      });
    if (same) issues.push(source ? `Cette source est déjà lue par la connexion « ${same.label} » : une source n’appartient qu’à une connexion.` : `Ce fichier est déjà utilisé par la connexion « ${same.label} » : un fichier n’appartient qu’à une connexion.`);
    if (kind === 'spreadsheet') {
      if (!('spreadsheet' in cfg)) issues.push('Décrivez les correspondances du tableur d’échange.');
      else {
        const def = this.s.projects.methodOf(project);
        const type = findType(def, cfg.spreadsheet.typeKey);
        if (!type) issues.push(`Le type « ${cfg.spreadsheet.typeKey} » n’existe pas dans la méthode du projet.`);
        else issues.push(...configProblems(def, type, cfg.spreadsheet));
      }
    } else if (!('calendar' in cfg)) issues.push('Décrivez les événements de l’agenda.');
    else if (cfg.calendar.direction === 'incoming') {
      if (remote) issues.push(INCOMING_MANUAL);
      const def = this.s.projects.methodOf(project);
      const type = findType(def, cfg.calendar.typeKey);
      if (!type) issues.push(`Le type « ${cfg.calendar.typeKey} » n’existe pas dans la méthode du projet.`);
      else issues.push(...configProblems(def, type, calendarSheet(cfg.calendar)));
      const headers = icsTable('').table.headers;
      if (cfg.calendar.fields.some((f) => !headers.includes(f.column))) issues.push('Associez uniquement une colonne proposée par le lecteur iCalendar.');
    } else if (!Object.values(cfg.calendar.include).some(Boolean)) issues.push('Choisissez au moins un genre d’événement à exporter.');
    if (issues.length) throw new PosError('VALIDATION', 'La connexion est incomplète ou invalide.', issues.map((message) => ({ message })));
  }

  private configOf(kind: ConnectorKind, p: { spreadsheet?: SpreadsheetConfig | undefined; calendar?: CalendarConfig | undefined }): Config {
    if (kind === 'spreadsheet') {
      if (p.calendar) throw new PosError('VALIDATION', 'Une connexion à un tableur ne décrit pas d’agenda.');
      // Revue R3-K (demande 4) : sans correspondances, refus expliqué, jamais une erreur interne.
      if (!p.spreadsheet) throw new PosError('VALIDATION', 'Décrivez les correspondances du tableur d’échange (type d’objet, colonnes, système maître).');
      return { spreadsheet: p.spreadsheet };
    }
    if (p.spreadsheet) throw new PosError('VALIDATION', 'Une connexion à un agenda ne décrit pas de correspondances de tableur.');
    if (!p.calendar) throw new PosError('VALIDATION', 'Décrivez les événements de l’agenda exportés.');
    return { calendar: p.calendar };
  }

  /**
   * Classeur XLSX : la feuille synchronisée est toujours enregistrée (revue NOUVEAU-D-2), pour ne jamais passer sur une
   * autre feuille si l'ordre des onglets change. Sans feuille choisie : la première du classeur existant, sinon le nom
   * par défaut d'un nouveau classeur ; classeur illisible : rien n'est choisi, l'analyse le demandera.
   */
  private withSheet(cfg: Config, filePath: string, remote: RemoteConfig | null = null): Config {
    if (remote || !('spreadsheet' in cfg) || cfg.spreadsheet.sheet || exchangeFormat(filePath) !== 'xlsx') return cfg;
    let sheet: string | null = null;
    try {
      const read = readExchange(filePath, false);
      sheet = read ? (read.workbook?.sheet ?? null) : DEFAULT_SHEET_NAME;
    } catch {
      sheet = null;
    }
    return sheet ? { spreadsheet: { ...cfg.spreadsheet, sheet } } : cfg;
  }

  create(p: {
    projectId: string;
    kind: ConnectorKind;
    label: string;
    filePath?: string | undefined;
    remote?: RemoteConfig | undefined;
    spreadsheet?: SpreadsheetConfig | undefined;
    calendar?: CalendarConfig | undefined;
  }): ConnectorSummary {
    const id = newId();
    const remote = p.remote ?? null;
    if (remote && p.filePath) throw new PosError('VALIDATION', 'Une connexion utilise un fichier local ou un serveur, pas les deux.');
    if (!remote && !p.filePath) throw new PosError('VALIDATION', 'Choisissez le fichier d’échange, ou décrivez le serveur.');
    // Seul un connecteur testé est choisi (R-26) et seule une forme traitée par la version est rangée : règle d'usage
    // (tranche CF0, `usable.ts`), qui remplace le seul contrôle de l'entrée du catalogue ; motif précis rendu.
    const problem = usageProblem(p.kind, remote, { ...(p.spreadsheet ? { spreadsheet: p.spreadsheet } : {}), ...(p.calendar ? { calendar: p.calendar } : {}) }, this.usage);
    if (problem) throw new PosError('VALIDATION', problem);
    const filePath = remote ? remote.url.trim() : p.filePath!;
    const storedRemote = remote ? { ...remote, url: remote.url.trim() } : null;
    this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      const cfg = this.withSheet(this.configOf(p.kind, p), filePath, storedRemote);
      this.validate(project, p.kind, filePath, cfg, null, storedRemote);
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO connector_connections (id, project_id, kind, label, file_path, config, rev, created_at, created_by, updated_at, updated_by, transport, remote)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
        id,
        project.id,
        p.kind,
        p.label.trim(),
        filePath,
        JSON.stringify(cfg),
        now,
        who,
        now,
        who,
        storedRemote ? 'webdav' : 'file',
        storedRemote ? JSON.stringify(storedRemote) : null,
      );
      this.s.record({
        projectId: project.id,
        entityKind: CONNECTOR_ENTITY,
        entityId: id,
        action: 'created',
        data: {
          ref: 'Connecteur',
          title: p.label.trim(),
          summary: `Connexion « ${p.label.trim()} » créée (${p.kind === 'spreadsheet' ? 'tableur d’échange' : 'agenda'} : ${fileNameOf(filePath)}${storedRemote ? ` sur le serveur ${hostOf(filePath)}` : ''})`,
          config: cfg,
          // Nom du fichier seulement : le chemin complet est propre au poste et l'historique est commun (MC88-M-3).
          fileName: fileNameOf(filePath),
        },
      });
    });
    return this.get(id);
  }

  update(p: {
    id: string;
    rev: number;
    label?: string | undefined;
    filePath?: string | undefined;
    remote?: RemoteConfig | undefined;
    spreadsheet?: SpreadsheetConfig | undefined;
    calendar?: CalendarConfig | undefined;
  }): ConnectorSummary {
    let dropSecret = false;
    this.s.tx(() => {
      const r = this.row(p.id);
      if (r.transport === 'webdav' ? p.filePath !== undefined : p.remote !== undefined) {
        throw new PosError('VALIDATION', 'Le transport d’une connexion ne change pas (fichier local ou serveur) : créez une nouvelle connexion.');
      }
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se modifie plus.');
      const project = this.s.projects.get(r.project_id);
      this.s.projects.assertWritable(project);
      const before = this.config(r);
      let cfg = p.spreadsheet || p.calendar ? this.configOf(r.kind, p) : before;
      if ('calendar' in cfg && 'calendar' in before) {
        const oldIncoming = incomingCalendar(before), nextIncoming = incomingCalendar(cfg);
        if ((!!oldIncoming !== !!nextIncoming || oldIncoming?.typeKey !== nextIncoming?.typeKey) &&
          (this.lastSync(r.id, 'applied') || this.s.db.get('SELECT 1 FROM connector_links WHERE connection_id = ? LIMIT 1', r.id))) {
          throw new PosError('VALIDATION', 'Le sens et le type d’un agenda déjà synchronisé ne changent pas : créez une nouvelle connexion.');
        }
        if (nextIncoming && oldIncoming?.typeKey === nextIncoming.typeKey && nextIncoming.valueMappings === undefined && oldIncoming?.valueMappings) {
          cfg = { calendar: { ...nextIncoming, valueMappings: oldIncoming.valueMappings } };
        }
      }
      // Correspondances de valeurs (NOUVEAU-J-6) : une modification qui ne les mentionne pas les garde ; seule une
      // modification qui fournit `valueMappings` les remplace (un objet vide les retire explicitement).
      if ('spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.valueMappings === undefined && before.spreadsheet.valueMappings && cfg.spreadsheet.typeKey === before.spreadsheet.typeKey) {
        cfg = { spreadsheet: { ...cfg.spreadsheet, valueMappings: before.spreadsheet.valueMappings } };
      }
      if ('spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.typeKey !== before.spreadsheet.typeKey && this.lastSync(r.id, 'applied')) {
        throw new PosError('VALIDATION', 'Le type d’objet d’une connexion déjà synchronisée ne change pas : créez une nouvelle connexion.');
      }
      const remote = p.remote ? { ...p.remote, url: p.remote.url.trim() } : this.remoteOf(r);
      const previousRemote = this.remoteOf(r);
      // Genre d'une connexion déjà synchronisée (D-CF-12 ; CF-Ta, relecture 2 de la construction, défaut 1) : une source garde
      // ses bases en empreinte, un fichier en clair ; passer de l'un à l'autre ferait comparer des valeurs à des empreintes
      // (« tout a changé »). Même règle que le sens et le type d'un agenda.
      if (isSourceKind(previousRemote?.kind) !== isSourceKind(remote?.kind) &&
        (this.lastSync(r.id, 'applied') || this.s.db.get('SELECT 1 FROM connector_links WHERE connection_id = ? LIMIT 1', r.id))) {
        throw new PosError('VALIDATION', 'Le genre d’une connexion déjà synchronisée ne change pas (source d’enregistrements ou fichier) : créez une nouvelle connexion.');
      }
      // Le secret ne suit jamais un changement d'hôte (ou d'identifiant) sans être ressaisi (revue du moment C, m2).
      dropSecret = !!previousRemote && !!remote && (originOf(previousRemote.url) !== originOf(remote.url) || accountOf(previousRemote) !== accountOf(remote));
      // Règle d'usage (tranche CF0) sur les valeurs **après fusion** avec la connexion rangée : une modification qui
      // corrige une forme rangée invalide est acceptée ; une modification qui la laisse invalide, même d'un libellé, est
      // refusée. La configuration rangée est relue telle quelle (JSON de la base, jamais validé à la lecture).
      const mergedRemote = p.remote ? remote : r.transport === 'webdav' ? (parseJson<unknown>(r.remote ?? 'null', null) ?? {}) : null;
      const mergedConfig = p.spreadsheet || p.calendar ? cfg : parseJson<unknown>(r.config, null);
      const problem = usageProblem(r.kind, mergedRemote, mergedConfig, this.usage);
      if (problem) throw new PosError('VALIDATION', problem);
      const filePath = remote ? remote.url : (p.filePath ?? r.file_path);
      const label = p.label?.trim() ?? r.label;
      cfg = this.withSheet(cfg, filePath, remote);
      this.validate(project, r.kind, filePath, cfg, r.id, remote);
      this.s.db.run(
        'UPDATE connector_connections SET label = ?, file_path = ?, config = ?, remote = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
        label,
        filePath,
        JSON.stringify(cfg),
        remote ? JSON.stringify(remote) : null,
        this.s.now(),
        this.s.actor.name,
        r.id,
      );
      // Type changé (connexion jamais synchronisée) : les correspondances de valeurs de l'ancien type ne s'appliquent plus.
      const droppedValueMappings =
        'spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.typeKey !== before.spreadsheet.typeKey && !!before.spreadsheet.valueMappings && Object.keys(before.spreadsheet.valueMappings).length > 0 && !cfg.spreadsheet.valueMappings;
      const what = [
        label !== r.label ? 'nom' : null,
        filePath !== r.file_path ? 'fichier' : null,
        JSON.stringify(cfg) !== JSON.stringify(before) ? 'correspondances' : null,
        droppedValueMappings ? 'correspondances de valeurs de l’ancien type retirées' : null,
        dropSecret && this.storedSecret(r.id) !== null ? 'serveur ou identifiant changé : secret effacé du coffre, à ressaisir' : null,
      ].filter(Boolean);
      this.s.record({
        projectId: r.project_id,
        entityKind: CONNECTOR_ENTITY,
        entityId: r.id,
        action: 'updated',
        data: { ref: 'Connecteur', title: label, summary: `Connexion « ${label} » modifiée${what.length ? ` (${what.join(', ')})` : ''}`, config: cfg, fileName: fileNameOf(filePath) },
      });
    });
    if (dropSecret) {
      try {
        this.secrets.delete(`connectors/${p.id}`);
      } catch {
        /* coffre illisible : le secret n'est plus utilisé avec la nouvelle adresse */
      }
    }
    return this.get(p.id);
  }

  archive(p: { id: string; rev: number; reason: string }): ConnectorSummary {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) return;
      const now = this.s.now();
      this.s.db.run(
        'UPDATE connector_connections SET archived_at = ?, archived_by = ?, archive_reason = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
        now,
        this.s.actor.name,
        p.reason.trim(),
        now,
        this.s.actor.name,
        r.id,
      );
      this.s.record({
        projectId: r.project_id,
        entityKind: CONNECTOR_ENTITY,
        entityId: r.id,
        action: 'archived',
        data: { ref: 'Connecteur', title: r.label, summary: `Connexion « ${r.label} » retirée — motif : « ${p.reason.trim()} » (objets, fichier et historique conservés)`, reason: p.reason.trim() },
      });
    });
    try {
      this.secrets.delete(`connectors/${p.id}`);
      this.secrets.delete(linkKeyName(p.id));
    } catch {
      /* coffre illisible : la connexion reste retirée, le secret ne sert plus */
    }
    return this.get(p.id);
  }

  /* -------------------------------------------------------------------------------- Préparation */

  inspect(p: { projectId: string; typeKey: string; filePath?: string | undefined; sheet?: string | undefined; sourceKind?: 'spreadsheet' | 'calendar' | undefined }): ConnectorInspection {
    const project = this.s.projects.get(p.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, p.typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${p.typeKey} » n’existe pas dans la méthode du projet.`);
    const targets = connectorTargets(def, type);
    const problems: string[] = [];
    let file: ConnectorInspection['file'] = null;
    if (p.sourceKind === 'calendar') {
      const headers = icsTable('').table.headers;
      let hasStatus = false;
      if (p.sheet) problems.push('Un agenda ne contient pas de feuille de calcul.');
      if (p.filePath) {
        try {
          const read = readIncomingCalendar(p.filePath);
          problems.push(...read.problems);
          hasStatus = read.table.rows.some((r) => !!r.cells[7]);
          file = { path: p.filePath, exists: true, format: 'ics', headers, dataRows: read.table.rows.length, sheets: [], sheet: null };
        } catch (e) { problems.push(...errorMessages(e)); }
      }
      const suggested = suggestMapping(headers, importTargets(def, type));
      const fields = headers.map((column, i) => ({ column, target: suggested[i]!, master: 'file' as const }))
        .filter((f) => f.column !== 'UID' && f.target !== '' && f.target !== 'ref' && (f.target !== 'state' || hasStatus));
      return { type: { key: type.key, label: type.label }, targets, file,
        suggestion: { typeKey: type.key, idColumn: 'UID', fields }, problems };
    }
    let suggestion: SpreadsheetConfig = {
      typeKey: type.key,
      idColumn: 'Référence',
      fields: targets.map((t) => ({ target: t.key, column: t.label, master: 'project' as const })),
    };
    if (p.filePath) {
      try {
        // En-tête reconnu sous une éventuelle ligne de titre : libellés des champs et colonne des références proposée.
        const read = readExchange(p.filePath, false, p.sheet, ['Référence', ...importTargets(def, type).map((t) => t.label)]);
        file = {
          path: p.filePath,
          exists: !!read,
          format: read?.format ?? exchangeFormat(p.filePath) ?? 'csv',
          headers: read?.table.headers ?? [],
          dataRows: read?.table.rows.length ?? 0,
          sheets: read?.workbook?.sheets ?? [],
          sheet: read?.workbook?.sheet ?? null,
        };
        if (read && read.table.headers.length) {
          const suggested = suggestMapping(read.table.headers, importTargets(def, type));
          const idColumn = read.table.headers[suggested.indexOf('ref')] ?? 'Référence';
          const fields = read.table.headers
            .map((h, i) => ({ target: suggested[i]!, column: h, master: 'project' as const }))
            .filter((f) => f.target !== '' && f.target !== 'ref');
          suggestion = { typeKey: type.key, idColumn, fields };
          if (!fields.some((f) => f.target === 'title')) problems.push('Aucune colonne n’a été reconnue comme titre : associez-en une.');
        }
      } catch (e) {
        problems.push(...errorMessages(e));
      }
    }
    return { type: { key: type.key, label: type.label }, targets, file, suggestion, problems };
  }

  /* ------------------------------------------------------------------------------------ Analyse */

  private analyseFull(id: string, choices: SyncChoices, snap?: Snapshot, account?: WriteAccount): Analysis {
    const conn = this.row(id);
    // Règle d'usage refaite à chaque analyse, donc à chaque application (fichier local compris).
    this.assertUsable(conn);
    const writer = account ?? { accountId: this.s.actor.id, accountName: this.s.actor.name };
    const remote = conn.transport === 'webdav';
    if (remote && !snap) throw new PosError('INTERNAL', 'Connexion réseau : le fichier distant doit être lu avant l’analyse.');
    const snapError = snap && 'error' in snap ? snap.error : null;
    const snapBytes = snap && 'bytes' in snap ? snap.bytes : null;
    // Source d'enregistrements (CF1a) : tableau lu par le module de la source, en lecture seule.
    const isSrc = this.isSource(conn);
    const reading = snap && 'source' in snap ? snap.source : null;
    if (conn.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se synchronise plus.');
    const project = this.s.projects.get(conn.project_id);
    const def = this.s.projects.methodOf(project);
    const items = this.s.items.list({ projectId: project.id, includeDeleted: true });
    const links = this.s.db.all<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', id);
    // Source (CF-Ta) : état du coffre jugé à chaque analyse, avant l'examen de la lecture ; une clé n'est tirée que sur une
    // lecture réussie. Hors des sources, ni clé ni empreinte.
    const fingerprint = isSrc ? this.linkFingerprint(conn, links, reading !== null) : undefined;
    const lastApplied = this.lastSync(id, 'applied');
    const first = !lastApplied;
    const cfg = this.config(conn);
    const incoming = incomingCalendar(cfg);
    if (incoming && remote) throw new PosError('VALIDATION', INCOMING_MANUAL);
    const summary = this.summary(conn);
    const fileName = fileNameOf(conn.file_path);
    const writable = project.status === 'active';
    // Contrôle refait à chaque analyse (donc à chaque application) : le dossier a pu changer depuis la création.
    const insideWorkspace = !remote && isWithinDirectory(this.s.info.directory, conn.file_path)
      ? ['Le fichier d’échange se trouve désormais dans le dossier de l’espace (lien ou dossier déplacé) : rien n’est écrit. Choisissez un fichier hors de l’espace.']
      : [];
    let result: Analysis;

    if ('spreadsheet' in cfg || incoming) {
      const config = incoming ? calendarSheet(incoming) : ('spreadsheet' in cfg ? cfg.spreadsheet : null)!;
      const type = findType(def, config.typeKey);
      if (!type) throw new PosError('VALIDATION', `Le type « ${config.typeKey} » n’existe plus dans la méthode du projet.`);
      let file: ExchangeFile | null = null;
      let agenda: ReturnType<typeof readIncomingCalendar> | null = null;
      const problems: string[] = [];
      const format: ExchangeFormat = exchangeFormat(conn.file_path) ?? 'csv';
      if (incoming) {
        try { agenda = readIncomingCalendar(conn.file_path); problems.push(...agenda.problems); }
        catch (e) { problems.push(...errorMessages(e)); }
      } else if (isSrc) {
        if (snapError) problems.push(snapError);
        else if (!reading) throw new PosError('INTERNAL', 'Source d’enregistrements : elle doit être lue avant l’analyse.');
      } else if (format === 'xlsx' && !config.sheet) {
        problems.push('Choisissez la feuille synchronisée du classeur (« Modifier » la connexion) : sans elle, un changement d’ordre des onglets ferait synchroniser une autre feuille.');
      } else {
        try {
          const expected = [config.idColumn, ...config.fields.map((f) => f.column)];
          if (snapError) problems.push(snapError);
          else file = remote ? readExchangeBytes(snapBytes, format, !first, config.sheet, expected) : readExchange(conn.file_path, !first, config.sheet, expected);
        } catch (e) {
          problems.push(...errorMessages(e));
        }
      }
      const plan = planSheetSync({
        def,
        type,
        config,
        ...(incoming ? { mode: 'calendar-incoming' as const, cancelledKeys: new Set(agenda?.table.rows.filter((r) => r.cells[7]?.toUpperCase() === 'CANCELLED').map((r) => r.cells[0]!) ?? []) } : {}),
        ...(isSrc ? { mode: 'incoming' as const } : {}),
        ...(fingerprint ? { fingerprint } : {}),
        table: problems.length ? { headers: [], headerLine: 0, rows: [], emptyLines: 0, issues: [] } : agenda?.table ?? reading?.table ?? file?.table ?? null,
        unreadable: problems.length > 0,
        items,
        links: links.map((l) => ({ itemId: l.item_id!, rowKey: l.row_key ?? '', base: parseJson<SheetLink['base']>(l.base, {}) })),
        // Outil connecté remplacé (D-310 Q9) : un objet encore suivi par une autre connexion active n'est pas rapproché par titre.
        ...(isSrc ? { followedElsewhere: this.followedElsewhere(conn) } : {}),
        projectLinks: this.s.links.list({ projectId: project.id }),
        first,
        choices,
        projectWritable: writable,
        fileName,
        currentPhase: project.currentPhase,
      });
      const allProblems = [...insideWorkspace, ...problems, ...plan.problems];
      const rows = allProblems.length ? [] : plan.rows;
      const warnings = [...plan.warnings];
      if (incoming) warnings.push('Agenda entrant : fichier conservé à l’identique, seuls les champs associés sont repris. Dates civiles, heures et fuseaux restent distincts ; fin de journée entière exclusive. Récurrences refusées. Annulations et disparitions signalées sans supprimer ni modifier l’objet.');
      if (isSrc) warnings.push('Source entrante, en lecture seule : rien n’est jamais écrit dans l’outil ; seuls les champs associés sont repris. Un enregistrement absent de la source est signalé, jamais supprimé.');
      // Cellules des colonnes reliées coupées à la lecture (relecture 2, défaut 7) : signalées, jamais en silence ; une
      // différence au-delà de la coupure ne se voit pas. L'avertissement reste hors de l'empreinte d'application (relecture
      // 3, défaut 2) : seules les données lues y entrent.
      const cutWarning = isSrc && reading && reading.cut > 0 ? `Source : ${plural(reading.cut, 'valeur de plus de', 'valeurs de plus de')} ${formatCount(SOURCE_CELL_MAX)} caractères ${reading.cut > 1 ? 'coupées' : 'coupée'} à la lecture ; une modification au-delà de cette longueur n’est pas vue.` : null;
      if (cutWarning) warnings.push(cutWarning);
      // Décision d'accès des écritures (D3-3, P31-15) : la simulation des écritures du noyau, au nom du compte de
      // l'opération, présente chaque refus sur sa ligne ; une ligne refusée n'est ni appliquée ni réécrite.
      // CF-E1a (R5 borné) : une seule simulation des écritures du noyau (refus d'accès, références obtenues par les
      // créations) ; le contrôle des créations (R5) puis R4 sont calculés ensuite, sans réécrire en base.
      const made = new Map<string, string>();
      const refused = this.refusals(conn, project, type, rows, writer, made);
      let touched = false;
      // Compte partiel (CONN-S2a) : aucune création par un connecteur dans un type que le compte ne lit pas en entier ;
      // le refus précis de la décision d'accès, s'il existe, garde la priorité.
      const partial = rows.some((r) => r.op?.kind === 'create') && this.partialFor(project.id, type.key, writer);
      for (const row of rows) {
        let why = refused.get(row.id);
        if (why) why = `Écriture refusée pour le compte « ${writer.accountName} » : ${why}`;
        else if (partial && row.op?.kind === 'create') {
          made.delete(row.id);
          why = PARTIAL_CREATE_REFUSED;
        }
        if (!why) continue;
        touched = true;
        row.errors.push(why);
        row.status = 'error';
        row.op = null;
        row.fileOp = null;
        row.linkOp = null;
        row.decisionTaken = false;
      }
      const idIdxNow = file?.table && !incoming ? columnIndex(file.table.headers, config.idColumn) : -1;
      if (file?.table && idIdxNow >= 0) {
        const clashes = settleCreations(file.table, idIdxNow, rows, made);
        if (clashes.length) touched = true;
        if (touched) settleReferences(file.table, idIdxNow, rows);
        explainCreationClashes(rows, clashes);
      }
      const counts = touched ? countRows(rows) : plan.counts;
      const decisionsTaken = touched ? rows.filter((r) => r.decisionTaken).length : plan.decisionsTaken;
      // Blocages dus au classeur (cellule calculée) : les lignes restent affichées, pour changer une décision (NOUVEAU-D-3).
      const fileProblems: string[] = [];
      let encodingNote: string | null = null;
      if (file?.workbook?.blankTail && rows.some((r) => r.fileOp)) {
        // Feuille coupée à fin vide (MC20-M-2) : réécriture refusée, présentée dans le plan (lignes affichées).
        fileProblems.push(truncatedSheetProblem(file.workbook));
      } else if (file && rows.some((r) => r.fileOp)) {
        // Réécritures qui ne tiennent pas à une cellule : montrées avant confirmation (C-J-6). Un objet créé est rendu
        // tel que le noyau le créera (valeurs par défaut, statut, phase ; NOUVEAU-J2-2).
        const byId = new Map(items.map((i) => [i.id, i]));
        const preview = this.renderSheet(def, type, config, format, file, rows, items, (r) => {
          if (r.itemId) return byId.get(r.itemId) ?? null;
          return r.op?.kind === 'create' ? predictedItem(def, type, r.op, project.currentPhase, 'X-0') : null;
        });
        encodingNote = preview.note;
        if (preview.note) warnings.push(`Réécriture de l’encodage : ${preview.note}.`);
        // Classeur (EC-30) : une cellule calculée n'est jamais remplacée ; l'analyse bloque avant toute confirmation.
        const sheetName = file.workbook?.sheet ?? '';
        if (preview.blocked.length) fileProblems.push(formulaProblem(sheetName, preview.blocked));
        for (const b of preview.blockedRows) fileProblems.push(removedRowProblem(sheetName, b.line, b.cells));
        if (format === 'xlsx' && preview.cleared.length) {
          warnings.push(
            `Classeur : ${preview.cleared.length === 1 ? `la ligne ${preview.cleared[0]} sera vidée` : `les lignes ${preview.cleared.join(', ')} seront vidées`} entièrement, colonnes non synchronisées comprises, sans décaler les suivantes.`,
          );
        }
        if (preview.tables > 0 && preview.appended > 0) {
          warnings.push('La feuille contient un tableau mis en forme : les lignes ajoutées le suivent sans l’étendre ; étendez-le depuis votre tableur si besoin.');
        }
      }
      const remoteSource = isSrc ? this.remoteOf(conn)?.source : undefined;
      result = {
        conn,
        project,
        def,
        items,
        // Source : empreinte de la forme canonique (identifiant et colonnes reliées), jamais des octets reçus.
        fileSha: agenda?.sha256 ?? reading?.sha256 ?? file?.sha256 ?? null,
        encodingNote,
        cutWarning,
        sheet: {
          type,
          config,
          file,
          rows,
          ...(incoming ? { incomingUids: agenda?.table.rows.map((r) => r.cells[0]!) ?? [], incomingKind: 'calendar' as const } : {}),
          ...(isSrc ? { incomingUids: reading?.table.rows.map((r) => r.cells[0]!) ?? [], incomingKind: 'source' as const } : {}),
          ...(fingerprint ? { fingerprint } : {}),
        },
        public: {
          connection: summary,
          ...(isSrc && reading
            ? { source: { kind: this.remoteOf(conn)!.kind as NonNullable<ConnectorAnalysis['source']>['kind'], descriptor: remoteSource ? { id: remoteSource.descriptor, version: remoteSource.version } : null, pages: reading.pages, records: reading.records, quotaRemaining: reading.quotaRemaining } }
            : {}),
          first,
          file: isSrc
            ? {
                // Forme tabulaire normalisée de la source : adresse de base, libellé du descripteur, forme canonique.
                path: conn.file_path,
                fileName: this.sourceLabel(conn),
                exists: !!reading,
                format: 'csv',
                sheet: null,
                size: reading?.size ?? null,
                sha256: reading?.sha256 ?? null,
                headers: reading?.table.headers ?? [],
                dataRows: reading?.table.rows.length ?? 0,
                changedOutside: false,
              }
            : {
            path: conn.file_path,
            fileName,
            exists: !!(agenda || file),
            format: incoming ? 'ics' : format,
            sheet: format === 'xlsx' ? (file?.workbook?.sheet ?? config.sheet ?? DEFAULT_SHEET_NAME) : null,
            size: agenda?.bytes.length ?? file?.size ?? null,
            sha256: agenda?.sha256 ?? file?.sha256 ?? null,
            headers: agenda?.table.headers ?? file?.table.headers ?? [],
            dataRows: agenda?.table.rows.length ?? file?.table.rows.length ?? 0,
            changedOutside: !!(lastApplied?.file_after && (agenda || file) && lastApplied.file_after !== (agenda?.sha256 ?? file?.sha256)),
          },
          rows: rows.map(publicRow),
          valueChoices: plan.valueChoices,
          counts: allProblems.length ? EMPTY_COUNTS : counts,
          decisionsTaken: allProblems.length ? 0 : decisionsTaken,
          problems: [...allProblems, ...fileProblems],
          warnings,
          // Un problème bloquant n'est jamais présenté comme « rien à synchroniser » (lignes vidées par le blocage).
          nothingToDo:
            allProblems.length === 0 &&
            fileProblems.length === 0 &&
            !first &&
            (!(incoming || isSrc) || rows.every((r) => r.status === 'unchanged')) &&
            rows.every((r) => !r.op && !r.fileOp && (!r.linkOp || r.linkOp.kind === 'set')) &&
            rows.every((r) => r.status === 'unchanged' || r.status === 'signal' || r.status === 'skip') &&
            rows.every((r) => r.kind !== 'matched' || !r.linkOp),
          fingerprint: '',
        },
      };
    } else {
      const config = cfg.calendar;
      if (config.direction === 'incoming') throw new PosError('INTERNAL', 'Configuration entrante sans plan.');
      const problems: string[] = [...insideWorkspace];
      if (!writable) problems.push('Ce projet est clôturé ou archivé : il est consultable mais plus modifiable, la synchronisation est impossible.');
      let bytes: Uint8Array | null = null;
      try {
        if (snapError) problems.push(snapError);
        else bytes = remote ? snapBytes : readBytes(conn.file_path);
      } catch (e) {
        problems.push(...errorMessages(e));
      }
      const fileSha = bytes ? this.stateSha(conn, bytes) : null;
      const previous = new Map(links.map((l) => [l.entry_key, parseJson<CalendarLinkBase>(l.base, { hash: '', sequence: 0, summary: '', date: '' })]));
      const plan = planCalendar({
        def,
        projectId: project.id,
        projectName: project.name,
        config,
        items,
        phases: def.phases.length ? this.s.phases.overview(project.id).phases : [],
        previous,
        // Mandat D-288, heures : heures des réunions (table du module réunions, lue en SQL, sans import inter-modules).
        meetingHours: new Map(
          this.s.db
            .all<MeetingHoursColumns & { meeting_id: string }>('SELECT meeting_id, start_time, end_time, time_zone FROM meeting_details WHERE project_id = ? AND start_time IS NOT NULL', project.id)
            .flatMap((r): [string, MeetingHours][] => {
              const h = meetingHoursOfRow(r);
              return h ? [[r.meeting_id, h]] : [];
            }),
        ),
      });
      const warnings: string[] = [];
      const changedOutside = !!(bytes && (lastApplied ? lastApplied.file_after !== fileSha : true));
      if (changedOutside) {
        warnings.push(
          lastApplied
            ? `Le fichier « ${fileName} » a été modifié hors de Project OS depuis le dernier export : Project OS est maître de l’agenda, il sera remplacé (la version actuelle est conservée dans l’espace).`
            : `Un fichier « ${fileName} » existe déjà à cet emplacement : il sera remplacé par l’agenda (la version actuelle est conservée dans l’espace).`,
        );
      }
      if (bytes && !problems.length) warnings.push(...this.agendaReport(conn, bytes, previous));
      const rows = problems.length ? [] : plan.rows;
      result = {
        conn,
        project,
        def,
        items,
        fileSha,
        calendar: { config, ics: (stamp) => buildIcs({ calendarName: config.calendarName, events: plan.events, stamp }), links: plan.links },
        public: {
          connection: summary,
          first,
          file: { path: conn.file_path, fileName, exists: !!bytes, format: 'ics', sheet: null, size: bytes?.length ?? null, sha256: fileSha, headers: [], dataRows: plan.events.length, changedOutside },
          rows,
          valueChoices: [],
          counts: {
            ...EMPTY_COUNTS,
            toFile: rows.filter((r) => r.status !== 'unchanged').length,
            unchanged: rows.filter((r) => r.status === 'unchanged').length,
          },
          decisionsTaken: 0,
          problems,
          warnings,
          nothingToDo: problems.length === 0 && !!bytes && !changedOutside && rows.every((r) => r.status === 'unchanged'),
          fingerprint: '',
        },
      };
    }
    // Source (CF1a) : rien n'est envoyé ni écrit vers l'outil ; la première lecture est rappelée avant confirmation.
    if (isSrc && result.public.problems.length === 0 && result.public.first) {
      result.public.warnings.unshift(`Première synchronisation avec l’outil ${hostOf(conn.file_path)} : lecture seule, rien n’y est écrit ; les objets lus ne sont créés dans le projet qu’après votre confirmation.`);
    } else if (remote && !isSrc && result.public.problems.length === 0) {
      // Première synchronisation d'une connexion réseau : l'hôte et l'envoi hors du poste sont rappelés avant confirmation (m3).
      const endpoint = checkEndpoint(conn.file_path, this.remoteOf(conn)?.allowInsecure ?? false);
      const notice = serverNotice({
        host: endpoint.host ?? conn.file_path,
        loopback: endpoint.loopback,
        insecure: endpoint.insecure,
        first: result.public.first,
        lastOrigin: lastApplied ? parseJson<{ origin?: string | null }>(lastApplied.details, {}).origin ?? null : null,
        origin: originOf(conn.file_path),
      });
      if (notice) result.public.warnings.unshift(notice);
    }
    // Empreinte d'application : l'analyse montrée, sauf les champs variables d'une lecture de source (quota restant,
    // nombre de pages), qui changent d'une requête à l'autre sans que les données changent (relecture v13, tour 3,
    // défaut 1) ; les enregistrements lus, eux, y entrent (forme canonique, lignes, nombre d'enregistrements). L'avertissement
    // de coupure n'y entre pas non plus (relecture 3, défaut 2) : il décrit la lecture, pas les données appliquées.
    const { fingerprint: _omit, connection: _c, source: readSource, ...shown } = result.public;
    const cutWarning = result.cutWarning ?? null;
    result.public.fingerprint = checksumOf({
      shown: readSource ? { ...shown, warnings: shown.warnings.filter((w) => w !== cutWarning), source: { kind: readSource.kind, descriptor: readSource.descriptor, records: readSource.records } } : shown,
      connection: [conn.id, conn.rev],
      file: result.fileSha,
      revisions: items.map((i) => [i.id, i.rev, i.deletedAt]),
      project: [project.id, project.rev, project.status],
      links: links.map((l) => [l.entry_key, l.base, l.row_key]),
    });
    return result;
  }

  /** Analyse d'une connexion à un fichier local (synchrone) ; une connexion réseau passe par `analyseAny`. */
  analyse(id: string, choices: SyncChoices = {}): ConnectorAnalysis {
    return this.analyseFull(id, choices).public;
  }

  /* -------------------------------------------------------------------------------- Application */

  /** Application confirmée (défaut) ou par politique, quel que soit le transport. */
  async applyAny(p: ApplyParams, mode: 'confirmed' | 'policy' = 'confirmed'): Promise<ConnectorSyncDetail> {
    const conn = this.row(p.id);
    // Avant toute lecture du serveur (la relecture de `applyRemote`) : règle d'usage (tranche CF0).
    this.assertUsable(conn);
    if (conn.transport !== 'webdav') return this.applyCore(p, { mode });
    return this.applyRemote(p, conn, mode);
  }

  /** Application confirmée d'une connexion à un fichier local. */
  apply(p: ApplyParams): ConnectorSyncDetail {
    return this.applyCore(p, { mode: 'confirmed' });
  }

  /**
   * Application distante en deux temps (voir l'en-tête) : passage à blanc, PUT conditionnel, application refaite et
   * comparée ; un échec après le PUT remet la version précédente sur le serveur (ou trace pourquoi c'est impossible).
   */
  private async applyRemote(p: ApplyParams, conn: ConnectionRow, mode: 'confirmed' | 'policy'): Promise<ConnectorSyncDetail> {
    if (this.inFlight.has(conn.id)) throw new PosError('CONFLICT', 'Une synchronisation de cette connexion est déjà en cours : attendez sa fin, puis relancez l’analyse.');
    this.inFlight.add(conn.id);
    try {
      const remote = this.remoteOf(conn)!;
      const secret = this.secretOf(conn);
      const snap = await this.snapshot(conn);
      // S35-c : la lecture de l'outil a échoué au moment d'appliquer : l'échec est inscrit à l'historique, avec sa cause.
      if (snap && 'error' in snap) this.recordReadFailure(conn, snap, mode);
      let dry: DryRun | null = null;
      try {
        this.applyCore(p, { mode, snapshot: snap!, dryRun: true });
      } catch (e) {
        if (!(e instanceof DryRun)) throw e;
        dry = e;
      }
      if (!dry || !snap || 'error' in snap) throw new PosError('INTERNAL', 'Préparation de la synchronisation distante impossible : rien n’a été modifié.');
      // Source (CF1a) : jamais d'écriture vers l'outil ; le passage à blanc doit rendre « rien à écrire ». L'application
      // se fait alors comme pour un fichier local (rien à remettre en état sur le serveur), sur la source relue.
      if ('source' in snap) {
        if (dry.content !== null) throw new PosError('INTERNAL', 'Écriture vers une source refusée : rien n’a été modifié.');
        return this.applyCore(p, { mode, snapshot: snap, expectContent: null, stamp: dry.stamp });
      }
      let writtenEtag: string | null = null;
      if (dry.content) {
        try {
          writtenEtag = await remotePut(remote, secret, dry.content, snap);
        } catch (e) {
          // Rien n'a été écrit sur le serveur ni dans le projet : l'échec est tracé avec sa cause.
          this.recordFailure(dry.analysis, newId(), errorMessages(e).join(' ; '), null, this.howOf(conn, mode), e);
          throw e;
        }
      }
      try {
        return this.applyCore(p, { mode, snapshot: snap, expectContent: dry.content, stamp: dry.stamp, deferFailure: true });
      } catch (e) {
        // Tout échec après le PUT (analyse changée, écriture du noyau refusée…) : remise en état du fichier distant.
        const deferred = e instanceof DeferredFailure ? e : null;
        const error = deferred ? deferred.error : e;
        const analysis = deferred?.analysis ?? dry.analysis;
        const syncId = deferred?.syncId ?? newId();
        const previousCopy = deferred?.previousCopy ?? null;
        const cause = errorMessages(error).join(' ; ');
        const why = dry.content ? await remoteRestore(remote, secret, snap, dry.content, writtenEtag) : null;
        if (!why) {
          if (previousCopy) rmSync(dirname(previousCopy), { recursive: true, force: true });
          this.recordFailure(analysis, syncId, cause, null, this.howOf(conn, mode), error);
          throw PosError.is(error) ? error : new PosError('INTERNAL', `La synchronisation a échoué : ${cause}. Rien n’a été modifié.`);
        }
        const message = `La synchronisation a échoué après l’écriture du fichier distant : ${cause}. Project OS n’a pas été modifié, mais le fichier « ${fileNameOf(conn.file_path)} » ${'bytes' in snap && snap.bytes ? 'a été réécrit' : 'a été créé'} sur le serveur et ${why}${previousCopy ? ` ; la version précédente est conservée dans l’espace : ${this.relativeCopy(previousCopy)}` : ''}.`;
        this.recordFailure(analysis, syncId, message, { fileAfter: this.stateSha(conn, dry.content!), previousCopy: previousCopy ? this.relativeCopy(previousCopy) : null }, this.howOf(conn, mode), error);
        throw new PosError('INTERNAL', message);
      }
    } finally {
      this.inFlight.delete(conn.id);
    }
  }

  private applyCore(p: ApplyParams, io: ApplyIo): ConnectorSyncDetail {
    if (io.mode !== 'confirmed' && incomingCalendar(this.config(this.row(p.id)))) throw new PosError('VALIDATION', INCOMING_MANUAL);
    if (io.mode !== 'confirmed' && this.isSource(this.row(p.id))) throw new PosError('VALIDATION', SOURCE_MANUAL);
    const a = this.analyseFull(p.id, p.choices ?? {}, io.snapshot, this.writeAccount(this.row(p.id), io.mode));
    const pub = a.public;
    if (pub.problems.length) throw new PosError('VALIDATION', 'La synchronisation ne peut pas être appliquée.', pub.problems.map((message) => ({ message })));
    if (pub.fingerprint !== p.fingerprint) {
      throw new PosError('CONFLICT', 'Le fichier, les objets du projet ou la connexion ont changé depuis l’analyse : rien n’a été modifié. Vérifiez la nouvelle analyse puis confirmez à nouveau.');
    }
    const stored = this.storedPolicy(a.conn);
    if (io.mode === 'policy') {
      // Défense en profondeur : la politique est revérifiée sur l'analyse exactement appliquée.
      const verdict = policyVerdict(pub, stored ?? { mode: 'confirm' }, { network: a.conn.transport === 'webdav', scopeCurrent: !!stored && stored.scope === this.scopeOf(a.conn), ...verdictCounts(a) });
      if (!verdict.allowed) throw new PosError('VALIDATION', 'La politique de la connexion n’autorise pas cette synchronisation : confirmez-la après analyse.', verdict.reasons.map((message) => ({ message })));
    } else if (pub.decisionsTaken > 0 && p.confirmDecisionsTaken !== true) {
      throw new PosError('VALIDATION', `${plural(pub.decisionsTaken, 'décision arrive', 'décisions arrivent')} dans un état terminé : cochez la confirmation distincte avant d’appliquer. Rien n’a été modifié.`);
    }
    const remote = a.conn.transport === 'webdav';
    const stamp = io.stamp ?? this.s.now();
    const syncId = newId();
    const decisionConfirmation = pub.decisionsTaken > 0 ? { count: pub.decisionsTaken, confirmedBy: this.s.actor.name, confirmedAt: this.s.now() } : null;
    const backupAbs = join(this.s.info.directory, 'files', 'connectors', a.conn.id, backupFileName(syncId, pathPart(a.conn.file_path)));
    const policyApplied = io.mode === 'policy' && stored ? { configuredBy: stored.configuredBy, configuredAt: stored.configuredAt } : null;
    let written: ReturnType<typeof writeExchange> | null = null;
    let remoteCopy: string | null = null;
    const account = this.writeAccount(a.conn, io.mode);
    try {
      // Écritures au nom du compte de l'opération (D3-3) : un refus imprévu à l'analyse garde son code FORBIDDEN.
      this.s.runServiceOperation({ kind: 'connector', operationId: syncId, ...account }, () => this.s.tx(() => {
        const rows = a.sheet ? this.applySheet(a, syncId) : this.applyCalendar(a, syncId);
        // CF-E1a (R6, contrôle final) : l'application n'écrit jamais une référence déjà portée par une autre ligne du fichier.
        if (a.sheet && !a.sheet.incomingUids) {
          const dup = writtenDuplicateKeys(a.sheet.file?.table ?? null, a.sheet.config, rows as PlannedSheetRow[]);
          if (dup.length) throw new PosError('CONFLICT', `La référence ${dup.join(', ')} figurerait sur plusieurs lignes du fichier après l’application : rien n’a été modifié. Relancez l’analyse.`);
        }
        const counts = pub.counts;
        const pending = rows.reduce((n, r) => n + r.changes.filter((c) => c.direction === 'conflict' && (c.resolution === null || c.resolution === 'ignore')).length, 0);
        // Le fichier, en dernier.
        let fileAfter: string | null = null;
        let previousCopy: string | null = null;
        const rendered = a.sheet && !a.sheet.incomingUids ? this.sheetContent(a, rows as PlannedSheetRow[], new Date(stamp)) : null;
        if (rendered && (rendered.blocked.length || rendered.blockedRows.length)) {
          const sheetName = a.sheet!.file?.workbook?.sheet ?? '';
          throw new PosError('VALIDATION', 'La synchronisation ne peut pas être appliquée.', [
            ...(rendered.blocked.length ? [{ message: formulaProblem(sheetName, rendered.blocked) }] : []),
            ...rendered.blockedRows.map((b) => ({ message: removedRowProblem(sheetName, b.line, b.cells) })),
          ]);
        }
        if (rendered && rendered.note !== (a.encodingNote ?? null)) {
          throw new PosError('CONFLICT', `L’encodage du fichier réécrit diffère de celui annoncé par l’analyse${rendered.note ? ` (${rendered.note})` : ''} : rien n’a été modifié. Relancez l’analyse.`);
        }
        const content = a.sheet ? (rendered?.bytes ?? null) : new TextEncoder().encode(a.calendar!.ics(stamp));
        const toWrite = content !== null && (a.calendar ? !pub.nothingToDo : true) ? content : null;
        // Une source entrante peut changer pendant les écritures du noyau : le dernier contrôle reste dans la transaction.
        if (a.sheet?.incomingKind === 'calendar' && readIncomingCalendar(a.conn.file_path).sha256 !== a.fileSha) throw new PosError('CONFLICT', 'L’agenda a changé pendant la synchronisation : rien n’a été modifié dans le projet.');
        if (io.dryRun) throw new DryRun(toWrite, a, stamp);
        if (toWrite !== null) {
          if (remote) {
            // Le fichier distant a déjà été écrit (PUT conditionnel) : il doit être exactement ce contenu.
            if (!io.expectContent || !sameBytes(toWrite, io.expectContent)) {
              throw new PosError('CONFLICT', 'Le projet a changé pendant l’écriture du fichier distant : rien n’a été modifié dans le projet. Relancez l’analyse.');
            }
            const before = io.snapshot && 'bytes' in io.snapshot ? io.snapshot.bytes : null;
            if (before) {
              mkdirSync(dirname(backupAbs), { recursive: true });
              writeFileSync(backupAbs, before);
              remoteCopy = backupAbs;
              previousCopy = this.relativeCopy(backupAbs);
            }
            fileAfter = this.stateSha(a.conn, toWrite);
          } else {
            written = writeExchange(a.conn.file_path, toWrite, a.fileSha, backupAbs);
            fileAfter = written.sha256;
            previousCopy = written.previousCopy ? this.relativeCopy(written.previousCopy) : null;
          }
        } else if (remote && io.expectContent) {
          throw new PosError('CONFLICT', 'Le projet a changé pendant l’écriture du fichier distant : rien n’a été modifié dans le projet. Relancez l’analyse.');
        }
        this.insertSync({
          id: syncId,
          connection_id: a.conn.id,
          project_id: a.project.id,
          at: this.s.now(),
          by_name: this.s.actor.name,
          outcome: 'applied',
          error: null,
          file_name: a.public.file.fileName,
          file_before: a.fileSha,
          file_after: fileAfter ?? a.fileSha,
          previous_copy: previousCopy,
          counts: JSON.stringify(counts),
          pending_conflicts: pending,
          details: JSON.stringify(
            a.sheet?.incomingKind === 'source'
              ? { rows: this.withheldRows(rows.map(publicRow), a), warnings: pub.warnings, origin: remote ? originOf(a.conn.file_path) : null, valuesWithheld: true }
              : { rows: rows.map(publicRow), warnings: pub.warnings, origin: remote ? originOf(a.conn.file_path) : null },
          ),
          decision_confirmation: decisionConfirmation ? JSON.stringify(decisionConfirmation) : null,
          mode: io.mode,
          policy: policyApplied ? JSON.stringify(policyApplied) : null,
        });
        this.s.record({
          projectId: a.project.id,
          entityKind: CONNECTOR_SYNC_ENTITY,
          entityId: syncId,
          action: 'created',
          data: {
            ref: 'Connecteur',
            title: a.conn.label,
            summary:
              this.summaryText(a, counts, pending) +
              (decisionConfirmation ? ` — dont ${plural(decisionConfirmation.count, 'décision arrivant', 'décisions arrivant')} dans un état terminé, confirmation distincte de ${decisionConfirmation.confirmedBy}` : '') +
              (policyApplied ? ` — appliquée sans confirmation selon la politique configurée par ${policyApplied.configuredBy} le ${policyApplied.configuredAt.slice(0, 10)}` : ''),
            connectionId: a.conn.id,
            counts,
            fileBefore: a.fileSha,
            fileAfter,
            mode: io.mode,
          },
          correlationId: syncId,
        });
      }));
    } catch (e) {
      if (e instanceof DryRun) throw e;
      if (io.deferFailure) throw new DeferredFailure(e, a, syncId, remoteCopy);
      if (remoteCopy) rmSync(dirname(remoteCopy), { recursive: true, force: true });
      // Le fichier n'a été renommé que si tout le reste a réussi ; si la validation de la transaction échoue ensuite,
      // la version précédente est remise en place.
      const w = written as ReturnType<typeof writeExchange> | null;
      const restoreError = w ? w.restore() : null;
      const cause = errorMessages(e).join(' ; ');
      if (w && restoreError) {
        // Le fichier a été réécrit et n'a pas pu être remis en place (NOUVEAU-J2-3) : le dire exactement, et tracer
        // l'empreinte écrite et la copie de la version précédente.
        const message = `La synchronisation a échoué après l’écriture du fichier : ${cause}. Project OS n’a pas été modifié, mais le fichier « ${fileNameOf(a.conn.file_path)} » ${w.previousCopy ? 'a été réécrit' : 'a été créé'} et ${restoreError}.`;
        this.recordFailure(a, syncId, message, { fileAfter: w.sha256, previousCopy: w.previousCopy ? this.relativeCopy(w.previousCopy) : null }, this.howOf(a.conn, io.mode), e);
        throw new PosError('INTERNAL', message);
      }
      this.recordFailure(a, syncId, cause, null, this.howOf(a.conn, io.mode), e);
      if (PosError.is(e)) throw e;
      throw new PosError('INTERNAL', `La synchronisation a échoué : ${cause}. Rien n’a été modifié.`);
    }
    return this.getSync(syncId);
  }

  private summaryText(a: Analysis, c: ConnectorSyncCounts, pending: number): string {
    const file = a.public.file.fileName;
    if (a.calendar) return `Agenda « ${a.conn.label} » exporté dans « ${file} » : ${plural(a.public.file.dataRows, 'événement', 'événements')}, ${plural(c.toFile, 'changement', 'changements')}`;
    return (
      `Synchronisation « ${a.conn.label} » (${file}) : ${plural(c.toProject, 'ligne reportée', 'lignes reportées')} dans le projet, ${c.toFile} dans le fichier, ` +
      `${plural(c.conflicts, 'conflit', 'conflits')}${pending ? ` dont ${pending} en attente` : ''}, ${c.errors} en erreur, ${plural(c.signals, 'signalée', 'signalées')}`
    );
  }

  /** Écritures d'une synchronisation de tableur par les services du noyau. Rend les lignes (objets créés compris). */
  private applySheet(a: Analysis, syncId: string): PlannedSheetRow[] {
    const { conn, sheet } = a;
    const created = new Map<string, Item>();
    for (const row of sheet!.rows) {
      if (!row.op) continue;
      try {
        // S35-a : identifiant de l'enregistrement dans l'outil, gardé dans la provenance d'un élément créé par une source.
        const uid = this.isSource(conn) && sheet!.incomingUids && row.fileIndex !== null ? sheet!.incomingUids[row.fileIndex] : undefined;
        this.writeSheetRow(conn, a.project, sheet!.type, row, syncId, created, uid);
      } catch (e) {
        const where = `${row.line ? `Ligne ${row.line}` : row.ref ?? row.title}${row.ref ? ` (${row.ref})` : ''}`;
        // Un refus de la décision d'accès garde son code (P31-15) : il n'est pas un conflit de données.
        if (PosError.is(e) && e.code === 'FORBIDDEN') throw new PosError('FORBIDDEN', `${where} : ${errorMessages(e).join(' ; ')}. Rien n’a été modifié ; relancez l’analyse.`, e.details);
        throw new PosError('CONFLICT', `${where} : ${errorMessages(e).join(' ; ')}. Rien n’a été modifié ; relancez l’analyse.`);
      }
    }
    // Dernier état synchronisé.
    const itemsNow = new Map(this.s.items.list({ projectId: a.project.id, includeDeleted: true }).map((i) => [i.id, i]));
    for (const row of sheet!.rows) {
      const link = row.linkOp;
      if (!link) continue;
      const item = created.get(row.id) ?? (row.itemId ? itemsNow.get(row.itemId) : undefined);
      if (!item) continue;
      if (link.kind === 'unlink') {
        this.s.db.run('DELETE FROM connector_links WHERE connection_id = ? AND entry_key = ?', conn.id, item.id);
        continue;
      }
      // Base reprise de l'objet : pour une source, en empreinte comme celle du planificateur.
      const fp = sheet!.fingerprint;
      const base: Record<string, TargetValue> =
        link.kind === 'set'
          ? link.base
          : Object.fromEntries(sheet!.config.fields.map((f) => [f.target, fp ? fp(f.target, itemValue(item, f.target)) : itemValue(item, f.target)]));
      const sourceUid = sheet!.incomingUids && row.fileIndex !== null ? sheet!.incomingUids[row.fileIndex] : undefined;
      if (sheet!.incomingUids && !sourceUid) throw new PosError('INTERNAL', 'UID absent du lien entrant : synchronisation annulée.');
      this.s.db.run(
        `INSERT INTO connector_links (connection_id, entry_key, item_id, row_key, base, sync_id) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (connection_id, entry_key) DO UPDATE SET row_key = excluded.row_key, base = excluded.base, sync_id = excluded.sync_id`,
        conn.id,
        sourceUid ?? item.id,
        item.id,
        sourceUid ?? item.ref,
        JSON.stringify(base),
        syncId,
      );
      if (created.has(row.id)) {
        row.itemId = item.id;
        row.ref = item.ref;
      }
    }
    return sheet!.rows;
  }

  /**
   * Le compte qui écrit est-il partiel pour ce type (CONN-S2a) ? Oui s'il ne lit pas sans condition tous les objets de ce
   * type dans le projet. Même critère que `ImportService.partialAccount` (`allOfType` de `imports/reads.ts`), refait ici
   * parce qu'un module n'importe pas un autre (`lint:boundaries`) : décision à blanc `items.get` au nom du compte qui
   * écrit (celui de la politique pour une application par politique), sans trace ; décision qui échoue : partiel.
   * Mode individuel (aucune décision installée) : tout est lu.
   */
  private partialFor(projectId: string, typeKey: string, account: WriteAccount): boolean {
    const operation = { kind: 'connector' as const, operationId: newId(), ...account };
    const ask = (target: ServiceWriteTarget) => this.s.checkServiceWrite({ operation, action: 'update', method: 'items.get', target }).allowed;
    try {
      return !(ask({ projectId }) || ask({ projectId, typeKey }));
    } catch {
      return true;
    }
  }

  /** Écritures du noyau d'une ligne (création, mise à jour, transitions, suppression). */
  private writeSheetRow(conn: ConnectionRow, project: Project, type: ObjectTypeDef, row: PlannedSheetRow, syncId: string, created: Map<string, Item>, externalKey?: string): void {
    const op = row.op!;
    const label = conn.label;
    const fileName = fileNameOf(conn.file_path);
    if (op.kind === 'create') {
      let item = this.s.items.create({
        projectId: project.id,
        typeKey: type.key,
        title: op.title,
        fields: op.fields,
        ...(op.phase !== undefined ? { phase: op.phase } : {}),
        // S35-a : outil nommé dans la provenance (libellé du descripteur d'une source, sinon nom de la connexion).
        origin: { kind: 'connector', connectionId: conn.id, syncId, sourceLabel: `connexion « ${label} », ${op.sourceLabel}`, tool: this.isSource(conn) ? this.sourceLabel(conn) : label, ...(externalKey ? { externalKey } : {}) },
        correlationId: syncId,
      });
      for (const to of op.path) item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Synchronisation confirmée de « ${label} » : statut repris de « ${fileName} »`, correlationId: syncId });
      created.set(row.id, item);
    } else if (op.kind === 'update') {
      let item = this.s.items.get(op.itemId);
      if (op.title !== undefined || Object.keys(op.fields).length || op.phase !== undefined) {
        item = this.s.items.update({
          id: item.id,
          rev: op.rev,
          correlationId: syncId,
          ...(op.title !== undefined ? { title: op.title } : {}),
          ...(Object.keys(op.fields).length ? { fields: op.fields } : {}),
          ...(op.phase !== undefined ? { phase: op.phase } : {}),
        });
      } else requireRev(item.rev, op.rev);
      for (const to of op.path) item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Synchronisation confirmée de « ${label} » : statut repris de « ${fileName} »`, correlationId: syncId });
    } else {
      this.s.items.delete({ id: op.itemId, rev: op.rev, correlationId: syncId });
    }
  }

  /**
   * Simulation des écritures d'une synchronisation, au nom du compte de l'opération, dans une transaction annulée
   * (P31-15) : un point de reprise isole chaque ligne ; seuls les refus de la décision d'accès (`FORBIDDEN`) sont
   * rendus (les autres erreurs restent celles de l'application). Sans décision installée (mode individuel), aucun refus.
   */
  private refusals(conn: ConnectionRow, project: Project, type: ObjectTypeDef, rows: PlannedSheetRow[], account: WriteAccount, made?: Map<string, string>): Map<string, string> {
    const out = new Map<string, string>();
    if (!rows.some((r) => r.op) || this.s.db.inTransaction) return out;
    const syncId = newId();
    try {
      this.s.runServiceOperation({ kind: 'connector', operationId: syncId, ...account }, () =>
        this.s.tx(() => {
          const created = new Map<string, Item>();
          for (const row of rows) {
            if (!row.op) continue;
            this.s.db.exec('SAVEPOINT connector_row');
            try {
              this.writeSheetRow(conn, project, type, row, syncId, created);
              this.s.db.exec('RELEASE connector_row');
              // CF-E1a (R5) : référence obtenue par la création, dans l'ordre d'application.
              const it = row.op.kind === 'create' ? created.get(row.id) : undefined;
              if (made && it) made.set(row.id, it.ref);
            } catch (e) {
              this.s.db.exec('ROLLBACK TO connector_row');
              this.s.db.exec('RELEASE connector_row');
              if (PosError.is(e) && e.code === 'FORBIDDEN') out.set(row.id, errorMessages(e).join(' ; '));
            }
          }
          throw new RollbackSimulation();
        }),
      );
    } catch (e) {
      if (!(e instanceof RollbackSimulation)) throw e;
    }
    return out;
  }

  /** Octets du tableur après application, `null` si le fichier ne change pas. */
  private sheetContent(a: Analysis, rows: PlannedSheetRow[], mtime: Date): RenderedSheet | null {
    const { sheet } = a;
    if (!rows.some((r) => r.fileOp) && sheet!.file) return null;
    const items = this.s.items.list({ projectId: a.project.id, includeDeleted: true });
    const byId = new Map(items.map((i) => [i.id, i]));
    const format = exchangeFormat(a.conn.file_path) ?? 'csv';
    return this.renderSheet(a.def, sheet!.type, sheet!.config, format, sheet!.file, rows, items, (r) => (r.itemId ? byId.get(r.itemId) ?? null : null), mtime);
  }

  /**
   * Rendu du tableur. CSV : séparateur, fins de ligne, encodage et BOM d'origine conservés (nouveau fichier : `;`,
   * CRLF, UTF-8 avec BOM). Classeur XLSX (EC-30) : seules les cellules synchronisées de la feuille changent, le reste du
   * classeur est repris (nouveau fichier : classeur d'une feuille) ; `blocked` : cellules à formule qui devaient changer.
   */
  private renderSheet(
    def: MethodDefinition,
    type: ObjectTypeDef,
    config: SpreadsheetConfig,
    format: ExchangeFormat,
    file: ExchangeFile | null,
    rows: PlannedSheetRow[],
    items: Item[],
    itemFor: (r: PlannedSheetRow) => Item | null,
    mtime: Date = new Date(),
  ): RenderedSheet {
    const out = buildSheetFile({ table: file?.table ?? null, config, ctx: { def, type, items, valueMappings: config.valueMappings }, rows, itemFor, eol: file?.eol ?? '\r\n' });
    if (format === 'xlsx') {
      // Lignes vidées : seulement celles retirées sur choix explicite (NOUVEAU-D-4).
      const removed = rows.filter((r) => r.fileOp?.kind === 'remove' && r.fileIndex !== null).map((r) => file!.table.rows[r.fileIndex!]!.line);
      const w = renderWorkbook(file, out.parts, config.sheet ?? DEFAULT_SHEET_NAME, removed, mtime);
      return { bytes: w.bytes, converted: false, note: null, blocked: w.blocked, blockedRows: w.blockedRows, cleared: w.cleared, tables: w.tables, appended: w.appended };
    }
    return { ...encodeExchange(sheetText(out.parts, file?.delimiter ?? ';'), file), blocked: [], blockedRows: [], cleared: [], tables: 0, appended: 0 };
  }

  private applyCalendar(a: Analysis, syncId: string): ConnectorSyncRow[] {
    const { conn, calendar } = a;
    this.s.db.run('DELETE FROM connector_links WHERE connection_id = ?', conn.id);
    for (const [uid, link] of calendar!.links) {
      const { itemId, ...base } = link;
      this.s.db.run(
        'INSERT INTO connector_links (connection_id, entry_key, item_id, row_key, base, sync_id) VALUES (?, ?, ?, ?, ?, ?)',
        conn.id,
        uid,
        itemId,
        uid,
        JSON.stringify(base),
        syncId,
      );
    }
    return a.public.rows;
  }

  private insertSync(r: SyncRow): void {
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

  /**
   * Lecture de l'outil impossible au moment d'appliquer (S35-c) : échec inscrit avec sa cause, rien n'est modifié. Une même
   * cause répétée sans succès entre deux (application par politique relancée) n'est inscrite qu'une fois.
   */
  private recordReadFailure(conn: ConnectionRow, read: { error: string; code?: string }, mode: 'confirmed' | 'policy'): void {
    const error = read.error;
    const last = this.lastSync(conn.id);
    if (mode === 'policy' && last?.outcome === 'failed' && last.error === error) return;
    let analysis: Analysis;
    try {
      analysis = this.analyseFull(conn.id, {}, { error });
    } catch {
      return; // connexion retirée ou projet illisible : le refus est rendu par l'application elle-même
    }
    this.recordFailure(analysis, newId(), error, null, this.howOf(conn, mode), read.code ? new PosError(read.code as ErrorCode, error) : undefined);
  }

  /** Trace d'une application échouée (rien n'a été modifié), avec sa cause. */
  private relativeCopy(path: string): string {
    return relative(this.s.info.directory, path).split('\\').join('/');
  }

  private recordFailure(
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
              : `Synchronisation « ${a.conn.label} » échouée, rien n’a été modifié : ${cause}`) + (how.policy ? ` — application par la politique configurée par ${how.policy.configuredBy} le ${how.policy.configuredAt.slice(0, 10)}` : ''), connectionId: a.conn.id, error: cause, cause: classified, mode: how.mode },
          correlationId: syncId,
        });
      });
    } catch {
      /* la cause est rendue à l'appelant même si la trace n'a pas pu être écrite */
    }
  }

  /* ---------------------------------------------------------------------------------- Historique */

  private toSync(r: SyncRow): ConnectorSync {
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
