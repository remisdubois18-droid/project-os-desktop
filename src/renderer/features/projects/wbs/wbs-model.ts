/**
 * Modèle de la vue en arbre (BAO-2, D-259), pur : mêmes éléments, colonnes, recherche, masquage et filtre que la Liste ;
 * un élément retenu garde ses ancêtres visibles, marqués « hors filtre ». Les frères suivent `rank` (règle de `rank.ts`) ;
 * un tri de colonne choisi dans l'arbre range les frères entre eux, jamais à travers les niveaux. Le numéro hiérarchique
 * est celui de l'arbre complet de la vue (stable quand on filtre).
 */
import type { Item, ModuleColumnValues } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { viewRows, type ViewTableOptions } from '../../../../core/domain/view-table';
import { buildWbsTree, judgeParentMove, WBS_MAX_DEPTH, type WbsDetachReason, type WbsNode } from '../../../../core/domain/wbs-tree';
import { computeWbsRollups, type WbsRollups } from '../../../../core/domain/wbs-rollup';

export interface WbsRow {
  item: Item;
  number: string;
  level: number;
  posInSet: number;
  setSize: number;
  hasChildren: boolean;
  expanded: boolean;
  /** Ancêtre gardé visible pour un élément retenu par la recherche ou le filtre. */
  outOfFilter: boolean;
  detached?: WbsDetachReason;
  /** Parent affiché (identifiant), `null` à la racine. */
  parentId: string | null;
}

export interface WbsModel {
  rows: WbsRow[];
  rollups: WbsRollups;
  /** Arbre complet de la vue (toutes les lignes, avant filtre) : sert aux gestes. */
  full: Map<string, WbsNode<Item>>;
}

export type TreeSort = ViewTableOptions['sort'] | null;

export function wbsModel(input: {
  def: MethodDefinition;
  view: ViewDef;
  /** Éléments non supprimés du projet (`ProjectContext.items`). */
  items: readonly Item[];
  /** Identifiants supprimés connus : un élément dont le parent est supprimé le dit, au lieu de « introuvable ». */
  deletedIds?: ReadonlySet<string> | undefined;
  options: ViewTableOptions;
  cells: ModuleColumnValues | null | undefined;
  /** Éléments retenus par la recherche, le masquage et le filtre commun (ceux de la Liste). */
  kept: ReadonlySet<string>;
  collapsed: ReadonlySet<string>;
  sort: TreeSort;
}): WbsModel {
  const { def, view, items } = input;
  const inView = items.filter((i) => view.typeKeys.includes(i.typeKey));
  const outsideIds = new Set(items.filter((i) => !view.typeKeys.includes(i.typeKey)).map((i) => i.id));
  const tree = buildWbsTree(inView, { outsideIds, deletedIds: input.deletedIds });
  const rollups = computeWbsRollups(def, tree.roots);
  // Ordre des frères choisi par un tri de l'arbre : rang dans `viewRows` (même règle que la Liste), frères seulement.
  const orderOf = input.sort
    ? new Map(viewRows(def, view, inView, { query: '', hideClosed: false, sort: input.sort }, input.cells).map((i, k) => [i.id, k]))
    : null;
  const keep = (n: WbsNode<Item>): boolean => input.kept.has(n.item.id) || n.children.some(keep);
  const rows: WbsRow[] = [];
  const walk = (nodes: readonly WbsNode<Item>[], parentId: string | null) => {
    let shown = nodes.filter(keep);
    if (orderOf) shown = [...shown].sort((a, b) => (orderOf.get(a.item.id) ?? 0) - (orderOf.get(b.item.id) ?? 0));
    shown.forEach((n, k) => {
      const hasChildren = n.children.some(keep);
      const expanded = hasChildren && !input.collapsed.has(n.item.id);
      rows.push({
        item: n.item,
        number: n.number,
        level: n.level,
        posInSet: k + 1,
        setSize: shown.length,
        hasChildren,
        expanded,
        outOfFilter: !input.kept.has(n.item.id),
        ...(n.detached ? { detached: n.detached } : {}),
        parentId,
      });
      if (expanded) walk(n.children, n.item.id);
    });
  };
  walk(tree.roots, null);
  return { rows, rollups, full: tree.byId };
}

/**
 * Index des éléments lus, construit une fois (relance 1) : par identifiant et enfants de chacun. Les éléments supprimés
 * (`deleted`) y entrent pour compter les niveaux comme le service (qui suit toutes les lignes, supprimées comprises) ;
 * le vivant gagne toujours.
 */
export interface WbsIndex {
  byId: ReadonlyMap<string, Item>;
  children: ReadonlyMap<string, readonly string[]>;
}

export function wbsIndex(items: readonly Item[], deleted: readonly Item[] = []): WbsIndex {
  const byId = new Map<string, Item>();
  for (const i of deleted) byId.set(i.id, i);
  for (const i of items) byId.set(i.id, i);
  const children = new Map<string, string[]>();
  for (const i of byId.values()) if (i.parentId) children.set(i.parentId, [...(children.get(i.parentId) ?? []), i.id]);
  return { byId, children };
}

const asIndex = (x: readonly Item[] | WbsIndex): WbsIndex => ('byId' in x ? x : wbsIndex(x));

/** Ancêtres d'un élément (du plus proche au plus lointain), supprimés compris s'ils sont dans l'index. */
export function ancestorsIn(source: readonly Item[] | WbsIndex, id: string): string[] {
  const { byId } = asIndex(source);
  const out: string[] = [];
  const seen = new Set([id]);
  let cur = byId.get(id)?.parentId;
  while (cur && !seen.has(cur) && out.length <= WBS_MAX_DEPTH) {
    out.push(cur);
    seen.add(cur);
    cur = byId.get(cur)?.parentId;
  }
  return out;
}

/** Hauteur du sous-arbre d'un élément, lui compris, d'après les éléments lus (supprimés compris s'ils sont dans l'index). */
export function subtreeHeightIn(source: readonly Item[] | WbsIndex, id: string): number {
  const { children } = asIndex(source);
  const seen = new Set<string>();
  const h = (x: string, depth: number): number => {
    if (seen.has(x) || depth > WBS_MAX_DEPTH) return 1;
    seen.add(x);
    return 1 + Math.max(0, ...(children.get(x) ?? []).map((c) => h(c, depth + 1)));
  };
  return h(id, 0);
}

/**
 * Cible d'un geste « abaisser » (devient sous-élément du frère affiché juste au-dessus) ou « remonter » (devient frère de
 * son parent). Rend le nouveau parent, ou un refus dit en français (règle unique `judgeParentMove`, comme le service).
 */
export function moveTarget(
  kind: 'indent' | 'outdent',
  rows: readonly WbsRow[],
  index: number,
  items: readonly Item[],
): { ok: true; parentId: string | null; parentRef: string | null } | { ok: false; message: string } {
  const row = rows[index];
  if (!row) return { ok: false, message: 'Aucune ligne choisie.' };
  const refOf = (id: string) => items.find((i) => i.id === id)?.ref ?? '';
  let parentId: string | null;
  if (kind === 'indent') {
    let k = index - 1;
    while (k >= 0 && rows[k]!.level > row.level) k -= 1;
    const above = k >= 0 ? rows[k]! : null;
    if (!above || above.level !== row.level || above.parentId !== row.parentId) return { ok: false, message: 'Aucune ligne de même niveau au-dessus : impossible d’abaisser.' };
    parentId = above.item.id;
  } else {
    if (row.parentId === null) return { ok: false, message: 'Déjà à la racine : impossible de remonter.' };
    parentId = items.find((i) => i.id === row.parentId)?.parentId ?? null;
  }
  if (parentId === null) return { ok: true, parentId: null, parentRef: null };
  const tree = wbsIndex(items);
  const verdict = judgeParentMove({
    itemId: row.item.id,
    itemRef: row.item.ref,
    parentId,
    parentRef: refOf(parentId),
    ancestorsOfParent: ancestorsIn(tree, parentId),
    subtreeHeight: subtreeHeightIn(tree, row.item.id),
  });
  return verdict.ok ? { ok: true, parentId, parentRef: refOf(parentId) } : { ok: false, message: verdict.message };
}

/** Parents portés par un élément mais absents des éléments lus (supprimés, ou jamais reçus). */
export function lostParents(items: readonly Item[]): string[] {
  const known = new Set(items.map((i) => i.id));
  return [...new Set(items.flatMap((i) => (i.parentId && !known.has(i.parentId) ? [i.parentId] : [])))].sort();
}
