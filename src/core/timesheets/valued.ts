/**
 * Temps passés (chantier BAO-4, étape 2, UC-18) — **réalisé valorisé** : temps passés × taux appliqué de la personne (BAO-5), compté
 * au jour du temps saisi, par période. Aide **pure** pour le budget (BAO-8) et la valeur acquise (BAO-24) : aucune base, aucune
 * horloge, aucun droit. Elle ne touche pas `computeBudget`.
 *
 *   coût d'un temps = quantité × taux appliqué de la personne (`chooseRate` de BAO-5 : même unité de charge, même devise, un seul taux)
 *
 * Un temps sans taux appliqué (personne sans taux, retirée de la liste, taux d'une autre unité ou d'une autre devise, deux taux depuis
 * une fusion) compte sa quantité en `unratedQuantity` et **aucun coût**. Un temps saisi dans une autre unité que celle de la méthode
 * n'est **ni compté ni converti** (compté à part, `otherUnitEntries`, même règle que le tableau « prévu, réalisé »). Le taux est le
 * taux actuel : il n'a pas de date d'effet (BAO-5) ; seule la **date du temps** place le coût dans une période.
 *
 * **Droit** (fiche BAO-5 : tout coût suit le même droit que le taux) : un coût révèle le taux (coût ÷ quantité), surtout quand une
 * seule personne a saisi. L'appelant ne rend donc **rien** de cette aide à un compte qui n'a pas le droit du taux
 * (`resources.setRate` sur l'espace). L'aide ne rend que des **totaux par période** ; une ligne par personne (`byPerson`) n'existe que
 * si l'appelant la demande (`people: true`), ce qu'il ne fait que pour ce même droit. Les lignes par personne sont triées par
 * identifiant, jamais par montant : aucun classement.
 *
 * Forme figée à l'intégration de l'étape 2 de BAO-4 (BAO-8 et BAO-24 l'importent) : la changer est une demande au coordinateur.
 */
import { roundAmount } from '../finance/format';
import { periodOf } from '../finance/workload';
import { chooseRate, type RateContext, type StoredRate } from '../resources';
import type { TimeEntry } from './summary';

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
  /** Taux appliqué ; `null` : aucun. */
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
  /** Seulement avec `people: true` (droit du taux). */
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
  /** Une ligne par personne : **seulement** pour un compte qui a le droit du taux. */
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
  for (const r of input.rates) ratesOf.set(r.personId, [...(ratesOf.get(r.personId) ?? []), r]);
  const applied = new Map<string, StoredRate | null>();
  const rateOf = (personId: string): StoredRate | null => {
    if (!applied.has(personId)) applied.set(personId, chooseRate(ratesOf.get(personId) ?? [], context).applied);
    return applied.get(personId)!;
  };
  const add = (target: ValuedAmounts, quantity: number, rate: StoredRate | null): void => {
    target.quantity += quantity;
    if (rate) target.cost += quantity * rate.amount;
    else target.unratedQuantity += quantity;
  };

  const periods = new Map<string, ValuedPeriod>();
  const people = new Map<string, { amounts: ValuedAmounts; rate: StoredRate | null }>();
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
    const rate = resolved !== null ? rateOf(resolved) : null;
    const p = periodOfDay(options.period, e.day);
    let period = periods.get(p.key);
    if (!period) periods.set(p.key, (period = { ...p, ...ZERO }));
    add(period, e.quantity, rate);
    add(total, e.quantity, rate);
    const personId = resolved ?? e.personId;
    let person = people.get(personId);
    if (!person) people.set(personId, (person = { amounts: { ...ZERO }, rate }));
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
      `Réalisé valorisé = temps passés × taux de la personne (en ${context.currency} par ${context.unit}), compté au jour du temps saisi. Le taux est le taux actuel : il n’a pas de date d’effet.`,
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
 * D-274 — source **interne au serveur** du réalisé valorisé par élément, pour la valeur acquise (BAO-24 étape 2a). Le module
 * `timesheets` l'inscrit à l'ouverture de l'espace sous cette clé (`session.service`, comme `TIMESHEETS_REMAINING_SERVICE`) ; un
 * consommateur la retrouve par la même clé, sans importer le module ni appeler l'API (donc sans refus inscrit). Le calcul est celui de
 * `valueActuals` (une seule règle, CH-12 : mêmes taux, mêmes personnes résolues, même unité). **Aucun contrôle de droit ici** : le
 * consommateur ne l'appelle que pour un compte qui lit tout le projet, `resources.project` et le droit des taux (décision à blanc), et
 * ne rend que des agrégats. Sans module : `null`.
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
  /** Quantité saisie sans taux appliqué (aucun montant inventé), et temps d'une autre unité : ni comptés ni convertis. */
  readonly unratedQuantity: number;
  readonly otherUnitEntries: number;
}

export interface TimesheetsValuedSource {
  /** `reads` : seuls les éléments pour lesquels il rend vrai sont lus et comptés. Jamais d'erreur : illisible, `null`. */
  forProject(projectId: string, options: { until: string; reads?: (itemId: string) => boolean }): ValuedByItem | null;
}
export const NO_VALUED_SOURCE: TimesheetsValuedSource = { forProject: () => null };
