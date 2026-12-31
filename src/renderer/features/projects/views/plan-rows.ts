/**
 * Ranger les lignes du planning (D-945, UC-16), sans React et sans appel : monter, descendre, mettre une ligne sous celle du dessus (sous-élément),
 * la remonter d'un niveau, ou la déposer ailleurs. Une ligne garde ses sous-éléments. Le rang est celui de `rank.ts` : seules les lignes déplacées
 * sont écrites. Le parent suit la règle unique du découpage (`judgeParentMove`), comme l'arborescence.
 */
import type { Item } from '../../../../core/contracts/entities';
import { comparePlanOrder, planKey, rankBetween } from '../../../../core/domain/rank';
import { judgeParentMove } from '../../../../core/domain/wbs-tree';
import type { GanttRow } from '../gantt/gantt-model';
import { ancestorsIn, subtreeHeightIn, wbsIndex } from '../wbs/wbs-model';

export type RowMove = 'up' | 'down' | 'in' | 'out';
export type RowSide = 'before' | 'after' | 'inside';

export interface RowPlace {
  parentId?: string | null;
  planRank: string | null;
}
/** Une ligne à écrire : sa place d'avant et la nouvelle ; `parentId` absent : le parent ne change pas. */
export interface RowStep {
  itemId: string;
  before: RowPlace;
  after: RowPlace;
}
export type RowPlan = { ok: true; steps: RowStep[] } | { ok: false; why: string };

export const ROW_FIRST = 'Déjà la première ligne de son niveau.';
export const ROW_LAST = 'Déjà la dernière ligne de son niveau.';
export const ROW_NO_ABOVE = 'Aucune ligne de même niveau au-dessus : elle ne peut pas devenir un sous-élément.';
export const ROW_TOP = 'Déjà au premier niveau.';
export const ROW_MIXED = 'Choisissez des lignes d’un même niveau, sous le même parent.';
export const ROW_ITSELF = 'Une ligne ne peut pas être déposée sous elle-même.';
export const ROW_TIGHT = 'Plus de place entre ces deux lignes : déposez-la ailleurs, puis ramenez-la.';

export interface RowsInput {
  /** Éléments du planning, tous, à leur place la plus récente. */
  items: readonly Item[];
  /** Éléments du projet : un parent hors du planning compte dans la profondeur. */
  projectItems: readonly Item[];
  /** Lignes montrées, dans l'ordre. */
  rows: readonly Pick<GanttRow, 'id' | 'phase'>[];
}

/** Lignes choisies sans celles qu'un parent choisi emmène déjà, dans l'ordre montré. */
export function topPicked(a: RowsInput, picked: ReadonlySet<string>): string[] {
  const byId = new Map(a.items.map((i) => [i.id, i]));
  const carried = (id: string): boolean => {
    const seen = new Set([id]);
    for (let up = byId.get(id)?.parentId; up && !seen.has(up); up = byId.get(up)?.parentId) {
      if (picked.has(up)) return true;
      seen.add(up);
    }
    return false;
  };
  return a.rows.filter((r) => picked.has(r.id) && !r.phase && !carried(r.id)).map((r) => r.id);
}

const context = (a: RowsInput) => {
  const byId = new Map(a.items.map((i) => [i.id, i]));
  // Un parent hors du planning ne se voit pas : la ligne est montrée au premier niveau.
  const parentOf = (id: string): string | null => {
    const p = byId.get(id)?.parentId;
    return p && byId.has(p) ? p : null;
  };
  const siblings = (parent: string | null): Item[] => a.items.filter((i) => parentOf(i.id) === parent).sort(comparePlanOrder);
  return { byId, parentOf, siblings };
};

/** Met les lignes `ids`, dans cet ordre, sous `parent`, juste après `after` (`null` : en premier). */
function place(a: RowsInput, ids: readonly string[], parent: string | null, after: string | null): RowPlan {
  const { byId, parentOf, siblings } = context(a);
  const tree = wbsIndex(a.projectItems);
  const above = parent === null ? [] : [parent, ...ancestorsIn(tree, parent)];
  if (ids.some((id) => above.includes(id))) return { ok: false, why: ROW_ITSELF };
  const others = siblings(parent).filter((i) => !ids.includes(i.id));
  const at = after === null ? 0 : others.findIndex((i) => i.id === after) + 1;
  let low = at > 0 ? planKey(others[at - 1]!) : null;
  const high = others[at] ? planKey(others[at]!) : null;
  const steps: RowStep[] = [];
  for (const id of ids) {
    const item = byId.get(id);
    if (!item) continue;
    const moves = parentOf(id) !== parent;
    if (moves && parent !== null) {
      const verdict = judgeParentMove({ itemId: id, itemRef: item.ref, parentId: parent, parentRef: byId.get(parent)?.ref ?? '', ancestorsOfParent: ancestorsIn(tree, parent), subtreeHeight: subtreeHeightIn(tree, id) });
      if (!verdict.ok) return { ok: false, why: verdict.message };
    }
    let planRank: string;
    try {
      planRank = rankBetween(low, high);
    } catch {
      return { ok: false, why: ROW_TIGHT };
    }
    low = planRank;
    steps.push({ itemId: id, before: { ...(moves ? { parentId: item.parentId ?? null } : {}), planRank: item.planRank ?? null }, after: { ...(moves ? { parentId: parent } : {}), planRank } });
  }
  return { ok: true, steps };
}

/** Ligne de même niveau montrée juste au-dessus, à la place la plus récente ; `null` : la première. */
export function shownAbove(a: RowsInput, id: string): string | null {
  const { parentOf, siblings } = context(a);
  const shown = new Set(a.rows.map((r) => r.id));
  const seen = siblings(parentOf(id)).filter((i) => shown.has(i.id));
  return seen[seen.findIndex((i) => i.id === id) - 1]?.id ?? null;
}

export function planRowMove(a: RowsInput, ids: readonly string[], move: RowMove): RowPlan {
  const { parentOf, siblings } = context(a);
  const parent = parentOf(ids[0] ?? '');
  if (ids.length === 0 || ids.some((id) => parentOf(id) !== parent)) return { ok: false, why: ROW_MIXED };
  // Les voisines sont celles que la personne voit ; une ligne masquée par le filtre garde sa place.
  const shown = new Set(a.rows.map((r) => r.id));
  const all = siblings(parent);
  const seen = all.filter((i) => shown.has(i.id));
  const first = seen.findIndex((i) => ids.includes(i.id));
  const last = seen.findLastIndex((i) => ids.includes(i.id));
  const justBefore = (id: string): string | null => {
    const rest = all.filter((i) => !ids.includes(i.id));
    return rest[rest.findIndex((i) => i.id === id) - 1]?.id ?? null;
  };
  if (move === 'up') return first <= 0 ? { ok: false, why: ROW_FIRST } : place(a, ids, parent, justBefore(seen[first - 1]!.id));
  if (move === 'down') return last < 0 || last >= seen.length - 1 ? { ok: false, why: ROW_LAST } : place(a, ids, parent, seen[last + 1]!.id);
  if (move === 'in') {
    if (first <= 0) return { ok: false, why: ROW_NO_ABOVE };
    const under = seen[first - 1]!.id;
    return place(a, ids, under, siblings(under).at(-1)?.id ?? null);
  }
  return parent === null ? { ok: false, why: ROW_TOP } : place(a, ids, parentOf(parent), parent);
}

/** Lignes déposées à la souris : au-dessus ou au-dessous d'une autre, ou sous elle comme sous-éléments. */
export function planRowDrop(a: RowsInput, ids: readonly string[], target: string, side: RowSide): RowPlan {
  const { byId, parentOf, siblings } = context(a);
  if (!byId.has(target) || ids.includes(target)) return { ok: true, steps: [] };
  if (side === 'inside') return place(a, ids, target, siblings(target).at(-1)?.id ?? null);
  const parent = parentOf(target);
  if (side === 'after') return place(a, ids, parent, target);
  const rest = siblings(parent).filter((i) => !ids.includes(i.id));
  return place(a, ids, parent, rest[rest.findIndex((i) => i.id === target) - 1]?.id ?? null);
}
