/**
 * Valeur acquise d'un projet (chantier BAO-24, étape 1 ; UC-18) — calcul **pur** : aucune base, aucune horloge.
 *
 * Règles (fiche `docs/chantiers/BAO-24-VALEUR-ACQUISE.md`, « Règles de calcul », fixées avant le code) :
 *   - VP (valeur planifiée) à la date d'état = coût budgété des périodes **finies avant** la date d'état, plus la période en cours
 *     **au prorata de ses jours de travail jusqu'à la date d'état incluse** (jours du calendrier si `calendar` vaut `null`) ;
 *     une ligne budgétaire compte son prévu si sa date est au plus tard la date d'état ;
 *   - VA (valeur acquise) = Σ (avancement × coût budgété total de la tâche) + Σ (prévu des lignes terminées) ;
 *   - CR (coût réel) = Σ réalisé valorisé daté jusqu'à la date d'état incluse + Σ payé des lignes jusqu'à cette date (D-1218 : chaque
 *     facture liée au jour de son paiement ; un payé saisi sur la ligne, à la date de la ligne),
 *     éléments écartés compris (D-264 : l'argent déjà dépensé compte, même pour une tâche annulée) ;
 *   - écart de coût = VA − CR ; écart de délai = VA − VP ; CPI = VA ÷ CR ; SPI = VA ÷ VP ; diviseur nul → `null` (« non calculable »,
 *     jamais 0 ni l'infini) ;
 *   - budget à l'achèvement = Σ coûts budgétés des tâches + Σ prévu des lignes ; projection = budget à l'achèvement ÷ CPI, calculée
 *     sur le CPI non arrondi (budget × CR ÷ VA) puis arrondie ; CPI non calculable → projection non calculable ;
 *   - arrondis : montants par `roundAmount` **avant** les indices ; indices calculés sur ces montants, arrondis à deux décimales.
 *
 * Avancement d'une tâche (proposition de la fiche, question 1 au propriétaire) : 100 % si elle est terminée (`done`) ; sinon temps
 * passé ÷ (temps passé + reste à faire) quand le reste à faire est saisi et que la somme est positive ; sinon 0 %. État inconnu
 * (`done: null`) sans reste à faire : écartée (« sans avancement »).
 * Plafond (D-274, réponses 18 et 19 du propriétaire, prolongées par la coordination à la relance 3) : si la tâche n'est pas terminée
 * (`done` faux ou inconnu) et que son reste est seulement calculé (`remainingSource: 'computed'`, jamais réestimé à la main), elle
 * compte **au plus 90 %** (`UNFINISHED_PROGRESS_CAP`), que le temps passé ait atteint le prévu ou non ; quand le prévu est connu et
 * positif et que le temps passé l'atteint ou le dépasse, au plus le plus petit de prévu ÷ passé et 90 % (la condition ne lit pas le
 * reste). Une tâche prévue 4 j compte 90 % à 3,9 j comme à 4 j, 80 % à 5 j, jamais 100 % : l'avancement ne baisse pas d'un jour à
 * l'autre avant le prévu. Un reste réestimé à la main, même à 0, est respecté tel quel (100 % à 0) ; une tâche terminée reste à
 * 100 % ; une entrée sans source ou de source `none` garde la règle d'avant.
 *
 * Répartition : l'appelant fournit le coût budgété **déjà réparti par période** (`shares`, clés de `periodOf`), par
 * `distributeLoad` (`workload.ts`) : aucune seconde répartition ici. Les bornes facultatives `start` / `end` de la tâche limitent le
 * prorata de la période en cours aux jours que la tâche y couvre (une tâche finie le 10 n'est pas comptée au prorata du mois le 16).
 *
 * Référence du planning (D-865) : l'appelant fournit `shares`, `start` et `end` aux dates de la référence choisie ; `plannedDate` fait de même pour le
 * prévu d'une ligne. Le calcul ne change pas : seules les dates du prévu changent.
 *
 * Éléments écartés (annulés, sans coût, sans date, sans avancement) : hors de la VP, de la VA et du budget à l'achèvement ; leur
 * réalisé **daté jusqu'à la date d'état incluse** entre dans le CR (D-264, relance de la fiche) — le CPI baisse de l'argent dépensé
 * sans valeur acquise en face. Un réalisé sans date (de tout élément) ou daté après la date d'état reste hors du CR (D-265, question 6 :
 * aucun refus à la saisie). Il est dit à part pour un élément écarté, et pour une tâche comptée s'il est sans date ; un réalisé daté
 * après la date d'état d'une tâche comptée n'est pas dit. Leur nombre et leurs deux montants (compté, non compté) sont rendus avec la
 * raison. La sortie n'est faite que d'agrégats : aucun identifiant, titre ni nom. Les indices sont des constats, jamais une décision.
 */
import type { EarnedValueReference, EarnedValueSummary, WorkloadPeriod, WorkloadPeriodKind } from '../contracts/api/finance';
import { dayNumber, formatDateFr, fromDayNumber, isIsoDate } from '../domain/dates';
import { MAX_DATE, MIN_DATE, workWeightBetween, type WorkCalendar } from '../domain/workdays';
import { formatAmount, formatMoney, roundAmount } from './format';
import { periodOf, periodsBetween } from './workload';

/* ------------------------------------------------------------------------------------------------------------------ Entrées */

/** Montant réel daté (réalisé valorisé d'une tâche). `date: null` : hors du coût réel, et dit. */
export interface EarnedValueActual {
  date: string | null;
  amount: number;
}

export interface EarnedValueTaskInput {
  /** Coût budgété total de la tâche, dans la devise du budget ; `null` ou ≤ 0 : « sans coût ». */
  cost: number | null;
  /** Coût budgété réparti par période (clé de `periodOf`) ; `null` ou vide : « sans date ». Ramené au total `cost` s'il en diffère. */
  shares: Readonly<Record<string, number>> | null;
  /** Bornes de la tâche employées pour la répartition (facultatives) : elles limitent le prorata de la période en cours. */
  start?: string | null;
  end?: string | null;
  /**
   * D-1335 : tronçons du travail quand un taux change pendant la tâche. La VP suit chaque tronçon jusqu'à la date d'état, et l'avancement vaut le coût du
   * travail prévu jusque-là, dans l'ordre des dates, au lieu d'une part égale du coût total. Absents : un seul taux.
   */
  spans?: readonly { start: string; end: string; load: number; cost: number }[] | null;
  /** La tâche a d'autres dates dans la référence : ses tronçons ne donnent que la VA ; la VP suit `shares`. */
  moved?: boolean;
  /** Calendrier propre à la tâche pour le prorata ; absent : celui du calcul ; `null` : jours du calendrier. */
  calendar?: WorkCalendar | null;
  /** État de catégorie « terminé » ; `null` : état inconnu. */
  done: boolean | null;
  /** Temps passé et reste à faire (même unité), pour l'avancement ; absents : règle 0/100. */
  spent?: number | null;
  remaining?: number | null;
  /**
   * Charge prévue de la tâche (même unité que `spent`), pour le plafond de l'avancement : dès que le passé l'atteint, au plus
   * prévu ÷ passé (et toujours au plus `UNFINISHED_PROGRESS_CAP` pour un reste calculé) ; absente, nulle ou ≤ 0 : la borne de
   * 90 % seule.
   */
  planned?: number | null;
  /**
   * D'où vient le reste à faire (`timesheets.summary`) : `computed` = calculé (prévu − passé, borné à 0), jamais saisi ; `reestimated` =
   * réestimé à la main. Seul `computed` ouvre la borne de 90 % (et prévu ÷ passé) ; absent ou autre valeur : avancement tel quel.
   */
  remainingSource?: 'computed' | 'reestimated' | 'done' | 'cancelled' | 'none' | null;
  /** Réalisé valorisé daté. */
  actuals: readonly EarnedValueActual[];
  /** Tâche annulée : hors de la VP, de la VA et du budget ; son réalisé daté jusqu'à la date d'état compte au CR. */
  cancelled?: boolean;
}

/** Ligne budgétaire (coût direct) : une date pour son prévu, et pour son payé quand il est saisi sur elle. */
export interface EarnedValueLineInput {
  planned: number | null;
  actual: number | null;
  /** Paiements des factures liées, chacun à sa date (D-1218) ; absent : `actual`, à la date de la ligne. */
  payments?: readonly EarnedValueActual[];
  date: string | null;
  /** Date de la ligne dans la référence du planning (D-865) : celle de son prévu ; absente : `date`. Son payé garde `date`. */
  plannedDate?: string | null;
  /** Ligne de catégorie « terminé » : son prévu est acquis. */
  done: boolean;
  cancelled?: boolean;
}

export interface EarnedValueInput {
  /** Date d'état, `AAAA-MM-JJ`. */
  asOf: string;
  periodKind: WorkloadPeriodKind;
  /** Jours de travail du prorata ; `null` : jours du calendrier (jours de travail illisibles), et l'explication le dit. */
  calendar: WorkCalendar | null;
  tasks: readonly EarnedValueTaskInput[];
  lines: readonly EarnedValueLineInput[];
}

/* ------------------------------------------------------------------------------------------------------------------ Sorties */

export type EarnedValueExclusionReason = 'cancelled' | 'noCost' | 'undated' | 'noProgress';

export interface EarnedValueExclusion {
  /** `actual` : un réalisé sans date d'une tâche comptée. */
  kind: 'task' | 'line' | 'actual';
  reason: EarnedValueExclusionReason;
  count: number;
  /** Réalisé de ces éléments daté jusqu'à la date d'état incluse : compté au coût réel (D-264). */
  countedActual: number;
  /** Réalisé de ces éléments sans date ou daté après la date d'état : hors du coût réel. */
  uncountedActual: number;
  text: string;
}

export interface EarnedValuePeriod extends WorkloadPeriod {
  /** Période finie avant la date d'état, en cours, ou à venir. */
  status: 'past' | 'current' | 'future';
  /** Coût budgété prévu dans la période (période entière), et son cumul à la fin de la période. */
  planned: number;
  plannedCumulative: number;
  /** Coût réel de la période jusqu'à la date d'état, et son cumul ; `null` pour une période à venir. */
  actual: number | null;
  actualCumulative: number | null;
  /** Valeur acquise cumulée : connue à la seule période de la date d'état (l'avancement passé n'est pas gardé) ; sinon `null`. */
  earnedCumulative: number | null;
}

export type EarnedValueFigure =
  | 'plannedValue'
  | 'earnedValue'
  | 'actualCost'
  | 'costVariance'
  | 'scheduleVariance'
  | 'cpi'
  | 'spi'
  | 'budgetAtCompletion'
  | 'estimateAtCompletion';

export interface EarnedValueResult {
  asOf: string;
  periodKind: WorkloadPeriodKind;
  /** Prorata compté en jours du calendrier (aucun calendrier de travail fourni). */
  calendarDays: boolean;
  plannedValue: number;
  earnedValue: number;
  actualCost: number;
  costVariance: number;
  scheduleVariance: number;
  /** `null` : non calculable (diviseur nul). */
  cpi: number | null;
  spi: number | null;
  budgetAtCompletion: number;
  estimateAtCompletion: number | null;
  periods: EarnedValuePeriod[];
  excluded: EarnedValueExclusion[];
  explanations: { key: EarnedValueFigure; text: string }[];
}

/* ------------------------------------------------------------------------------------------------------------------ Aides */

const MIN_DAY = dayNumber(MIN_DATE);
const MAX_DAY = dayNumber(MAX_DATE);
/** Au-delà, la période de la date d'état n'étend plus les séries (date d'état très loin des données). */
const MAX_PERIODS = 1000;

/** Indice affiché « 0,81 ». */
export function formatIndex(n: number): string {
  return n.toFixed(2).replace('.', ',');
}

const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** Période d'une clé de `periodOf` (« 2026-03 » ou le lundi « 2026-03-09 ») ; `null` si la clé n'en est pas une. */
function periodOfKey(kind: WorkloadPeriodKind, key: string): WorkloadPeriod | null {
  const iso = kind === 'month' ? `${key}-01` : key;
  if (!isIsoDate(iso)) return null;
  const p = periodOf(kind, iso);
  return p.key === key ? p : null;
}

/** Poids de [from, to] (jours, bornes comprises) : jours de travail, ou jours du calendrier (`null`, ou dates hors 2000–2999). */
function weight(cal: WorkCalendar | null, from: number, to: number): number {
  if (to < from) return 0;
  if (cal === null || from < MIN_DAY || to > MAX_DAY) return to - from + 1;
  return workWeightBetween(cal, fromDayNumber(from), fromDayNumber(to));
}

/** Part de la période en cours prévue au plus tard à la date d'état (bornes de la tâche prises en compte). */
function elapsedShare(p: WorkloadPeriod, asOf: number, cal: WorkCalendar | null, start: string | null, end: string | null): number {
  let lo = dayNumber(p.start);
  let hi = dayNumber(p.end);
  const s = start && isIsoDate(start) ? dayNumber(start) : null;
  const e = end && isIsoDate(end) ? dayNumber(end) : null;
  const clippedLo = s !== null ? Math.max(lo, s) : lo;
  const clippedHi = e !== null ? Math.min(hi, e) : hi;
  if (clippedHi >= clippedLo) [lo, hi] = [clippedLo, clippedHi];
  if (asOf < lo) return 0;
  if (asOf >= hi) return 1;
  const total = weight(cal, lo, hi);
  if (total > 0) return weight(cal, lo, asOf) / total;
  return (asOf - lo + 1) / (hi - lo + 1); // aucun jour de travail : jours du calendrier
}

/**
 * Borne de l'avancement d'une tâche non terminée dont le reste est seulement calculé (D-274, réponse 19 du propriétaire, prolongée
 * par la coordination à la relance 3) : tant qu'elle n'est pas marquée terminée, une tâche au reste calculé compte au plus 90 %, que
 * le temps passé ait atteint le prévu ou non.
 */
export const UNFINISHED_PROGRESS_CAP = 0.9;

function progressOf(t: EarnedValueTaskInput): number | null {
  if (t.done === true) return 1;
  const raw = rawProgressOf(t);
  // Plafond (D-274, réponses 18 et 19, relance 3) : pas terminée, reste seulement calculé → jamais plus de 90 %, avant comme après
  // le prévu ; temps passé au moins égal au prévu → au plus prévu ÷ passé.
  if (t.remainingSource !== 'computed') return raw;
  if (finite(t.planned) && t.planned > 0 && finite(t.spent) && t.spent >= t.planned) {
    return Math.min(t.planned / t.spent, UNFINISHED_PROGRESS_CAP);
  }
  return raw === null ? null : Math.min(raw, UNFINISHED_PROGRESS_CAP);
}

/** Avancement sans plafond : temps passé ÷ (temps passé + reste à faire) ; sinon 0 % (non terminée) ou `null` (état inconnu). */
function rawProgressOf(t: EarnedValueTaskInput): number | null {
  if (finite(t.remaining) && t.remaining >= 0) {
    const spent = finite(t.spent) && t.spent > 0 ? t.spent : 0;
    if (spent + t.remaining > 0) return spent / (spent + t.remaining);
  }
  return t.done === false ? 0 : null;
}

type Span = NonNullable<EarnedValueTaskInput['spans']>[number];

/** Part (0 à 1) d'un tronçon prévue au plus tard le jour `day`. */
const spanElapsed = (s: Span, day: number, cal: WorkCalendar | null): number => elapsedShare({ key: '', label: '', start: s.start, end: s.end }, day, cal, null, null);

/** Coût du travail fait à cet avancement : la charge prévue est suivie dans l'ordre des dates, chaque jour à son coût. */
function spanEarned(spans: readonly Span[], progress: number, cal: WorkCalendar | null): number {
  const at = (day: number, of: 'load' | 'cost'): number => spans.reduce((acc, s) => acc + s[of] * spanElapsed(s, day, cal), 0);
  const target = progress * spans.reduce((acc, s) => acc + s.load, 0);
  // Entre deux de ces jours, les mêmes tronçons avancent ensemble : le coût y suit la charge en ligne droite.
  const stops = [...new Set(spans.flatMap((s) => [dayNumber(s.start) - 1, dayNumber(s.end)]))].sort((a, b) => a - b);
  let load = 0;
  let cost = 0;
  for (const day of stops) {
    const [nextLoad, nextCost] = [at(day, 'load'), at(day, 'cost')];
    if (nextLoad >= target && nextLoad > load) return cost + ((nextCost - cost) * (target - load)) / (nextLoad - load);
    [load, cost] = [nextLoad, nextCost];
  }
  return cost;
}

const REASON_TEXT: Record<EarnedValueExclusionReason, { task: [string, string]; line: [string, string]; actual: [string, string] }> = {
  cancelled: {
    task: ['tâche annulée', 'tâches annulées'],
    line: ['ligne budgétaire annulée', 'lignes budgétaires annulées'],
    actual: ['réalisé valorisé annulé', 'réalisés valorisés annulés'],
  },
  noCost: {
    task: ['tâche sans coût budgété', 'tâches sans coût budgété'],
    line: ['ligne budgétaire sans montant', 'lignes budgétaires sans montant'],
    actual: ['réalisé valorisé sans montant', 'réalisés valorisés sans montant'],
  },
  undated: {
    task: ['tâche sans date', 'tâches sans date'],
    line: ['ligne budgétaire sans date', 'lignes budgétaires sans date'],
    actual: ['réalisé valorisé sans date d’une tâche comptée', 'réalisés valorisés sans date de tâches comptées'],
  },
  noProgress: {
    task: ['tâche sans avancement connu (état inconnu, aucun reste à faire)', 'tâches sans avancement connu (état inconnu, aucun reste à faire)'],
    line: ['ligne sans avancement connu', 'lignes sans avancement connu'],
    actual: ['réalisé valorisé sans avancement', 'réalisés valorisés sans avancement'],
  },
};

/* ------------------------------------------------------------------------------------------------------------------ Calcul */

interface CountedTask {
  cost: number;
  shares: { period: WorkloadPeriod; amount: number }[];
  start: string | null;
  end: string | null;
  calendar: WorkCalendar | null;
  progress: number;
  spans: readonly Span[] | null;
  moved: boolean;
  actuals: { day: number; amount: number }[];
}

interface CountedLine {
  planned: number;
  actuals: { day: number; amount: number }[];
  /** Jour du prévu : celui de la référence du planning s'il y en a une (D-865). */
  plannedDay: number;
  done: boolean;
}

/** Valeur acquise à la date d'état, séries cumulées par période, éléments écartés et explications. */
export function computeEarnedValue(input: EarnedValueInput): EarnedValueResult {
  if (!isIsoDate(input.asOf)) throw new RangeError(`Date d’état invalide : ${String(input.asOf)} (attendu AAAA-MM-JJ).`);
  const kind = input.periodKind;
  const asOf = dayNumber(input.asOf);
  /** Réalisé d'un élément écarté : compté (daté ≤ date d'état), sans date, ou daté après la date d'état. */
  interface Tally {
    kind: EarnedValueExclusion['kind'];
    reason: EarnedValueExclusionReason;
    count: number;
    counted: number;
    undated: number;
    late: number;
  }
  const exclusions = new Map<string, Tally>();
  /** Réalisé daté des éléments écartés, jusqu'à la date d'état incluse : au CR et dans les séries (D-264). */
  const excludedActuals: { day: number; amount: number }[] = [];
  const exclude = (
    k: EarnedValueExclusion['kind'],
    reason: EarnedValueExclusionReason,
    actuals: readonly { date: string | null; amount: number | null }[],
  ) => {
    const id = `${k}:${reason}`;
    const e = exclusions.get(id) ?? { kind: k, reason, count: 0, counted: 0, undated: 0, late: 0 };
    e.count += 1;
    for (const a of actuals) {
      if (!finite(a.amount) || a.amount === 0) continue;
      if (!a.date || !isIsoDate(a.date)) e.undated += a.amount;
      else if (dayNumber(a.date) > asOf) e.late += a.amount;
      else {
        e.counted += a.amount;
        excludedActuals.push({ day: dayNumber(a.date), amount: a.amount });
      }
    }
    exclusions.set(id, e);
  };

  /* Tâches comptées. */
  const tasks: CountedTask[] = [];
  for (const t of input.tasks) {
    if (t.cancelled) {
      exclude('task', 'cancelled', t.actuals);
      continue;
    }
    if (!finite(t.cost) || t.cost <= 0) {
      exclude('task', 'noCost', t.actuals);
      continue;
    }
    const raw = Object.entries(t.shares ?? {}).flatMap(([key, amount]) => {
      const period = periodOfKey(kind, key);
      return period && finite(amount) && amount > 0 ? [{ period, amount }] : [];
    });
    const rawTotal = raw.reduce((acc, s) => acc + s.amount, 0);
    if (raw.length === 0 || rawTotal <= 0) {
      exclude('task', 'undated', t.actuals);
      continue;
    }
    const progress = progressOf(t);
    if (progress === null) {
      exclude('task', 'noProgress', t.actuals);
      continue;
    }
    const factor = t.cost / rawTotal;
    const spanned = (t.spans ?? []).reduce((acc, s) => acc + s.cost, 0);
    const actuals: CountedTask['actuals'] = [];
    for (const a of t.actuals) {
      if (!finite(a.amount)) continue;
      if (a.date && isIsoDate(a.date)) actuals.push({ day: dayNumber(a.date), amount: a.amount });
      else exclude('actual', 'undated', [a]);
    }
    tasks.push({
      cost: t.cost,
      shares: raw.map((s) => ({ period: s.period, amount: s.amount * factor })),
      start: t.start ?? null,
      end: t.end ?? null,
      calendar: t.calendar === undefined ? input.calendar : t.calendar,
      progress,
      spans: spanned > 0 ? t.spans!.map((s) => ({ ...s, cost: (s.cost * t.cost!) / spanned })) : null,
      moved: t.moved === true,
      actuals,
    });
  }

  /* Lignes budgétaires comptées. */
  const lines: CountedLine[] = [];
  for (const l of input.lines) {
    const actual = finite(l.actual) ? l.actual : 0;
    const planned = finite(l.planned) ? l.planned : 0;
    const own = l.payments ?? [{ date: l.date, amount: actual }];
    if (l.cancelled) exclude('line', 'cancelled', own);
    else if (planned === 0 && actual === 0) exclude('line', 'noCost', own);
    else if (!l.date || !isIsoDate(l.date)) exclude('line', 'undated', own);
    else {
      const day = dayNumber(l.date);
      const actuals = own.map((a) => ({ day: a.date && isIsoDate(a.date) ? dayNumber(a.date) : day, amount: a.amount }));
      lines.push({ planned, actuals, plannedDay: l.plannedDate && isIsoDate(l.plannedDate) ? dayNumber(l.plannedDate) : day, done: l.done });
    }
  }

  /* Chiffres à la date d'état (montants bruts, arrondis ensuite). */
  let pv = 0;
  let ev = 0;
  let ac = 0;
  let bac = 0;
  let latePaid = 0;
  for (const t of tasks) {
    bac += t.cost;
    ev += t.spans ? spanEarned(t.spans, t.progress, t.calendar) : t.progress * t.cost;
    if (t.spans && !t.moved) for (const s of t.spans) pv += s.cost * spanElapsed(s, asOf, t.calendar);
    else for (const s of t.shares) {
      if (dayNumber(s.period.end) < asOf) pv += s.amount;
      else if (dayNumber(s.period.start) <= asOf) pv += s.amount * elapsedShare(s.period, asOf, t.calendar, t.start, t.end);
    }
    for (const a of t.actuals) if (a.day <= asOf) ac += a.amount;
  }
  for (const l of lines) {
    bac += l.planned;
    if (l.done) ev += l.planned;
    if (l.plannedDay <= asOf) pv += l.planned;
    for (const a of l.actuals) if (a.day <= asOf) ac += a.amount;
      else latePaid += a.amount;
  }
  let excludedSpent = 0;
  for (const a of excludedActuals) excludedSpent += a.amount; // déjà bornés à la date d'état
  ac += excludedSpent;
  const plannedValue = roundAmount(pv);
  const earnedValue = roundAmount(ev);
  const actualCost = roundAmount(ac);
  const budgetAtCompletion = roundAmount(bac);
  const costVariance = roundAmount(earnedValue - actualCost);
  const scheduleVariance = roundAmount(earnedValue - plannedValue);
  const cpi = actualCost !== 0 ? roundAmount(earnedValue / actualCost) : null;
  const spi = plannedValue !== 0 ? roundAmount(earnedValue / plannedValue) : null;
  const estimateAtCompletion = actualCost !== 0 && earnedValue !== 0 ? roundAmount((budgetAtCompletion * actualCost) / earnedValue) : null;

  /* Séries par période. */
  const days: number[] = [];
  for (const t of tasks) {
    for (const s of t.shares) days.push(dayNumber(s.period.start), dayNumber(s.period.end));
    for (const a of t.actuals) if (a.day <= asOf) days.push(a.day);
  }
  for (const l of lines) {
    days.push(l.plannedDay);
    for (const a of l.actuals) if (a.day <= asOf) days.push(a.day);
  }
  for (const a of excludedActuals) days.push(a.day);
  let periods: WorkloadPeriod[] = [];
  if (days.length > 0) {
    // Boucle et non `Math.min(...days)` : l'étalement des arguments lève une RangeError au-delà d'environ 100 000 dates
    // (relecture indépendante, D-262).
    let lo = days[0]!;
    let hi = days[0]!;
    for (const d of days) {
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    const withAsOf = periodsBetween(kind, fromDayNumber(Math.min(lo, asOf)), fromDayNumber(Math.max(hi, asOf)));
    periods = withAsOf.length <= MAX_PERIODS ? withAsOf : periodsBetween(kind, fromDayNumber(lo), fromDayNumber(hi));
  }
  let plannedRun = 0;
  let actualRun = 0;
  const series: EarnedValuePeriod[] = periods.map((p) => {
    const ps = dayNumber(p.start);
    const pe = dayNumber(p.end);
    const status: EarnedValuePeriod['status'] = pe < asOf ? 'past' : ps > asOf ? 'future' : 'current';
    let planned = 0;
    let actual = 0;
    for (const t of tasks) {
      for (const s of t.shares) if (s.period.key === p.key) planned += s.amount;
      for (const a of t.actuals) if (a.day >= ps && a.day <= pe && a.day <= asOf) actual += a.amount;
    }
    for (const l of lines) {
      if (l.plannedDay >= ps && l.plannedDay <= pe) planned += l.planned;
      for (const a of l.actuals) if (a.day >= ps && a.day <= pe && a.day <= asOf) actual += a.amount;
    }
    for (const a of excludedActuals) if (a.day >= ps && a.day <= pe) actual += a.amount;
    plannedRun += planned;
    if (status !== 'future') actualRun += actual;
    return {
      ...p,
      status,
      planned: roundAmount(planned),
      plannedCumulative: roundAmount(plannedRun),
      actual: status === 'future' ? null : roundAmount(actual),
      actualCumulative: status === 'future' ? null : roundAmount(actualRun),
      earnedCumulative: status === 'current' ? earnedValue : null,
    };
  });

  /* Éléments écartés : ordre stable (tâches, lignes, réalisés ; raisons dans l'ordre de contrôle). */
  const order: EarnedValueExclusion['kind'][] = ['task', 'line', 'actual'];
  const reasons: EarnedValueExclusionReason[] = ['cancelled', 'noCost', 'undated', 'noProgress'];
  const date = formatDateFr(input.asOf);
  const excluded: EarnedValueExclusion[] = [...exclusions.values()]
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || reasons.indexOf(a.reason) - reasons.indexOf(b.reason))
    .map((e) => {
      const [one, many] = REASON_TEXT[e.reason][e.kind];
      const counted = roundAmount(e.counted);
      const undated = roundAmount(e.undated);
      const late = roundAmount(e.late);
      const spent = e.kind === 'line' ? 'payé' : 'réalisé valorisé';
      const parts = [
        counted !== 0 ? `${spent} compté au coût réel : ${formatMoney(counted)}` : null,
        undated !== 0 ? (e.kind === 'actual' ? `${formatMoney(undated)}, non compté` : `${spent} sans date, non compté : ${formatMoney(undated)}`) : null,
        late !== 0 ? `${spent} daté après le ${date}, non compté : ${formatMoney(late)}` : null,
      ].filter((x): x is string => x !== null);
      return {
        kind: e.kind,
        reason: e.reason,
        count: e.count,
        countedActual: counted,
        uncountedActual: roundAmount(e.undated + e.late),
        text: `${e.count} ${e.count > 1 ? many : one} : ${
          e.kind === 'actual' ? (parts.length > 0 ? parts.join(' ; ') : 'montant net nul, non compté') : `hors de la valeur acquise${parts.map((x) => ` ; ${x}`).join('')}`
        }.`,
      };
    });

  /* Explications écrites. */
  const excludedSpentRounded = roundAmount(excludedSpent);
  const calendarDays = input.calendar === null;
  const dayWord = calendarDays ? 'jours du calendrier (jours de travail non lus)' : 'jours de travail';
  const notComputable = (what: string, zero = 'nul') => `non calculable : ${what} est ${zero}`;
  const explanations: EarnedValueResult['explanations'] = [
    {
      key: 'plannedValue',
      text: `Valeur planifiée : ${formatMoney(plannedValue)} — coût budgété du travail prévu jusqu’au ${date} inclus : périodes finies, plus la période en cours au prorata de ses ${dayWord} jusqu’à cette date, plus le prévu des lignes budgétaires datées jusqu’à cette date.`,
    },
    {
      key: 'earnedValue',
      text: `Valeur acquise : ${formatMoney(earnedValue)} — coût budgété du travail fait : avancement de chaque tâche × son coût budgété (terminée : 100 % ; sinon temps passé ÷ (temps passé + reste à faire) quand le reste est saisi — tant que la tâche n’est pas terminée et que personne n’a réestimé son reste à faire, au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé ; un reste réestimé à la main, même à 0, est respecté (100 % à 0) ; sinon 0 %), plus le prévu des lignes budgétaires terminées.`,
    },
    {
      key: 'actualCost',
      text: `Coût réel : ${formatMoney(actualCost)} — réalisé valorisé daté jusqu’au ${date} inclus, plus le payé des lignes budgétaires jusqu’à cette date (une facture liée compte le jour de son paiement, un payé saisi sur la ligne à la date de la ligne)${
        excludedSpentRounded !== 0
          ? `, dont ${formatMoney(excludedSpentRounded)} de réalisé valorisé ou de payé d’éléments écartés de la valeur acquise (annulés, sans coût, sans date, sans avancement)`
          : ''
      } ; un réalisé valorisé ou un payé sans date n’est pas compté${roundAmount(latePaid) !== 0 ? `, ni ${formatMoney(roundAmount(latePaid))} de payé daté après cette date` : ''}.`,
    },
    { key: 'costVariance', text: `Écart de coût : ${formatMoney(costVariance)} — valeur acquise − coût réel (négatif : plus cher que prévu).` },
    { key: 'scheduleVariance', text: `Écart de délai : ${formatMoney(scheduleVariance)} — valeur acquise − valeur planifiée (négatif : en retard sur le prévu).` },
    {
      key: 'cpi',
      text:
        cpi === null
          ? `Indice de coût (CPI) ${notComputable('le coût réel')}.`
          : `Indice de coût (CPI) : ${formatIndex(cpi)} — valeur acquise ÷ coût réel ; moins de 1 : plus cher que prévu.${
              excludedSpentRounded !== 0 ? ' Le coût réel compte aussi l’argent dépensé sur des éléments écartés de la valeur acquise.' : ''
            }`,
    },
    {
      key: 'spi',
      text:
        spi === null
          ? `Indice de délai (SPI) ${notComputable('la valeur planifiée', 'nulle')}.`
          : `Indice de délai (SPI) : ${formatIndex(spi)} — valeur acquise ÷ valeur planifiée ; moins de 1 : en retard sur le prévu.`,
    },
    {
      key: 'budgetAtCompletion',
      text: `Budget à l’achèvement : ${formatMoney(budgetAtCompletion)} — coûts budgétés des tâches comptées, plus le prévu des lignes budgétaires comptées.`,
    },
    {
      key: 'estimateAtCompletion',
      text:
        estimateAtCompletion === null
          ? `Projection par la valeur acquise ${cpi === null ? notComputable('le coût réel') : notComputable('la valeur acquise', 'nulle')} (le CPI ne permet pas de la calculer).`
          : `Projection par la valeur acquise : ${formatMoney(estimateAtCompletion)} — budget à l’achèvement ÷ CPI (CPI non arrondi) ; un constat, pas une décision.`,
    },
  ];

  return {
    asOf: input.asOf,
    periodKind: kind,
    calendarDays,
    plannedValue,
    earnedValue,
    actualCost,
    costVariance,
    scheduleVariance,
    cpi,
    spi,
    budgetAtCompletion,
    estimateAtCompletion,
    periods: series,
    excluded,
    explanations,
  };
}

/* ------------------------------------------------------------------------------------ Vers le contrat (étape 2a, D-274) */

/** Phrases fixes de `finance.earnedValue` : aucune ne dépend d'une donnée lue (ni nom, ni montant, ni texte d'erreur). */
export const EARNED_VALUE_TEXT = {
  notConfigured: 'Valeur acquise non calculée : la méthode de ce projet ne configure pas à la fois le budget et la charge.',
  unavailable: 'Valeur acquise non calculée : une lecture a échoué (ce n’est pas un montant nul).',
  restricted: 'Valeur acquise non montrée : elle se calcule avec les taux de ce projet, que seuls ses responsables voient.',
  noRate: 'Coût des personnes non compté : aucun taux appliqué. Seules les lignes du budget entrent dans ces chiffres.',
  noLoad: 'Coût des personnes non compté : aucune charge ni aucun temps passé. Seules les lignes du budget entrent dans ces chiffres.',
} as const;

/** États sans aucun chiffre. */
export type EarnedValueHiddenState = 'not_configured' | 'unavailable' | 'restricted';

/** Réponse sans chiffre : montants et indices à `null`, listes vides, et une phrase fixe. Seule la date d’état demandée y figure. */
export function earnedValueHidden(state: EarnedValueHiddenState, asOf: string): EarnedValueSummary {
  return {
    status: state,
    peopleReason: null,
    linesCounted: false,
    currency: '',
    asOf,
    periodKind: 'month',
    calendarDays: false,
    plannedValue: null,
    earnedValue: null,
    actualCost: null,
    costVariance: null,
    scheduleVariance: null,
    cpi: null,
    spi: null,
    budgetAtCompletion: null,
    estimateAtCompletion: null,
    periods: [],
    excluded: [],
    explanations: [],
    message: { not_configured: EARNED_VALUE_TEXT.notConfigured, unavailable: EARNED_VALUE_TEXT.unavailable, restricted: EARNED_VALUE_TEXT.restricted }[state],
    reference: null,
    references: [],
  };
}

/**
 * Réponse montrée : les chiffres du calcul pur, tels quels. `notes` : limites et précisions écrites, ajoutées après les explications
 * des chiffres (clés `note.…`). `no_rate` et `no_load` gardent les chiffres (les lignes du budget seules) avec leur phrase.
 */
export function earnedValueShown(
  result: EarnedValueResult,
  options: { peopleReason: 'counted' | 'no_rate' | 'no_load'; linesCounted: boolean; currency: string; notes: readonly { key: string; text: string }[]; reference?: EarnedValueReference | null; references?: readonly EarnedValueReference[] },
): EarnedValueSummary {
  return {
    status: 'shown',
    peopleReason: options.peopleReason,
    linesCounted: options.linesCounted,
    currency: options.currency,
    asOf: result.asOf,
    periodKind: result.periodKind,
    calendarDays: result.calendarDays,
    plannedValue: result.plannedValue,
    earnedValue: result.earnedValue,
    actualCost: result.actualCost,
    costVariance: result.costVariance,
    scheduleVariance: result.scheduleVariance,
    cpi: result.cpi,
    spi: result.spi,
    budgetAtCompletion: result.budgetAtCompletion,
    estimateAtCompletion: result.estimateAtCompletion,
    periods: result.periods.map((p) => ({ ...p })),
    excluded: result.excluded.map((e) => ({ ...e })),
    explanations: [...result.explanations.map((e) => ({ key: e.key as string, text: e.text })), ...options.notes.map((n) => ({ ...n }))],
    message: options.peopleReason === 'no_rate' ? EARNED_VALUE_TEXT.noRate : options.peopleReason === 'no_load' ? EARNED_VALUE_TEXT.noLoad : null,
    reference: options.reference ?? null,
    references: [...(options.references ?? [])],
  };
}

/**
 * Ce qui n'a pas de taux appliqué, dit en quantités et **jamais en montant** (décision de la coordination, D-274 : `no_rate`
 * partiel) : temps passés sans taux, temps saisis dans une autre unité, charge sans taux. `null` : rien à dire.
 */
export function earnedValueUnratedText(o: { unit: string; unratedQuantity: number; otherUnitEntries: number; unratedLoad: number }): string | null {
  const parts = [
    o.unratedQuantity > 0 ? `Temps passés sans taux appliqué : ${formatAmount(roundAmount(o.unratedQuantity))} ${o.unit}, comptés dans aucun coût.` : null,
    o.otherUnitEntries > 0 ? `${o.otherUnitEntries} temps ${o.otherUnitEntries > 1 ? 'saisis' : 'saisi'} dans une autre unité : ni ${o.otherUnitEntries > 1 ? 'comptés' : 'compté'} ni ${o.otherUnitEntries > 1 ? 'convertis' : 'converti'}.` : null,
    o.unratedLoad > 0 ? `Charge sans taux appliqué : ${formatAmount(roundAmount(o.unratedLoad))} ${o.unit}, hors du coût budgété.` : null,
  ].filter((x): x is string => x !== null);
  return parts.length > 0 ? parts.join(' ') : null;
}

/**
 * D'où vient le prévu (D-865, constat MA-01) : dates d'une référence du planning, ou dates actuelles. Avec les dates actuelles, une tâche repoussée
 * n'a plus de retard : c'est dit. `apart` : tâches et lignes comptées à leurs dates actuelles faute de dates dans la référence.
 */
export function earnedValueReferenceText(o: { reference: EarnedValueReference | null; hasReferences: boolean; apart: number; removed: number }): string {
  if (!o.reference) {
    return o.hasReferences
      ? 'Le prévu suit les dates actuelles, à votre choix : une tâche repoussée n’y montre plus son retard.'
      : 'Aucune référence du planning n’est enregistrée : le prévu suit les dates actuelles, et une tâche repoussée n’y montre plus son retard. Enregistrez une référence dans la rubrique « Références du planning ».';
  }
  const parts = [
    `Le prévu suit les dates de la référence n° ${o.reference.number} « ${o.reference.label} » : une tâche ou une ligne du budget repoussée depuis garde son retard. Les montants prévus restent ceux d’aujourd’hui.`,
    o.apart > 0
      ? o.apart > 1
        ? `${o.apart} éléments ajoutés depuis, ou sans date dans cette référence, comptent à leurs dates actuelles.`
        : '1 élément ajouté depuis, ou sans date dans cette référence, compte à ses dates actuelles.'
      : null,
    o.removed > 0 ? (o.removed > 1 ? `${o.removed} éléments supprimés depuis ne sont plus comptés.` : '1 élément supprimé depuis n’est plus compté.') : null,
  ];
  return parts.filter((x): x is string => x !== null).join(' ');
}
