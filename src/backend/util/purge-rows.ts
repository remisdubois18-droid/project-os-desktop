/**
 * Aides de la suppression définitive (D-326), employées par le crochet `purgeItemData` de chaque module sur **ses propres tables** :
 * effacer les lignes rattachées à des objets effacés, en relevant leurs identifiants (événements du journal à effacer), leurs
 * fichiers et leurs empreintes. Appelées dans la transaction de la purge (protections d'ajout seul levées par le module `trash`).
 */
import type { Db } from '../db/sqlite';

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

function columnsOf(db: Db, table: string): Set<string> {
  return new Set(db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', table).map((c) => c.name));
}

/** Lignes effacées : identifiants (`id`), chemins de fichiers et empreintes relevés avant l'effacement. */
export interface PurgedRows {
  ids: string[];
  files: string[];
  contents: string[];
}

/**
 * Efface les lignes de `table` dont `column` vaut l'un des `values`. Relève `id`, et les colonnes de chemin (`fileColumns`) et
 * d'empreinte (`sha256Columns`) données. Table ou colonne absente : rien (module plus ancien sur ce poste).
 */
export function deleteRowsWhere(
  db: Db,
  table: string,
  column: string,
  values: readonly string[],
  opts: { fileColumns?: readonly string[]; sha256Columns?: readonly string[] } = {},
): PurgedRows {
  const out: PurgedRows = { ids: [], files: [], contents: [] };
  if (values.length === 0) return out;
  const cols = columnsOf(db, table);
  if (!cols.has(column)) return out;
  const fileCols = (opts.fileColumns ?? []).filter((c) => cols.has(c));
  const shaCols = (opts.sha256Columns ?? []).filter((c) => cols.has(c));
  const picked = [...(cols.has('id') ? ['id'] : []), ...fileCols, ...shaCols];
  for (const v of new Set(values)) {
    if (picked.length > 0) {
      for (const r of db.all<Record<string, unknown>>(`SELECT ${picked.map(quote).join(', ')} FROM ${quote(table)} WHERE ${quote(column)} = ?`, v)) {
        if (typeof r['id'] === 'string') out.ids.push(r['id']);
        for (const c of fileCols) if (typeof r[c] === 'string' && r[c] !== '') out.files.push(r[c] as string);
        for (const c of shaCols) if (typeof r[c] === 'string' && r[c] !== '') out.contents.push(r[c] as string);
      }
    }
    db.run(`DELETE FROM ${quote(table)} WHERE ${quote(column)} = ?`, v);
  }
  return out;
}

/** Vide `column` (NULL) dans les lignes de `table` qui citent l'un des `values` (objet effacé cité par un objet qui reste). */
export function clearColumnWhere(db: Db, table: string, column: string, values: readonly string[]): number {
  if (values.length === 0 || !columnsOf(db, table).has(column)) return 0;
  let n = 0;
  for (const v of new Set(values)) n += db.run(`UPDATE ${quote(table)} SET ${quote(column)} = NULL WHERE ${quote(column)} = ?`, v).changes;
  return n;
}

/** Réunit plusieurs relevés en un `PurgeOwned`. */
export function owned(...parts: readonly PurgedRows[]): { entityIds: string[]; files: string[]; contents: string[] } {
  return { entityIds: parts.flatMap((p) => p.ids), files: parts.flatMap((p) => p.files), contents: parts.flatMap((p) => p.contents) };
}
