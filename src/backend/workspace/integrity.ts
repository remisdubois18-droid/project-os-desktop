/** Contrôles non destructifs avant de servir un espace ou déclarer une sauvegarde intègre. */
import { createHash } from 'node:crypto';
import { closeSync, isMissingFact, lstatSync, openSync, readSync, type Stats } from '../util/fs';
import { isAbsolute, join, relative as pathRelative, sep } from 'node:path';
import { SHA256_HEX } from '../../core/contracts/capture';
import { PosError } from '../../core/contracts/errors';
import { quoteIdent, type Db } from '../db/sqlite';
import { cardFileName } from '../../core/domain/card-notes';
import { UUID_PATTERN } from '../../core/domain/ids';
import { isUnproven as isLineUnproven, unprovenIn } from './awaited-contents';
import { CORE_JSON_COLUMNS, invalidJsonCondition, jsonGuarded } from './json-guards';
import { documentContents, keptDocument, STORED_TABLES, type DocumentContent } from './document-contents';
import { isAltered, isUnreadable, keptContentsOf } from './kept-contents';
import { projectFoldersOf } from './project-folders';

export interface RequiredFile { path: string; sha256: string | null; size: number | null; table: string }

/** Dossier des documents (P4B) : fichiers de documents rangés hors de l'espace, sous `files/documents/`. */
export const DOCUMENTS_FILES_PREFIX = 'files/documents/';
/** Clé de `workspace_meta` écrite dans l'instantané d'une sauvegarde : liste des chemins de documents non inclus. */
export const EXCLUDED_DOCUMENTS_META = 'documents_hors_sauvegarde';
const DOCUMENT_TABLES: readonly string[] = ['document_versions', 'document_template_versions'];
const isCiting = (table: string): table is 'document_versions' | 'document_template_versions' => DOCUMENT_TABLES.includes(table);
/**
 * Clé de `workspace_meta` (F2, DATA-R01) : pièces conservées que la personne a déclarées perdues faute de toute copie. Liste
 * JSON de `LostFile`. Une pièce déclarée perdue n'est plus exigée (sauvegarde, restauration, contrôles d'ouverture) ; sa
 * ligne reste dans la base et sa lecture reste refusée (fichier absent ou d'une autre empreinte). Écrite dans la base, elle
 * voyage avec les sauvegardes : une sauvegarde faite sans la pièce se restaure sans la réclamer.
 */
export const LOST_FILES_META = 'pieces_declarees_perdues';
/** `by: 'backup'` : absente d'une sauvegarde incomplète (D-1032), jamais déclarée par une personne ; de nouveau exigée à l'ouverture de l'espace restauré. */
export interface LostFile { table: string; path: string; sha256: string | null; size: number | null; declaredAt: string; by?: 'backup' }
export const lostKey = (f: { table: string; path: string; sha256: string | null }) => `${f.table}\u0000${f.path}\u0000${f.sha256 ?? ''}`;
/** Pièces déclarées perdues de la base `db` ; liste illisible ou absente : aucune (la pièce redevient exigée, jamais l'inverse). */
export function declaredLostFiles(db: Db): LostFile[] {
  let row: { value: string } | undefined;
  try {
    row = db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', LOST_FILES_META);
  } catch {
    return [];
  }
  if (!row) return [];
  try {
    const parsed: unknown = JSON.parse(row.value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is LostFile =>
        !!e && typeof e === 'object' && typeof (e as LostFile).table === 'string' && typeof (e as LostFile).path === 'string' &&
        ((e as LostFile).sha256 === null || typeof (e as LostFile).sha256 === 'string') && ((e as LostFile).size === null || typeof (e as LostFile).size === 'number') &&
        typeof (e as LostFile).declaredAt === 'string',
    );
  } catch {
    return [];
  }
}
/**
 * Pièces déclarées perdues revenues à leur place, conformes (fichier d'origine remis) : retirées de la liste, elles sont de
 * nouveau exigées et surveillées (F2). Rend les pièces retirées ; aucune écriture s'il n'y en a pas. À appeler dans une transaction.
 */
export function reinstateRecoveredFiles(db: Db, directory: string): LostFile[] {
  const lost = declaredLostFiles(db);
  if (lost.length === 0) return [];
  const back = lost.filter((f) => {
    try {
      return checkFileOnDisk(db, directory, f) === null;
    } catch {
      return false;
    }
  });
  if (back.length === 0) return [];
  const keep = lost.filter((f) => !back.includes(f));
  if (keep.length === 0) db.run('DELETE FROM workspace_meta WHERE key = ?', LOST_FILES_META);
  else db.run('UPDATE workspace_meta SET value = ? WHERE key = ?', JSON.stringify(keep), LOST_FILES_META);
  return back;
}

/**
 * Pièces qu'une sauvegarde incomplète n'avait pas (D-1032) : exigées de nouveau, donc montrées dans « Fichiers à vérifier », dites par les
 * sauvegardes suivantes, et leur dernière bonne copie retenue. Rend `true` si la liste a changé. À appeler dans une transaction.
 */
export function requireLeftOutAgain(db: Db): boolean {
  const lost = declaredLostFiles(db);
  const keep = lost.filter((f) => f.by !== 'backup');
  if (keep.length === lost.length) return false;
  if (keep.length === 0) db.run('DELETE FROM workspace_meta WHERE key = ?', LOST_FILES_META);
  else db.run('UPDATE workspace_meta SET value = ? WHERE key = ?', JSON.stringify(keep), LOST_FILES_META);
  return true;
}

/** Ajoute des pièces à la liste des pièces déclarées perdues (sans doublon). À appeler dans une transaction. */
export function writeDeclaredLost(db: Db, ...files: readonly LostFile[]): void {
  if (files.length === 0) return;
  const added = new Set(files.map(lostKey));
  const list = [...declaredLostFiles(db).filter((f) => !added.has(lostKey(f))), ...files];
  db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', LOST_FILES_META, JSON.stringify(list));
}
const documentsFolders = new WeakMap<Db, string>();
/** Rattache (ou retire, `null`) le dossier des documents réglé sur ce poste à la base ouverte : lu par la sauvegarde. */
export function attachDocumentsFolder(db: Db, folder: string | null): void {
  if (folder === null) documentsFolders.delete(db);
  else documentsFolders.set(db, folder);
}
export const documentsFolderOf = (db: Db): string | null => documentsFolders.get(db) ?? null;
/**
 * Fichiers de documents à ne pas exiger dans le dossier de l'espace : `true` = tous (dossier réglé ailleurs sur ce poste,
 * leur contrôle relève du dossier réglé), sauf ceux que l'Espace de travail garde dans son magasin ; ou la liste exacte des chemins notés dans une sauvegarde.
 */
export type SkippedDocuments = boolean | ReadonlySet<string>;
const isSkipped = (db: Db, file: RequiredFile, skip: SkippedDocuments | undefined): boolean =>
  !!skip && DOCUMENT_TABLES.includes(file.table) && file.path.startsWith(DOCUMENTS_FILES_PREFIX) && (skip === true ? keptFile(db, file) === null : (skip as ReadonlySet<string>).has(file.path));
/** Un fichier exigé, rangé dans le magasin (D-500) : par quel chemin le lire. `null` : il est à sa place, en clair. Ceux d'une ligne à prouver ne sont jamais exigés. */
export const keptFile = (db: Db, file: RequiredFile): string | null =>
  STORED_TABLES.includes(file.table) && file.sha256 !== null ? keptDocument(db, { rel: file.path, sha256: file.sha256, by: null }) : null;
const invalid = (message: string, details: unknown) => new PosError('WORKSPACE_INVALID',
  `${message} Les données originales ont été conservées. Faites une copie du dossier de l’Espace de travail pour sa récupération ; cette copie ne constitue pas une sauvegarde validée.`, details);
const columnsOf = (db: Db, table: string) => new Set(db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(table)})`).map((r) => r.name));

/**
 * Chemin absolu d'un chemin relatif à l'espace : dans le dossier du projet si le fichier y est rangé (D-485), sinon
 * `sharedDocumentPath`. **Fonction unique** (R2 de SM-29 : `methods.ts` en recopiait la règle ; elle est ici parce que le module `core`
 * ne peut pas importer le module `documents`).
 */
export function resolveDocumentPath(db: Db, workspaceDir: string, relative: string): string {
  const own = projectFoldersOf(db)?.placeOf(relative) ?? null;
  return own === null ? sharedDocumentPath(db, workspaceDir, relative) : confined(own.root, own.path, relative);
}

/** Place d'un chemin relatif dans l'Espace de travail lui-même, quels que soient les dossiers réglés. */
export const insideWorkspace = (workspaceDir: string, relative: string): string => confined(workspaceDir, join(workspaceDir, ...relative.split('/')), relative);

/**
 * Où lire le fichier d'une version, d'un modèle ou d'un fichier d'origine : dans le magasin (D-500), sinon en clair à sa place. Un Espace
 * de travail restauré a ces fichiers chez lui, même avec un dossier commun réglé sur ce poste : lus là quand le dossier commun ne les a pas.
 */
export function documentPath(db: Db, workspaceDir: string, content: DocumentContent): string {
  const kept = keptDocument(db, content);
  if (kept !== null) return kept;
  const place = resolveDocumentPath(db, workspaceDir, content.rel);
  // Le chemin d'une ligne à prouver peut être celui d'un autre fichier, en clair dans un dossier commun : rien n'est à lire là.
  if (isLineUnproven(db, content)) return `${place}.en-chemin`;
  if (documentsFolderOf(db) === null) return place;
  const local = insideWorkspace(workspaceDir, content.rel);
  if (local === place || !lstatSync(local, { throwIfNoEntry: false })?.isFile()) return place;
  try {
    return lstatSync(place, { throwIfNoEntry: false })?.isFile() ? place : local;
  } catch (e) {
    if (isMissingFact(e)) throw e;
    return place;
  }
}

/** `path`, ou, s'il désigne la place d'avant d'un document que le passage au chiffré vient de ranger, le chemin qui le lit dans le magasin. */
export function placeNow(db: Db, workspaceDir: string, path: string): string {
  const rel = pathRelative(workspaceDir, path).split(sep).join('/');
  if (!rel.startsWith(DOCUMENTS_FILES_PREFIX) || lstatSync(path, { throwIfNoEntry: false }) !== undefined) return path;
  for (const content of documentContents(db)) {
    const kept = content.rel === rel ? keptDocument(db, content) : null;
    if (kept !== null) return kept;
  }
  return path;
}

/** Fichier à lire, ou contenu gardé par l'application, qui se lit par `KeptContents`. */
export type AttachmentSource = { path: string; kept?: undefined } | { kept: string; path?: undefined };

/**
 * Où lire le contenu d'origine d'une pièce jointe : à sa place dans l'Espace de travail ; si elle est rangée dans le dossier de son projet
 * (D-485), le contenu gardé par empreinte dans l'Espace de travail, sans dépendre d'un serveur ; à défaut, le fichier du dossier.
 */
export function attachmentSource(db: Db, workspaceDir: string, { rel: relative, sha256, by }: DocumentContent): AttachmentSource {
  const inside = insideWorkspace(workspaceDir, relative);
  if (isLineUnproven(db, { sha256, by })) return { path: `${inside}.en-chemin` };
  const folders = projectFoldersOf(db);
  const place = folders?.placeOf(relative) ?? null;
  if (place === null) return { path: inside };
  if (SHA256_HEX.test(sha256) && keptContentsOf(db)?.find(sha256)) return { kept: sha256 };
  const refused = folders!.unreachable(place.projectId);
  if (refused) throw refused;
  return { path: resolveDocumentPath(db, workspaceDir, relative) };
}

/** Fichier d'une pièce jointe, pour dire s'il est là ; `null` : son contenu est gardé par l'application. */
export const attachmentPlace =
  (source: 'card_files' | 'meeting_attachments') =>
  (session: { db: Db; info: { directory: string } }, rel: string, sha256: string, owner: string): string | null =>
    attachmentSource(session.db, session.info.directory, { rel, sha256, by: { source, owner } }).path ?? null;

/** Même chemin pour un projet sans dossier propre : `files/documents/…` sous le dossier réglé sur ce poste, tout le reste dans l'espace. */
export function sharedDocumentPath(db: Db, workspaceDir: string, relative: string): string {
  const folder = documentsFolderOf(db);
  if (folder !== null && (relative === DOCUMENTS_FILES_PREFIX.slice(0, -1) || relative.startsWith(DOCUMENTS_FILES_PREFIX))) {
    return confined(folder, join(folder, ...relative.slice(DOCUMENTS_FILES_PREFIX.length - 1).split('/').filter(Boolean)), relative);
  }
  return insideWorkspace(workspaceDir, relative);
}

/**
 * Intégration g43 (revue de SM-34, D-212) : le chemin lu dans la base (réplicable en équipe) ne sort jamais de son dossier. Contrôle
 * lexical, sans toucher au disque : un chemin qui remonte d'un dossier est refusé, jamais suivi, même s'il reste dans le sien.
 */
function confined(directory: string, target: string, relativeText: string): string {
  const rel = pathRelative(directory, target);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel) || relativeText.split(/[\\/]/).includes('..')) {
    throw new PosError('WORKSPACE_INVALID', 'Le chemin d’un fichier de l’Espace de travail sort de son dossier : il n’est pas lu.', { path: relativeText });
  }
  return target;
}

/**
 * La validité physique SQLite ne garantit ni les relations ni les valeurs JSON. `fullJson` : relire toutes les valeurs JSON même
 * dans les tables gardées (D-397) ; à demander pour une base venue d'ailleurs (sauvegarde reçue, instantané d'une sauvegarde),
 * dont les gardes ont pu être retirées puis remises à l'identique. Sans lui (ouverture de l'espace), les tables gardées ne sont
 * pas relues.
 */
export function requireDataIntegrity(db: Db, opts: { fullJson?: boolean } = {}): void {
  const foreign = db.all('PRAGMA foreign_key_check');
  if (foreign.length) throw invalid('Des données de l’Espace de travail ont perdu leur référence (contrôle des clés étrangères).', { integrity: 'foreign_keys', violations: foreign.slice(0, 20), count: foreign.length });
  // Colonnes du noyau : les anciennes bases sans une table/colonne sont contrôlées
  // sur ce qu'elles possèdent avant leur migration. SQL NULL optionnel reste permis.
  for (const table of opts.fullJson ? Object.keys(CORE_JSON_COLUMNS) : jsonColumnsToScan(db)) {
    const columns = columnsOf(db, table);
    for (const [column, shape] of Object.entries(CORE_JSON_COLUMNS[table]!)) {
      if (!columns.has(column)) continue;
      const row = db.get<{ rowid: number }>(`SELECT rowid FROM ${quoteIdent(table)} WHERE ${invalidJsonCondition(quoteIdent(column), shape)} LIMIT 1`);
      if (row) throw invalid('Une donnée JSON enregistrée est illisible ou de forme invalide.', { integrity: 'json', table, column, rowid: row.rowid });
    }
  }
}

/**
 * Tables dont les valeurs JSON sont relues à l'ouverture : celles qui n'ont pas leurs deux gardes JSON au texte près (D-397,
 * DATA-N11). Une table gardée refuse déjà toute écriture invalide : la relire à chaque ouverture ne servait qu'à grandir avec l'espace.
 */
export function jsonColumnsToScan(db: Db): string[] {
  return Object.keys(CORE_JSON_COLUMNS).filter((table) => !jsonGuarded(db, table));
}

/**
 * Contenus locaux obligatoires, dont les versions documentaires immuables. Ce catalogue
 * ne transforme PAS une référence distante en fichier local obligatoire : pièces de
 * réunion matérialisées à la demande, partages et copies partielles restent exclus.
 * Audio purgé explicitement et captures inachevées ne sont pas des fichiers conservés.
 * Les copies de travail régénérables ne remplacent jamais une version manquante.
 * Une ligne dont le chemin n'est pas celui d'un fichier rangé ici n'en désigne aucun : elle est passée, sans fermer l'Espace de travail ni
 * empêcher sa sauvegarde. `onInvalid` : appelé avec sa table, pour la signaler ou refuser une base venue d'ailleurs.
 */
export function requiredFiles(db: Db, skipDocuments?: SkippedDocuments, onInvalid: (table: string) => void = () => {}): RequiredFile[] {
  const declarations = [
    { table: 'document_versions', path: 'relative_path', hash: 'sha256', size: 'size' },
    { table: 'document_template_versions', path: 'relative_path', hash: 'sha256', size: 'size' },
    { table: 'recordings', path: 'file_path', hash: 'sha256', size: 'size', retained: 'audio_deleted_at' },
    { table: 'import_batches', path: 'stored_path', hash: 'file_sha256', size: 'size' },
    { table: 'extension_versions', path: 'stored_path', hash: 'sha256', prefix: 'files/' },
  ];
  const out: RequiredFile[] = [];
  const lost = new Set(declaredLostFiles(db).map(lostKey));
  const isUnproven = unprovenIn(db);
  for (const d of declarations) {
    const columns = columnsOf(db, d.table);
    if (!columns.has(d.path)) continue;
    const path = quoteIdent(d.path);
    const hash = columns.has(d.hash) ? quoteIdent(d.hash) : 'NULL';
    const size = d.size && columns.has(d.size) ? quoteIdent(d.size) : 'NULL';
    const retained = d.retained && columns.has(d.retained) ? ` AND ${quoteIdent(d.retained)} IS NULL` : '';
    for (const row of db.all<{ id: string; path: string; sha256: string | null; size: number | null }>(`SELECT ${isCiting(d.table) && columns.has('id') ? 'id' : "''"} AS id, ${path} AS path, ${hash} AS sha256, ${size} AS size FROM ${quoteIdent(d.table)} WHERE ${path} IS NOT NULL${retained}`)) {
      const rel = `${d.prefix ?? ''}${row.path}`;
      if (!rel.startsWith('files/') || rel.includes('\\') || rel.split('/').some((p) => !p || p === '.' || p === '..') || rel.includes('\0')) {
        onInvalid(d.table);
        continue;
      }
      if (isCiting(d.table) && isUnproven({ sha256: row.sha256, by: { source: d.table, owner: row.id } })) continue;
      const bytes = row.size === null ? null : Number(row.size);
      const file: RequiredFile = { path: rel, sha256: row.sha256, size: bytes, table: d.table };
      if (!isSkipped(db, file, skipDocuments) && !lost.has(lostKey(file))) out.push(file);
    }
  }
  return out;
}

/** L'empreinte seule décide : une ligne venue d'un collègue peut annoncer une taille fausse pour un contenu juste. La taille ne sert qu'à défaut. */
const isOther = (file: RequiredFile, found: { size: number; sha256: string }): boolean =>
  file.sha256 !== null ? file.sha256 !== found.sha256 : file.size !== null && file.size !== found.size;

/** Écarts entre les fichiers exigés et ceux qui sont là : absents, ou d'un autre contenu. */
export function fileInventoryProblems(required: readonly RequiredFile[], actual: ReadonlyMap<string, { size: number; sha256: string }>): FileProblem[] {
  return required.flatMap((file): FileProblem[] => {
    const found = actual.get(file.path);
    return !found ? [{ ...file, problem: 'missing' }] : isOther(file, found) ? [{ ...file, problem: 'altered' }] : [];
  });
}
export function requireFileInventory(required: readonly RequiredFile[], actual: ReadonlyMap<string, { size: number; sha256: string }>): void {
  const first = fileInventoryProblems(required, actual)[0];
  if (first) throw fileProblemError(first);
}

/**
 * Écart d'un fichier conservé (D-372, DATA-N01) : `missing` absent ; `altered` autre taille ou autre empreinte ; `link`
 * remplacé par un lien (jamais suivi) ; `not_file` remplacé par un élément qui n'est pas un fichier ordinaire ; `unreadable`
 * lecture refusée par le système (accès refusé, fichier retenu par un antivirus pendant son analyse).
 */
export type FileProblemKind = 'missing' | 'altered' | 'link' | 'not_file' | 'unreadable';
export interface FileProblem extends RequiredFile { problem: FileProblemKind }

/**
 * Pièces jointes des cartes et des réunions (D-372) : contrôlées à l'ouverture comme les autres fichiers conservés, mais
 * hors de `requiredFiles` (la sauvegarde et le dossier de projet gardent leur règle). Chemin d'une pièce de carte dérivé
 * comme le module `cardfiles` (`files/cards/<carte>/<pièce>-<nom>`), jamais lu tel quel. Une pièce rangée dans le dossier de son projet
 * (D-485) n'est pas attendue ici : un dossier absent n'est pas une perte. Un fichier que l'équipe n'a pas encore apporté n'en est pas une non plus.
 */
export function attachmentFiles(db: Db): RequiredFile[] {
  const out: RequiredFile[] = [];
  const isUnproven = unprovenIn(db);
  const elsewhere = new Set(columnsOf(db, 'project_folder_files').has('rel') ? db.all<{ rel: string }>('SELECT f.rel FROM project_folder_files f JOIN project_folders p ON p.project_id = f.project_id').map((f) => f.rel) : []);
  const valid = (rel: string) => !elsewhere.has(rel) && rel.startsWith('files/') && !rel.includes('\\') && !rel.includes('\0') && !rel.includes(':') && !rel.split('/').some((p) => !p || p === '.' || p === '..');
  if (columnsOf(db, 'card_files').has('sha256')) {
    // Règle du module `cardfiles` (`derived`) : identifiants, nom propre et chemin déclaré égal au chemin dérivé ; une ligne non
    // conforme n'est jamais relue ni réécrite.
    for (const r of db.all<{ item_id: string; id: string; file_name: string; relative_path: string; size: number; sha256: string }>('SELECT item_id, id, file_name, relative_path, size, sha256 FROM card_files')) {
      if (!UUID_PATTERN.test(r.item_id) || !UUID_PATTERN.test(r.id) || cardFileName(r.file_name) !== r.file_name) continue;
      const rel = `files/cards/${r.item_id}/${r.id}-${r.file_name}`;
      if (rel === r.relative_path && valid(rel) && !isUnproven({ sha256: r.sha256, by: { source: 'card_files', owner: r.id } })) out.push({ path: rel, sha256: r.sha256, size: Number(r.size), table: 'card_files' });
    }
  }
  if (columnsOf(db, 'meeting_attachments').has('sha256')) {
    for (const r of db.all<{ id: string; path: string; size: number; sha256: string }>('SELECT id, relative_path AS path, size, sha256 FROM meeting_attachments')) {
      if (valid(r.path) && !isUnproven({ sha256: r.sha256, by: { source: 'meeting_attachments', owner: r.id } })) out.push({ path: r.path, sha256: r.sha256, size: Number(r.size), table: 'meeting_attachments' });
    }
  }
  return out;
}

/** Empreinte et taille d'un fichier ordinaire, lu par blocs de 256 Kio. */
function hashFile(path: string, size: number): { size: number; sha256: string } {
  const fd = openSync(path, 'r');
  const hash = createHash('sha256');
  try {
    const buffer = Buffer.allocUnsafe(256 * 1024);
    for (;;) {
      const n = readSync(fd, buffer, 0, buffer.length, null);
      if (!n) break;
      hash.update(buffer.subarray(0, n));
    }
  } finally { closeSync(fd); }
  return { size, sha256: hash.digest('hex') };
}

/** Fichier conservé regardé sans être lu : élément refusé, ou par quel chemin le lire et ses attributs. */
export type LookedFile = { kind: FileProblemKind } | { kind: 'file'; path: string; st: Stats };

/**
 * Regarde un fichier conservé, dans le magasin ou à sa place, sans suivre de lien dans son chemin. Accès refusé ou fichier retenu :
 * `unreadable` ; une autre erreur du système remonte telle quelle.
 */
export function lookAtFile(db: Db, directory: string, file: RequiredFile): LookedFile {
  return readingState(() => {
    const kept = keptFile(db, file);
    return kept !== null ? { kind: 'file', path: kept, st: lstatSync(kept) } : lookInPlace(directory, file.path);
  });
}
/** Le même regard, à sa place seulement : le magasin n'est pas consulté. */
function lookInPlace(directory: string, rel: string): LookedFile {
  let path = directory;
  for (const segment of rel.split('/')) {
    path = join(path, segment);
    if (lstatSync(path).isSymbolicLink()) return { kind: 'link' };
  }
  const st = lstatSync(path);
  return st.isFile() ? { kind: 'file', path, st } : { kind: 'not_file' };
}

/** État d'un fichier conservé sur le disque : élément refusé, ou taille et empreinte lues. */
type DiskState = { kind: FileProblemKind } | { kind: 'file'; size: number; sha256: string };
const diskStateOf = (db: Db, directory: string, file: RequiredFile): DiskState => stateOf(lookAtFile(db, directory, file));
function stateOf(looked: LookedFile): DiskState {
  return looked.kind !== 'file' ? looked : readingState(() => ({ kind: 'file', ...hashFile(looked.path, looked.st.size) }));
}

function readingState<T>(read: () => T): T | { kind: FileProblemKind } {
  try {
    return read();
  } catch (e) {
    if (isAltered(e)) return { kind: 'altered' };
    if (isUnreadable(e)) return { kind: 'unreadable' };
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { kind: 'missing' };
    if (code === 'EACCES' || code === 'EPERM' || code === 'EBUSY' || code === 'EIO') return { kind: 'unreadable' };
    throw e;
  }
}

function problemOf(file: RequiredFile, state: DiskState): FileProblemKind | null {
  if (state.kind !== 'file') return state.kind;
  return isOther(file, state) ? 'altered' : null;
}

/** Contrôle d'un seul fichier conservé (après son remplacement) : `null` s'il est conforme. */
export function checkFileOnDisk(db: Db, directory: string, file: RequiredFile): FileProblemKind | null {
  return problemOf(file, diskStateOf(db, directory, file));
}

/** Contrôle du seul fichier en clair de cette place, sans regarder dans le magasin. */
export function checkFileInPlace(directory: string, file: RequiredFile): FileProblemKind | null {
  return problemOf(file, stateOf(readingState(() => lookInPlace(directory, file.path))));
}

/**
 * Relevé de tous les écarts des fichiers conservés (D-372) : ne refuse rien, rend la liste. `withAttachments` ajoute les pièces
 * des cartes et des réunions (ouverture de l'espace) ; un même chemin n'est lu qu'une fois.
 */
export function inspectFilesOnDisk(db: Db, directory: string, skipDocuments?: SkippedDocuments, withAttachments = false): { required: RequiredFile[]; problems: FileProblem[] } {
  const steps = inspectSteps(db, directory, skipDocuments, withAttachments);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Même relevé, un fichier à la fois : `yield` après chaque lecture, avec les octets annoncés lus et à lire. */
export function* inspectSteps(db: Db, directory: string, skipDocuments?: SkippedDocuments, withAttachments = false): Generator<{ done: number; total: number }, { required: RequiredFile[]; problems: FileProblem[] }> {
  const required = [...requiredFiles(db, skipDocuments), ...(withAttachments ? attachmentFiles(db) : [])];
  const states = new Map<string, DiskState>();
  const problems: FileProblem[] = [];
  const total = [...new Map(required.map((f) => [f.path, f.size ?? 0])).values()].reduce((n, size) => n + size, 0);
  let done = 0;
  for (const file of required) {
    let state = states.get(file.path);
    if (!state) {
      state = diskStateOf(db, directory, file);
      states.set(file.path, state);
      yield { done: (done += file.size ?? 0), total };
    }
    const problem = problemOf(file, state);
    if (problem) problems.push({ ...file, problem });
  }
  return { required, problems };
}

/** Nom de fichier montré dans un refus (D-372) : dernier segment, sans le préfixe de version interne (`v<N>-`). */
const shownName = (relative: string): string => (relative.split('/').pop() ?? relative).replace(/^v\d+-/, '');

/** Refus au premier écart (sauvegarde, dossier des documents proposé P4D) : mêmes détails qu'avant D-372, nom du fichier ajouté au message. */
export function fileProblemError(p: FileProblem): PosError {
  switch (p.problem) {
    case 'link': return invalid('Un fichier conservé est remplacé par un lien.', { integrity: 'file_link', path: p.path });
    case 'not_file': return invalid('Un fichier conservé est remplacé par un élément non régulier.', { integrity: 'file_type', path: p.path });
    case 'unreadable': return invalid(`Un fichier conservé ne peut pas être lu (« ${shownName(p.path)} ») : accès refusé ou fichier retenu par un autre programme.`, { integrity: 'file_unreadable', path: p.path });
    case 'missing': return invalid(`Un fichier conservé référencé par la base est absent (« ${shownName(p.path)} »).`, { integrity: 'missing_file', table: p.table, path: p.path });
    default: return invalid(`Un fichier conservé ne correspond plus à son empreinte ou à sa taille enregistrée (« ${shownName(p.path)} »).`, { integrity: 'altered_file', table: p.table, path: p.path });
  }
}

/** Lecture bornée (256 Kio), sans suivre de lien dans le chemin d'un contenu conservé : refus au premier écart. */
export function requireFilesOnDisk(db: Db, directory: string, skipDocuments?: SkippedDocuments): void {
  const { problems } = inspectFilesOnDisk(db, directory, skipDocuments);
  if (problems[0]) throw fileProblemError(problems[0]);
}

/**
 * Documents rangés hors de l'espace (dossier partagé, P4B) d'après le dernier réglage tracé au Journal
 * (`documents.folder.changed`, champ `outside` ; résumé pour une trace plus ancienne). Sert à l'ouverture (D-372) : sans dossier
 * réglé sur ce poste, un document absent d'un tel espace peut être dans le partage, et l'accueil propose de régler le dossier.
 * La trace n'a jamais de projet : `project_id IS NULL` la fait lire par `events_project`, sans parcourir tout le Journal (D-665).
 */
export function documentsRangedOutside(db: Db): boolean {
  const row = db.get<{ outside: number | null; summary: string | null }>(
    `SELECT json_extract(data, '$.outside') AS outside, json_extract(data, '$.summary') AS summary FROM events
      WHERE project_id IS NULL AND action = 'documents.folder.changed' AND json_valid(data) ORDER BY seq DESC LIMIT 1`,
  );
  if (!row) return false;
  if (row.outside !== null) return row.outside === 1;
  return typeof row.summary === 'string' && row.summary.startsWith('Dossier des documents réglé');
}

/**
 * Écarts relevés à l'ouverture de l'espace (D-372), par base ouverte : l'espace s'ouvre, les pièces touchées sont listées dans
 * « Fichiers à vérifier » jusqu'à leur remplacement. Propre à la session, jamais écrit dans la base.
 */
const damaged = new WeakMap<Db, FileProblem[]>();
export function setDamagedFiles(db: Db, problems: readonly FileProblem[]): void {
  damaged.set(db, [...problems]);
}
export const damagedFilesOf = (db: Db): readonly FileProblem[] => damaged.get(db) ?? [];
