/**
 * Calculs du suivi d'un déploiement (D-779) : l'état de chaque case, l'avancement de chaque groupe, la courbe du prévu face au fait. Purs :
 * entrée = définition, grille, éléments, jour ; aucune écriture. « Terminé », « annulé » et « bloqué » se lisent dans les statuts de la méthode,
 * jamais par une clé.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import { addDays, dayNumber, formatDateFr, fromDayNumber, isIsoDate } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';
import { searchFold } from '../domain/search-text';
import type { RolloutConfig, RolloutGrid, RolloutStep } from './config';
import { stepDues } from '../domain/work-due';
import { pushTo } from '../domain/grouping';

/** `skipped` : sans objet ; `blocked` : l'étape où la ligne est arrêtée ; `closed` : ligne terminée ou annulée, étape jamais faite. */
export type CellState = 'done' | 'skipped' | 'blocked' | 'late' | 'planned' | 'closed' | 'empty';

export interface RolloutCell {
  step: RolloutStep;
  state: CellState;
  planned: string | null;
  done: string | null;
}

export interface RolloutRow {
  item: Item;
  cells: RolloutCell[];
  category: StateCategory | null;
  blocked: boolean;
  /** Raison écrite ; `null` : pas bloquée, ou rien d'écrit. */
  reason: string | null;
  cancelled: boolean;
  /** Toutes les étapes qui la concernent sont faites. */
  stepsDone: boolean;
  /** Statut terminé, ou toutes les étapes faites. */
  finished: boolean;
  late: boolean;
  /** Au moins une étape faite. */
  started: boolean;
}

const dateOf = (item: Pick<Item, 'fields'>, key: string): string | null => {
  const v = item.fields[key];
  return isIsoDate(v) ? v : null;
};
const textOf = (item: Pick<Item, 'fields'>, key: string | undefined): string => {
  const v = key === undefined ? null : item.fields[key];
  return typeof v === 'string' ? v.trim() : '';
};
export const skippedSteps = (grid: RolloutGrid, item: Pick<Item, 'fields'>): string[] => {
  const v = grid.skippedField === undefined ? null : item.fields[grid.skippedField];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};

export function rolloutRow(def: MethodDefinition, grid: RolloutGrid, item: Item, today: string): RolloutRow {
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  const category = state?.category ?? null;
  const cancelled = category === 'cancelled';
  const skipped = new Set(skippedSteps(grid, item));
  const dates = grid.steps.map((step) => ({ step, planned: dateOf(item, step.plannedField), done: dateOf(item, step.doneField) }));
  // Une étape faite reste faite, même déclarée sans objet ensuite : la date écrite est un fait.
  const counted = dates.filter((d) => d.done !== null || !skipped.has(d.step.key));
  const stepsDone = counted.length > 0 && counted.every((d) => d.done !== null);
  const finished = !cancelled && (category === 'done' || stepsDone);
  const open = !cancelled && !finished;
  const blocked = open && state?.blocked === true;
  const next = blocked ? counted.find((d) => d.done === null)?.step.key : undefined;
  const cells = dates.map(({ step, planned, done }): RolloutCell => {
    const is = (): CellState => {
      if (done !== null) return 'done';
      if (skipped.has(step.key)) return 'skipped';
      if (!open) return 'closed';
      if (step.key === next) return 'blocked';
      if (planned === null) return 'empty';
      return planned < today ? 'late' : 'planned';
    };
    return { step, planned, done, state: is() };
  });
  // La même règle que partout ailleurs (D-863).
  const late = open && (stepDues(def, item)?.[0]?.date ?? today) < today;
  return { item, cells, category, blocked, reason: blocked ? textOf(item, grid.reasonField) || null : null, cancelled, stepsDone, finished, late, started: dates.some((d) => d.done !== null) };
}

export const gridItems = (grid: RolloutGrid, items: readonly Item[]): Item[] => items.filter((i) => i.typeKey === grid.typeKey && !i.deletedAt);

const byRef = (a: { ref: string }, b: { ref: string }) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });

export function rolloutRows(def: MethodDefinition, grid: RolloutGrid, items: readonly Item[], today: string): RolloutRow[] {
  return gridItems(grid, items)
    .sort(byRef)
    .map((item) => rolloutRow(def, grid, item, today));
}

/* ------------------------------------------------------------------------------------------------ Totaux */

export interface RolloutTotals {
  /** Lignes suivies, annulées exclues. */
  total: number;
  finished: number;
  late: number;
  blocked: number;
  cancelled: number;
}

export function rolloutTotals(rows: readonly RolloutRow[]): RolloutTotals {
  const live = rows.filter((r) => !r.cancelled);
  const count = (is: (r: RolloutRow) => boolean) => live.filter(is).length;
  return { total: live.length, finished: count((r) => r.finished), late: count((r) => r.late), blocked: count((r) => r.blocked), cancelled: rows.length - live.length };
}

/** Lignes qui ont fait cette étape, parmi celles qu'elle concerne. */
export function stepTotals(rows: readonly RolloutRow[], stepKey: string): { done: number; total: number } {
  const cells = rows.filter((r) => !r.cancelled).flatMap((r) => r.cells.filter((c) => c.step.key === stepKey && c.state !== 'skipped'));
  return { done: cells.filter((c) => c.state === 'done').length, total: cells.length };
}

/* ------------------------------------------------------------------------------------------------ Groupes */

export type RolloutGrouping = 'wave' | 'place' | 'kind' | 'none';

export interface RolloutGroup {
  key: string;
  /** `null` : lignes sans vague, sans lieu ou sans nature. */
  label: string | null;
  rows: RolloutRow[];
  totals: RolloutTotals;
  /** Groupe d'une vague. */
  wave: { item: Item; start: string | null; end: string | null; category: StateCategory | null } | null;
  /** Vague ouverte dont toutes les lignes sont finies : à proposer, jamais fait d'office. */
  ready: boolean;
  /** Lignes de cette vague pas encore finies dans les autres grilles : la vague les attend aussi. */
  elsewhere: number;
}

/** Regroupements que la grille permet, dans l'ordre proposé. */
export function groupings(config: RolloutConfig, grid: RolloutGrid): RolloutGrouping[] {
  return [...(grid.waveField !== undefined && config.waveType !== undefined ? (['wave'] as const) : []), ...(grid.placeField !== undefined ? (['place'] as const) : []), ...(grid.kindField !== undefined ? (['kind'] as const) : []), 'none'];
}

export function wavesOf(def: MethodDefinition, config: RolloutConfig, items: readonly Item[]): Item[] {
  if (config.waveType === undefined) return [];
  const start = (i: Item) => roleDate(findType(def, i.typeKey), i.fields, 'start') ?? '9999';
  return items.filter((i) => i.typeKey === config.waveType && !i.deletedAt).sort((a, b) => start(a).localeCompare(start(b)) || byRef(a, b));
}

/** `keepEmpty` : une vague sans ligne se montre aussi (faux quand un filtre est posé). */
export function rolloutGroups(def: MethodDefinition, config: RolloutConfig, grid: RolloutGrid, by: RolloutGrouping, rows: readonly RolloutRow[], items: readonly Item[], keepEmpty = true): RolloutGroup[] {
  const group = (key: string, label: string | null, own: RolloutRow[], wave: RolloutGroup['wave'] = null, elsewhere = 0): RolloutGroup => {
    const totals = rolloutTotals(own);
    const open = wave !== null && wave.category !== 'done' && wave.category !== 'cancelled';
    return { key, label, rows: own, totals, wave, elsewhere, ready: open && elsewhere === 0 && totals.total > 0 && totals.finished === totals.total };
  };
  if (by === 'none') return rows.length > 0 || keepEmpty ? [group('all', null, [...rows])] : [];
  if (by === 'wave') {
    const type = findType(def, config.waveType ?? '');
    const known = wavesOf(def, config, items);
    const of = new Map<string, RolloutRow[]>();
    const loose: RolloutRow[] = [];
    const ids = new Set(known.map((w) => w.id));
    for (const r of rows) {
      const id = textOf(r.item, grid.waveField);
      if (!ids.has(id)) loose.push(r);
      else pushTo(of, id, r);
    }
    const others = new Map<string, number>();
    for (const g of config.grids)
      if (g.typeKey !== grid.typeKey && g.waveField !== undefined)
        // Le jour ne compte pas ici : il ne dit que le retard.
        for (const r of rolloutRows(def, g, items, ''))
          if (!r.finished && !r.cancelled) others.set(textOf(r.item, g.waveField), (others.get(textOf(r.item, g.waveField)) ?? 0) + 1);
    const waves = known
      .map((w) => group(w.id, w.title, of.get(w.id) ?? [], { item: w, start: roleDate(type, w.fields, 'start'), end: roleDate(type, w.fields, 'due'), category: findState(findWorkflow(def, w.typeKey), w.state)?.category ?? null }, others.get(w.id) ?? 0))
      .filter((g) => keepEmpty || g.rows.length > 0);
    return loose.length > 0 ? [...waves, group('loose', null, loose)] : waves;
  }
  const key = by === 'place' ? grid.placeField : grid.kindField;
  const field = findType(def, grid.typeKey)?.fields.find((f) => f.key === key);
  const groups = new Map<string, { label: string; rows: RolloutRow[] }>();
  for (const r of rows) {
    const raw = textOf(r.item, key);
    // « Site nord » et « site Nord » sont un seul lieu.
    const id = searchFold(raw);
    const known = groups.get(id);
    if (known) known.rows.push(r);
    else groups.set(id, { label: raw === '' ? '' : displayValue(field, raw), rows: [r] });
  }
  return [...groups]
    .sort(([a, x], [b, y]) => (a === '' ? 1 : b === '' ? -1 : x.label.localeCompare(y.label, 'fr', { numeric: true })))
    .map(([id, g]) => group(`${by}:${id}`, g.label === '' ? null : g.label, g.rows));
}

/* ------------------------------------------------------------------------------------------------ Filtres */

export type RolloutShow = 'all' | 'open' | 'late' | 'blocked' | 'finished';

export function filterRows(def: MethodDefinition, rows: readonly RolloutRow[], show: RolloutShow, search: string, grid: RolloutGrid): RolloutRow[] {
  const words = searchFold(search).split(/\s+/).filter(Boolean);
  const place = findType(def, grid.typeKey)?.fields.find((f) => f.key === grid.placeField);
  const placeText = (r: RolloutRow) => (textOf(r.item, grid.placeField) === '' ? '' : displayValue(place, textOf(r.item, grid.placeField)));
  const kept = (r: RolloutRow): boolean => {
    if (show === 'open' && (r.finished || r.cancelled)) return false;
    if (show === 'late' && !r.late) return false;
    if (show === 'blocked' && !r.blocked) return false;
    if (show === 'finished' && !r.finished) return false;
    if (words.length === 0) return true;
    const text = searchFold([r.item.ref, r.item.title, placeText(r), r.reason ?? ''].join(' '));
    return words.every((w) => text.includes(w));
  };
  return rows.filter(kept);
}

/* ------------------------------------------------------------------------------------------------ Courbe du prévu face au fait */

export interface RolloutCurve {
  unit: 'day' | 'week' | 'month';
  points: { label: string; planned: number; /** `null` : à venir. */ done: number | null }[];
  /** Lignes suivies par la courbe. */
  total: number;
  /** Lignes sans date prévue, et lignes finies sans date de fin : elles manquent à la courbe. */
  unplanned: number;
  undated: number;
  /** Lignes dont une date est à plus de dix ans d'aujourd'hui (« 9999 », faute de frappe) : elle n'est pas dessinée. */
  far: number;
}

const FAR_DAYS = 3660;

/** Date prévue et date de fin d'une ligne : celles d'une étape, ou de toute la ligne (`null`). `undefined` : l'étape ne la concerne pas. */
function curveDates(row: RolloutRow, stepKey: string | null): { planned: string | null; done: string | null; finished: boolean } | undefined {
  const cells = row.cells.filter((c) => c.state !== 'skipped' && (stepKey === null || c.step.key === stepKey));
  if (cells.length === 0) return undefined;
  const last = (dates: (string | null)[]) => dates.reduce<string | null>((max, d) => (d !== null && (max === null || d > max) ? d : max), null);
  const every = cells.every((c) => c.done !== null);
  // Une ligne n'est prévue que si sa dernière étape l'est : une seule date au début ne dit pas quand elle finira.
  return { planned: cells[cells.length - 1]!.planned === null ? null : last(cells.map((c) => c.planned)), done: every ? last(cells.map((c) => c.done)) : null, finished: every || (stepKey === null && row.finished) };
}

/** Jour où une ligne doit être finie : le prévu de sa dernière étape, jamais celui d'une étape plus tôt ; `null` : pas encore prévu. */
export const plannedEnd = (row: RolloutRow): string | null => curveDates(row, null)?.planned ?? null;

const monday = (iso: string) => fromDayNumber(dayNumber(iso) - ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7));

/** Cumul du prévu et du fait, par jour, par semaine ou par mois selon la durée. `null` : aucune date à dessiner. */
export function rolloutCurve(rows: readonly RolloutRow[], stepKey: string | null, today: string): RolloutCurve | null {
  const all = rows.filter((r) => !r.cancelled).flatMap((r) => curveDates(r, stepKey) ?? []);
  // Sans cette borne, une seule date lointaine étirerait la courbe sur des milliers de mois.
  const near = (d: string | null): string[] => (d !== null && Math.abs(dayNumber(d) - dayNumber(today)) <= FAR_DAYS ? [d] : []);
  const planned = all.flatMap((d) => near(d.planned)).sort();
  // Une fin écrite dans l'avenir est une faute de frappe : elle ne compte pas avant son jour.
  const done = all.flatMap((d) => near(d.done)).sort();
  const dates = [...planned, ...done].sort();
  if (dates.length === 0) return null;
  const [first, last] = [dates[0]!, dates[dates.length - 1]!];
  const span = dayNumber(last) - dayNumber(first);
  const unit = span <= 31 ? 'day' : span <= 400 ? 'week' : 'month';
  const next = (iso: string): string => {
    if (unit !== 'month') return addDays(iso, unit === 'day' ? 1 : 7);
    const [y, m] = [Number(iso.slice(0, 4)), Number(iso.slice(5, 7))];
    return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  };
  const upTo = (sorted: readonly string[], end: string) => sorted.filter((d) => d < end).length;
  const points: RolloutCurve['points'] = [];
  for (let at = unit === 'day' ? first : unit === 'week' ? monday(first) : `${first.slice(0, 7)}-01`; at <= last; at = next(at)) {
    const end = next(at);
    points.push({ label: unit === 'month' ? `${at.slice(5, 7)}/${at.slice(0, 4)}` : formatDateFr(at).slice(0, unit === 'week' && first.slice(0, 4) !== last.slice(0, 4) ? 10 : 5), planned: upTo(planned, end), done: at > today ? null : upTo(done.filter((d) => d <= today), end) });
  }
  return { unit, points, total: all.length, unplanned: all.filter((d) => d.planned === null).length, undated: all.filter((d) => d.finished && d.done === null).length, far: all.filter((d) => [d.planned, d.done].some((x) => x !== null && near(x).length === 0)).length };
}

/** Écart d'aujourd'hui : ce qui devait être fini, face à ce qui l'est. */
export function curveGap(rows: readonly RolloutRow[], stepKey: string | null, today: string): { planned: number; done: number } {
  const all = rows.filter((r) => !r.cancelled).flatMap((r) => curveDates(r, stepKey) ?? []);
  return { planned: all.filter((d) => d.planned !== null && d.planned <= today).length, done: all.filter((d) => d.done !== null && d.done <= today).length };
}
