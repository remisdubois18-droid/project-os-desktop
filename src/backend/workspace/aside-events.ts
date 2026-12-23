/**
 * Suites gardées à part (D-485, reprise d'un projet depuis son dossier). Quand deux suites d'un même projet existent et que la personne
 * choisit celle du dossier, les événements que seule l'autre portait restent au Journal, qui ne perd jamais une ligne. Ils sont notés ici :
 * ils ne font plus partie du projet, donc ni de ses copies, ni de ses fichiers d'échange, ni de la comparaison de deux historiques.
 *
 * Deux autres tables gardent ce que la copie de cette suite ne porte pas : des lignes qui ne voyagent jamais (lien vers un autre projet,
 * brouillon tiré d'un enregistrement), remises en place si la suite revient, et le nom des fichiers restés dans l'Espace de travail, pour
 * qu'ils ne passent pas pour des fichiers sans propriétaire.
 *
 * Une version de document laisse sa place : les deux suites numérotent les leurs de la même façon, donc sous le même nom. Son fichier est
 * renommé après la transaction (`settleAsideFiles`), et le retrouve si sa suite revient. Dans le magasin (D-500), rien ne bouge : le contenu
 * y est rangé sous son empreinte, et la note ci-dessous est ce qui le cite encore.
 */
import { createHash } from 'node:crypto';
import { existsSync } from '../util/fs';
import { join } from 'node:path';
import { quoteIdent, type Db } from '../db/sqlite';
import { ensureFolderOf } from '../util/temp-files';
import { renameWithRetrySync, requireConfinedPath } from '../util/files';
import { DOCUMENT_USES } from './document-contents';
import { checkFileInPlace, documentsFolderOf } from './integrity';
import { keptContentsOf } from './kept-contents';
import { STORED_CONTENTS_TABLE } from './stored-contents';

/** Tables du module « projectcopy ». */
export const ASIDE_TABLE = 'project_events_aside';
export const ROWS_ASIDE_TABLE = 'project_rows_aside';
export const FILES_ASIDE_TABLE = 'project_files_aside';
/** Usage de la table des contenus tenu par les fichiers mis de côté. */
export const ASIDE_USE = 'project_aside';

const present = new WeakSet<Db>();
function hasTable(db: Db): boolean {
  if (present.has(db)) return true;
  if (db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", ASIDE_TABLE) === undefined) return false;
  present.add(db);
  return true;
}

export function asideEvents(db: Db, projectId: string): ReadonlySet<string> {
  return hasTable(db) ? new Set(db.all<{ id: string }>(`SELECT event_id AS id FROM ${ASIDE_TABLE} WHERE of_project = ?`, projectId).map((r) => r.id)) : new Set();
}

export const isAside = (db: Db, eventId: string): boolean => hasTable(db) && db.get(`SELECT 1 AS x FROM ${ASIDE_TABLE} WHERE event_id = ?`, eventId) !== undefined;

/**
 * Condition SQL : l'événement `alias` fait partie de la suite d'aujourd'hui. À demander juste avant la lecture, jamais gardée. Rien n'est à
 * part, le cas de presque tous : la condition n'en est pas une, et la lecture garde son index.
 */
export const liveEvent = (db: Db, alias: string): string =>
  hasTable(db) && db.get(`SELECT 1 AS x FROM ${ASIDE_TABLE} LIMIT 1`) !== undefined ? `NOT EXISTS (SELECT 1 FROM ${ASIDE_TABLE} aside WHERE aside.event_id = ${alias}.id)` : '1';

/** Empreinte du contenu d'un événement tel qu'une copie du projet le porte : il y perd ses liens vers d'autres projets et ses citations. */
export const eventContent = (changes: unknown, data: unknown): string => createHash('sha256').update(JSON.stringify([changes, data])).digest('hex');

/** Contenu qu'une copie portait de cet événement quand il a été mis de côté. */
export const asideContent = (db: Db, eventId: string): string | null => db.get<{ content: string }>(`SELECT content_sha256 AS content FROM ${ASIDE_TABLE} WHERE event_id = ?`, eventId)?.content ?? null;

/** Dans la transaction de l'appelant : `back` rejoignent la suite d'aujourd'hui, `out` la quittent. */
export function moveAside(db: Db, projectId: string, { back, out }: { back: readonly string[]; out: readonly { id: string; content: string }[] }, at: string): void {
  for (const id of back) db.run(`DELETE FROM ${ASIDE_TABLE} WHERE event_id = ?`, id);
  for (const { id, content } of out) db.run(`INSERT INTO ${ASIDE_TABLE} (event_id, of_project, content_sha256, set_aside_at) VALUES (?, ?, ?, ?)`, id, projectId, content, at);
  if (out.length === 0) return;
  // Une copie arrêtée avant une suppression définitive de cette suite n'est peut-être pas encore partie : elle ne se reprend pas non plus.
  db.run(
    `UPDATE ${ASIDE_TABLE} SET dropped = 1 WHERE of_project = ?1 AND folder_id IS NULL AND (SELECT seq FROM events e WHERE e.id = event_id) <
       (SELECT MAX(e.seq) FROM events e JOIN ${ASIDE_TABLE} a ON a.event_id = e.id WHERE a.of_project = ?1 AND a.folder_id IS NULL AND e.entity_kind = 'project' AND e.action = 'purged')`,
    projectId,
  );
}

/** Les suites mises de côté par cette reprise ont leur copie dans ce dossier. */
export const asideIsIn = (db: Db, projectId: string, folderId: string): void => void db.run(`UPDATE ${ASIDE_TABLE} SET folder_id = ? WHERE of_project = ? AND folder_id IS NULL`, folderId, projectId);
/** Dossiers où une suite mise de côté peut encore être reprise. */
export const asideFolders = (db: Db, projectId: string): string[] => db.all<{ id: string }>(`SELECT DISTINCT folder_id AS id FROM ${ASIDE_TABLE} WHERE of_project = ? AND dropped = 0 AND folder_id IS NOT NULL`, projectId).map((r) => r.id);

/**
 * Quelque chose vient d'être supprimé pour de bon : les copies des suites mises de côté jusqu'ici le contiennent peut-être encore. Elles
 * quittent le dossier au prochain passage et ne se reprennent plus. Leurs événements restent au Journal, hors du projet.
 */
export const dropAside = (db: Db, projectId: string): void => void db.run(`UPDATE ${ASIDE_TABLE} SET dropped = 1 WHERE of_project = ? AND dropped = 0`, projectId);
/** Derniers événements possibles des copies qui doivent encore quitter le dossier. */
export const droppedEvents = (db: Db, projectId: string): ReadonlySet<string> => new Set(db.all<{ id: string }>(`SELECT event_id AS id FROM ${ASIDE_TABLE} WHERE of_project = ? AND dropped = 1`, projectId).map((r) => r.id));
/** Ce dossier vient d'être regardé en entier : plus aucune copie arrêtée à ces événements n'y est. */
export function asideHasLeft(db: Db, folderId: string, events: ReadonlySet<string>): void {
  for (const id of events) db.run(`UPDATE ${ASIDE_TABLE} SET dropped = 2 WHERE event_id = ? AND folder_id = ? AND dropped = 1`, id, folderId);
}

type Row = Record<string, string | number | null>;

export function keepRowAside(db: Db, projectId: string, table: string, row: Row, at: string): void {
  db.run(`INSERT INTO ${ROWS_ASIDE_TABLE} (of_project, table_name, row, set_aside_at) VALUES (?, ?, ?, ?)`, projectId, table, JSON.stringify(row), at);
}

/** Valeur propre au poste d'une ligne qui part avec sa suite : la copie ne la porte pas. Notée sous le nom « table.colonne ». */
export function keepValueAside(db: Db, projectId: string, { table, column }: { table: string; column: string }, id: string, value: string | number, at: string): void {
  keepRowAside(db, projectId, `${table}.${column}`, { id, value }, at);
}

/** Remet en place les lignes dont tout ce qu'elles citent est revenu ; les autres attendent. */
export function returnRows(db: Db, projectId: string): void {
  const waiting = db.all<{ id: number; name: string; row: string }>(`SELECT rowid AS id, table_name AS name, row FROM ${ROWS_ASIDE_TABLE} WHERE of_project = ? ORDER BY rowid DESC`, projectId);
  for (const { id, name, row } of waiting) {
    const values = JSON.parse(row) as Row;
    const done = () => db.run(`DELETE FROM ${ROWS_ASIDE_TABLE} WHERE rowid = ?`, id);
    const [table, column] = name.split('.') as [string, string?];
    if (column !== undefined) {
      if (db.run(`UPDATE ${quoteIdent(table)} SET ${quoteIdent(column)} = ? WHERE id = ?`, values.value ?? null, values.id ?? null).changes > 0) done();
      continue;
    }
    const columns = db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', name).map((c) => c.name).filter((c) => c in values);
    if (columns.length === 0) continue;
    const parents = db.all<{ from: string; table: string; to: string | null }>('SELECT "from", "table", "to" FROM pragma_foreign_key_list(?)', name);
    // L'autre bout d'un lien n'a pas de clé étrangère.
    if (name === 'links') parents.push({ from: 'to_id', table: 'items', to: 'id' });
    if (!parents.every((p) => values[p.from] == null || db.get(`SELECT 1 AS x FROM ${quoteIdent(p.table)} WHERE ${quoteIdent(p.to ?? 'id')} = ?`, values[p.from]))) continue;
    const { changes } = db.run(`INSERT OR IGNORE INTO ${quoteIdent(name)} (${columns.map(quoteIdent).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, ...columns.map((c) => values[c] ?? null));
    if (changes > 0) done();
  }
}

/** Tables dont chaque ligne cite un fichier de l'Espace de travail (`relative_path`, `sha256`). */
export const FILE_TABLES = ['document_versions', 'card_files', 'meeting_attachments'] as const;

interface AsideFile {
  path: string;
  sha256: string;
  /** Place d'origine d'une version de document ; `null` : le fichier n'a pas bougé. */
  origin: string | null;
}

/** Place d'une version mise de côté : le numéro de la version, jamais son nom, que l'autre suite peut porter aussi. */
export const asidePlace = (documentId: string, versionId: string): string => `files/documents/${documentId}/a-part/${versionId}`;

export function keepFileAside(db: Db, projectId: string, { path, sha256, origin }: AsideFile, at: string): void {
  db.run(`INSERT OR REPLACE INTO ${FILES_ASIDE_TABLE} (path, of_project, sha256, origin, set_aside_at) VALUES (?, ?, ?, ?, ?)`, path, projectId, sha256, origin, at);
}

/** Un fichier resté à sa place et de nouveau cité par le projet n'est plus à part. */
export function returnFiles(db: Db, projectId: string): void {
  for (const table of FILE_TABLES) db.run(`DELETE FROM ${FILES_ASIDE_TABLE} AS f WHERE of_project = ? AND origin IS NULL AND EXISTS (SELECT 1 FROM ${table} t WHERE t.relative_path = f.path AND t.sha256 = f.sha256)`, projectId);
  db.run(`DELETE FROM ${FILES_ASIDE_TABLE} AS f WHERE of_project = ? AND origin IS NULL AND EXISTS (SELECT 1 FROM import_batches b WHERE b.stored_path = f.path AND b.file_sha256 = f.sha256)`, projectId);
  db.run(
    `DELETE FROM ${FILES_ASIDE_TABLE} AS f WHERE of_project = ? AND origin IS NULL
       AND EXISTS (SELECT 1 FROM ${STORED_CONTENTS_TABLE} c WHERE c.use = ? AND c.sha256 = f.sha256 AND instr(f.path, '/originals/' || c.owner_id || '/') > 0)`,
    projectId,
    DOCUMENT_USES.original,
  );
}

const lookAt = (directory: string, path: string, sha256: string) => checkFileInPlace(directory, { table: 'document_versions', path, sha256, size: null });
const isHere = (directory: string, path: string, sha256: string): boolean => lookAt(directory, path, sha256) === null;

/** Cette version, absente de sa place, est ici parmi les fichiers mis de côté : elle y reviendra. */
export function comesBack(db: Db, directory: string, version: { path: string; sha256: string }): boolean {
  return db.all<{ path: string }>(`SELECT path FROM ${FILES_ASIDE_TABLE} WHERE origin = ? AND sha256 = ?`, version.path, version.sha256).some((f) => isHere(directory, f.path, version.sha256));
}

/** Le fichier trouvé à cette place est encore celui d'une suite mise de côté : il va la laisser. */
export function leavesPlace(db: Db, directory: string, path: string): boolean {
  return db.all<{ sha256: string }>(`SELECT sha256 FROM ${FILES_ASIDE_TABLE} WHERE origin = ?`, path).some((f) => isHere(directory, path, f.sha256));
}

/** Versions mises de côté que le projet cite de nouveau. */
export const returningVersions = (db: Db, projectId: string): { path: string; origin: string; sha256: string }[] =>
  db.all(`SELECT f.path, f.origin, f.sha256 FROM ${FILES_ASIDE_TABLE} f JOIN document_versions v ON v.relative_path = f.origin AND v.sha256 = f.sha256 WHERE f.of_project = ?`, projectId);
export const forgetFileAside = (db: Db, path: string): void => void db.run(`DELETE FROM ${FILES_ASIDE_TABLE} WHERE path = ?`, path);

/** Bases où un fichier retenu par un autre programme attend encore son déplacement. */
const held = new WeakSet<Db>();
/** Un déplacement est à refaire. Un fichier perdu ou abîmé n'en est pas un : le relire sans fin ne le rendrait pas. */
export const hasHeldFiles = (db: Db): boolean => held.has(db);

/**
 * Après une reprise : chaque version mise de côté quitte sa place, puis celles qui sont revenues la retrouvent. Un fichier n'est déplacé que
 * reconnu à son contenu, et jamais par-dessus un autre. Un fichier retenu par un autre programme est repris peu après, ou à l'ouverture
 * suivante, avant le relevé des fichiers. Avec un dossier de documents commun, rien n'est à ranger ici.
 */
export function settleAsideFiles(db: Db, directory: string, requireLockOwned: () => void = () => undefined): void {
  held.delete(db);
  if (!hasTable(db) || documentsFolderOf(db) !== null) return;
  const abs = (path: string) => join(directory, ...path.split('/'));
  const move = (from: string, to: string, sha256: string): void => {
    if (!existsSync(abs(from)) || existsSync(abs(to))) return;
    const problem = lookAt(directory, from, sha256);
    if (problem === 'unreadable') held.add(db);
    if (problem !== null) return;
    try {
      requireLockOwned();
      requireConfinedPath(abs(to), directory);
      ensureFolderOf(abs(to));
      renameWithRetrySync(abs(from), abs(to));
    } catch {
      // La note reste, et le geste se refait.
      held.add(db);
    }
  };
  const cited = (f: AsideFile): boolean => db.get('SELECT 1 AS x FROM document_versions WHERE relative_path = ? AND sha256 = ?', f.origin, f.sha256) !== undefined;
  const moved = db.all<AsideFile>(`SELECT path, sha256, origin FROM ${FILES_ASIDE_TABLE} WHERE origin IS NOT NULL`);
  for (const f of moved) if (!cited(f)) move(f.origin!, f.path, f.sha256);
  for (const f of moved) {
    if (!cited(f)) continue;
    move(f.path, f.origin!, f.sha256);
    if (keptContentsOf(db)?.holds(f.sha256) || isHere(directory, f.origin!, f.sha256)) forgetFileAside(db, f.path);
  }
}

/** Les mêmes, avec le contenu attendu à chaque place. */
export const asideContents = (db: Db): { rel: string; sha256: string }[] =>
  hasTable(db) ? db.all(`SELECT path AS rel, sha256 FROM ${FILES_ASIDE_TABLE} UNION SELECT origin, sha256 FROM ${FILES_ASIDE_TABLE} WHERE origin IS NOT NULL`) : [];

/** Un élément supprimé pour de bon l'est aussi de ce qui est gardé à part ici : lignes qui le citent, fichiers de son dossier. */
export function purgeAside(db: Db, projectId: string, itemIds: readonly string[]): { files: string[]; contents: string[] } {
  const files: AsideFile[] = [];
  for (const id of itemIds) {
    db.run(`DELETE FROM ${ROWS_ASIDE_TABLE} WHERE of_project = ? AND instr(row, ?) > 0`, projectId, id);
    files.push(...db.all<AsideFile>(`DELETE FROM ${FILES_ASIDE_TABLE} WHERE of_project = ? AND instr(path, ?) > 0 RETURNING path, sha256, origin`, projectId, `/${id}/`));
  }
  return { files: files.flatMap((f) => (f.origin === null ? [f.path] : [f.path, f.origin])), contents: files.map((f) => f.sha256) };
}

/** Éléments partis du projet sans que rien ne les y cite plus : un projet effacé emporte ce qui leur reste attaché ici. */
export function asideBelongings(db: Db, projectId: string): { itemIds: string[]; imports: string[]; files: { path: string; sha256: string }[] } {
  if (!hasTable(db)) return { itemIds: [], imports: [], files: [] };
  return {
    itemIds: db.all<{ id: string }>("SELECT DISTINCT entity_id AS id FROM events e WHERE project_id = ? AND entity_kind = 'item' AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = e.entity_id)", projectId).map((r) => r.id),
    imports: db.all<{ id: string }>(`SELECT json_extract(row, '$.id') AS id FROM ${ROWS_ASIDE_TABLE} WHERE of_project = ? AND table_name = 'import_batches.stored_path'`, projectId).map((r) => r.id),
    files: db.all(`SELECT path, sha256 FROM ${FILES_ASIDE_TABLE} WHERE of_project = ? UNION SELECT origin, sha256 FROM ${FILES_ASIDE_TABLE} WHERE of_project = ? AND origin IS NOT NULL`, projectId, projectId),
  };
}

/** Fichiers des suites gardées à part, là où ils sont et là où ils étaient : ils ne sont pas sans propriétaire. */
export const asideFiles = (db: Db): string[] => (hasTable(db) ? db.all<{ path: string }>(`SELECT path FROM ${FILES_ASIDE_TABLE} UNION SELECT origin FROM ${FILES_ASIDE_TABLE} WHERE origin IS NOT NULL`).map((f) => f.path) : []);
