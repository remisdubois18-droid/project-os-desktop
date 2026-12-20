/**
 * Découpage du projet (BAO-2, D-259, UC-16) : un élément peut avoir un parent dans le même projet (`Item.parentId`).
 * Règle unique du cycle et de la profondeur (CH-12), employée par le service (`core/items.ts`) et par l'écran.
 *
 * Fonctions pures. Le service lit la chaîne des parents et la hauteur du sous-arbre par SQL, puis passe ces valeurs ici ;
 * l'écran les tire des éléments qu'il a lus. L'arbre (étape 2) range les frères par la règle unique de `rank.ts`.
 */
import { compareItemsByRank } from './rank';

/** Nombre de niveaux au plus (décision de la coordination, moment A de D-259). La racine est le niveau 1. */
export const WBS_MAX_DEPTH = 10;

export const WBS_DEPTH_MESSAGE = `Trop de niveaux : ${WBS_MAX_DEPTH} au plus.`;

export function wbsCycleMessage(parentRef: string, itemRef: string): string {
  return `Boucle : ${parentRef} est déjà un sous-élément de ${itemRef}.`;
}

export interface ParentMoveInput {
  /** Élément déplacé (ou à créer : un identifiant que personne ne porte encore). */
  itemId: string;
  itemRef: string;
  /** Parent choisi. */
  parentId: string;
  parentRef: string;
  /**
   * Ancêtres du parent choisi, du plus proche au plus lointain, sans le parent lui-même. La lecture s'arrête au premier
   * élément sans parent, à un identifiant déjà vu (données fausses) ou après `WBS_MAX_DEPTH` tours : une chaîne plus longue
   * que `WBS_MAX_DEPTH - 1` dit à elle seule que la profondeur est dépassée.
   */
  ancestorsOfParent: readonly string[];
  /** Hauteur du sous-arbre de l'élément déplacé, lui compris : 1 pour un élément sans enfant (toujours 1 à la création). */
  subtreeHeight: number;
}

export type ParentMoveVerdict = { ok: true; level: number } | { ok: false; reason: 'self' | 'cycle' | 'depth'; message: string };

/**
 * Jugement d'un parent : refus si l'élément serait son propre parent, si le parent choisi est un de ses descendants (cycle),
 * ou si le niveau le plus bas de la branche déplacée dépasserait `WBS_MAX_DEPTH`. `level` : niveau de l'élément sous ce parent.
 */
export function judgeParentMove(input: ParentMoveInput): ParentMoveVerdict {
  if (input.parentId === input.itemId) return { ok: false, reason: 'self', message: 'Un élément ne peut pas être son propre parent.' };
  if (input.ancestorsOfParent.includes(input.itemId)) return { ok: false, reason: 'cycle', message: wbsCycleMessage(input.parentRef, input.itemRef) };
  const parentLevel = 1 + input.ancestorsOfParent.length;
  const level = parentLevel + 1;
  const deepest = parentLevel + Math.max(1, input.subtreeHeight);
  if (deepest > WBS_MAX_DEPTH) return { ok: false, reason: 'depth', message: WBS_DEPTH_MESSAGE };
  return { ok: true, level };
}

/* ------------------------------------------------------------------ Arbre (étape 2) */

/** Traits d'un type qui n'est pas du travail à découper : réunion, risque, décision, document, ligne budgétaire. */
export const WBS_NOT_WORK_TRAITS: readonly string[] = ['meeting', 'risk', 'decision', 'document', 'cost'];

/**
 * Type admis comme parent proposé dans la fiche (audit du 18/12/2026, GES-02) : le même type, ou deux types de travail. Est du travail
 * tout type qui n'a aucun trait de `WBS_NOT_WORK_TRAITS` : action, livrable, mais aussi les types sans trait des méthodes (lot, histoire
 * de SAFe, exigence et cas de test du cycle en V, types créés au Studio). Une réunion, un risque, une décision, un document ou une ligne
 * budgétaire n'est proposé que sous un élément de son type, et jamais comme parent d'une action. Règle d'écran : le service garde la
 * règle du cycle et de la profondeur seule (un découpage importé d'un autre outil n'est pas refusé), et un parent déjà posé reste affiché.
 */
export function parentTypeFits(child: { typeKey: string; traits: readonly string[] }, parent: { typeKey: string; traits: readonly string[] }): boolean {
  if (child.typeKey === parent.typeKey) return true;
  const work = (t: readonly string[]) => !t.some((x) => WBS_NOT_WORK_TRAITS.includes(x));
  return work(child.traits) && work(parent.traits);
}

/** Ce que l'arbre lit d'un élément : identité, ordre (`rank`, puis `ref`), parent, suppression. */
export interface WbsTreeInput {
  id: string;
  ref: string;
  typeKey: string;
  rank?: string | undefined;
  parentId?: string | undefined;
  deletedAt?: string | null | undefined;
}

/**
 * Motif d'un élément rangé à la racine alors qu'il porte un parent (données fausses ou vue partielle) :
 * - `cycle` : boucle reçue (aucun élément de la boucle n'est atteignable depuis la racine) ;
 * - `parent_deleted` : parent supprimé (dans la liste, ou connu supprimé par `deletedIds`) ;
 * - `parent_outside` : parent du projet, mais hors de la liste (vue limitée à des types, filtre) — `outsideIds` ;
 * - `parent_missing` : parent introuvable (hors de la vue du compte, ou absent).
 */
export type WbsDetachReason = 'cycle' | 'parent_deleted' | 'parent_outside' | 'parent_missing';

export interface WbsNode<T extends WbsTreeInput> {
  item: T;
  /** Niveau : 1 à la racine. */
  level: number;
  /** Numéro hiérarchique lisible (« 1.2.3 »). */
  number: string;
  /** Rang parmi ses frères (1 d'abord) et nombre de frères (`aria-posinset`, `aria-setsize`). */
  posInSet: number;
  setSize: number;
  children: WbsNode<T>[];
  /** Présent quand l'élément porte un parent mais est rangé à la racine. */
  detached?: WbsDetachReason;
}

export interface WbsTree<T extends WbsTreeInput> {
  roots: WbsNode<T>[];
  byId: Map<string, WbsNode<T>>;
}

/** Ordre des frères : règle unique de `rank.ts` (`compareItemsByRank`) — rang, sans rang après, puis `ref` (CH-12). */
export const compareWbsSiblings = (a: WbsTreeInput, b: WbsTreeInput): number => compareItemsByRank(a, b);

/**
 * Construit l'arbre d'une liste d'éléments (pur, jamais de boucle infinie). Un élément dont le parent manque, est supprimé,
 * est hors de la liste, ou qui forme une boucle, remonte à la racine avec son motif. Dans une boucle reçue, l'élément rangé
 * le premier (ordre des frères) est détaché ; les autres restent sous lui.
 */
export function buildWbsTree<T extends WbsTreeInput>(
  items: readonly T[],
  opts: { deletedIds?: ReadonlySet<string>; outsideIds?: ReadonlySet<string> } = {},
): WbsTree<T> {
  const byItemId = new Map(items.map((i) => [i.id, i]));
  const parentOf = new Map<string, string | null>();
  const detached = new Map<string, WbsDetachReason>();
  for (const i of items) {
    const p = i.parentId;
    if (!p) {
      parentOf.set(i.id, null);
      continue;
    }
    const parent = byItemId.get(p);
    let reason: WbsDetachReason | null = null;
    if (p === i.id) reason = 'cycle';
    else if (parent) reason = parent.deletedAt ? 'parent_deleted' : null;
    else if (opts.deletedIds?.has(p)) reason = 'parent_deleted';
    else if (opts.outsideIds?.has(p)) reason = 'parent_outside';
    else reason = 'parent_missing';
    if (reason) {
      parentOf.set(i.id, null);
      detached.set(i.id, reason);
    } else parentOf.set(i.id, p);
  }
  // Boucles : un élément dont la remontée ne finit pas à une racine. On détache le premier de chaque boucle (ordre des frères).
  const settled = new Set<string>();
  for (const start of [...items].sort(compareWbsSiblings)) {
    if (settled.has(start.id)) continue;
    const path: string[] = [];
    const onPath = new Set<string>();
    let cur: string | null = start.id;
    while (cur !== null && !settled.has(cur) && !onPath.has(cur)) {
      path.push(cur);
      onPath.add(cur);
      cur = parentOf.get(cur) ?? null;
    }
    if (cur !== null && onPath.has(cur)) {
      const loop = path.slice(path.indexOf(cur)).map((id) => byItemId.get(id)!);
      const first = loop.sort(compareWbsSiblings)[0]!;
      parentOf.set(first.id, null);
      detached.set(first.id, 'cycle');
    }
    for (const id of path) settled.add(id);
  }
  const childrenOf = new Map<string | null, T[]>();
  for (const i of items) {
    const p = parentOf.get(i.id) ?? null;
    const list = childrenOf.get(p) ?? [];
    list.push(i);
    childrenOf.set(p, list);
  }
  const byId = new Map<string, WbsNode<T>>();
  const build = (parentKey: string | null, level: number, prefix: string): WbsNode<T>[] => {
    const list = [...(childrenOf.get(parentKey) ?? [])].sort(compareWbsSiblings);
    return list.map((item, k) => {
      const number = prefix ? `${prefix}.${k + 1}` : String(k + 1);
      const node: WbsNode<T> = { item, level, number, posInSet: k + 1, setSize: list.length, children: [] };
      const reason = detached.get(item.id);
      if (reason) node.detached = reason;
      byId.set(item.id, node);
      node.children = build(item.id, level + 1, number);
      return node;
    });
  };
  return { roots: build(null, 1, ''), byId };
}

/** Lignes visibles d'un arbre, dans l'ordre d'affichage : un nœud replié cache ses descendants. */
export function visibleWbsRows<T extends WbsTreeInput>(roots: readonly WbsNode<T>[], isExpanded: (id: string) => boolean): WbsNode<T>[] {
  const out: WbsNode<T>[] = [];
  const walk = (nodes: readonly WbsNode<T>[]) => {
    for (const n of nodes) {
      out.push(n);
      if (n.children.length && isExpanded(n.item.id)) walk(n.children);
    }
  };
  walk(roots);
  return out;
}
