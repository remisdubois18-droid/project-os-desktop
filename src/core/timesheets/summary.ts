/**
 * Temps passés (chantier BAO-4, UC-18) — **prévu, réalisé, reste à faire, écart** par élément. Noyau pur : ni base, ni horloge.
 *
 * Règles (fiche BAO-4 ; réponses du propriétaire, D-264 : question 2 « calculé puis corrigeable », question 8 « il retire les 10 h »,
 * question 11 « charge totale et réalisée : comptée ; charge restante : non ») :
 *   - **prévu** : le champ de charge de l'élément (`loadField` du bloc `modules.finance.workload` de la méthode) ; absent, nul ou négatif :
 *     l'élément est « sans prévu » ; un élément **annulé** garde son prévu sur sa ligne, mais il est **retiré du total du prévu**
 *     (`plannedCounted` faux) — ses temps restent dans le réalisé ; un élément **terminé** compte au total du prévu (charge totale) ;
 *   - **réalisé** : la somme des temps saisis sur l'élément, dans l'unité de la méthode ; un temps saisi dans une autre unité (méthode
 *     migrée depuis) n'est **ni compté ni converti**, il est compté à part pour être dit (même règle que les capacités, écart EC-26) ;
 *   - **reste à faire** : la valeur réestimée si elle existe (même unité), sinon `max(prévu − réalisé, 0)` ; sa source est dite ;
 *     un élément **terminé** a un reste nul (une réestimation n'y change rien) ; un élément **annulé** n'a pas de reste ;
 *   - **écart** : réalisé + reste à faire − prévu ; sans prévu ou sans reste : pas d'écart.
 * L'écart se lit **par élément**. Le réalisé par personne ne sert qu'à la saisie : aucun classement, aucune comparaison entre
 * personnes.
 */
import type { Item } from '../contracts/entities';
import type { WorkloadConfig } from '../contracts/api/finance';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr, localDay } from '../domain/dates';
import { stateCategory } from '../domain/method-model';
import { formatAmount, roundAmount } from '../finance/format';

/** Un temps saisi : élément, personne de la liste, jour, quantité dans l'unité de la méthode au moment de la saisie. */
export interface TimeEntry {
  itemId: string;
  personId: string;
  day: string;
  quantity: number;
  unit: string;
}

/** Reste à faire réestimé d'un élément : la valeur, son unité, qui l'a réestimé et quand. */
export interface RemainingEstimate {
  itemId: string;
  remaining: number;
  unit: string;
  estimatedAt: string;
  estimatedBy: string;
}

export type SummaryStatus = 'open' | 'done' | 'cancelled';
/** D'où vient le reste à faire : calculé, réestimé, élément terminé (nul), élément annulé (aucun), ou sans prévu ni réestimation. */
export type RemainingSource = 'computed' | 'reestimated' | 'done' | 'cancelled' | 'none';

/** Ce que l'aide lit d'un élément. */
export type SummaryItem = Pick<Item, 'id' | 'typeKey' | 'ref' | 'title' | 'state' | 'fields' | 'deletedAt' | 'percentComplete'>;

export interface ItemSummary {
  itemId: string;
  typeKey: string;
  ref: string;
  title: string;
  status: SummaryStatus;
  /** Charge prévue ; `null` : élément sans prévu. */
  planned: number | null;
  /** Le prévu entre-t-il dans le total du prévu ? Faux pour un élément annulé (retiré du prévu, D-264 q. 8) ou sans prévu. */
  plannedCounted: boolean;
  /** Somme des temps de l'unité de la méthode. */
  actual: number;
  /** Reste à faire ; `null` : élément annulé, ou sans prévu ni réestimation. */
  remaining: number | null;
  remainingSource: RemainingSource;
  /**
   * D-1365 : pourcentage achevé noté et travail qu'il laisse (prévu × part non faite), quand il en laisse moins que `remaining` et que personne n'a
   * réestimé le reste ; aussi quand le temps prévu est épuisé (`spent`) sans que l'élément soit fini : il reste alors ce qui n'est pas fait, pas rien
   * (D-1467). La charge et « À replanifier » comptent `left` (`leftToDo`) ; le tableau, ses totaux et ses écarts gardent `remaining`, qui se mesure aux
   * temps notés.
   */
  progress?: { percent: number; left: number; spent?: true };
  /** La réestimation **appliquée** (élément ouvert, même unité) ; `null` sinon. */
  estimate: { remaining: number; estimatedAt: string; estimatedBy: string } | null;
  /** réalisé + reste à faire − prévu ; `null` sans prévu ou sans reste. */
  variance: number | null;
  /** Réalisé par personne (identifiant de la liste), trié par identifiant ; somme = `actual`. */
  byPerson: { personId: string; actual: number }[];
  /** Temps de l'élément saisis dans une autre unité : ni comptés ni convertis. */
  otherUnitEntries: number;
}

export interface TimesheetTotals {
  /** Somme des prévus comptés (`plannedCounted`) : éléments qui en ont un, hors annulés. */
  planned: number;
  actual: number;
  /** Somme des restes à faire connus. */
  remaining: number;
  /** Somme des écarts connus. */
  variance: number;
}

export interface TimesheetSummaryCore {
  unit: string;
  rows: ItemSummary[];
  totals: TimesheetTotals;
  /** Temps d'une autre unité que celle de la méthode, sur les éléments du tableau : ni comptés ni convertis. */
  otherUnitEntries: number;
  /** Réestimations d'une autre unité, sur les éléments du tableau : non appliquées. */
  otherUnitEstimates: number;
}

/** Travail laissé par un pourcentage achevé ; `null` : rien de noté, ou rien de plus à dire que le reste calculé. */
function leftByProgress(planned: number, remaining: number, percent: number | undefined): ItemSummary['progress'] | null {
  if (percent === undefined || !(percent > 0)) return null;
  const left = roundAmount((planned * (100 - Math.min(100, percent))) / 100);
  if (left < remaining) return { percent, left };
  return remaining === 0 && left > 0 ? { percent, left, spent: true } : null;
}

/** Travail qui reste vraiment sur un élément, pour la charge et les propositions de date : d'après l'avancement (`progress`) s'il a quelque chose à dire, sinon le reste du tableau. */
export const leftToDo = (row: Pick<ItemSummary, 'remaining' | 'progress'>): number | null => row.progress?.left ?? row.remaining;

const sum = (values: readonly number[]): number => roundAmount(values.reduce((a, b) => a + b, 0));

/**
 * Charge prévue d'un élément (valeur de son champ de charge) : un nombre fini **strictement positif** ; sinon `null`, l'élément est
 * « sans prévu ». Règle unique : tableau « Temps » (`summarize`) et base de la part de la charge du projet (`computeWbsRollups().project`).
 */
export function plannedLoad(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Tableau « prévu, réalisé, reste à faire, écart » des éléments qui portent une charge (types du bloc `workload`), hors éléments supprimés :
 * leurs temps ne comptent plus, sans être effacés (ils reviennent à la restauration). Ordre : type (ordre du bloc), puis référence.
 */
export function summarize(
  def: MethodDefinition,
  workload: WorkloadConfig,
  items: readonly SummaryItem[],
  entries: readonly TimeEntry[],
  estimates: readonly RemainingEstimate[],
  /** Éléments qui ont des sous-éléments : leur avancement vient d'eux, celui noté avant ne dit rien de leur propre charge (D-1365). */
  parents: ReadonlySet<string> = new Set(),
): TimesheetSummaryCore {
  const types = new Map(workload.types.map((t, i) => [t.typeKey, { cfg: t, order: i }]));
  const byItem = new Map<string, TimeEntry[]>();
  for (const e of entries) byItem.set(e.itemId, [...(byItem.get(e.itemId) ?? []), e]);
  const estimateOf = new Map(estimates.map((e) => [e.itemId, e]));
  const rows: ItemSummary[] = [];
  let otherUnitEstimates = 0;
  const kept = items
    .filter((it) => types.has(it.typeKey) && !it.deletedAt)
    .sort((a, b) => types.get(a.typeKey)!.order - types.get(b.typeKey)!.order || a.ref.localeCompare(b.ref, 'fr', { numeric: true }) || (a.id < b.id ? -1 : 1));
  for (const it of kept) {
    const cfg = types.get(it.typeKey)!.cfg;
    const load = plannedLoad(it.fields[cfg.loadField]);
    const planned = load === null ? null : roundAmount(load);
    const mine = byItem.get(it.id) ?? [];
    const counted = mine.filter((e) => e.unit === workload.unit);
    const actual = sum(counted.map((e) => e.quantity));
    const people = new Map<string, number[]>();
    for (const e of counted) people.set(e.personId, [...(people.get(e.personId) ?? []), e.quantity]);
    const category = stateCategory(def, it.typeKey, it.state);
    const status: SummaryStatus = category === 'cancelled' ? 'cancelled' : category === 'done' ? 'done' : 'open';
    const stored = estimateOf.get(it.id);
    if (stored && stored.unit !== workload.unit) otherUnitEstimates += 1;
    const applied = stored && stored.unit === workload.unit && status === 'open' ? stored : null;
    let remaining: number | null;
    let remainingSource: RemainingSource;
    if (status === 'cancelled') [remaining, remainingSource] = [null, 'cancelled'];
    else if (status === 'done') [remaining, remainingSource] = [0, 'done'];
    else if (applied) [remaining, remainingSource] = [roundAmount(applied.remaining), 'reestimated'];
    else if (planned !== null) [remaining, remainingSource] = [roundAmount(Math.max(planned - actual, 0)), 'computed'];
    else [remaining, remainingSource] = [null, 'none'];
    const progress = remainingSource === 'computed' && !parents.has(it.id) ? leftByProgress(planned!, remaining!, it.percentComplete) : null;
    rows.push({
      itemId: it.id,
      typeKey: it.typeKey,
      ref: it.ref,
      title: it.title,
      status,
      planned,
      plannedCounted: planned !== null && status !== 'cancelled',
      actual,
      remaining,
      remainingSource,
      ...(progress ? { progress } : {}),
      estimate: applied ? { remaining: roundAmount(applied.remaining), estimatedAt: applied.estimatedAt, estimatedBy: applied.estimatedBy } : null,
      variance: planned !== null && remaining !== null ? roundAmount(actual + remaining - planned) : null,
      byPerson: [...people.entries()].map(([personId, q]) => ({ personId, actual: sum(q) })).sort((a, b) => (a.personId < b.personId ? -1 : 1)),
      otherUnitEntries: mine.length - counted.length,
    });
  }
  return {
    unit: workload.unit,
    rows,
    totals: {
      planned: sum(rows.flatMap((r) => (r.plannedCounted && r.planned !== null ? [r.planned] : []))),
      actual: sum(rows.map((r) => r.actual)),
      remaining: sum(rows.flatMap((r) => (r.remaining === null ? [] : [r.remaining]))),
      variance: sum(rows.flatMap((r) => (r.variance === null ? [] : [r.variance]))),
    },
    otherUnitEntries: rows.reduce((n, r) => n + r.otherUnitEntries, 0),
    otherUnitEstimates,
  };
}

/** Source du reste à faire, dite à l'écran : « calculé » (et ce que l'avancement noté en laisse dans la charge, D-1365), « réestimé par Paul le 17/11/2026 », « élément terminé », « élément annulé ». */
export function remainingSourceText(row: Pick<ItemSummary, 'remainingSource' | 'estimate' | 'progress'>): string {
  switch (row.remainingSource) {
    case 'computed':
      return row.progress ? `calculé ; ${formatAmount(row.progress.left)} dans la charge (${row.progress.percent} % fait${row.progress.spent ? ', temps prévu épuisé' : ''})` : 'calculé';
    case 'reestimated':
      return row.estimate ? `réestimé par ${row.estimate.estimatedBy} le ${formatDateFr(localDay(row.estimate.estimatedAt))}` : 'réestimé';
    case 'done':
      return 'élément terminé';
    case 'cancelled':
      return 'élément annulé';
    default:
      return 'sans prévu';
  }
}

/* ------------------------------------------------------------------ Mesures du projet (mandat D-288, lot 3, point 7) */

/**
 * Ce que les mesures du projet lisent du tableau du noyau (`summarize`) ou du service (`timesheets.summary`).
 * `unit` nul ou `configured` faux : la méthode ne suit pas la charge.
 */
export interface TimesheetMeasuresInput {
  unit: string | null;
  configured?: boolean;
  rows: readonly Pick<ItemSummary, 'actual' | 'remainingSource'>[];
  totals: Pick<TimesheetTotals, 'planned' | 'actual' | 'remaining'>;
  otherUnitEntries: number;
  otherUnitEstimates: number;
}

/** Charge réalisée et reste à faire du projet : les totaux du tableau « Temps », sans autre règle. */
export interface TimesheetMeasures {
  unit: string;
  /** Somme des prévus du tableau (tous les éléments qui en ont un, hors annulés) : la base du reste à faire. */
  planned: number;
  /** Somme des temps saisis dans l'unité de la méthode (totaux du tableau). */
  actual: number;
  /** Vrai quand aucun temps n'est saisi sur les éléments lus (ni dans l'unité de la méthode, ni dans une autre). */
  noTimes: boolean;
  /** Somme des restes à faire connus. */
  remaining: number;
  /** Éléments ouverts sans prévu ni réestimation : leur reste est inconnu, il n'est pas compté. */
  unknownRemaining: number;
  otherUnitEntries: number;
  otherUnitEstimates: number;
}

/** Charge réalisée et reste à faire d'un tableau « Temps » ; `null` si la méthode ne suit pas la charge. */
export function timesheetMeasures(s: TimesheetMeasuresInput): TimesheetMeasures | null {
  if (s.configured === false || s.unit === null) return null;
  return {
    unit: s.unit,
    planned: s.totals.planned,
    actual: s.totals.actual,
    // Un temps de quantité nulle est retiré (contrat du module) : réalisé nul et aucun temps d'une autre unité, c'est aucune saisie.
    noTimes: s.totals.actual === 0 && s.rows.every((r) => r.actual === 0) && s.otherUnitEntries === 0,
    remaining: s.totals.remaining,
    unknownRemaining: s.rows.filter((r) => r.remainingSource === 'none').length,
    otherUnitEntries: s.otherUnitEntries,
    otherUnitEstimates: s.otherUnitEstimates,
  };
}

/** Éléments ouverts sans prévu ni réestimation : leur reste à faire est inconnu, il n'entre pas dans le total. */
export function unknownRemainingText(count: number): string {
  return count === 1
    ? '1 élément ouvert sans prévu ni réestimation : son reste à faire est inconnu et n’est pas compté.'
    : `${count} éléments ouverts sans prévu ni réestimation : leur reste à faire est inconnu et n’est pas compté.`;
}

/** Réestimations d'une autre unité que celle de la méthode : non appliquées, le calcul vaut (même phrase que l'onglet « Temps »). */
export function otherUnitEstimatesText(count: number): string {
  return count === 1
    ? '1 reste à faire réestimé dans une autre unité : non appliqué, le calcul vaut.'
    : `${count} restes à faire réestimés dans une autre unité : non appliqués, le calcul vaut.`;
}
