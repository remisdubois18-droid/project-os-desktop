/**
 * Fabrication du fichier du projet (F1A, UC-42 partiel) : contrôle de la destination, collecte des lignes du projet par les
 * déclarations des modules, inventaire des fichiers non repris, écriture atomique. Lecture seule sur l'espace : ni événement,
 * ni révision, ni fichier. Pas de trace de la fabrication (la sortie réelle d'un projet est son dépôt, tranche suivante).
 */
import { lstatSync, statSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { ProjectFileBuilt } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import {
  PROJECT_FILE_EXTENSION,
  PROJECT_FILE_FORMAT,
  PROJECT_FILE_FORMAT_VERSION,
  PROJECT_FILE_LIMITS,
  PROJECT_FILE_PHRASES,
  type ProjectFileBody,
  type ProjectFileHeader,
  type ProjectFileInventoryEntry,
  type ProjectFileLimits,
} from '../../../core/contracts/project-file';
import { isWindowsReservedName } from '../../../core/domain/archive-paths';
import { parseProjectFileBody, projectFileName } from '../../../core/domain/project-file';
import { RELAY_OFFER_VERSION, type RelayOffer } from '../../../core/contracts/project-relay';
import { canonicalRows } from '../../../core/domain/project-relay';
import { isProgramFile } from '../../../core/documents/program-files';
import { documentsFolderOf } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import { isWithinDirectory, refuseInsideDirectory } from '../../util/paths';
import { sha256 } from '../../util/hash';
import type { BackendModule } from '../types';
import { collectProject, commonStateTables, fileTables, tooBigText, type Collected } from './select';
import { applySigning, signingFor, type Signing } from './signature';
import type { SecretStore } from '../../app/secrets';
import { writeNewFile } from './write';

export interface BuildInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  /** Profil de l'installation : auteur du fichier. */
  profile: Actor;
  projectId: string;
  filePath: string;
  plain?: boolean | undefined;
  /** Coffre du poste (vue du module) : le fichier est signé avec le sceau de ce poste, créé au premier geste qui signe. */
  secrets: SecretStore;
}

/** Bornes propres à l'usage (copie déposée dans le dossier du projet, essais) et échec simulé des essais ; jamais lus d'une variable d'environnement. */
export interface BuildInternals {
  limits?: Partial<ProjectFileLimits>;
  beforePublish?: () => void;
}

const FLUX = /:/;
const PROBE_TIMEOUT_MS = 3000;

export const refusal = (code: 'VALIDATION' | 'UNSUPPORTED' | 'CONFLICT' | 'NOT_FOUND', reason: keyof typeof PROJECT_FILE_PHRASES | null, message: string): PosError =>
  new PosError(code, message, reason ? { reason } : undefined);

/** Contrôle de la destination, avant tout travail : extension, nom sûr, hors de l'espace, dossier existant, rien d'existant. */
function checkDestination(session: WorkspaceSession, filePath: string): string {
  const target = resolve(filePath);
  const name = basename(target);
  const stem = name.slice(0, -PROJECT_FILE_EXTENSION.length);
  if (!name.toLowerCase().endsWith(PROJECT_FILE_EXTENSION) || stem === '')
    throw refusal('VALIDATION', null, `Le fichier du projet porte l’extension « ${PROJECT_FILE_EXTENSION} » : choisissez un nom comme « Projet${PROJECT_FILE_EXTENSION} ».`);
  if (FLUX.test(name) || isWindowsReservedName(name) || isWindowsReservedName(stem) || isProgramFile(stem) || isProgramFile(name))
    throw refusal('VALIDATION', null, 'Ce nom de fichier n’est pas utilisable : évitez les « : », les noms réservés de Windows et les noms de programmes.');
  refuseInsideDirectory(session.info.directory, target, 'Le fichier du projet');
  let parent;
  try {
    parent = statSync(dirname(target));
  } catch {
    throw refusal('VALIDATION', null, 'Le dossier de destination n’existe pas : choisissez un dossier existant.');
  }
  if (!parent.isDirectory()) throw refusal('VALIDATION', null, 'Le dossier de destination n’existe pas : choisissez un dossier existant.');
  try {
    lstatSync(target);
    throw refusal('CONFLICT', null, 'Un fichier existe déjà à cet emplacement : rien n’a été remplacé.');
  } catch (e) {
    if (PosError.is(e)) throw e;
  }
  return target;
}

/* ------------------------------------------------------------------ Inventaire des fichiers ---------------- */

export async function probe(path: string | null, expectedSize: number, sharedRoot: string | null): Promise<ProjectFileInventoryEntry['presentAtOrigin']> {
  if (path === null) return 'found';
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<'timeout'>((done) => {
    timer = setTimeout(() => done('timeout'), PROBE_TIMEOUT_MS);
    timer.unref();
  });
  try {
    const r = await Promise.race([stat(path).then((s) => s, (e: NodeJS.ErrnoException) => e), timeout]);
    if (r === 'timeout') return 'unreachable';
    if (r instanceof Error) {
      if (r.code !== 'ENOENT' && r.code !== 'ENOTDIR') return 'unreachable';
      // Dossier partagé absent : le fichier n'est pas « manquant », on ne peut pas le dire.
      if (sharedRoot !== null) {
        const root = await stat(sharedRoot).then(() => true, () => false);
        if (!root) return 'unreachable';
      }
      return 'missing';
    }
    return r.isFile() && r.size === expectedSize ? 'found' : 'size-differs';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const OWNER_COLUMNS = ['item_id', 'document_id', 'meeting_id'];

type ManagedFiles = NonNullable<NonNullable<BackendModule['replication']>['managedFiles']>[number];

/** Fichier désigné par une ligne reprise, où le trouver, et la ligne de l'élément qui le porte. Le disque n'est pas touché. */
export function fileOfRow(session: WorkspaceSession, d: ManagedFiles, columns: readonly string[], row: readonly unknown[]): { entry: ProjectFileInventoryEntry; absolute: string | null; owner: string | null } {
  const at = (col: string): unknown => row[columns.indexOf(col)];
  const relative = String(at(d.pathColumn));
  const absolute = d.locate ? d.locate(session, relative) : join(session.info.directory, ...relative.split('/'));
  const owner = OWNER_COLUMNS.find((col) => columns.includes(col));
  const sha256 = at(d.sha256Column);
  return {
    entry: {
      table: d.table,
      rowId: String(at('id') ?? row[0]),
      itemRef: null,
      name: String(at('file_name') ?? basename(relative)),
      size: Number(at(d.sizeColumn)),
      sha256: typeof sha256 === 'string' ? sha256 : null,
      location: absolute === null || isWithinDirectory(session.info.directory, absolute) ? 'workspace' : 'shared',
      presentAtOrigin: 'unreachable',
    },
    absolute,
    owner: owner ? String(at(owner)) : null,
  };
}

/** Fichiers désignés par les lignes reprises (déclarations `managedFiles` des tables reprises), sans en lire le contenu. */
async function inventoryOf(session: WorkspaceSession, modules: readonly BackendModule[], c: Collected): Promise<ProjectFileInventoryEntry[]> {
  const out: ProjectFileInventoryEntry[] = [];
  const items = c.tables.find((t) => t.name === 'items');
  const refOf = new Map<string, string>();
  if (items) {
    const idi = items.columns.indexOf('id');
    const refi = items.columns.indexOf('ref');
    for (const r of items.rows) refOf.set(String(r[idi]), String(r[refi]));
  }
  const sharedRoot = documentsFolderOf(session.db);
  for (const m of modules) {
    for (const d of m.replication?.managedFiles ?? []) {
      const t = c.tables.find((x) => x.name === d.table);
      if (!t) continue;
      for (const r of t.rows) {
        const { entry, absolute, owner } = fileOfRow(session, d, t.columns, r);
        entry.itemRef = owner === null ? null : (refOf.get(owner) ?? null);
        entry.presentAtOrigin = await probe(absolute, entry.size, entry.location === 'workspace' ? null : sharedRoot);
        out.push(entry);
      }
    }
  }
  return out;
}

/** Tables dont les fichiers sont des **documents** : seuls ceux-là peuvent être rangés dans le Dossier des documents partagé (conseil réalisable). */
const isDocumentTable = (table: string): boolean => table.startsWith('document_');

const namesOf = (files: readonly ProjectFileInventoryEntry[]): string => files.slice(0, 5).map((f) => f.name).join(', ') + (files.length > 5 ? '…' : '');

export function warningsOf(files: readonly ProjectFileInventoryEntry[]): string[] {
  const out: string[] = [];
  const local = files.filter((f) => f.location === 'workspace');
  // Documents : le conseil est réalisable (les ranger dans le Dossier des documents partagé).
  const documents = local.filter((f) => isDocumentTable(f.table));
  if (documents.length > 0) {
    const subject = documents.length === 1 ? '1 document n’est que sur ce poste' : `${documents.length} documents ne sont que sur ce poste`;
    out.push(`${subject} (dans l’Espace de travail : ${namesOf(documents)}) : la personne qui reprendra le projet ne les retrouvera pas ; rangez-les dans le Dossier des documents partagé.`);
  }
  // Pièces jointes de réunions et de cartes : elles sont toujours dans l'espace, aucun conseil n'est réalisable pour elles.
  const attachments = local.filter((f) => !isDocumentTable(f.table));
  if (attachments.length > 0) {
    out.push(
      attachments.length === 1
        ? `1 pièce jointe reste sur ce poste (${namesOf(attachments)}) : elle ne voyage pas avec le projet.`
        : `${attachments.length} pièces jointes restent sur ce poste (${namesOf(attachments)}) : elles ne voyagent pas avec le projet.`,
    );
  }
  const lost = files.filter((f) => f.presentAtOrigin === 'missing' || f.presentAtOrigin === 'size-differs');
  if (lost.length > 0) out.push(lost.length === 1 ? '1 fichier est déjà introuvable ou modifié sur ce poste.' : `${lost.length} fichiers sont déjà introuvables ou modifiés sur ce poste.`);
  const unreachable = files.filter((f) => f.presentAtOrigin === 'unreachable');
  if (unreachable.length > 0) out.push(unreachable.length === 1 ? '1 fichier n’a pas pu être vérifié (dossier injoignable).' : `${unreachable.length} fichiers n’ont pas pu être vérifiés (dossier injoignable).`);
  return out;
}

/* ------------------------------------------------------------------ Fabrication --------------------------- */

/** Fichier fabriqué en mémoire, pas encore écrit : tout ce qu'il faut pour l'écrire sous un nom (build) ou le placer (dépôt, F2). */
export interface Fabricated {
  project: { id: string; name: string };
  header: ProjectFileHeader;
  bodyBytes: Buffer;
  bodySha256: string;
  /** En-tête, saut de ligne, corps : le contenu exact du fichier. */
  data: Buffer;
  size: number;
  counts: Record<string, number>;
  head: { eventId: string; at: string } | null;
  events: number;
  warnings: string[];
  notCarried: Record<string, number>;
  files: ProjectFileInventoryEntry[];
  /** Offre écrite dans l'en-tête, si un relais l'a demandée. */
  relay: RelayOffer | null;
  /** Le projet tel que ce fichier le contient (dernier état commun), calculé seulement si un relais l'a demandé. */
  common: CommonState | null;
}

/** Tête d'historique, nombre d'événements et empreinte des lignes retenues par `collectProject` : le dernier état commun (F3). */
export interface CommonState {
  headEventId: string;
  events: number;
  rowsSha256: string;
}

export interface FiledProject {
  id: string;
  name: string;
  code: string | null;
  status: string;
  method_key: string;
  method_version: string;
}

/** Projet dont on fabrique le fichier : connu ici, et pas supprimé. */
export function requireProject(session: WorkspaceSession, projectId: string): FiledProject {
  const project = session.db.get<FiledProject & { deleted_at: string | null }>('SELECT id, name, code, status, method_key, method_version, deleted_at FROM projects WHERE id = ?', projectId);
  if (!project) throw refusal('NOT_FOUND', null, 'Ce projet n’existe pas dans cet Espace de travail.');
  // Projet supprimé (A5) : ni enregistré dans le dossier partagé ni donné ; rien n'est écrit.
  if (project.deleted_at) throw refusal('VALIDATION', null, 'Ce projet est supprimé : restaurez-le avant de l’enregistrer ou de le donner.');
  return project;
}

export function requireMethod(session: WorkspaceSession, project: FiledProject): Record<string, unknown> {
  const row = session.db.get<{ definition: string }>('SELECT definition FROM method_versions WHERE method_key = ? AND version = ?', project.method_key, project.method_version);
  if (!row) throw refusal('VALIDATION', null, 'La méthode de ce projet est introuvable dans cet Espace de travail : le fichier n’a pas été fabriqué.');
  return JSON.parse(row.definition) as Record<string, unknown>;
}

/** Partie `meta` du corps, dont l'en-tête répète chaque champ. */
export function metaOf(session: WorkspaceSession, project: FiledProject, history: ProjectFileHeader['history'], counts: Record<string, number>): ProjectFileBody['meta'] {
  const migrations = session.db.all<{ id: string }>('SELECT id FROM _migrations ORDER BY rowid').map((m) => m.id);
  return { project: { id: project.id, name: project.name, code: project.code ?? '', status: project.status, methodKey: project.method_key, methodVersion: project.method_version }, migrations, history, counts };
}

/** En-tête d'un corps déjà écrit, pas encore signé. */
export function headerFor(input: Pick<FabricateInput, 'session' | 'profile'>, meta: ProjectFileBody['meta'], body: ProjectFileHeader['body']): ProjectFileHeader {
  const { session, profile } = input;
  return {
    format: PROJECT_FILE_FORMAT,
    formatVersion: PROJECT_FILE_FORMAT_VERSION,
    createdAt: session.now(),
    createdBy: { id: profile.id, name: profile.name },
    appVersion: session.appVersion,
    origin: { workspaceId: session.info.id, workspaceName: session.info.name },
    project: meta.project,
    schema: { migrations: meta.migrations },
    history: meta.history,
    counts: meta.counts,
    body,
  };
}

export const tooBig = (what: string, got: number, max: number): PosError => refusal('VALIDATION', 'too_big', tooBigText(what, got, max));
export const unwritable = (): PosError => refusal('VALIDATION', null, 'Une valeur de ce projet ne peut pas être écrite dans un fichier du projet : le fichier n’a pas été fabriqué.');

/** Ce que l'appelant fixe de l'offre ; `v` et `headEventId` sont posés par la fabrication (la tête est celle du corps écrit). */
export type RelayOfferInput = Omit<RelayOffer, 'v' | 'headEventId'>;

export interface FabricateInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  profile: Actor;
  projectId: string;
  plain?: boolean | undefined;
  /** Offre du relais à écrire dans l'en-tête (F3). Le corps ne change pas, sauf les lignes de la copie des jours (CAL-i : prêt et retour seulement) : le code de contrôle d'un projet inchangé non plus pour les autres fichiers. */
  relay?: RelayOfferInput | undefined;
  /** Tout fichier fabriqué est signé (F1B) ; seul l'aperçu d'un don réserve la place d'une signature sans toucher au coffre. */
  signing: Signing;
}

/**
 * Fabrique le fichier d'un projet en mémoire : contrôles du moins cher au plus cher, aucune écriture. `beforeCollect` est
 * appelé après les contrôles d'entrée (clair, projet connu) et avant la collecte des lignes : c'est là que `build`
 * contrôle sa destination et que le dépôt contrôle le dossier partagé (placement, F2).
 */
export async function fabricateProjectFile(input: FabricateInput, internals: BuildInternals = {}, beforeCollect?: (project: { id: string; name: string }) => void | Promise<void>): Promise<Fabricated> {
  const limits: ProjectFileLimits = { ...PROJECT_FILE_LIMITS, ...internals.limits };
  const { session, modules } = input;
  if (input.plain !== true)
    throw refusal('VALIDATION', null, 'Le fichier du projet est en clair : toute personne qui peut le lire lit tout le projet. Confirmez que vous voulez un fichier en clair pour continuer.');
  const project = requireProject(session, input.projectId);
  await beforeCollect?.({ id: project.id, name: project.name });

  const collectedAll = collectProject(session.db, modules, project.id);
  // CAL-i : les lignes de la copie des jours ne voyagent que dans un prêt ou un retour (`fileTables`) ; jamais dans `collectProject` lui-même.
  const collected = { ...collectedAll, tables: fileTables(collectedAll.tables, input.relay) };
  const rowsTotal = collected.tables.reduce((n, t) => n + t.rows.length, 0);
  if (collected.tables.length > limits.tables) throw tooBig('tables', collected.tables.length, limits.tables);
  for (const t of collected.tables) {
    if (t.columns.length > limits.columnsPerTable) throw tooBig('colonnes', t.columns.length, limits.columnsPerTable);
    if (t.rows.length > limits.rowsPerTable) throw tooBig('lignes dans une même table', t.rows.length, limits.rowsPerTable);
  }
  if (rowsTotal > limits.rowsTotal) throw tooBig('lignes', rowsTotal, limits.rowsTotal);

  const method = requireMethod(session, project);
  const files = await inventoryOf(session, modules, collected);
  if (files.length > limits.inventoryEntries) throw tooBig('fichiers', files.length, limits.inventoryEntries);

  const counts = Object.fromEntries(collected.tables.map((t) => [t.name, t.rows.length]));
  const meta = metaOf(session, project, { events: collected.eventIds.length, head: collected.head }, counts);
  if (meta.migrations.length > limits.migrationIds) throw tooBig('versions de structure', meta.migrations.length, limits.migrationIds);
  const body: ProjectFileBody = {
    meta,
    method,
    tables: collected.tables,
    files,
    notCarried: collected.notCarried,
  };
  // Ce que l'on écrit doit pouvoir être relu par le lecteur du même logiciel.
  const judged = parseProjectFileBody(JSON.parse(JSON.stringify(body)), limits);
  if (!judged.ok) throw unwritable();
  const bodyBytes = Buffer.from(JSON.stringify(body), 'utf8');
  const bodySha256 = sha256(bodyBytes);
  const header = headerFor(input, meta, { bytes: bodyBytes.length, sha256: bodySha256 });
  let relay: RelayOffer | null = null;
  let common: CommonState | null = null;
  if (input.relay) {
    if (collected.head === null) throw refusal('VALIDATION', null, 'Ce projet n’a encore aucun historique : il ne peut pas être donné.');
    relay = { v: RELAY_OFFER_VERSION, ...input.relay, headEventId: collected.head.eventId };
    header.relay = relay;
    common = { headEventId: collected.head.eventId, events: collected.eventIds.length, rowsSha256: sha256(Buffer.from(canonicalRows(commonStateTables(collected.tables)), 'utf8')) };
  }
  // La signature couvre l'en-tête entier (relais compris) : elle est posée en dernier, après tous les autres contrôles.
  applySigning(header, input.signing);
  const headerBytes = Buffer.from(JSON.stringify(header), 'utf8');
  if (headerBytes.length > limits.headerBytes) throw tooBig('octets d’en-tête', headerBytes.length, limits.headerBytes);
  const size = headerBytes.length + 1 + bodyBytes.length;
  if (size > limits.fileBytes) throw tooBig('octets', size, limits.fileBytes);
  const data = Buffer.concat([headerBytes, Buffer.from('\n'), bodyBytes]);
  return {
    project: { id: project.id, name: project.name },
    header,
    bodyBytes,
    bodySha256,
    data,
    size,
    counts,
    head: collected.head,
    events: collected.eventIds.length,
    warnings: warningsOf(files),
    notCarried: collected.notCarried,
    files,
    relay,
    common,
  };
}

export async function buildProjectFile(input: BuildInput, internals: BuildInternals = {}): Promise<ProjectFileBuilt> {
  let target = '';
  const { secrets, ...fabricateInput } = input;
  const f = await fabricateProjectFile({ ...fabricateInput, signing: signingFor(secrets, () => input.session.now()) }, internals, () => {
    // Contrôle de la destination, avant tout travail coûteux.
    target = checkDestination(input.session, input.filePath);
  });
  writeNewFile(target, f.data, internals.beforePublish ? { beforePublish: internals.beforePublish } : {});
  return {
    path: target,
    size: f.size,
    bodySha256: f.bodySha256,
    counts: f.counts,
    head: f.head,
    events: f.events,
    warnings: f.warnings,
    notCarried: f.notCarried,
    suggestedName: projectFileName(f.project.name, f.header.createdAt, f.bodySha256),
  };
}
