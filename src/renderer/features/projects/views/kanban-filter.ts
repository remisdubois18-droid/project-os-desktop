/**
 * Filtre du tableau Kanban (D2a, UC-16) : fonctions pures. Le filtre n'existe qu'à l'écran : jamais stocké, jamais envoyé,
 * jamais écrit. Il masque des cartes, jamais une colonne. Il se combine par ET entre critères et OU dans un critère.
 *
 * Il règle aussi le rang d'un dépôt quand des cartes sont masquées : `rankForIndex` de D1A (`kanban-order.ts`, inchangé) est
 * repris tel quel **sur la colonne entière** ; ici on ne fait que convertir l'index d'insertion parmi les cartes affichées
 * en index dans la colonne entière. Le service ne calcule toujours aucun rang.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { foldText } from '../../../../core/domain/text';
import { periodOf } from '../../../../core/finance/workload';
import { dateOf, roleOf } from './common';
import { orderColumn, rankForIndex, type Card, type DropPlan, type KeyDirection, type KeyMove } from './kanban-order';

export interface FilterCard {
  id: string;
  ref: string;
  title: string;
}

export interface KanbanFilter {
  text: string;
  /** Étiquettes cochées (une au moins). */
  labelIds: readonly string[];
  noLabel: boolean;
  /** Responsables cochés (un au moins). */
  people: readonly string[];
  noPerson: boolean;
  overdue: boolean;
  thisWeek: boolean;
  /** « Masquer les cartes terminées » (D3) : facultatif — absent ou faux, aucune carte n'est masquée pour cette raison. */
  hideDone?: boolean;
}

export const EMPTY_FILTER: KanbanFilter = { text: '', labelIds: [], noLabel: false, people: [], noPerson: false, overdue: false, thisWeek: false };

/** Ce que le filtre lit d'une carte, fourni par l'écran (aucune règle de métier n'est copiée ici). */
export interface FilterEnv {
  labelIdsOf: (itemId: string) => readonly string[];
  /** Valeur du champ qui tient le rôle de responsable ; `null` : pas de responsable (ou type sans ce rôle). */
  personOf: (card: FilterCard) => string | null;
  dueOf: (card: FilterCard) => string | null;
  /** Éléments en retard : règle du noyau (`overdueIds`). */
  late: ReadonlySet<string>;
  /** Jour local, `AAAA-MM-JJ`. */
  today: string;
  /** Cartes terminées du tableau (D3), pour « Masquer les cartes terminées » ; absent : le critère ne masque rien. */
  doneIds?: ReadonlySet<string>;
}

/** Étiquettes posées, par carte (une carte sans pose n'a pas d'entrée). */
export function labelIdsByItem(assignments: readonly { itemId: string; labelId: string }[]): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, string[]>();
  for (const a of assignments) out.set(a.itemId, [...(out.get(a.itemId) ?? []), a.labelId]);
  return out;
}

/**
 * Ce que le filtre lit des cartes du tableau, d'après les règles du noyau : le responsable est la valeur du champ qui tient le
 * rôle `assignee` (un type sans ce rôle n'a pas de responsable), l'échéance celle des rôles `due` puis `date`, le retard
 * l'ensemble `overdueIds`. Aucune règle n'est copiée ici.
 */
export function makeFilterEnv(args: { def: MethodDefinition; items: readonly Item[]; assignments: readonly { itemId: string; labelId: string }[]; late: ReadonlySet<string>; today: string }): FilterEnv {
  const byId = new Map(args.items.map((i) => [i.id, i]));
  const labels = labelIdsByItem(args.assignments);
  return {
    labelIdsOf: (id) => labels.get(id) ?? [],
    personOf: (c) => {
      const item = byId.get(c.id);
      const value = item ? roleOf(args.def, item, 'assignee') : undefined;
      const name = value === undefined || value === null ? '' : String(value).trim();
      return name === '' ? null : name;
    },
    dueOf: (c) => {
      const item = byId.get(c.id);
      return item ? dateOf(args.def, item, 'due', 'date') : null;
    },
    late: args.late,
    today: args.today,
  };
}

/**
 * Retire du filtre les étiquettes qui n'existent plus (retirées ici ou depuis un autre poste) ; `removed` : leurs identifiants.
 * `existing` : les étiquettes du projet, `null` quand elles ne sont pas lues (le filtre est alors laissé tel quel).
 */
export function pruneLabelIds(f: KanbanFilter, existing: readonly string[] | null): { filter: KanbanFilter; removed: string[] } {
  if (existing === null) return { filter: f, removed: [] };
  const removed = f.labelIds.filter((id) => !existing.includes(id));
  return removed.length === 0 ? { filter: f, removed } : { filter: { ...f, labelIds: f.labelIds.filter((id) => existing.includes(id)) }, removed };
}

export function isFilterActive(f: KanbanFilter): boolean {
  return f.text.trim() !== '' || f.labelIds.length > 0 || f.noLabel || f.people.length > 0 || f.noPerson || f.overdue || f.thisWeek || f.hideDone === true;
}

/** Échéance dans la semaine civile (lundi au dimanche) qui contient `today` : la règle est `periodOf` du noyau. */
export function inThisWeek(due: string | null, today: string): boolean {
  if (!due) return false;
  const week = periodOf('week', today);
  return due >= week.start && due <= week.end;
}

export function matchesFilter(card: FilterCard, f: KanbanFilter, env: FilterEnv): boolean {
  const text = foldText(f.text.trim());
  if (text !== '' && !foldText(card.title).includes(text) && !foldText(card.ref).includes(text)) return false;
  if (f.labelIds.length > 0 || f.noLabel) {
    const own = env.labelIdsOf(card.id);
    if (!((f.noLabel && own.length === 0) || own.some((id) => f.labelIds.includes(id)))) return false;
  }
  if (f.people.length > 0 || f.noPerson) {
    const person = env.personOf(card);
    if (!((f.noPerson && person === null) || (person !== null && f.people.includes(person)))) return false;
  }
  if (f.hideDone === true && env.doneIds?.has(card.id)) return false;
  if (f.overdue || f.thisWeek) {
    if (!((f.overdue && env.late.has(card.id)) || (f.thisWeek && inThisWeek(env.dueOf(card), env.today)))) return false;
  }
  return true;
}

export function applyFilter<T extends FilterCard>(cards: readonly T[], f: KanbanFilter, env: FilterEnv): T[] {
  return isFilterActive(f) ? cards.filter((c) => matchesFilter(c, f, env)) : [...cards];
}

/** Cartes masquées par le filtre dans les colonnes **affichées** (celles d'une colonne masquée par un réglage ne comptent pas). */
export function hiddenCardCount(columns: readonly { cards: readonly FilterCard[] }[], f: KanbanFilter, env: FilterEnv): number {
  if (!isFilterActive(f)) return 0;
  return columns.reduce((n, col) => n + col.cards.filter((c) => !matchesFilter(c, f, env)).length, 0);
}

/** Responsables présents sur les cartes : valeurs distinctes, dans l'ordre sans accents ni casse. */
export function peopleIn(cards: readonly FilterCard[], personOf: (card: FilterCard) => string | null): string[] {
  const names = new Set<string>();
  for (const c of cards) {
    const p = personOf(c)?.trim();
    if (p) names.add(p);
  }
  return [...names].sort((a, b) => (foldText(a) < foldText(b) ? -1 : foldText(a) > foldText(b) ? 1 : a < b ? -1 : a > b ? 1 : 0));
}

/* ------------------------------------------------------------------------------- Rang avec cartes masquées */

/**
 * Index d'insertion dans la colonne **entière** (sans la carte glissée) d'après l'index parmi les cartes **affichées** (sans
 * elle). Dans cet ordre : (1) aucune carte affichée : en bas de la colonne entière (une colonne dont toutes les cartes sont
 * masquées n'est pas vide ; une colonne réellement vide donne 0) ; (2) avant la première affichée : en tête ; (3) après la
 * dernière affichée : en bas ; (4) sinon juste après la carte affichée qui précède, avant les masquées qui la suivent.
 */
export function fullIndex(full: readonly Card[], shown: readonly Card[], draggedId: string, shownIndex: number): number {
  const othersFull = full.filter((c) => c.id !== draggedId);
  const othersShown = shown.filter((c) => c.id !== draggedId);
  if (othersShown.length === 0) return othersFull.length;
  if (shownIndex <= 0) return 0;
  if (shownIndex >= othersShown.length) return othersFull.length;
  const before = othersShown[shownIndex - 1]!;
  return othersFull.findIndex((c) => c.id === before.id) + 1;
}

/**
 * Dépôt de `dragged` à `shownIndex` parmi les cartes affichées. `full` : la colonne d'arrivée entière, triée ; `shown` : ses
 * cartes affichées, dans le même ordre. Position et total sont comptés sur les cartes **affichées** ; « à sa place »
 * (`noop`) se juge sur la position affichée : un dépôt qui ne change pas l'ordre visible n'écrit rien.
 */
export function planFilteredDrop(full: readonly Card[], shown: readonly Card[], dragged: Card, shownIndex: number): DropPlan {
  const othersFull = full.filter((c) => c.id !== dragged.id);
  const rank = rankForIndex(othersFull, fullIndex(full, shown, dragged.id, shownIndex));
  const after = orderColumn([...othersFull, rank === null ? dragged : { ...dragged, rank }]);
  const shownIds = new Set(shown.map((c) => c.id));
  const visible = after.filter((c) => c.id === dragged.id || shownIds.has(c.id));
  const position = visible.findIndex((c) => c.id === dragged.id) + 1;
  const total = visible.length;
  const current = shown.findIndex((c) => c.id === dragged.id);
  if (current >= 0 && position === current + 1) return { rank: null, position, total, noop: true };
  return { rank, position, total, noop: false };
}

export interface FilteredColumn {
  key: string;
  /** La colonne entière, triée. */
  cards: readonly Card[];
  /** Ses cartes affichées, dans le même ordre. */
  shown: readonly Card[];
}

/**
 * Cible d'une touche Alt + flèche avec un filtre : monter ou descendre d'une place parmi les cartes affichées (les masquées
 * sont enjambées), ou passer à la colonne affichée voisine, en bas de la colonne entière.
 */
export function planFilteredKeyMove(columns: readonly FilteredColumn[], id: string, direction: KeyDirection): KeyMove | null {
  const col = columns.findIndex((c) => c.shown.some((x) => x.id === id));
  if (col < 0) return null;
  const here = columns[col]!;
  const at = here.shown.findIndex((c) => c.id === id);
  const dragged = here.shown[at]!;
  if (direction === 'up' || direction === 'down') {
    if (direction === 'up' && at === 0) return { kind: 'edge', edge: 'first' };
    if (direction === 'down' && at === here.shown.length - 1) return { kind: 'edge', edge: 'last' };
    const plan = planFilteredDrop(here.cards, here.shown, dragged, direction === 'up' ? at - 1 : at + 1);
    return plan.rank === null ? { kind: 'edge', edge: direction === 'up' ? 'first' : 'last' } : { kind: 'reorder', rank: plan.rank, position: plan.position, total: plan.total };
  }
  const next = columns[col + (direction === 'left' ? -1 : 1)];
  if (!next) return { kind: 'edge', edge: direction };
  const plan = planFilteredDrop(next.cards, next.shown, dragged, next.shown.length);
  return { kind: 'transition', to: next.key, rank: plan.rank, position: plan.position, total: plan.total };
}
