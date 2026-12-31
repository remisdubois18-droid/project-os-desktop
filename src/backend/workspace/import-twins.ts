/** Fiches en double nées d'un même fichier importé par deux personnes (D-1481) : les trouver, puis n'en garder qu'une. */
import type { Item } from '../../core/contracts/entities';
import { PosError } from '../../core/contracts/errors';
import { twinCards, type TwinCards, type TwinChoice } from '../../core/domain/import-twins';
import { isLinkField, linkedIds, mapLinked } from '../../core/domain/link-fields';
import { findType } from '../../core/domain/method-model';
import type { WorkspaceSession } from './session';

const CHANGED = 'Ces fiches ont changé depuis. Relisez la liste, puis choisissez de nouveau.';

export type Born = readonly (readonly [mark: string, itemId: string])[];

/** `items` : les fiches du projet, des seuls types que l'import crée. */
export function importTwins(s: WorkspaceSession, items: readonly Item[], born: Born): TwinCards[] {
  // Un commentaire ou un lien posé sur la fiche qui partirait : à la personne de regarder.
  const hasMore = (id: string): boolean =>
    s.db.get('SELECT 1 AS x FROM links WHERE from_id = ? OR to_id = ? LIMIT 1', id, id) !== undefined || s.db.get('SELECT 1 AS x FROM card_comments WHERE item_id = ? AND deleted_at IS NULL LIMIT 1', id) !== undefined;
  return twinCards(born, items, hasMore);
}

/** Met les autres à la corbeille ; ce qui les désignait désigne la fiche gardée. À appeler dans une écriture. Rend le nombre de fiches parties. */
export function keepOneOfTwins(s: WorkspaceSession, projectId: string, twins: readonly TwinCards[], keep: readonly TwinChoice[]): number {
  const known = new Set(twins.map((t) => [...t.ids].sort().join()));
  const kept = new Map<string, string>();
  for (const { id, over } of keep) {
    if (!known.has([id, ...over].sort().join()) || [id, ...over].some((x) => kept.has(x))) throw new PosError('CONFLICT', CHANGED);
    for (const gone of over) kept.set(gone, id);
  }
  if ([...kept.values()].some((id) => kept.has(id))) throw new PosError('CONFLICT', CHANGED);
  const def = s.projects.methodOf(s.projects.get(projectId));
  for (const item of s.items.listReadable({ projectId })) {
    if (kept.has(item.id)) continue;
    const moved = (findType(def, item.typeKey)?.fields ?? []).filter((f) => isLinkField(f) && linkedIds(item.fields[f.key]).some((id) => kept.has(id)));
    if (moved.length === 0) continue;
    s.items.update({ id: item.id, rev: item.rev, fields: Object.fromEntries(moved.map((f) => [f.key, mapLinked(item.fields[f.key]!, (id) => kept.get(id) ?? id)])) });
  }
  for (const id of kept.keys()) s.items.delete({ id, rev: s.items.get(id).rev });
  return kept.size;
}
