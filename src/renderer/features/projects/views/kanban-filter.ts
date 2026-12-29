/**
 * Filtre du tableau Kanban (D2a, UC-16), étendu par TL3 (plusieurs mots, plages d'échéance, terminé, « Mes cartes ») et
 * commun aux quatre vues : fonctions pures. Le filtre n'existe qu'à l'écran (mémoire de session, D-84) : jamais stocké sur le
 * disque, jamais envoyé, jamais écrit. Il masque des cartes, jamais une colonne. Il se combine par ET entre critères et OU dans un critère.
 *
 * Il règle aussi le rang d'un dépôt quand des cartes sont masquées : `rankForIndex` de D1A (`kanban-order.ts`, inchangé) est
 * repris tel quel **sur la colonne entière** ; ici on ne fait que convertir l'index d'insertion parmi les cartes affichées
 * en index dans la colonne entière. Le service ne calcule toujours aucun rang.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { addDays } from '../../../../core/domain/dates';
import { renderPlain } from '../../../../core/domain/rich-text';
import { searchFold } from '../../../../core/domain/search-text';
import { foldText } from '../../../../core/domain/text';
import { periodOf } from '../../../../core/finance/workload';
import { dateOf, roleOf } from './common';
import { orderColumn, rankForIndex, type Card, type DropPlan, type KeyDirection, type KeyMove } from './kanban-order';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { dueOr } from '../../../../core/domain/work-due';
import { FilterRulesSchema, type FilterRules } from '../../../../core/contracts/filter-rules';
import { filledRules, readyRules, ruleCount, rulesHold, type RuleField } from '../../../../core/domain/filter-rules';
import { LABEL_FIELD, itemFilterValue } from '../../../../core/domain/item-filter-fields';
import type { ModuleColumnValues } from '../../../../core/contracts/entities';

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
  /** Lu comme `due: ['late']` (D2A) ; voir `dueRangesOf`. */
  overdue: boolean;
  /** Lu comme `due: ['week']` (D2A) ; voir `dueRangesOf`. */
  thisWeek: boolean;
  /** « Masquer les cartes terminées » (D3) : facultatif — absent ou faux, aucune carte n'est masquée pour cette raison. */
  hideDone?: boolean;
  /** Plages d'échéance cochées (une au moins, OU entre elles) ; facultatif (TL3). */
  due?: readonly DueRange[];
  /** « Seulement les terminées » (TL3) : exclusif de `hideDone` (`hideDone` gagne). */
  doneOnly?: boolean;
  /** « Mes cartes » (TL3) : le responsable est la personne de l'écran. */
  mine?: boolean;
  /** Conditions sur les autres informations (D-920) ; une condition incomplète y reste tant que la personne la remplit. */
  rules?: FilterRules;
}

export type DueRange = 'none' | 'late' | 'today' | 'days7' | 'week' | 'month';
export const DUE_RANGES: readonly DueRange[] = ['none', 'late', 'today', 'days7', 'week', 'month'];

/** Limites d'un filtre reçu ou tapé : une entrée forgée ne fige pas l'écran. */
export const FILTER_MAX_TEXT = 200;
export const FILTER_MAX_WORDS = 20;
export const FILTER_MAX_LIST = 200;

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
  /** Nom de la personne de l'écran (TL3) ; absent ou `null` : « Mes cartes » ne masque rien. */
  me?: string | null;
  /** Valeur du champ qui tient le rôle `description` (TL3) ; absent : la description n'est pas cherchée. */
  descriptionOf?: (card: FilterCard) => string | null;
  /** Condition de la vue réglée par la méthode (D-597) : s'ajoute au filtre, même vide ; « Effacer » ne la lève pas. Absent : aucune. */
  onlyIf?: (card: FilterCard) => boolean;
  /** Conditions (D-920) : l'élément les remplit-il ? `env` : l'environnement en cours, que l'écran a pu changer. Absent : elles ne cachent rien. */
  holds?: (card: FilterCard, rules: FilterRules, env: FilterEnv) => boolean;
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
export function makeFilterEnv(args: { def: MethodDefinition; items: readonly Item[]; assignments: readonly { itemId: string; labelId: string }[]; late: ReadonlySet<string>; today: string; me?: string | null; /** Nom d'aujourd'hui d'une personne (autre écriture de sa fiche). */ currentName?: ((name: string) => string) | undefined }): FilterEnv {
  const byId = new Map(args.items.map((i) => [i.id, i]));
  const labels = labelIdsByItem(args.assignments);
  return {
    labelIdsOf: (id) => labels.get(id) ?? [],
    personOf: (c) => {
      const item = byId.get(c.id);
      const value = item ? roleOf(args.def, item, 'assignee') : undefined;
      const name = value === undefined || value === null ? '' : String(value).trim();
      return name === '' ? null : (args.currentName?.(name) ?? name);
    },
    dueOf: (c) => {
      const item = byId.get(c.id);
      return item ? dueOr(args.def, item, dateOf(args.def, item, 'due', 'date')) : null;
    },
    late: args.late,
    today: args.today,
    me: args.me ?? null,
    descriptionOf: (c) => {
      const item = byId.get(c.id);
      const value = item ? roleOf(args.def, item, 'description') : undefined;
      // Texte sans marques ; d'un lien, son texte sans son adresse (`renderPlain` du noyau, FINITIONS-D280 F3, EDITEUR-D4).
      return value === undefined || value === null ? null : renderPlain(String(value));
    },
  };
}

/**
 * Retire du filtre les étiquettes qui n'existent plus (retirées ici ou depuis un autre poste) ; `removed` : leurs identifiants.
 * `existing` : les étiquettes du projet, `null` quand elles ne sont pas lues (le filtre est alors laissé tel quel).
 */
export function pruneLabelIds(f: KanbanFilter, existing: readonly string[] | null): { filter: KanbanFilter; removed: string[] } {
  if (existing === null) return { filter: f, removed: [] };
  const gone = (ids: readonly string[]) => ids.filter((id) => !existing.includes(id));
  const inRules = (f.rules?.groups ?? []).flatMap((g) => g.rules.flatMap((r) => (r.field === LABEL_FIELD ? gone(r.values) : [])));
  const removed = [...new Set([...gone(f.labelIds), ...inRules])];
  if (removed.length === 0) return { filter: f, removed };
  const next: KanbanFilter = { ...f, labelIds: f.labelIds.filter((id) => existing.includes(id)) };
  if (f.rules && inRules.length > 0) next.rules = { ...f.rules, groups: f.rules.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (r.field === LABEL_FIELD ? { ...r, values: r.values.filter((id) => existing.includes(id)) } : r)) })) };
  return { filter: next, removed };
}

/**
 * Ce que lisent les conditions (D-920) : les informations de la vue (`fields`) et leurs valeurs. Une condition sur une information que cette
 * vue n'a pas n'y cache rien.
 */
export function rulesReader(args: { def: MethodDefinition; items: readonly Item[]; fields: ReadonlyMap<string, RuleField>; today: string; cells?: ModuleColumnValues | null | undefined; currentName?: ((name: string) => string) | undefined }): NonNullable<FilterEnv['holds']> {
  const byId = new Map(args.items.map((i) => [i.id, i]));
  const ready = new WeakMap<FilterRules, { rules: FilterRules | null }>();
  // Colonne calculée pas encore lue : rien n'est caché d'après une valeur inconnue.
  const known = new Map([...args.fields].filter(([key]) => !isModuleColumn(key) || args.cells?.[key] !== undefined));
  return (card, rules, env) => {
    let kept = ready.get(rules);
    if (!kept) ready.set(rules, (kept = { rules: readyRules(rules, known) }));
    const item = 'fields' in card ? (card as Item) : byId.get(card.id);
    if (!kept.rules || !item) return true;
    const reads = { labelIdsOf: env.labelIdsOf, cells: args.cells };
    return rulesHold(kept.rules, args.fields, (key) => itemFilterValue(args.def, item, args.fields.get(key)!, reads), { today: args.today, currentName: args.currentName });
  };
}

/** Personne renommée ou fusionnée pendant que le filtre est en mémoire : il porte son nom d'aujourd'hui, une fois. */
export function followPeople(f: KanbanFilter, currentName: (name: string) => string): KanbanFilter {
  const people = [...new Set(f.people.map(currentName))];
  return people.length === f.people.length && people.every((p, i) => p === f.people[i]) ? f : { ...f, people };
}

/** Plages d'échéance en vigueur : `due`, plus les cases historiques `overdue` (`late`) et `thisWeek` (`week`). */
export function dueRangesOf(f: KanbanFilter): DueRange[] {
  const out = new Set<DueRange>(f.due ?? []);
  if (f.overdue) out.add('late');
  if (f.thisWeek) out.add('week');
  return DUE_RANGES.filter((r) => out.has(r));
}

/** Mots du texte : découpés sur les espaces, jamais compilés en expression. */
export function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((w) => w !== '');
}

export function isFilterActive(f: KanbanFilter): boolean {
  return (
    f.text.trim() !== '' ||
    f.labelIds.length > 0 ||
    f.noLabel ||
    f.people.length > 0 ||
    f.noPerson ||
    dueRangesOf(f).length > 0 ||
    f.hideDone === true ||
    f.doneOnly === true ||
    f.mine === true ||
    filledRules(f.rules) !== null
  );
}

/** Échéance dans la semaine civile (lundi au dimanche) qui contient `today` : la règle est `periodOf` du noyau. */
export function inThisWeek(due: string | null, today: string): boolean {
  if (!due) return false;
  const week = periodOf('week', today);
  return due >= week.start && due <= week.end;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Date `AAAA-MM-JJ` lisible, sinon `null` (une date illisible est « sans échéance », jamais une erreur). */
function readableDay(due: string | null): string | null {
  if (!due || !ISO_DAY.test(due)) return null;
  return Number.isNaN(Date.parse(`${due}T00:00:00Z`)) ? null : due;
}

function inRange(range: DueRange, card: FilterCard, env: FilterEnv): boolean {
  if (range === 'late') return env.late.has(card.id);
  const due = readableDay(env.dueOf(card));
  if (range === 'none') return due === null;
  if (due === null) return false;
  if (range === 'today') return due === env.today;
  if (range === 'days7') return due >= env.today && due <= addDays(env.today, 6);
  if (range === 'week') return inThisWeek(due, env.today);
  const month = periodOf('month', env.today);
  return due >= month.start && due <= month.end;
}

/** Texte cherché d'une carte, sans casse ni accents : calculé une fois par carte tant que titre, référence et description ne changent pas. */
const haystacks = new WeakMap<object, { key: string; folded: string }>();
function haystack(card: FilterCard, env: FilterEnv): string {
  const description = env.descriptionOf?.(card) ?? '';
  const key = `${card.title}\u0000${card.ref}\u0000${description}`;
  const hit = haystacks.get(card);
  if (hit && hit.key === key) return hit.folded;
  const folded = searchFold(key.replace(/\u0000/g, ' '));
  haystacks.set(card, { key, folded });
  return folded;
}

export function matchesFilter(card: FilterCard, f: KanbanFilter, env: FilterEnv): boolean {
  if (env.onlyIf && !env.onlyIf(card)) return false;
  const words = wordsOf(f.text);
  if (words.length > 0) {
    const text = haystack(card, env);
    if (!words.every((w) => text.includes(searchFold(w)))) return false;
  }
  if (f.labelIds.length > 0 || f.noLabel) {
    const own = env.labelIdsOf(card.id);
    if (!((f.noLabel && own.length === 0) || own.some((id) => f.labelIds.includes(id)))) return false;
  }
  if (f.people.length > 0 || f.noPerson) {
    const person = env.personOf(card);
    if (!((f.noPerson && person === null) || (person !== null && f.people.includes(person)))) return false;
  }
  if (f.mine === true && env.me !== undefined && env.me !== null && env.personOf(card) !== env.me) return false;
  if (env.doneIds) {
    if (f.hideDone === true) {
      if (env.doneIds.has(card.id)) return false;
    } else if (f.doneOnly === true && !env.doneIds.has(card.id)) return false;
  }
  const ranges = dueRangesOf(f);
  if (ranges.length > 0 && !ranges.some((r) => inRange(r, card, env))) return false;
  if (f.rules && env.holds && !env.holds(card, f.rules, env)) return false;
  return true;
}

/** Quelque chose peut être masqué : un critère de la personne, ou la condition de la vue. */
export const mayHide = (f: KanbanFilter, env: FilterEnv): boolean => isFilterActive(f) || env.onlyIf !== undefined;

export function applyFilter<T extends FilterCard>(cards: readonly T[], f: KanbanFilter, env: FilterEnv): T[] {
  return mayHide(f, env) ? cards.filter((c) => matchesFilter(c, f, env)) : [...cards];
}

/** La même règle pour des éléments quelconques (Liste, Calendrier, Planning) : un `Item` est une `FilterCard`. */
export function applyToItems<T extends FilterCard>(items: readonly T[], f: KanbanFilter, env: FilterEnv): T[] {
  return applyFilter(items, f, env);
}

/** Masqué par le filtre de la personne : ce que la condition de la vue cache déjà n'est pas compté, « Effacer » ne le rendrait pas. */
const hiddenByPerson = (c: FilterCard, f: KanbanFilter, env: FilterEnv): boolean => !matchesFilter(c, f, env) && (env.onlyIf?.(c) ?? true);

/** Éléments masqués parmi ceux qui sont donnés. */
export function hiddenCount(items: readonly FilterCard[], f: KanbanFilter, env: FilterEnv): number {
  return isFilterActive(f) ? items.filter((c) => hiddenByPerson(c, f, env)).length : 0;
}

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const strings = (v: unknown, maxLen: number): string[] => {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x === 'string' && x !== '' && x.length <= maxLen && !out.includes(x)) out.push(x);
    if (out.length >= FILTER_MAX_LIST) break;
  }
  return out;
};

/** Texte coupé à 200 caractères puis à 20 mots, en gardant ce qui a été tapé (espaces compris) ; idempotent. */
function limitText(text: string): string {
  let out = text.slice(0, FILTER_MAX_TEXT);
  let seen = 0;
  const re = /\S+/g;
  for (let m = re.exec(out); m; m = re.exec(out)) {
    seen += 1;
    if (seen > FILTER_MAX_WORDS) {
      out = out.slice(0, m.index).trimEnd();
      break;
    }
  }
  return out;
}

/**
 * Reconstruit un filtre reçu (mémoire de session) champ par champ : un champ inconnu ou de mauvais type est ignoré, jamais
 * recopié. `overdue` et `thisWeek` sont repris dans `due` ; `hideDone` gagne sur `doneOnly`.
 */
export function normalizeFilter(raw: unknown): KanbanFilter {
  const r = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const get = (k: string): unknown => (own(r, k) ? r[k] : undefined);
  const text = typeof get('text') === 'string' ? limitText(get('text') as string) : '';
  const base: KanbanFilter = {
    ...EMPTY_FILTER,
    text,
    labelIds: strings(get('labelIds'), 200),
    noLabel: get('noLabel') === true,
    people: strings(get('people'), FILTER_MAX_TEXT),
    noPerson: get('noPerson') === true,
    overdue: get('overdue') === true,
    thisWeek: get('thisWeek') === true,
  };
  const rawDue = Array.isArray(get('due')) ? (get('due') as unknown[]) : [];
  const due = dueRangesOf({ ...base, due: DUE_RANGES.filter((x) => rawDue.includes(x)) });
  const hideDone = get('hideDone') === true;
  const out: KanbanFilter = { ...base, overdue: due.includes('late'), thisWeek: due.includes('week') };
  if (due.length > 0) out.due = due;
  if (hideDone) out.hideDone = true;
  else if (get('doneOnly') === true) out.doneOnly = true;
  if (get('mine') === true) out.mine = true;
  const rules = FilterRulesSchema.safeParse(get('rules'));
  if (rules.success && ruleCount(rules.data) > 0) out.rules = rules.data;
  return out;
}

/** Cartes masquées par le filtre dans les colonnes **affichées** (celles d'une colonne masquée par un réglage ne comptent pas). */
export function hiddenCardCount(columns: readonly { cards: readonly FilterCard[] }[], f: KanbanFilter, env: FilterEnv): number {
  if (!isFilterActive(f)) return 0;
  return columns.reduce((n, col) => n + col.cards.filter((c) => hiddenByPerson(c, f, env)).length, 0);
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

/** Ce que la décision d'une touche lit de l'événement (sous-ensemble de `KeyboardEvent`, pour l'essayer sans DOM). */
export interface KeyTargetLike {
  tagName?: string | undefined;
  isContentEditable?: boolean | undefined;
  closest?: ((selector: string) => unknown) | undefined;
}
export interface KeyEventLike {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat: boolean;
  isComposing: boolean;
  target: KeyTargetLike | null;
}
export type ShortcutAction = 'open' | 'clear' | null;

const EDITABLE_TAGS = ['INPUT', 'TEXTAREA', 'SELECT'];
const IN_MENU = '[role="menu"], [role="menuitem"], [contenteditable=""], [contenteditable="true"]';

/**
 * Touches `f` (ouvrir le filtre) et `x` (l'effacer), TL3. Pure : `null` quand la touche ne doit rien faire. Maj est acceptée
 * (`F` = `f`) ; Ctrl, Alt et Cmd, la répétition, la composition (dictée), un champ de saisie, un menu, une fenêtre ouverte et
 * l'interrupteur coupé ou non lu l'empêchent.
 */
export function shortcutAction(e: KeyEventLike, enabled: boolean, dialogOpen: boolean): ShortcutAction {
  const key = singleKey(e, ['f', 'x'], enabled, dialogOpen);
  return key === null ? null : key === 'f' ? 'open' : 'clear';
}

/** Touches d'une carte (D-554) : `e` modifie, `d` déplace, `l` ouvre les étiquettes ; mêmes règles et même interrupteur que `f` et `x`. */
export function cardShortcut(e: KeyEventLike, enabled: boolean, dialogOpen: boolean): 'edit' | 'move' | 'labels' | null {
  const key = singleKey(e, ['e', 'd', 'l'], enabled, dialogOpen);
  return key === null ? null : key === 'e' ? 'edit' : key === 'd' ? 'move' : 'labels';
}

/** La touche simple, parmi `keys`, que l'écran peut servir ; `null` sinon. */
function singleKey(e: KeyEventLike, keys: readonly string[], enabled: boolean, dialogOpen: boolean): string | null {
  if (!enabled || dialogOpen || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing) return null;
  const key = e.key.toLowerCase();
  if (!keys.includes(key)) return null;
  const t = e.target;
  if (t) {
    if (t.tagName && EDITABLE_TAGS.includes(t.tagName.toUpperCase())) return null;
    if (t.isContentEditable === true) return null;
    if (typeof t.closest === 'function' && t.closest(IN_MENU)) return null;
  }
  return key;
}
