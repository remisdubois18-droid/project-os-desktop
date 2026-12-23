/**
 * Suites gardées à part (D-485, reprise d'un projet depuis son dossier). Quand deux suites d'un même projet existent et que la personne
 * choisit celle du dossier, les événements que seule l'autre portait restent au Journal, qui ne perd jamais une ligne. Ils sont notés ici :
 * ils ne font plus partie du projet, donc ni de ses copies, ni de ses fichiers d'échange, ni de la comparaison de deux historiques.
 *
 * Deux autres tables gardent ce que la copie de cette suite ne porte pas : des lignes qui ne voyagent jamais (lien vers un autre projet,
 * brouillon tiré d'un enregistrement), remises en place si la suite revient, et le nom des fichiers restés dans l'Espace de travail, pour
 * qu'ils ne passent pas pour des fichiers sans propriétaire.
 */
import { createHash } from 'node:crypto';
import { quoteIdent, type Db } from '../db/sqlite';

/** Tables du module « projectcopy ». */
export const ASIDE_TABLE = 'project_events_aside';
export const ROWS_ASIDE_TABLE = 'project_rows_aside';
export const FILES_ASIDE_TABLE = 'project_files_aside';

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

/** Condition SQL : l'événement `alias` fait partie de la suite d'aujourd'hui. */
export const liveEvent = (db: Db, alias: string): string => (hasTable(db) ? `NOT EXISTS (SELECT 1 FROM ${ASIDE_TABLE} aside WHERE aside.event_id = ${alias}.id)` : '1');

/** Empreinte du contenu d'un événement tel qu'une copie du projet le porte : il y perd ses liens vers d'autres projets et ses citations. */
export const eventContent = (changes: unknown, data: unknown): string => createHash('sha256').update(JSON.stringify([changes, data])).digest('hex');

/** Contenu qu'une copie portait de cet événement quand il a été mis de côté. */
export const asideContent = (db: Db, eventId: string): string | null => db.get<{ content: string }>(`SELECT content_sha256 AS content FROM ${ASIDE_TABLE} WHERE event_id = ?`, eventId)?.content ?? null;

/** Dans la transaction de l'appelant : `back` rejoignent la suite d'aujourd'hui, `out` la quittent. */
export function moveAside(db: Db, projectId: string, { back, out }: { back: readonly string[]; out: readonly { id: string; content: string }[] }, at: string): void {
  for (const id of back) db.run(`DELETE FROM ${ASIDE_TABLE} WHERE event_id = ?`, id);
  for (const { id, content } of out) db.run(`INSERT INTO ${ASIDE_TABLE} (event_id, of_project, content_sha256, set_aside_at) VALUES (?, ?, ?, ?)`, id, projectId, content, at);
}

type Row = Record<string, string | number | null>;

export function keepRowAside(db: Db, projectId: string, table: string, row: Row, at: string): void {
  db.run(`INSERT INTO ${ROWS_ASIDE_TABLE} (of_project, table_name, row, set_aside_at) VALUES (?, ?, ?, ?)`, projectId, table, JSON.stringify(row), at);
}

/** Remet en place les lignes dont tout ce qu'elles citent est revenu ; les autres attendent. */
export function returnRows(db: Db, projectId: string): void {
  const waiting = db.all<{ id: number; name: string; row: string }>(`SELECT rowid AS id, table_name AS name, row FROM ${ROWS_ASIDE_TABLE} WHERE of_project = ? ORDER BY rowid DESC`, projectId);
  for (const { id, name, row } of waiting) {
    const values = JSON.parse(row) as Row;
    const columns = db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', name).map((c) => c.name).filter((c) => c in values);
    if (columns.length === 0) continue;
    const parents = db.all<{ from: string; table: string; to: string | null }>('SELECT "from", "table", "to" FROM pragma_foreign_key_list(?)', name);
    // L'autre bout d'un lien n'a pas de clé étrangère.
    if (name === 'links') parents.push({ from: 'to_id', table: 'items', to: 'id' });
    if (!parents.every((p) => values[p.from] == null || db.get(`SELECT 1 AS x FROM ${quoteIdent(p.table)} WHERE ${quoteIdent(p.to ?? 'id')} = ?`, values[p.from]))) continue;
    const { changes } = db.run(`INSERT OR IGNORE INTO ${quoteIdent(name)} (${columns.map(quoteIdent).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, ...columns.map((c) => values[c] ?? null));
    if (changes > 0) db.run(`DELETE FROM ${ROWS_ASIDE_TABLE} WHERE rowid = ?`, id);
  }
}

/** Tables dont chaque ligne cite un fichier de l'Espace de travail (`relative_path`, `sha256`). */
export const FILE_TABLES = ['document_versions', 'card_files', 'meeting_attachments'] as const;

export function keepFileAside(db: Db, projectId: string, file: { path: string; sha256: string }, at: string): void {
  db.run(`INSERT OR REPLACE INTO ${FILES_ASIDE_TABLE} (path, of_project, sha256, set_aside_at) VALUES (?, ?, ?, ?)`, file.path, projectId, file.sha256, at);
}

/** Un fichier de nouveau cité par le projet n'est plus à part. */
export function returnFiles(db: Db, projectId: string): void {
  for (const table of FILE_TABLES) db.run(`DELETE FROM ${FILES_ASIDE_TABLE} WHERE of_project = ? AND path IN (SELECT relative_path FROM ${table})`, projectId);
}

/** Éléments que seule une suite gardée à part connaît, et ses fichiers : un projet effacé les emporte aussi. */
export function asideBelongings(db: Db, projectId: string): { itemIds: string[]; files: { path: string; sha256: string }[] } {
  if (!hasTable(db)) return { itemIds: [], files: [] };
  return {
    itemIds: db
      .all<{ id: string }>(`SELECT DISTINCT e.entity_id AS id FROM ${ASIDE_TABLE} a JOIN events e ON e.id = a.event_id WHERE a.of_project = ? AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = e.entity_id)`, projectId)
      .map((r) => r.id),
    files: db.all(`SELECT path, sha256 FROM ${FILES_ASIDE_TABLE} WHERE of_project = ?`, projectId),
  };
}

/** Fichiers des suites gardées à part : ils ne sont pas sans propriétaire. */
export const asideFiles = (db: Db): string[] => (hasTable(db) ? db.all<{ path: string }>(`SELECT path FROM ${FILES_ASIDE_TABLE}`).map((f) => f.path) : []);
