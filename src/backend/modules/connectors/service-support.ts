/**
 * Connecteurs — constantes, lignes de la base et aides sans état partagées par les couches du service (`service.ts`, US-053).
 */
import { createHmac } from 'node:crypto';
import { basename, extname } from 'node:path';
import type { CalendarConfig, IncomingCalendarConfig, OutgoingCalendarConfig, ConnectorAnalysis, ConnectorFileOutcome, ConnectorCatalogEntry, ConnectorKind, ConnectorPolicyInput, ConnectorSyncCounts, SyncFailureCause, ConnectorSyncRow, RemoteConfig, SpreadsheetConfig, SyncChoices } from '../../../core/contracts/api/connectors';
import { CONNECTOR_MAX_BYTES, SOURCE_REMOTE_KINDS } from '../../../core/contracts/api/connectors';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel, type CalendarLinkBase, type PlannedSheetRow, type TargetValue } from '../../../core/connectors';
import type { SourceReading } from './sources/index';
import { failureCause } from '../../../core/connectors/failure-cause';
import { icsTableReadable } from '../../../core/imports/ics';
import { sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import type { RemoteSnapshot } from './remote';
import { readBytes, type ExchangeFile } from './files';
import { plural } from '../../../core/domain/text';


/**
 * Tableur rendu : octets, changement d'encodage (CSV) ; classeur (XLSX) : cellules calculées bloquantes, lignes à retirer
 * bloquées, lignes vidées et ajoutées, tableaux mis en forme.
 */
export interface RenderedSheet {
  bytes: Uint8Array;
  converted: boolean;
  note: string | null;
  blocked: string[];
  blockedRows: { line: number; cells: string[] }[];
  cleared: number[];
  tables: number;
  appended: number;
}

export const cellList = (cells: string[]) => cells.slice(0, 10).join(', ') + (cells.length > 10 ? ` (et ${plural(cells.length - 10, 'autre', 'autres')})` : '');

/** Cellules calculées qu'une synchronisation devrait modifier (EC-30) : problème qui bloque avant confirmation. */
export function formulaProblem(sheet: string, cells: string[]): string {
  return `Feuille « ${sheet} » : ${cells.length === 1 ? 'la cellule' : 'les cellules'} ${cellList(cells)} ${cells.length === 1 ? 'contient une formule' : 'contiennent une formule'} (ou un résultat de formule matricielle), que Project OS ne remplace jamais. Rien ne sera écrit : remplacez la formule par une valeur dans votre tableur, ou choisissez le fichier comme maître de cette colonne.`;
}

/** Ligne à retirer qui contient une cellule calculée (NOUVEAU-D-3) : elle n'est pas vidée, l'analyse bloque. */
export function removedRowProblem(sheet: string, line: number, cells: string[]): string {
  return `Feuille « ${sheet} » : la ligne ${line} à retirer contient une formule (${cellList(cells)}), que Project OS ne vide jamais. Rien ne sera écrit : gardez cette ligne (décision de la ligne), ou retirez-la vous-même dans votre tableur.`;
}

/** Issue réelle d'une synchronisation pour le fichier (NOUVEAU-J3-1). */
export function fileOutcomeOf(r: Pick<SyncRow, 'file_before' | 'file_after'>): ConnectorFileOutcome {
  if (!r.file_after || r.file_after === r.file_before) return 'intact';
  return r.file_before ? 'rewritten' : 'created';
}

/** Partie chemin d'une adresse distante (sans hôte), ou le chemin local tel quel. */
export function pathPart(filePath: string): string {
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
export function fileNameOf(filePath: string): string {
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
export function accountOf(remote: RemoteConfig): string {
  return `${remote.auth}:${remote.username ?? ''}`;
}

export const CONNECTOR_ENTITY = 'connector';
export const CONNECTOR_SYNC_ENTITY = 'connector_sync';

export interface ConnectionRow {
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
export type StoredPolicy = Extract<ConnectorPolicyInput, { mode: 'policy' }> & {
  configuredBy: string;
  configuredAt: string;
  scope: string;
  /** Profil qui a configuré la politique, écrit dans l'historique ; absent d'une politique ancienne. */
  configuredById?: string;
};

/** Auteur écrit dans l'historique pour une synchronisation (`ServiceOperation`). */
export interface WriteAccount {
  accountId: string;
  accountName: string;
}

export const POLICY_WITHOUT_ACCOUNT = 'La politique a été enregistrée sans le nom de la personne qui l’a réglée : enregistrez-la à nouveau.';

/** Annulation volontaire de la simulation des écritures (aucune trace). */
export class RollbackSimulation extends Error {}

/** Fichier distant (ou source d'enregistrements) lu avant l'analyse, ou cause lisible d'une lecture impossible. */
/** `code` (S35-c) : code de l'erreur de lecture d'origine, gardé pour classer sa cause (texte seul sinon). */
export type Snapshot = RemoteSnapshot | { error: string; code?: string } | { source: SourceReading };

/** Budget de temps de la lecture d'une source pendant une analyse (fiche `connecteurs-familles` §2.5). */
export const SOURCE_READ_BUDGET_MS = 5 * 60_000;

/** Passage à blanc d'une application distante : contenu exact à écrire (`null` : fichier inchangé), horodatage de l'agenda. */
export class DryRun {
  constructor(
    readonly content: Uint8Array | null,
    readonly analysis: Analysis,
    readonly stamp: string,
  ) {}
}

/** Échec d'une application distante après l'écriture du fichier : la trace est écrite par l'appelant, après la remise en état. */
export class DeferredFailure {
  constructor(
    readonly error: unknown,
    readonly analysis: Analysis,
    readonly syncId: string,
    readonly previousCopy: string | null,
  ) {}
}

export interface ApplyIo {
  mode: 'confirmed' | 'policy';
  snapshot?: Snapshot;
  dryRun?: boolean;
  /** Contenu écrit sur le serveur par le passage à blanc : l'application doit produire exactement celui-ci. */
  expectContent?: Uint8Array | null;
  stamp?: string;
  deferFailure?: boolean;
}

export interface ApplyParams {
  id: string;
  fingerprint: string;
  choices?: SyncChoices | undefined;
  confirmDecisionsTaken?: boolean | undefined;
}

export const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

export interface LinkRow {
  connection_id: string;
  entry_key: string;
  item_id: string | null;
  row_key: string | null;
  base: string;
  sync_id: string;
}

export interface SyncRow {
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
export function causeOf(r: Pick<SyncRow, 'outcome' | 'error' | 'details'>): SyncFailureCause | undefined {
  if (r.outcome !== 'failed') return undefined;
  const stored = parseJson<{ cause?: SyncFailureCause }>(r.details, {}).cause;
  return stored ?? failureCause(r.error);
}

export type Config = { spreadsheet: SpreadsheetConfig } | { calendar: CalendarConfig };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v !== '';

/** Volet attendu pour le type de la connexion, tel qu'il est rangé ; `null` s'il manque. */
function storedPane(r: Pick<ConnectionRow, 'kind' | 'config'>): Record<string, unknown> | null {
  const raw = parseJson<unknown>(r.config, null);
  const pane = isRecord(raw) ? raw[r.kind === 'spreadsheet' ? 'spreadsheet' : 'calendar'] : null;
  return isRecord(pane) ? pane : null;
}

/**
 * Réglages rangés d'une connexion, rendus tels quels s'ils ont de quoi servir pour son type ; sinon `null` (D-854). Contrôle de
 * forme seulement : les bornes de la saisie (longueur d'un nom de feuille…) ne valent pas pour ce qui est déjà enregistré.
 */
export function storedConfig(r: Pick<ConnectionRow, 'kind' | 'config'>): Config | null {
  const pane = storedPane(r);
  if (!pane) return null;
  const records =
    isText(pane.typeKey) && Array.isArray(pane.fields) && pane.fields.length > 0 && pane.fields.every((f) => isRecord(f) && isText(f.target) && isText(f.column)) && (pane.valueMappings === undefined || isRecord(pane.valueMappings));
  const sound = r.kind === 'spreadsheet' ? records && isText(pane.idColumn) : pane.direction === 'incoming' ? records : isRecord(pane.include);
  return sound ? (parseJson<unknown>(r.config, null) as Config) : null;
}

export const brokenConfigText = (label: string): string => `Les réglages enregistrés de la connexion « ${label} » sont abîmés ou ne vont pas avec son type : réglez-la de nouveau, ou retirez-la. Rien n’est lu ni écrit.`;

/** Réglages vides à la place de réglages abîmés : le type d'élément et le sens encore lisibles restent, pour ne pas en changer sans le voir. */
export function blankConfig(r: Pick<ConnectionRow, 'kind' | 'config' | 'label'>): Config {
  const pane = storedPane(r);
  const typeKey = isText(pane?.typeKey) ? pane.typeKey : '';
  if (r.kind === 'spreadsheet') return { spreadsheet: { typeKey, idColumn: 'Référence', fields: [] } };
  if (pane?.direction === 'incoming') return { calendar: { direction: 'incoming', typeKey, fields: [] } };
  return { calendar: { calendarName: r.label, include: { actions: true, milestones: true, meetings: true } } };
}

export const incomingCalendar = (cfg: Config): IncomingCalendarConfig | null => 'calendar' in cfg && cfg.calendar.direction === 'incoming' ? cfg.calendar : null;
export const calendarSheet = (cfg: IncomingCalendarConfig): SpreadsheetConfig => ({ typeKey: cfg.typeKey, idColumn: 'UID', fields: cfg.fields.map((f) => ({ ...f, master: 'file' })), ...(cfg.valueMappings ? { valueMappings: cfg.valueMappings } : {}) });
export const INCOMING_MANUAL = 'Un agenda entrant utilise un fichier local et une confirmation manuelle de chaque synchronisation.';
/** Source d'enregistrements entrante (tranche CF1a) : aucune application par politique au premier lot. */
export const SOURCE_MANUAL = 'Une source d’enregistrements se synchronise sur confirmation dans cette version.';
export const isSourceKind = (kind: unknown) => typeof kind === 'string' && (SOURCE_REMOTE_KINDS as readonly string[]).includes(kind);

/** Lecture bornée et stricte, par l’unique adaptateur ICS de l’import. Aucune écriture. */
export function readIncomingCalendar(path: string) {
  if (extname(path).toLowerCase() !== '.ics') throw new PosError('VALIDATION', 'Choisissez un agenda iCalendar (.ics).');
  const bytes = readBytes(path);
  if (!bytes) throw new PosError('NOT_FOUND', 'Le fichier agenda est introuvable : aucun changement ne peut être déduit de son absence.');
  if (bytes.length > CONNECTOR_MAX_BYTES) throw new PosError('VALIDATION', 'L’agenda dépasse la taille maximale du connecteur.');
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new PosError('VALIDATION', 'Agenda illisible en UTF-8 : réenregistrez-le en iCalendar UTF-8.'); }
  if (text.includes('\0')) throw new PosError('VALIDATION', 'L’agenda contient des caractères nuls : fichier refusé.');
  return { ...icsTableReadable(text), bytes, sha256: sha256(bytes) };
}

/** Analyse complète : résultat public et données d'exécution. */
export interface Analysis {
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

export const EMPTY_COUNTS: ConnectorSyncCounts = { toProject: 0, toFile: 0, unchanged: 0, conflicts: 0, unresolved: 0, errors: 0, signals: 0 };

/**
 * Empreinte d'une valeur sous la clé de comparaison d'une connexion : `hmac1:<kid>:<mac>`, où `mac` est l'HMAC-SHA-256 en
 * base64url du texte comparé et `kid` l'identifiant de la clé (`linkKeyId`) : rien de la valeur, mais assez pour voir qu'une
 * base vient d'une autre clé.
 */
export type Fingerprint = (target: string, value: TargetValue | undefined) => string;

/** Marqueur des bases de liens gardées en empreinte (source entrante, D-CF-12). */
export const HASHED_PREFIX = 'hmac1:';

/** Clé de comparaison d'une connexion dans le coffre du poste (`connectors/<id>.link-key` : le motif des clés refuse un second « / »). */
export const linkKeyName = (connectionId: string) => `connectors/${connectionId}.link-key`;

/** Identifiant d'une clé de comparaison : huit caractères base64url de `HMAC(clé, « project-os/link-key-id »)`. */
export const linkKeyId = (key: string) => createHmac('sha256', key).update('project-os/link-key-id').digest('base64url').slice(0, 8);

/** Ligne publique (sans les données d'exécution). */
export function publicRow(r: ConnectorSyncRow & Partial<PlannedSheetRow>): ConnectorSyncRow {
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
export function verdictCounts(a: Analysis): { replacingCreations?: number; writes?: number } {
  if (!a.sheet || a.sheet.incomingUids) return {};
  const rows = a.sheet.rows;
  return {
    replacingCreations: rows.filter((r) => r.replacesId === true && r.op?.kind === 'create').length,
    writes: rows.filter((r) => !!r.op || !!r.fileOp || (!!r.linkOp && (r.linkOp.kind !== 'set' || r.kind === 'matched'))).length,
  };
}
