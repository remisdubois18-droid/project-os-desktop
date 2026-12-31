/**
 * Ressources et charge (UC-18). Hypothèse réversible (faute de comptes, UC-36 / arbitrage A5) : une ressource
 * est la valeur d'un champ `person` (nom d'une fiche de la liste des personnes, D-319) ; la capacité par période est celle
 * de la fiche de la personne (D-328 : une seule par personne, commune aux projets et au portefeuille).
 *
 * Jours de travail (CAL-g, D-132 (2), D-136 Q1, Q3 (1), Q6 (a), D-170) : la charge d'un élément est répartie entre ses dates de début et de fin au prorata du
 * **poids de travail** de chaque période pour sa ressource (journée 1, demi-journée 0,5, jour non travaillé 0), avec le calendrier de la ressource
 * (`calendarFor` : la personne, sinon l'équipe, sinon lundi à vendredi). Avec une seule date, la charge tombe entière dans la période de cette date ; sans
 * date, elle est « non planifiée ». Un élément sans aucun jour de travail entre début et fin, ou aux dates hors 2000–2999, est réparti en jours du calendrier
 * (une phrase le dit) : la charge n'est jamais perdue et rien ne lève d'erreur. Une date hors 1001–9998 ne sert pas à placer la charge (D-174, phrase). Les périodes (semaine du lundi au dimanche, mois civil) restent en jours du
 * calendrier (Q3).
 *
 * Capacité d'une période (Q6 (a)) : la capacité saisie vaut pour une période pleine ; elle est réduite des jours non travaillés, selon trois règles
 * ordonnées — (1) aucun jour de travail dans la période : 0 ; (2) sinon, si le rythme seul compte des jours dans la période : capacité × jours de travail ÷
 * jours du seul rythme, arrondie au centième et plafonnée à la capacité saisie ; (3) sinon : capacité × jours de travail ÷ jours d'une semaine moyenne du
 * rythme, plafonnée. Le rythme lui-même (temps partiel, après-midi habituel) définit la période pleine et ne la réduit pas.
 *
 * Paramètre facultatif de calendriers, comme dans CAL-e : absent = jours de départ (lundi à vendredi, fériés de métropole) ; `null` = jours du calendrier.
 * Fonctions pures : aucune date courante (`asOf` est fourni, et sans effet depuis CAL-r : chaque jour prend son rythme).
 */
import type { Item } from '../contracts/entities';
import type {
  FinanceConfigState,
  IgnoredCapacity,
  WorkloadCell,
  WorkloadContribution,
  WorkloadPeriod,
  WorkloadPeriodKind,
  WorkloadResource,
  WorkloadConfig,
  WorkloadDays,
  WorkloadSummary,
  WorkloadTypeConfig,
} from '../contracts/api/finance';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { dayNumber, formatDateFr, fromDayNumber, isIsoDate } from '../domain/dates';
import { freeHalves, halvesOf, type DayHalves } from '../domain/day-halves';
import { findType, stateCategory } from '../domain/method-model';
import { leafPauses, withPauses } from '../domain/task-pauses';
import { plural } from '../domain/text';
import { DEPARTURE_DAYS } from '../domain/workday-words';
import { calendarFor, sameName, type WorkcalCalendars } from '../domain/workcal-resolve';
import { createWorkCalendar, MAX_DATE, MIN_DATE, workWeightBetween, type WorkCalendar } from '../domain/workdays';
import { groupedText, personResolver, type PeopleDirectory, type PersonResolver } from '../people';
import { formatAmount, roundAmount } from './format';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Période contenant une date : semaine (lundi → dimanche) ou mois civil. */
export function periodOf(kind: WorkloadPeriodKind, iso: string): WorkloadPeriod {
  // PERF-N03 : période déjà calculée pour ce jour rendue en copie (l'appelant peut la modifier sans toucher la mémoire).
  const key = `${kind}|${iso}`;
  const known = KNOWN_PERIODS.get(key);
  if (known) return { ...known };
  const p = computePeriodOf(kind, iso);
  if (KNOWN_PERIODS.size >= 20_000) KNOWN_PERIODS.clear();
  KNOWN_PERIODS.set(key, p);
  return { ...p };
}

const KNOWN_PERIODS = new Map<string, WorkloadPeriod>();

function computePeriodOf(kind: WorkloadPeriodKind, iso: string): WorkloadPeriod {
  if (kind === 'week') {
    const n = dayNumber(iso);
    const monday = n - (((n + 3) % 7) + 7) % 7; // 1970-01-05 (jour 4) est un lundi.
    const start = fromDayNumber(monday);
    return { key: start, label: `Semaine du ${formatDateFr(start)}`, start, end: fromDayNumber(monday + 6) };
  }
  const [y, m] = iso.split('-').map(Number) as [number, number];
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return { key: start.slice(0, 7), label: `${MONTHS[m - 1]} ${y}`, start, end: fromDayNumber(dayNumber(next) - 1) };
}

/** Périodes successives couvrant [from, to]. */
export function periodsBetween(kind: WorkloadPeriodKind, from: string, to: string): WorkloadPeriod[] {
  const out: WorkloadPeriod[] = [];
  let p = periodOf(kind, from);
  const last = dayNumber(to);
  while (dayNumber(p.start) <= last) {
    out.push(p);
    p = periodOf(kind, fromDayNumber(dayNumber(p.end) + 1));
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------------ Jours de travail */

/** Calendriers lus et jour du compte (`asOf`, sans effet depuis CAL-r) transmis au calcul de la charge. */
export interface WorkloadDaysInput {
  calendars: WorkcalCalendars;
  asOf?: string | undefined;
}
/** Paramètre facultatif : absent = jours de départ ; `null` = jours du calendrier ; sinon les calendriers lus par le serveur. */
export type WorkloadDaysParam = WorkloadDaysInput | null | undefined;

const MIN_DAY = dayNumber(MIN_DATE);
const MAX_DAY = dayNumber(MAX_DATE);
const NO_CALENDARS: WorkcalCalendars = { team: null, people: [], project: null };

/** Poids d'un masque de demi-journées : journée 1, demi-journée 0,5. */
const weightOf = (mask: number): number => (mask === 3 ? 1 : mask === 0 ? 0 : 0.5);
const partOf = (mask: number): 'day' | 'am' | 'pm' | null => (mask === 3 ? 'day' : mask === 1 ? 'am' : mask === 2 ? 'pm' : null);

/** Poids de travail de [from, to] (numéros de jour) : la partie dans 2000–2999 se compte avec le calendrier, le reste en jours du calendrier (poids 1 par jour). */
function weightBetween(cal: WorkCalendar, from: number, to: number): { inside: number; outside: number } {
  if (to < from) return { inside: 0, outside: 0 };
  const lo = Math.max(from, MIN_DAY);
  const hi = Math.min(to, MAX_DAY);
  const insideDays = hi >= lo ? hi - lo + 1 : 0;
  return { inside: insideDays > 0 ? workWeightBetween(cal, fromDayNumber(lo), fromDayNumber(hi)) : 0, outside: to - from + 1 - insideDays };
}

/** Poids d'une période pleine, gardé en mémoire par calendrier et par période : seules les périodes de bord se comptent jour par jour. */
const FULL_WEIGHTS = new WeakMap<WorkCalendar, Map<string, { inside: number; outside: number }>>();
function periodWeight(cal: WorkCalendar, kind: WorkloadPeriodKind, p: WorkloadPeriod): { inside: number; outside: number } {
  let memo = FULL_WEIGHTS.get(cal);
  if (!memo) FULL_WEIGHTS.set(cal, (memo = new Map()));
  const key = `${kind}:${p.key}`;
  let w = memo.get(key);
  if (!w) memo.set(key, (w = weightBetween(cal, dayNumber(p.start), dayNumber(p.end))));
  return w;
}

/** Répartition au calendrier (jours du calendrier, week-end compté) : l'ancienne règle, gardée en repli et pour `null`. */
function distributeByCalendarDays(kind: WorkloadPeriodKind, load: number, s: number, e: number): Map<string, number> {
  const out = new Map<string, number>();
  const perDay = load / (e - s + 1);
  for (const p of periodsBetween(kind, fromDayNumber(s), fromDayNumber(e))) {
    const days = Math.min(e, dayNumber(p.end)) - Math.max(s, dayNumber(p.start)) + 1;
    if (days > 0) out.set(p.key, (out.get(p.key) ?? 0) + perDay * days);
  }
  return out;
}

/** Calendrier de départ : lundi à vendredi, fériés de métropole (rien de réglé). */
const DEPARTURE = calendarFor(null, NO_CALENDARS).calendar;

/**
 * Répartition d'une charge : période → part de charge, et `fallback` quand l'élément a été réparti en jours du calendrier faute de jour de travail entre début
 * et fin (ou aux dates hors 2000–2999). `days` : calendrier de la ressource ; absent = jours de départ ; `null` = jours du calendrier. `halves` (D-1368) :
 * le premier ou le dernier jour n'est pris qu'à moitié.
 */
export function distributeLoadDetailed(
  kind: WorkloadPeriodKind,
  load: number,
  start: string | null,
  end: string | null,
  days?: WorkCalendar | null,
  halves?: DayHalves,
): { shares: Map<string, number>; fallback: boolean } {
  if (start && end && dayNumber(end) >= dayNumber(start)) {
    const s = dayNumber(start);
    const e = dayNumber(end);
    const cal = days === undefined ? DEPARTURE : days;
    if (cal === null) return { shares: distributeByCalendarDays(kind, load, s, e), fallback: false };
    if (s < MIN_DAY || e > MAX_DAY) return { shares: distributeByCalendarDays(kind, load, s, e), fallback: true };
    const weights = periodsBetween(kind, start, end).map((p) => {
      const ps = dayNumber(p.start);
      const pe = dayNumber(p.end);
      const w = s <= ps && e >= pe ? periodWeight(cal, kind, p) : weightBetween(cal, Math.max(s, ps), Math.min(e, pe));
      return { key: p.key, weight: w.inside };
    });
    const half = freeHalves(cal, { start, end, halves });
    if (half.start) weights[0]!.weight -= 0.5;
    if (half.end) weights.at(-1)!.weight -= 0.5;
    const total = weights.reduce((acc, x) => acc + x.weight, 0);
    if (total <= 0) return { shares: distributeByCalendarDays(kind, load, s, e), fallback: true };
    const out = new Map<string, number>();
    for (const x of weights) out.set(x.key, (out.get(x.key) ?? 0) + (load * x.weight) / total);
    return { shares: out, fallback: false };
  }
  const out = new Map<string, number>();
  const single = end ?? start;
  if (single) out.set(periodOf(kind, single).key, load);
  return { shares: out, fallback: false };
}

/**
 * D-1335 — parts du travail d'un élément de part et d'autre de jours donnés (`cuts`, croissants, chacun ouvrant un tronçon, compris entre le début exclu et
 * la fin) : une part par tronçon, de somme 1, au prorata des jours de travail de la ressource ; mêmes règles et même repli que `distributeLoadDetailed`.
 */
export function workShares(start: string, end: string, cuts: readonly string[], days?: WorkCalendar | null): number[] {
  const bounds = [dayNumber(start), ...cuts.map(dayNumber), dayNumber(end) + 1];
  const spans = bounds.slice(1).map((to, i) => [bounds[i]!, to - 1] as const);
  const cal = days === undefined ? DEPARTURE : days;
  const weights = cal !== null && bounds[0]! >= MIN_DAY && bounds.at(-1)! - 1 <= MAX_DAY ? spans.map(([from, to]) => weightBetween(cal, from, to).inside) : [];
  const total = weights.reduce((a, b) => a + b, 0);
  return total > 0 ? weights.map((w) => w / total) : spans.map(([from, to]) => (to - from + 1) / (bounds.at(-1)! - bounds[0]!));
}

/** Répartition d'une charge : période → part de charge. */
export function distributeLoad(kind: WorkloadPeriodKind, load: number, start: string | null, end: string | null, days?: WorkCalendar | null): Map<string, number> {
  return distributeLoadDetailed(kind, load, start, end, days).shares;
}

/**
 * Le seul rythme d'un calendrier (sans fermetures, jours notés ni fériés) : technique de la fiche, par `createWorkCalendar`, aucune primitive neuve.
 * Exportée pour « À replanifier » (`core/timesheets/replan.ts`, BAO-4 R6-D1) : même semaine normale que la capacité réduite.
 */
const RHYTHMS = new WeakMap<WorkCalendar, WorkCalendar>();
export function rhythmOnly(cal: WorkCalendar): WorkCalendar {
  let r = RHYTHMS.get(cal);
  if (!r) {
    const rhythm = (weeks: readonly (readonly number[])[], anchor: number | null) => ({
      weeks: weeks.map((w) => w.flatMap((m, i) => (partOf(m) ? [{ day: i + 1, part: partOf(m)! }] : []))),
      ...(anchor !== null ? { anchor: fromDayNumber(anchor) } : {}),
    });
    r = createWorkCalendar({ ...rhythm(cal.weeks, cal.anchor), periods: cal.periods.map((p) => ({ from: fromDayNumber(p.from), ...rhythm(p.weeks, p.anchor) })) });
    RHYTHMS.set(cal, r);
  }
  return r;
}

/** Poids d'une semaine moyenne du rythme en vigueur le jour `day` (règle 3 de la capacité). */
function averageWeekWeight(cal: WorkCalendar, day: number): number {
  let weeks = cal.weeks;
  for (let i = cal.periods.length - 1; i >= 0; i -= 1) {
    if (cal.periods[i]!.from <= day) {
      weeks = cal.periods[i]!.weeks;
      break;
    }
  }
  return weeks.reduce((acc, w) => acc + w.reduce((a, m) => a + weightOf(m), 0), 0) / weeks.length;
}

/** Les jours d'une ressource : leur origine, et la capacité d'une période réduite de ses jours non travaillés. */
export interface ResourceDays {
  days: WorkloadDays;
  /** Calendrier de la ressource ; `null` : jours du calendrier. */
  calendar: WorkCalendar | null;
  /** Capacité de la période `p` pour une capacité saisie `entered` (une période pleine : `entered`). */
  capacity(entered: number, kind: WorkloadPeriodKind, p: WorkloadPeriod): number;
}

function capacityOf(cal: WorkCalendar | null, entered: number, kind: WorkloadPeriodKind, p: WorkloadPeriod): number {
  if (cal === null || !(entered > 0)) return entered;
  const full = periodWeight(cal, kind, p);
  const rhythm = periodWeight(rhythmOnly(cal), kind, p);
  // La partie hors 2000–2999 se compte en jours du calendrier, des deux côtés du rapport : elle ne réduit jamais à tort.
  const worked = full.inside + full.outside;
  const reference = rhythm.inside + rhythm.outside;
  if (worked <= 0) return 0; // règle 1
  if (reference > 0) return Math.min(entered, roundAmount((entered * worked) / reference)); // règle 2
  const average = averageWeekWeight(cal, dayNumber(p.start)); // règle 3
  return average > 0 ? Math.min(entered, roundAmount((entered * worked) / average)) : entered;
}

/** Résolveur des jours de travail par nom de ressource, mémorisé pour un calcul. Jamais d'erreur : des jours illisibles valent les jours du calendrier. */
/**
 * RES-PERS : `people` (résolution par la liste des personnes) fait suivre les jours de travail d'une fusion — les jours d'une personne sont ceux notés
 * sous son nom, sinon ceux notés sous un de ses alias (dans l'ordre de la liste) ; rien n'est réécrit dans les jours de travail.
 */
export function workloadDaysResolver(param: WorkloadDaysParam, people?: PersonResolver): (name: string | null) => ResourceDays {
  const memo = new Map<string, ResourceDays>();
  const calendarDays = (): ResourceDays => ({ days: { origin: 'calendar', person: null }, calendar: null, capacity: (entered) => entered });
  return (name) => {
    const key = name ?? '';
    let r = memo.get(key);
    if (!r) {
      if (param === null) r = calendarDays();
      else {
        try {
          const calendars = param?.calendars ?? NO_CALENDARS;
          const noted = (n: string) => calendars.people.some((p) => sameName(p.name, n)) || (calendars.project?.people.some((p) => sameName(p.name, n)) ?? false);
          const dayName = name !== null && people ? people.namesOf(name).find(noted) ?? name : name;
          const resolved = calendarFor(dayName, calendars, param?.asOf !== undefined ? { asOf: param.asOf } : {});
          r = {
            days: { origin: resolved.origin, person: resolved.person },
            calendar: resolved.calendar,
            capacity: (entered, kind, p) => capacityOf(resolved.calendar, entered, kind, p),
          };
        } catch {
          r = calendarDays();
        }
      }
      memo.set(key, r);
    }
    return r;
  };
}

/** « jours de Claire », « jours de l’équipe »… : d'où viennent les jours comptés pour une ressource (jamais une clé technique). */
export function workloadDaysLabel(days: WorkloadDays): string {
  switch (days.origin) {
    case 'person':
      return `jours de ${days.person ?? 'la personne'}`;
    case 'project':
      return 'jours du projet';
    case 'team':
      return 'jours de l’équipe';
    case 'default':
      return DEPARTURE_DAYS;
    default:
      return 'jours du calendrier (jours de travail non lus)';
  }
}

/** « capacité de la période : 3 j » : dite dans la cellule dont la capacité est réduite. */
export function workloadCapacityLabel(capacity: number, unit: string): string {
  return `capacité de la période : ${formatAmount(capacity)} ${unit}`;
}

/** Phrase des éléments répartis en jours du calendrier faute de jour de travail (jamais « (s) »). */
/**
 * Dates utilisables pour placer une charge (D-174) : du 1001-01-01 au 9998-12-31. Hors de cette plage, les périodes ne s'écrivent pas sur quatre
 * chiffres (`dates.ts`) : la date n'est pas utilisée (jamais déplacée), la charge reste « non planifiée » si aucune autre date ne la place, et une
 * phrase le dit. Aucune erreur n'arrête l'onglet ni la charge partagée.
 */
const USABLE_FROM = '1001-01-01';
const USABLE_TO = '9998-12-31';
export const usableDate = (v: unknown): string | null => (isIsoDate(v) && (v as string) >= USABLE_FROM && (v as string) <= USABLE_TO ? (v as string) : null);

/** Phrase des éléments dont une date n'est pas utilisée pour placer la charge (D-174) ; `null` si aucun. */
export function workloadUnusableDatesText(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? '1 élément a une date antérieure à l’an 1001 ou postérieure à 9998 : cette date ne sert pas à placer sa charge (à vérifier).'
    : `${count} éléments ont une date antérieure à l’an 1001 ou postérieure à 9998 : ces dates ne servent pas à placer leur charge (à vérifier).`;
}

export function workloadFallbackText(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? '1 élément n’a aucun jour de travail entre son début et sa fin, ou des dates hors des années 2000 à 2999 : sa charge est répartie en jours du calendrier.'
    : `${count} éléments n’ont aucun jour de travail entre leur début et leur fin, ou des dates hors des années 2000 à 2999 : leur charge est répartie en jours du calendrier.`;
}

/** Phrases communes aux deux onglets : les jours qui servent, et la capacité de la période. */
export const WORKLOAD_DAYS_TEXT =
  'Les jours de travail d’une ressource sont ceux de la personne de même nom, sinon ceux de l’équipe. Sans les uns ni les autres : ' +
  DEPARTURE_DAYS +
  '. Les jours fermés de l’équipe et les jours fériés valent pour tous, sauf jour noté travaillé.';
export const WORKLOAD_CAPACITY_TEXT =
  'La capacité saisie vaut pour une période pleine. Elle est réduite des jours non travaillés de la ressource : jours notés, fermetures de l’équipe, jours fériés. Elle vaut 0 pour une période sans aucun jour de travail, et ne dépasse jamais la capacité saisie. Le rythme habituel (temps partiel, après-midi) définit la période pleine et ne la réduit pas.';

interface Resolved {
  cfg: WorkloadTypeConfig;
  type: ObjectTypeDef;
  resourceKey: string | undefined;
  startKey: string | undefined;
  endKey: string | undefined;
}

const label = (type: ObjectTypeDef, key: string | undefined) => (key ? type.fields.find((f) => f.key === key)?.label ?? key : '—');

function emptySummary(state: FinanceConfigState): WorkloadSummary {
  return {
    configured: false,
    issues: state.issues,
    unit: '',
    period: null,
    periods: [],
    resources: [],
    unscheduled: [],
    alerts: [],
    ignoredCapacities: [],
    explanations: [
      state.issues.length
        ? 'Le suivi de la charge est mal réglé dans la méthode : corrigez « Budget et charge » dans Méthodes, onglet « Modules ».'
        : 'La méthode de ce projet ne suit pas la charge. Elle se règle dans Méthodes, onglet « Modules ».',
    ],
  };
}

/** Capacité mémorisée avec l'unité et la période de sa saisie (EC-26). */
export interface StoredCapacity {
  resource: string;
  capacity: number;
  unit: string | null;
  period: WorkloadPeriodKind | null;
}

/**
 * Écart EC-26 : une capacité ne s'applique que dans l'unité et pour la période où elle a été saisie ; elle n'est jamais
 * convertie. Une capacité sans unité ni période mémorisées (méthode sans configuration de la charge lors de la saisie)
 * s'applique telle quelle.
 */
export function splitCapacities(config: WorkloadConfig | undefined, stored: StoredCapacity[]): { applied: Record<string, number>; ignored: IgnoredCapacity[] } {
  const applied: Record<string, number> = {};
  const ignored: IgnoredCapacity[] = [];
  for (const c of stored) {
    if (config && c.unit !== null && c.period !== null && (c.unit !== config.unit || c.period !== config.period)) {
      ignored.push({ resource: c.resource, capacity: c.capacity, unit: c.unit, period: c.period });
    } else {
      applied[c.resource] = c.capacity;
    }
  }
  return { applied, ignored };
}

export function computeWorkload(
  def: MethodDefinition,
  state: FinanceConfigState,
  items: Item[],
  capacities: Record<string, number> = {},
  days?: WorkloadDaysParam,
  people?: PeopleDirectory | null,
  assignments?: ReadonlyMap<string, readonly { resource: string; percent: number }[]> | null,
  remaining?: WorkloadRemainingParam,
): WorkloadSummary {
  return computeWorkloadDetailed(def, state, items, capacities, days, people, assignments, remaining).summary;
}

/**
 * BAO-4 (facultatif) : restes à faire connus des éléments (`core/timesheets`, identifiant d'élément → reste, dans l'unité de la méthode) et jour du
 * serveur (`asOf`). L'élément cité compte pour **son reste** au lieu de sa charge saisie, réparti **à partir de `asOf` inclus** jusqu'à sa fin (un
 * début à venir est gardé ; relance D-264, question 12 : « la charge du jour doit être comptée au jour J ») ; si sa fin (ou sa seule date) est
 * **avant** `asOf`, le reste est « non planifié » : il n'est reporté sur aucune date. Un reste nul ne compte plus. Les parts de BAO-5 répartissent le reste comme elles répartissaient la charge. Un élément ouvert **non cité** (sans aucun temps) dont la fin (ou la seule
 * date) est avant `asOf` suit la même règle : sa charge saisie, qui est son reste, est « non planifiée » (D-264 q. 4). Absent, `null`, ou `asOf` illisible : inchangé.
 */
/**
 * Règle unique « en retard » (mandat D-288, passage 3 de la tranche l4-2, posé par la coordination à l'intégration) : la fin, ou la
 * seule date, d'un élément est avant le jour `asOf` (ce jour-là n'est pas en retard). Employée par la charge (reste « non planifié »,
 * marque `late`) et par la section « À replanifier » (`lateItems`, src/core/timesheets/replan.ts), sans seconde écriture.
 */
export function endPassed(start: string | null, end: string | null, asOf: string): boolean {
  const last = end ?? start;
  return last !== null && last < asOf;
}

/** D-1365 : ce que l'avancement noté retire de la charge, dit par la charge du projet et par la charge partagée. */
export const WORKLOAD_PROGRESS_TEXT = 'Le « % achevé » retire la part déjà faite : 10 jours faits à 80 % comptent pour 2, sauf reste réestimé dans la rubrique « Temps ».';

export type WorkloadRemainingParam = { asOf: string; byItem: ReadonlyMap<string, number> } | null | undefined;

/** Phrase des éléments dont le reste à faire est « non planifié » parce que leur fin est passée (BAO-4) ; `null` si aucun. */
export function workloadLateRemainingText(count: number, asOf: string): string | null {
  if (count <= 0) return null;
  return count === 1
    ? `1 élément garde un reste à faire alors que sa fin (ou sa seule date) est avant le ${formatDateFr(asOf)} : ce reste est compté « non planifié », il n’est reporté sur aucune date. Voir la rubrique « Temps », section « À replanifier ».`
    : `${count} éléments gardent un reste à faire alors que leur fin (ou leur seule date) est avant le ${formatDateFr(asOf)} : ce reste est compté « non planifié », il n’est reporté sur aucune date. Voir la rubrique « Temps », section « À replanifier ».`;
}

/** La charge suit les dates du planning : ses demi-journées et ses interruptions y comptent alors aussi. */
export const followsPlan = (type: ObjectTypeDef | undefined, keys: { start: string | undefined; end: string | undefined } | undefined): boolean => keys?.start === type?.roles?.start && keys?.end === type?.roles?.due;

/**
 * Clés des champs de dates de la charge, par type du bloc `workload` (BAO-4, R-a) : le champ dit par le bloc, sinon le rôle du type (début,
 * échéance). Une seule règle pour la charge et pour les propositions de date de l'onglet « Temps » (R-d). Type absent de la méthode : écarté.
 */
export function workloadDateKeys(def: MethodDefinition, config: Pick<WorkloadConfig, 'types'>): Map<string, { start: string | undefined; end: string | undefined }> {
  const out = new Map<string, { start: string | undefined; end: string | undefined }>();
  for (const cfg of config.types) {
    const type = findType(def, cfg.typeKey);
    if (type) out.set(type.key, { start: cfg.startField ?? type.roles?.start, end: cfg.endField ?? type.roles?.due });
  }
  return out;
}

/** Surcharge d'une période (CH-261, une seule règle) : la charge dépasse la capacité ; une capacité absente n'est jamais dépassée. */
export function isOverload(load: number, capacity: number | null): boolean {
  return capacity !== null && load > capacity + 1e-9;
}

/**
 * Disponible d'une période (mandat D-288, tranche l4-1, L4.9-e ; une seule règle, onglet « Charge » et charge partagée) : la capacité jugée moins la
 * charge, au centième ; négatif = surcharge (même seuil que `isOverload` pour des charges et capacités au centième) ; `null` sans capacité (rien à dire).
 */
export function periodAvailable(load: number, capacity: number | null): number | null {
  if (capacity === null) return null;
  const available = roundAmount(capacity - load);
  // Jamais « -0 » (affiché « -0 ») : zéro disponible.
  return available === 0 ? 0 : available;
}

/**
 * Comme `computeWorkload`, avec le nombre d'éléments répartis en jours du calendrier (la charge partagée l'additionne pour sa phrase).
 *
 * RES-PERS (`people`, facultatif) : avec la liste des personnes, la ressource d'un élément est **la personne** dont le nom saisi est le nom ou un alias
 * (`personResolver`, écriture exacte) ; charge, capacité et jours de travail se regroupent sous son nom. `grouped` : alias réellement comptés avec leur personne.
 * Sans liste (absente, `null`, sans alias) : inchangé.
 */
export function computeWorkloadDetailed(
  def: MethodDefinition,
  state: FinanceConfigState,
  items: Item[],
  capacities: Record<string, number> = {},
  days?: WorkloadDaysParam,
  people?: PeopleDirectory | null,
  /**
   * BAO-5 (facultatif) : affectations des éléments à plusieurs personnes (`core/resources`, identifiant d'élément → parts en %). La charge d'un
   * élément affecté est comptée **par part**, chaque part sous sa personne et avec ses jours de travail ; le reste (100 % − total) reste sur la
   * ressource du champ ; une part sans nom (personne retirée de la liste) est comptée « sans ressource ». Absent, `null` ou élément sans part : inchangé.
   */
  assignments?: ReadonlyMap<string, readonly { resource: string; percent: number }[]> | null,
  /** BAO-4 (facultatif) : restes à faire connus, voir `WorkloadRemainingParam`. Absent ou `null` : inchangé. */
  remaining?: WorkloadRemainingParam,
): {
  summary: WorkloadSummary;
  calendarFallback: number;
  unusableDates: number;
  grouped: Map<string, string>;
  /** Mandat D-288, tranche l4-1 (EXT-C-a) : éléments dont le reste est en retard (fin passée au jour du serveur), comptés « non planifiés ». */
  lateItems: ReadonlySet<string>;
} {
  const config = state.config?.workload;
  if (!config) return { summary: emptySummary(state), calendarFallback: 0, unusableDates: 0, grouped: new Map(), lateItems: new Set() };
  const kind = config.period;
  const unit = config.unit;
  const resolver = personResolver(people);
  /** Alias rencontré → nom de sa personne (pour la phrase). */
  const grouped = new Map<string, string>();
  const personOf = (written: string): string => {
    const name = resolver.canonical(written);
    if (name !== written) grouped.set(written, name);
    return name;
  };
  // D-328 : les capacités arrivent déjà par fiche (sous le nom de la personne) : aucune écriture à ramener, aucun choix entre alias.
  const daysOf = workloadDaysResolver(days, resolver);
  // Clés des dates : la même aide que les propositions de date de l'onglet « Temps » (R-a, R-d).
  const dateKeys = workloadDateKeys(def, config);
  const resolved: Resolved[] = config.types
    .map((cfg) => ({ cfg, type: findType(def, cfg.typeKey) }))
    .filter((x): x is { cfg: WorkloadTypeConfig; type: ObjectTypeDef } => !!x.type)
    .map(({ cfg, type }) => ({
      cfg,
      type,
      resourceKey: cfg.resourceField ?? type.roles?.assignee,
      startKey: dateKeys.get(type.key)?.start,
      endKey: dateKeys.get(type.key)?.end,
    }));
  const byType = new Map(resolved.map((r) => [r.type.key, r]));

  // Mandat D-288, tranche l4-1 (EXT-C-a) : `late`, reste en retard (fin passée au jour du serveur), propagé à chaque part ; hors du contrat de la contribution.
  type Entry = { resource: string | null; contribution: WorkloadContribution; shares: Map<string, number>; late: boolean };
  const lateItems = new Set<string>();
  const entries: Entry[] = [];
  let skippedDone = 0;
  let calendarFallback = 0;
  let unusableDates = 0;
  // BAO-4 : jour du serveur, d'où part le reste à faire, ce jour compris (R-a) ; `null` : aucun reste appliqué (paramètre absent, jour illisible).
  const asOf = remaining ? usableDate(remaining.asOf) : null;
  let lateRemaining = 0;
  const pausesOf = leafPauses(items);
  for (const it of items) {
    const r = byType.get(it.typeKey);
    if (!r || it.deletedAt) continue;
    const cat = stateCategory(def, it.typeKey, it.state);
    if (cat === 'cancelled') continue;
    // R-a (D-265, question 14) : l'onglet montre le travail qui reste à faire ; un élément terminé n'y compte jamais (`includeDone` sans effet ici).
    if (cat === 'done') {
      skippedDone++;
      continue;
    }
    // BAO-4 : charge = reste à faire quand il est connu, sinon la charge saisie.
    const known = asOf !== null ? remaining!.byItem.get(it.id) : undefined;
    const load = known !== undefined ? known : it.fields[r.cfg.loadField];
    if (typeof load !== 'number' || !Number.isFinite(load) || load <= 0) continue;
    const res = r.resourceKey ? it.fields[r.resourceKey] : null;
    const resource = typeof res === 'string' && res.trim() ? personOf(res.trim()) : null;
    const rawStart = r.startKey && isIsoDate(it.fields[r.startKey]) ? (it.fields[r.startKey] as string) : null;
    const rawEnd = r.endKey && isIsoDate(it.fields[r.endKey]) ? (it.fields[r.endKey] as string) : null;
    let start = usableDate(rawStart);
    let end = usableDate(rawEnd);
    if ((rawStart !== null && start === null) || (rawEnd !== null && end === null)) unusableDates++;
    // Demi-journées du planning (D-1368) : seulement si la charge suit les dates du planning, et tant que le début n'est pas ramené à aujourd'hui.
    const follows = followsPlan(r.type, { start: r.startKey, end: r.endKey });
    let halves = follows ? halvesOf(it) : undefined;
    /** Jours de la personne sans ceux où la tâche est arrêtée (D-1555), sous la même condition. */
    const workedBy = (who: string | null): WorkCalendar | null => {
      const cal = days === null ? null : daysOf(who).calendar;
      return cal && follows ? withPauses(cal, pausesOf(it.id)) : cal;
    };
    let late = false;
    if (asOf !== null) {
      // Le reste part d'aujourd'hui, ce jour compris : une fin (ou une seule date) avant aujourd'hui ne le place nulle part ; un début passé est ramené à aujourd'hui.
      // D-264 q. 4 (relecture m1) : un élément ouvert **sans aucun temps** dont la fin est passée suit la même règle — son reste (sa charge saisie)
      // est « non planifié », comme dans la section « À replanifier » ; sa répartition n'est pas autrement changée (début gardé).
      if (endPassed(start, end, asOf)) {
        start = null;
        end = null;
        lateRemaining++;
        late = true;
        lateItems.add(it.id);
      } else if (known !== undefined && start !== null && end !== null && start < asOf) {
        start = asOf;
        if (halves) halves = { start: false, end: halves.end };
      }
    }
    // BAO-5 : élément affecté — une entrée par personne (parts d'une même personne réunies, reste compris), chacune avec ses jours de travail.
    const parts = assignments?.get(it.id);
    if (parts && parts.length > 0) {
      const byResource = new Map<string | null, number>();
      for (const part of parts) {
        const who = part.resource.trim() ? personOf(part.resource.trim()) : null;
        byResource.set(who, (byResource.get(who) ?? 0) + part.percent);
      }
      const rest = 100 - parts.reduce((acc, part) => acc + part.percent, 0);
      if (rest > 1e-9) byResource.set(resource, (byResource.get(resource) ?? 0) + rest);
      let fallback = false;
      for (const [who, percent] of byResource) {
        const partLoad = roundAmount((load * percent) / 100);
        const partSpread = distributeLoadDetailed(kind, partLoad, start, end, workedBy(who), halves);
        if (partSpread.fallback) fallback = true;
        entries.push({ resource: who, contribution: { itemId: it.id, ref: it.ref, title: it.title, load: partLoad }, shares: partSpread.shares, late });
      }
      if (fallback) calendarFallback++;
      continue;
    }
    const spread = distributeLoadDetailed(kind, load, start, end, workedBy(resource), halves);
    if (spread.fallback) calendarFallback++;
    entries.push({ resource, contribution: { itemId: it.id, ref: it.ref, title: it.title, load }, shares: spread.shares, late });
  }

  /* Périodes : de la première à la dernière période chargée, sans trou. */
  const keys = entries.flatMap((e) => [...e.shares.keys()]);
  let periods: WorkloadPeriod[] = [];
  if (keys.length) {
    const starts = keys.map((k) => (kind === 'week' ? k : `${k}-01`)).sort();
    periods = periodsBetween(kind, starts[0]!, starts[starts.length - 1]!);
  }

  /* Ressources : celles qui ont une charge dans ce projet (D-328 : la capacité est celle de la personne, commune à tous les projets ; une
     personne sans charge ici n'a pas de ligne). */
  const names = new Set<string | null>(entries.map((e) => e.resource));
  const alerts: WorkloadSummary['alerts'] = [];
  let reduced = false;
  const resources: WorkloadResource[] = [...names]
    .sort((a, b) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b, 'fr')))
    .map((name) => {
      const mine = entries.filter((e) => e.resource === name);
      const capacity = name !== null && Object.prototype.hasOwnProperty.call(capacities, name) ? capacities[name]! : null;
      const resourceDays = daysOf(name);
      const cells: WorkloadCell[] = periods.map((p) => {
        // Une part nulle (période sans jour de travail de l'élément) n'est pas une contribution.
        const contributions = mine
          .filter((e) => (e.shares.get(p.key) ?? 0) > 0)
          .map((e) => {
            const exact = e.shares.get(p.key)!;
            const load = roundAmount(exact);
            return { ...e.contribution, load, ...(Math.abs(exact - load) > 1e-9 ? { exact } : {}) };
          });
        const load = roundAmount(mine.reduce((acc, e) => acc + (e.shares.get(p.key) ?? 0), 0));
        // Capacité de la période : la capacité saisie réduite des jours non travaillés ; absente de la cellule tant que la période est pleine.
        // Une ressource sans aucun élément (capacité saisie seule) n'a que sa capacité saisie : ni capacité de période ni origine des jours (Q2 (1), D-60 (14), D-114).
        const periodCapacity = capacity === null || mine.length === 0 ? null : resourceDays.capacity(capacity, kind, p);
        const isReduced = capacity !== null && periodCapacity !== null && periodCapacity < capacity - 1e-9;
        if (isReduced) reduced = true;
        const judged = isReduced ? periodCapacity! : capacity;
        const overload = isOverload(load, judged);
        if (overload) {
          alerts.push({
            resource: name,
            period: p.key,
            message: isReduced
              ? `Surcharge : ${name} — ${p.label} : ${formatAmount(load)} ${unit} pour une capacité de la période de ${formatAmount(judged!)} ${unit} (${formatAmount(capacity!)} ${unit} saisis, réduits des jours non travaillés) (dépassement de ${formatAmount(load - judged!)} ${unit}).`
              : `Surcharge : ${name} — ${p.label} : ${formatAmount(load)} ${unit} pour une capacité de ${formatAmount(judged!)} ${unit} (dépassement de ${formatAmount(load - judged!)} ${unit}).`,
          });
        }
        const available = periodAvailable(load, judged);
        return { period: p.key, load, overload, contributions, ...(isReduced ? { capacity: periodCapacity! } : {}), ...(available !== null ? { available } : {}) };
      });
      const unscheduled = roundAmount(mine.filter((e) => e.shares.size === 0).reduce((acc, e) => acc + e.contribution.load, 0));
      const late = roundAmount(mine.filter((e) => e.shares.size === 0 && e.late).reduce((acc, e) => acc + e.contribution.load, 0));
      return {
        resource: name,
        label: name ?? 'Sans ressource',
        capacity,
        cells,
        total: roundAmount(mine.reduce((acc, e) => acc + e.contribution.load, 0)),
        unscheduled,
        ...(late > 0 ? { late } : {}),
        overloadedPeriods: cells.filter((c) => c.overload).length,
        ...(mine.length > 0 ? { days: resourceDays.days } : {}),
      };
    });

  const typeTexts = resolved.map(
    (r) =>
      `${r.type.pluralLabel} : charge = champ « ${label(r.type, r.cfg.loadField)} », ressource = champ « ${label(r.type, r.resourceKey)} », période du champ « ${label(r.type, r.startKey)} » au champ « ${label(r.type, r.endKey)} »`,
  );
  const periodWord = kind === 'week' ? 'semaine' : 'mois';
  const fallbackText = workloadFallbackText(calendarFallback);
  const unusableText = workloadUnusableDatesText(unusableDates);
  const lateText = asOf !== null ? workloadLateRemainingText(lateRemaining, asOf) : null;
  const capacityRule =
    'La capacité est celle de la fiche de la personne : une seule, la même dans tous les projets. La charge partagée du portefeuille l’utilise aussi, et additionne la charge de tous les projets.';
  const datesRule = 'Avec une seule date, la charge entière est dans sa période ; sans date, elle est « non planifiée ».';
  const doneText = `Éléments terminés et annulés exclus : la rubrique montre le travail qui reste à faire${skippedDone ? ` (${plural(skippedDone, 'élément terminé ignoré', 'éléments terminés ignorés')})` : ''}.`;
  const remainingRule = asOf !== null ? `Un élément non terminé qui a des temps passés, un reste à faire réestimé ou un « % achevé » compte pour son reste à faire. Ce reste (rubrique « Temps ») est réparti à partir du ${formatDateFr(asOf)} inclus jusqu’à la fin de l’élément. ${WORKLOAD_PROGRESS_TEXT}` : null;
  const summary: WorkloadSummary = {
    configured: true,
    issues: [],
    unit,
    period: kind,
    periods,
    resources,
    // Mandat D-288, tranche suites-v2 (EXT-C-a) : marque `late` par élément, dans la liste « non planifiée » seulement (contrat, ajout seul).
    unscheduled: entries.filter((e) => e.shares.size === 0).map((e) => (e.late ? { ...e.contribution, late: true as const } : e.contribution)),
    alerts,
    ignoredCapacities: [],
    explanations: [
      days === null
        ? `Charge d’une ressource sur une ${kind === 'week' ? 'semaine' : 'période mensuelle'} = somme des charges des éléments dont elle est la ressource. Chaque charge est répartie au prorata des jours du calendrier (jours de travail non lus), du début à la fin de l’élément. ${datesRule}`
        : `Charge d’une ressource sur une ${kind === 'week' ? 'semaine' : 'période mensuelle'} = somme des charges des éléments dont elle est la ressource. Chaque charge est répartie au prorata des jours de travail de la ressource, du début à la fin de l’élément. Une journée entière compte 1, une demi-journée 0,5, un jour non travaillé 0. ${datesRule}`,
      ...(days === null ? [] : [WORKLOAD_DAYS_TEXT, ...(reduced || Object.keys(capacities).length > 0 ? [WORKLOAD_CAPACITY_TEXT] : [])]),
      ...(fallbackText ? [fallbackText] : []),
      ...(unusableText ? [unusableText] : []),
      ...[...grouped.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([alias, name]) => groupedText(alias, name)),
      `${typeTexts.join(' ; ')}.`,
      // R-a (D-265) : une seule phrase, que la méthode coche ou non « compter les terminés » (`includeDone` sans effet sur cet onglet).
      remainingRule !== null
        ? `${remainingRule} Les autres éléments non terminés comptent pour leur charge saisie, en entier. ${doneText}`
        : `Seule la charge saisie des éléments non terminés compte, en entier (pas de « reste à faire » calculé). ${doneText}`,
      ...(lateText ? [lateText] : []),
      days === null
        ? `Surcharge = charge de ce projet sur la période supérieure à la capacité de la personne (en ${unit} par ${periodWord}). ${capacityRule}`
        : `Surcharge = charge de ce projet sur la période supérieure à la capacité de la personne (en ${unit} par ${periodWord}). Cette capacité est réduite de ses jours non travaillés. ${capacityRule}`,
    ],
  };
  return { summary, calendarFallback, unusableDates, grouped, lateItems };
}
