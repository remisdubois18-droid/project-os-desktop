/**
 * Temps passés (chantier BAO-4, relance D-264, étape R-d, UC-18) — **éléments à replanifier** et **propositions de date de fin**,
 * calculées par le produit, **sans IA**. Noyau pur : ni base, ni horloge, ni droit.
 *
 * Réponse du propriétaire (D-264, question 4, mot pour mot dans `docs/DECISIONS.md`) : le reste d'une tâche dont la fin est passée reste
 * « non planifié », « par contre il faudrai avoir une alerte […] qui nous dit qu'il faut le planifier et le mettre a jour pour avoir le
 * moins d'écart possible et pourquoi pas avoir des prosition par toi qu'on valide ou non ». Lecture de la coordination (D-265) : les
 * propositions sont calculées par le produit ; aucune ne vient de l'assistant.
 *
 * - **à replanifier** : élément **ouvert**, dont la fin (ou la seule date) est **avant** le jour du serveur, et qui garde un **reste à faire
 *   positif**. L'alerte porte sur un élément, jamais sur une personne ;
 * - **P1 « au rythme prévu »** : rythme = prévu ÷ jours de travail de la période prévue (début → fin) ; nouvelle fin = le jour de travail où
 *   le reste est épuisé à ce rythme, à partir du jour du serveur **inclus** (règle de R-a) ;
 * - **P2 « selon la capacité »** : rythme = capacité saisie (unité et période de la méthode) ÷ jours de travail d'une **période normale** :
 *   la première période entière (semaine ou mois) qui commence le jour du serveur ou après, comptée sur le rythme de travail seul, sans
 *   fermeture ni jour férié (relecture m3, relance 6 r1 : une période entamée, fermée ou réduite fausserait le rythme) ; même calcul, et les
 *   jours fermés ne comptent pas à l'épuisement. La capacité ne tient pas compte des autres charges de la personne ;
 * - jours de travail : ceux de la personne en charge, sinon de l'équipe (`workloadDaysResolver`, appelant) ; jours non lus : chaque jour du
 *   calendrier compte. Une demi-journée compte 0,5 (`workWeight`, même poids que la charge). Hors des années 2000 à 2999, un jour compte en
 *   jour du calendrier, comme dans la charge (`capacityOf`) ;
 * - bornes (relecture m4) : le reste s'épuise dans les **10 ans** à partir du jour du serveur, sinon aucune proposition, avec une phrase ;
 * - aucune proposition calculable : la phrase dit pourquoi ; **jamais de date inventée**.
 * La date retenue s'écrit par la modification ordinaire de l'élément (`items.update`), par une personne qui en a le droit.
 */
import type { WorkloadConfig } from '../contracts/api/finance';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, formatDateFr, fromDayNumber, isIsoDate } from '../domain/dates';
import { createWorkCalendar, MAX_DATE, MIN_DATE, workWeight, workWeightBetween, type WorkCalendar } from '../domain/workdays';
import { formatAmount, roundAmount } from '../finance/format';
import { periodOf, usableDate, workloadDateKeys } from '../finance/workload';
import type { SummaryStatus } from './summary';

/** Ce que l'alerte lit d'un élément : son état, son reste (tableau « prévu, réalisé, reste à faire ») et ses dates de charge. */
export interface ReplanCandidate {
  itemId: string;
  ref: string;
  title: string;
  status: SummaryStatus;
  remaining: number | null;
  start: string | null;
  end: string | null;
}

/**
 * Dates de la charge d'un élément (champs du bloc `workload`, sinon rôles du type : `workloadDateKeys`) ; une valeur qui n'est pas une date
 * utilisable par la charge (`usableDate`, la même borne que l'onglet « Charge », CH-12) : `null`.
 */
export function itemDates(def: MethodDefinition, workload: Pick<WorkloadConfig, 'types'>, item: Pick<Item, 'typeKey' | 'fields'>): { start: string | null; end: string | null } {
  const keys = workloadDateKeys(def, workload).get(item.typeKey);
  const read = (key: string | undefined): string | null => (key ? usableDate(item.fields[key]) : null);
  return { start: read(keys?.start), end: read(keys?.end) };
}

/** Éléments à replanifier, dans l'ordre reçu : ouverts, fin (ou seule date) avant `asOf`, reste à faire positif. */
export function lateItems<T extends ReplanCandidate>(rows: readonly T[], asOf: string): T[] {
  return rows.filter((r) => {
    if (r.status !== 'open' || r.remaining === null || !(r.remaining > 0)) return false;
    const last = r.end ?? r.start;
    return last !== null && last < asOf;
  });
}

/** Phrase de l'alerte, en tête de l'onglet « Temps » ; `null` s'il n'y a rien à replanifier. */
export function lateItemsText(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? '1 élément à replanifier : sa fin est passée et il lui reste du travail ; mettez sa date à jour pour réduire l’écart.'
    : `${count} éléments à replanifier : leur fin est passée et il leur reste du travail ; mettez leur date à jour pour réduire l’écart.`;
}

export interface ProposeInput {
  remaining: number;
  planned: number | null;
  start: string | null;
  end: string | null;
  /** Jour du serveur (AAAA-MM-JJ), jamais l'horloge de l'écran. */
  asOf: string;
  unit: string;
  /** Jours de travail de la personne en charge (sinon de l'équipe) ; `null` : jours non lus, chaque jour du calendrier compte. */
  calendar: WorkCalendar | null;
  /** D'où viennent les jours, dit tel quel : « jours de Claire », « jours de l’équipe »… (`workloadDaysLabel`). */
  daysLabel: string;
  /** Nom de la personne en charge ; `null` : aucune. */
  owner: string | null;
  /** Élément affecté à plusieurs personnes (BAO-5) : le calcul emploie la personne en charge, et c'est dit. */
  shared: boolean;
  /**
   * Capacité saisie de la personne en charge, dans l'unité et la période de la méthode ; `null` : aucune ; `'unread'` : la charge du
   * projet n'a pas été lue (droit, erreur) — on ne sait pas s'il y en a une, et la phrase le dit.
   */
  capacity: { value: number; period: 'week' | 'month' } | null | 'unread';
}

/** Une proposition : une date et le rythme employé, ou aucune date et la raison. La phrase dit toujours les nombres employés. */
export type DateProposal = { date: string; rhythm: number; text: string } | { date: null; text: string };

/** Horizon des propositions (relecture m4) : 10 ans de jours à partir du jour du serveur. */
export const REPLAN_HORIZON_DAYS = 3653;
/** Un calendrier ne se lit que de 2000 à 2999 (`workdays.ts`) : hors de ces années, un jour compte en jour du calendrier (règle de la charge). */
const inCalendar = (iso: string): boolean => iso >= MIN_DATE && iso <= MAX_DATE;
const weightOf = (cal: WorkCalendar | null, iso: string): number => (cal && inCalendar(iso) ? workWeight(cal, iso) : 1);
function weightBetween(cal: WorkCalendar | null, from: string, to: string): number {
  if (to < from) return 0;
  const span = dayNumber(to) - dayNumber(from) + 1;
  if (!cal) return span;
  const a = from < MIN_DATE ? MIN_DATE : from;
  const b = to > MAX_DATE ? MAX_DATE : to;
  if (a > b) return span;
  return workWeightBetween(cal, a, b) + span - (dayNumber(b) - dayNumber(a) + 1);
}
const outsideText = (from: string, to: string): string => (from < MIN_DATE || to > MAX_DATE ? ' ; hors des années 2000 à 2999, chaque jour du calendrier compte' : '');
const days = (n: number): string => `${formatAmount(n)} ${n >= 2 ? 'jours' : 'jour'} de travail`;
const restText = (n: number, unit: string): string => (n >= 2 ? `les ${formatAmount(n)} ${unit} restants` : `le ${formatAmount(n)} ${unit} restant`);

/**
 * Le jour de travail où `remaining` est épuisé au rythme `rhythm` (par jour de travail), à partir de `asOf` inclus ; `null` : pas dans
 * l'horizon (`REPLAN_HORIZON_DAYS`, borné aussi à 2999). Au plus 3 653 pas, quels que soient le reste et le rythme.
 */
function exhaust(cal: WorkCalendar | null, asOf: string, remaining: number, rhythm: number): string | null {
  const needed = remaining / rhythm;
  if (!Number.isFinite(needed)) return null;
  const first = dayNumber(asOf);
  const last = Math.min(first + REPLAN_HORIZON_DAYS - 1, dayNumber(MAX_DATE));
  let acc = 0;
  for (let d = first; d <= last; d += 1) {
    const iso = fromDayNumber(d);
    acc += weightOf(cal, iso);
    if (acc > 0 && acc >= needed - 1e-9) return iso;
  }
  return null;
}

function proposal(label: string, rule: string, input: ProposeInput, rhythm: number, tail = ''): DateProposal {
  const date = exhaust(input.calendar, input.asOf, input.remaining, rhythm);
  if (date === null) {
    return {
      date: null,
      text: `${label} : pas de proposition, ${restText(input.remaining, input.unit)} ne finissent pas dans les 10 ans à partir du ${formatDateFr(input.asOf)} à ${formatAmount(rhythm)} ${input.unit} par jour de travail (${input.daysLabel}).`,
    };
  }
  return {
    date,
    rhythm: roundAmount(rhythm),
    text: `${label} : ${rule}, soit ${formatAmount(rhythm)} ${input.unit} par jour de travail ; ${restText(input.remaining, input.unit)}, comptés à partir du ${formatDateFr(input.asOf)} inclus, finissent le ${formatDateFr(date)}.${tail}`,
  };
}

/** P1 « au rythme prévu », P2 « selon la capacité », et la note d'un élément à plusieurs affectés. */
export function proposeEnd(input: ProposeInput): { pace: DateProposal; capacity: DateProposal; note: string | null } {
  const note = input.shared && input.owner !== null ? `L’élément est affecté à plusieurs personnes : les propositions emploient les jours et la capacité de la personne en charge (${input.owner}).` : null;
  if (!isIsoDate(input.asOf) || !(input.remaining > 0)) {
    const none = (label: string): DateProposal => ({ date: null, text: `${label} : pas de proposition, aucun reste à faire.` });
    return { pace: none('Au rythme prévu'), capacity: none('Selon la capacité'), note };
  }
  return { pace: pace(input), capacity: byCapacity(input), note };
}

function pace(input: ProposeInput): DateProposal {
  const label = 'Au rythme prévu';
  if (input.planned === null || !(input.planned > 0)) return { date: null, text: `${label} : pas de proposition, l’élément n’a pas de charge prévue.` };
  if (input.start === null) return { date: null, text: `${label} : pas de proposition, l’élément n’a pas de date de début (le rythme prévu ne se calcule pas).` };
  const end = input.end ?? input.start;
  const worked = weightBetween(input.calendar, input.start, end);
  const span = `du ${formatDateFr(input.start)} au ${formatDateFr(end)}`;
  if (!(worked > 0)) return { date: null, text: `${label} : pas de proposition, aucun jour de travail ${span} (${input.daysLabel}).` };
  return proposal(label, `${formatAmount(input.planned)} ${input.unit} sur ${days(worked)} ${span} (${input.daysLabel}${outsideText(input.start, end)})`, input, input.planned / worked);
}

function byCapacity(input: ProposeInput): DateProposal {
  const label = 'Selon la capacité';
  if (input.owner === null) return { date: null, text: `${label} : pas de proposition, l’élément n’a pas de personne en charge.` };
  if (input.capacity === 'unread') {
    return { date: null, text: `${label} : pas de proposition, capacité non lue (la charge du projet, onglet « Charge », n’est pas lisible par ce compte).` };
  }
  if (input.capacity === null || !(input.capacity.value > 0)) {
    return { date: null, text: `${label} : pas de proposition, aucune capacité saisie pour ${input.owner} dans l’unité et la période de la méthode (onglet « Charge »).` };
  }
  const kind = input.capacity.period;
  const window = rhythmWindow(input.calendar, kind, input.asOf);
  const none = kind === 'week' ? 'aucune semaine' : 'aucun mois';
  if (window === null) return { date: null, text: `${label} : pas de proposition, ${none} du rythme de travail n’a de jour travaillé (${input.daysLabel}).` };
  const { p, worked } = window;
  const what =
    kind === 'week' ? `d’une semaine normale (rythme de la semaine du ${formatDateFr(p.start)}, sans fermeture ni jour férié)` : `du mois de ${p.label} selon le rythme (sans fermeture ni jour férié)`;
  return proposal(
    label,
    `${formatAmount(input.capacity.value)} ${input.unit} par ${input.capacity.period === 'week' ? 'semaine' : 'mois'} pour ${input.owner}, sur ${days(worked)} ${what} (${input.daysLabel})`,
    input,
    input.capacity.value / worked,
    ` Cette capacité ne tient pas compte des autres charges de ${input.owner}.`,
  );
}

/**
 * Fenêtre du rythme de P2 (relecture m3, puis relance 6, r1) : la première période entière (semaine ou mois) qui commence le jour du serveur
 * ou après — jamais la période entamée (un jour de la fin de semaine dirait « toute la capacité en un jour ») —, comptée sur le **rythme de
 * travail seul** (`normalCalendar` : ni fermeture, ni jour férié, ni jour travaillé noté), comme la capacité réduite de la charge compare une
 * période à son rythme (`capacityOf`, `averageWeekWeight` de `finance/workload.ts`) : une semaine elle-même réduite ne fausse plus le rythme.
 * Semaine : **moyenne** des semaines du rythme en vigueur ce lundi-là (un rythme de deux semaines : leur moyenne). Mois : le mois selon le
 * rythme. Jours non lus : chaque jour du calendrier compte. `null` : aucun jour travaillé dans le rythme (sans objet pour un rythme valide).
 */
function rhythmWindow(cal: WorkCalendar | null, kind: 'week' | 'month', asOf: string): { p: ReturnType<typeof periodOf>; worked: number } | null {
  let p = periodOf(kind, asOf);
  if (p.start < asOf) p = periodOf(kind, fromDayNumber(dayNumber(p.end) + 1));
  const normal = cal === null ? null : normalCalendar(cal);
  let worked: number;
  if (kind === 'week' && cal !== null) {
    const weeks = rhythmWeeksAt(cal, p.start);
    worked = weightBetween(normal, p.start, fromDayNumber(dayNumber(p.start) + 7 * weeks - 1)) / weeks;
  } else {
    worked = weightBetween(normal, p.start, p.end);
  }
  return worked > 0 ? { p, worked: roundAmount(worked) } : null;
}

/** Nombre de semaines (1 ou 2) du rythme en vigueur le jour `iso` (périodes de rythme, CAL-r) — même lecture que `averageWeekWeight`. */
function rhythmWeeksAt(cal: WorkCalendar, iso: string): number {
  const day = dayNumber(iso);
  for (let i = cal.periods.length - 1; i >= 0; i -= 1) if (cal.periods[i]!.from <= day) return cal.periods[i]!.weeks.length;
  return cal.weeks.length;
}

/**
 * Le **rythme seul** d'un calendrier (sans fermetures, jours notés ni fériés), refait par `createWorkCalendar` à partir de ses semaines, de son
 * ancre et de ses périodes : même technique que `rhythmOnly` de `finance/workload.ts` (non exportée ; demande R6-D1 pour l'importer).
 */
const NORMAL = new WeakMap<WorkCalendar, WorkCalendar>();
function normalCalendar(cal: WorkCalendar): WorkCalendar {
  let r = NORMAL.get(cal);
  if (!r) {
    const part = (m: number): 'day' | 'am' | 'pm' | null => (m === 3 ? 'day' : m === 1 ? 'am' : m === 2 ? 'pm' : null);
    const rhythm = (weeks: readonly (readonly number[])[], anchor: number | null) => ({
      weeks: weeks.map((w) => w.flatMap((m, i) => (part(m) ? [{ day: i + 1, part: part(m)! }] : []))),
      ...(anchor !== null ? { anchor: fromDayNumber(anchor) } : {}),
    });
    r = createWorkCalendar({ ...rhythm(cal.weeks, cal.anchor), periods: cal.periods.map((x) => ({ from: fromDayNumber(x.from), ...rhythm(x.weeks, x.anchor) })) });
    NORMAL.set(cal, r);
  }
  return r;
}
