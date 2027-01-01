/** Fiches en double nées d'un même fichier importé par deux personnes (D-1481) : les trouver, puis n'en garder qu'une. */
import type { Item } from '../../core/contracts/entities';
import { PosError } from '../../core/contracts/errors';
import { twinCards, type TwinCards, type TwinChoice } from '../../core/domain/import-twins';
import { isLinkField, linkedIds, mapLinked } from '../../core/domain/link-fields';
import { findType } from '../../core/domain/method-model';
import type { WorkspaceSession } from './session';

const CHANGED = 'Ces fiches ont changé depuis. Relisez la liste, puis choisissez de nouveau.';

export type Born = readonly (readonly [mark: string, itemId: string])[];

/** Ce qui se pose sur une fiche sans être dans ses champs : la fiche qui partirait l'emporterait, à la personne de regarder. Pièce et étiquette que l'autre a aussi : rien ne se perd. */
const CARRIED = [
  'links WHERE it.id IN (from_id, to_id)',
  'card_comments WHERE item_id = it.id AND deleted_at IS NULL',
  'card_files WHERE item_id = it.id AND file_name NOT IN (SELECT file_name FROM card_files WHERE item_id = it.eldest)',
  'label_assignments WHERE item_id = it.id AND label_id NOT IN (SELECT label_id FROM label_assignments WHERE item_id = it.eldest)',
  'checklist_items WHERE item_id = it.id',
  'timesheets_entries WHERE item_id = it.id',
  'items WHERE parent_id = it.id AND deleted_at IS NULL',
]
  .map((from) => `SELECT 1 FROM it, ${from}`)
  .join(' UNION ALL ');

/** Fiche gardée à la place de celle-ci, si c'est un choix entre deux doubles qui l'a mise à la corbeille. */
export const keptFor = (s: WorkspaceSession, id: string): string | null =>
  s.db.get<{ kept: string | null }>(`SELECT json_extract(data, '$.kept') AS kept FROM events WHERE entity_kind = 'item' AND entity_id = ? AND action = 'deleted' ORDER BY seq DESC LIMIT 1`, id)?.kept ?? null;

/** `items` : les fiches du projet, corbeille comprise, des seuls types que l'import crée. */
export function importTwins(s: WorkspaceSession, items: readonly Item[], born: Born): TwinCards[] {
  const hasMore = (id: string, eldest: string): boolean => s.db.get(`WITH it (id, eldest) AS (VALUES (?, ?)) ${CARRIED} LIMIT 1`, id, eldest) !== undefined;
  return twinCards(born, items, hasMore, (id) => keptFor(s, id));
}

/** La fiche gardée revient de la corbeille si elle y était, les autres y vont ; ce qui les désignait la désigne. À appeler dans une écriture. Rend le nombre de fiches parties et revenues. */
export function keepOneOfTwins(s: WorkspaceSession, projectId: string, twins: readonly TwinCards[], keep: readonly TwinChoice[]): { removed: number; restored: number } {
  const known = new Set(twins.map((t) => [...t.ids].sort().join()));
  const kept = new Map<string, string>();
  for (const { id, over } of keep) {
    if (!known.has([id, ...over].sort().join()) || [id, ...over].some((x) => kept.has(x))) throw new PosError('CONFLICT', CHANGED);
    for (const gone of over) kept.set(gone, id);
  }
  if ([...kept.values()].some((id) => kept.has(id))) throw new PosError('CONFLICT', CHANGED);
  let [removed, restored] = [0, 0];
  for (const { id } of keep) {
    const card = s.items.get(id);
    if (card.deletedAt === null) continue;
    s.items.restore({ id, rev: card.rev });
    restored++;
  }
  const def = s.projects.methodOf(s.projects.get(projectId));
  for (const item of s.items.listReadable({ projectId })) {
    if (kept.has(item.id)) continue;
    const moved = (findType(def, item.typeKey)?.fields ?? []).filter((f) => isLinkField(f) && linkedIds(item.fields[f.key]).some((id) => kept.has(id)));
    if (moved.length === 0) continue;
    s.items.update({ id: item.id, rev: item.rev, fields: Object.fromEntries(moved.map((f) => [f.key, mapLinked(item.fields[f.key]!, (id) => kept.get(id) ?? id)])) });
  }
  for (const [id, instead] of kept) {
    const card = s.items.get(id);
    if (card.deletedAt !== null) continue;
    s.items.delete({ id, rev: card.rev, kept: instead });
    removed++;
  }
  return { removed, restored };
}
