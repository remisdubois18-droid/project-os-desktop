/**
 * Temps passés (BAO-4, UC-18) — réalisé valorisé : quantité × taux appliqué de la personne en vigueur le jour du temps saisi (`chooseRate`, D-1335). Aide pure.
 * Sans taux appliqué : compté en `unratedQuantity`, sans coût. Autre unité que la méthode : ni compté ni converti (`otherUnitEntries`).
 * Lignes par personne triées par identifiant, jamais par montant : aucun classement.
 */
import { roundAmount } from '../finance/format';
import { periodOf } from '../finance/workload';
import { chooseRate, type RateContext, type StoredRate } from '../resources';
import type { TimeEntry } from './summary';
import { pushTo } from '../domain/grouping';

export type ValuedPeriodKind = 'day' | 'week' | 'month' | 'year';

export interface ValuedAmounts {
  /** Temps comptés, dans l'unité de la méthode. */
  quantity: number;
  /** Coût des temps qui ont un taux appliqué, dans la devise du budget. */
  cost: number;
  /** Temps sans taux appliqué : ils n'entrent dans aucun coût. */
  unratedQuantity: number;
}

export interface ValuedPeriod extends ValuedAmounts {
  /** Jour (AAAA-MM-JJ), lundi de la semaine, mois (AAAA-MM) ou année (AAAA). */
  key: string;
  start: string;
  end: string;
}

export interface ValuedPerson extends ValuedAmounts {
  personId: string;
  /** Taux appliqué au dernier de ses temps comptés ; `null` : aucun. */
  rate: { amount: number; currency: string; unit: string } | null;
}

export interface ValuedActuals {
  unit: string;
  currency: string;
  period: ValuedPeriodKind;
  /** Périodes qui portent au moins un temps compté, dans l'ordre des dates. */
  periods: ValuedPeriod[];
  total: ValuedAmounts;
  /** Temps saisis dans une autre unité que celle de la méthode : ni comptés ni convertis. */
  otherUnitEntries: number;
  /** Seulement avec `people: true`. */
  byPerson?: ValuedPerson[];
  explanations: string[];
}

export interface ValuedInput {
  /** Taux enregistrés, personnes déjà résolues (BAO-5) ; plusieurs taux pour une personne : aucun n'est appliqué. */
  rates: readonly StoredRate[];
  /** Unité de charge de la méthode du projet et devise de son budget (`rateContextOf` de BAO-5). */
  context: RateContext;
  /** Personne d'aujourd'hui d'un identifiant enregistré (fusion : la personne gardée ; `null` : retirée). Absent : l'identifiant tel quel. */
  resolvePerson?: (personId: string) => string | null;
}

export interface ValuedOptions {
  period: ValuedPeriodKind;
  /** Premier et dernier jour comptés, inclus (date d'état de la valeur acquise : `until`). */
  from?: string;
  until?: string;
  /** Seuls les temps des éléments pour lesquels il rend vrai (lecture partielle, élément supprimé écarté par l'appelant). */
  items?: (itemId: string) => boolean;
  /** Une ligne par personne. */
  people?: boolean;
}

const ZERO: ValuedAmounts = { quantity: 0, cost: 0, unratedQuantity: 0 };
const rounded = (a: ValuedAmounts): ValuedAmounts => ({ quantity: roundAmount(a.quantity), cost: roundAmount(a.cost), unratedQuantity: roundAmount(a.unratedQuantity) });

/**
 * Période d'un jour. Semaine (lundi → dimanche) et mois civil : celles de la charge (`periodOf`, une seule règle, CH-12) ; le jour et
 * l'année civile, que la charge ne connaît pas, sont seuls calculés ici.
 */
function periodOfDay(kind: ValuedPeriodKind, day: string): { key: string; start: string; end: string } {
  if (kind === 'day') return { key: day, start: day, end: day };
  if (kind === 'year') {
    const year = day.slice(0, 4);
    return { key: year, start: `${year}-01-01`, end: `${year}-12-31` };
  }
  const { key, start, end } = periodOf(kind, day);
  return { key, start, end };
}

export function valueActuals(entries: readonly TimeEntry[], input: ValuedInput, options: ValuedOptions): ValuedActuals {
  const { context } = input;
  const ratesOf = new Map<string, StoredRate[]>();
  for (const r of input.rates) pushTo(ratesOf, r.personId, r);
  const applied = new Map<string, StoredRate | null>();
  const rateOf = (personId: string, day: string): StoredRate | null => {
    const rates = ratesOf.get(personId) ?? [];
    const key = rates.some((r) => r.later?.length) ? `${personId} ${day}` : personId;
    if (!applied.has(key)) applied.set(key, chooseRate(rates, context, day).applied);
    return applied.get(key)!;
  };
  const add = (target: ValuedAmounts, quantity: number, rate: StoredRate | null): void => {
    target.quantity += quantity;
    if (rate) target.cost += quantity * rate.amount;
    else target.unratedQuantity += quantity;
  };

  const periods = new Map<string, ValuedPeriod>();
  const people = new Map<string, { amounts: ValuedAmounts; rate: StoredRate | null; day: string }>();
  const total: ValuedAmounts = { ...ZERO };
  let otherUnitEntries = 0;
  for (const e of entries) {
    if (options.items && !options.items(e.itemId)) continue;
    if ((options.from !== undefined && e.day < options.from) || (options.until !== undefined && e.day > options.until)) continue;
    if (e.unit !== context.unit) {
      otherUnitEntries += 1;
      continue;
    }
    // Personne d'aujourd'hui ; retirée de la liste (`null`) : le temps reste compté, sous son identifiant enregistré, sans taux.
    const resolved = input.resolvePerson ? input.resolvePerson(e.personId) : e.personId;
    const rate = resolved !== null ? rateOf(resolved, e.day) : null;
    const p = periodOfDay(options.period, e.day);
    let period = periods.get(p.key);
    if (!period) periods.set(p.key, (period = { ...p, ...ZERO }));
    add(period, e.quantity, rate);
    add(total, e.quantity, rate);
    const personId = resolved ?? e.personId;
    let person = people.get(personId);
    if (!person) people.set(personId, (person = { amounts: { ...ZERO }, rate, day: e.day }));
    else if (e.day >= person.day) Object.assign(person, { rate, day: e.day });
    add(person.amounts, e.quantity, rate);
  }

  const out: ValuedActuals = {
    unit: context.unit,
    currency: context.currency,
    period: options.period,
    periods: [...periods.values()].sort((a, b) => (a.start < b.start ? -1 : 1)).map((p) => ({ key: p.key, start: p.start, end: p.end, ...rounded(p) })),
    total: rounded(total),
    otherUnitEntries,
    explanations: [
      `Réalisé valorisé = temps passés × taux de la personne (en ${context.currency} par ${context.unit}), compté au jour du temps saisi. Le taux est celui en vigueur ce jour-là : un nouveau taux daté ne change pas le coût des temps d’avant.`,
      `Un temps sans taux appliqué (personne sans taux, retirée de la liste, taux dans une autre unité ou une autre devise, deux taux depuis une fusion) n’entre dans aucun coût : il est compté « sans taux ». Un temps saisi dans une autre unité que « ${context.unit} » n’est ni compté ni converti.`,
    ],
  };
  if (options.people === true) {
    out.byPerson = [...people.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([personId, { amounts, rate }]) => ({ personId, ...rounded(amounts), rate: rate ? { amount: rate.amount, currency: rate.currency, unit: rate.unit } : null }));
  }
  return out;
}

/**
 * D-274 — source interne du réalisé valorisé par élément, pour la valeur acquise (BAO-24) : clé de `session.service`, sans import du module.
 * Même calcul que `valueActuals`. Sans module : `null`.
 */
export const TIMESHEETS_VALUED_SERVICE = 'timesheets.valued';

/** Réalisé valorisé d'un élément un jour donné (temps × taux), dans la devise du budget ; temps sans taux appliqué exclus et comptés à part. */
export interface ValuedItemActual {
  readonly date: string;
  readonly amount: number;
}

export interface ValuedByItem {
  readonly currency: string;
  readonly unit: string;
  /** Par élément, jours croissants ; seuls les jours jusqu'à `until` inclus ; éléments sans temps compté absents. */
  readonly byItem: ReadonlyMap<string, readonly ValuedItemActual[]>;
  /** D-1053 : temps passé par élément jusqu'à `until` inclus, avec ou sans taux, dans l'unité de la charge. */
  readonly spent: ReadonlyMap<string, number>;
  /** Quantité saisie sans taux appliqué (aucun montant inventé), et temps d'une autre unité : ni comptés ni convertis. */
  readonly unratedQuantity: number;
  readonly otherUnitEntries: number;
}

export interface TimesheetsValuedSource {
  /** Éléments vivants du projet (filtre `reads` retiré, D-428 lot 3). Jamais d'erreur : illisible, `null`. */
  forProject(projectId: string, options: { until: string }): ValuedByItem | null;
}
export const NO_VALUED_SOURCE: TimesheetsValuedSource = { forProject: () => null };
