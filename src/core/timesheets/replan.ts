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
 * - **P2 « selon la capacité »** : rythme = capacité saisie (unité et période de la méthode) ÷ jours de travail de la période (semaine ou
 *   mois) qui contient le jour du serveur ; même calcul. La capacité ne tient pas compte des autres charges de la personne ;
 * - jours de travail : ceux de la personne en charge, sinon de l'équipe (`workloadDaysResolver`, appelant) ; jours non lus : chaque jour du
 *   calendrier compte. Une demi-journée compte 0,5 (`workWeight`, même poids que la charge) ;
 * - aucune proposition calculable : la phrase dit pourquoi ; **jamais de date inventée**.
 * La date retenue s'écrit par la modification ordinaire de l'élément (`items.update`), par une personne qui en a le droit.
 */
import type { WorkloadConfig } from '../contracts/api/finance';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, formatDateFr, fromDayNumber, isIsoDate } from '../domain/dates';
import { MAX_DATE, MIN_DATE, workWeight, workWeightBetween, type WorkCalendar } from '../domain/workdays';
import { formatAmount, roundAmount } from '../finance/format';
import { periodOf, workloadDateKeys } from '../finance/workload';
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

/** Dates de la charge d'un élément (champs du bloc `workload`, sinon rôles du type : `workloadDateKeys`) ; une valeur qui n'est pas une date : `null`. */
export function itemDates(def: MethodDefinition, workload: Pick<WorkloadConfig, 'types'>, item: Pick<Item, 'typeKey' | 'fields'>): { start: string | null; end: string | null } {
  const keys = workloadDateKeys(def, workload).get(item.typeKey);
  const read = (key: string | undefined): string | null => {
    const v = key ? item.fields[key] : null;
    return isIsoDate(v) && (v as string) >= MIN_DATE && (v as string) <= MAX_DATE ? (v as string) : null;
  };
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
  /** Capacité saisie de la personne en charge, dans l'unité et la période de la méthode ; `null` : aucune. */
  capacity: { value: number; period: 'week' | 'month' } | null;
}

/** Une proposition : une date et le rythme employé, ou aucune date et la raison. La phrase dit toujours les nombres employés. */
export type DateProposal = { date: string; rhythm: number; text: string } | { date: null; text: string };

const weightOf = (cal: WorkCalendar | null, iso: string): number => (cal ? workWeight(cal, iso) : 1);
const weightBetween = (cal: WorkCalendar | null, from: string, to: string): number => (cal ? workWeightBetween(cal, from, to) : to < from ? 0 : dayNumber(to) - dayNumber(from) + 1);
const days = (n: number): string => `${formatAmount(n)} ${n >= 2 ? 'jours' : 'jour'} de travail`;
const restText = (n: number, unit: string): string => (n >= 2 ? `les ${formatAmount(n)} ${unit} restants` : `le ${formatAmount(n)} ${unit} restant`);

/** Le jour de travail où `remaining` est épuisé au rythme `rhythm` (par jour de travail), à partir de `asOf` inclus ; `null` : jamais avant 2999. */
function exhaust(cal: WorkCalendar | null, asOf: string, remaining: number, rhythm: number): string | null {
  const needed = remaining / rhythm;
  const last = dayNumber(MAX_DATE);
  let acc = 0;
  for (let d = dayNumber(asOf); d <= last; d += 1) {
    const iso = fromDayNumber(d);
    acc += weightOf(cal, iso);
    if (acc > 0 && acc >= needed - 1e-9) return iso;
  }
  return null;
}

function proposal(label: string, rule: string, input: ProposeInput, rhythm: number, tail = ''): DateProposal {
  const date = exhaust(input.calendar, input.asOf, input.remaining, rhythm);
  if (date === null) return { date: null, text: `${label} : pas de proposition, aucun jour de travail à venir (${input.daysLabel}).` };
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
  return proposal(label, `${formatAmount(input.planned)} ${input.unit} sur ${days(worked)} ${span} (${input.daysLabel})`, input, input.planned / worked);
}

function byCapacity(input: ProposeInput): DateProposal {
  const label = 'Selon la capacité';
  if (input.owner === null) return { date: null, text: `${label} : pas de proposition, l’élément n’a pas de personne en charge.` };
  if (input.capacity === null || !(input.capacity.value > 0)) {
    return { date: null, text: `${label} : pas de proposition, aucune capacité saisie pour ${input.owner} dans l’unité et la période de la méthode (onglet « Charge »).` };
  }
  const p = periodOf(input.capacity.period, input.asOf);
  const worked = weightBetween(input.calendar, p.start, p.end);
  const what = input.capacity.period === 'week' ? `de la semaine du ${formatDateFr(p.start)}` : `du mois de ${p.label}`;
  if (!(worked > 0)) return { date: null, text: `${label} : pas de proposition, aucun jour de travail ${what} (${input.daysLabel}).` };
  return proposal(
    label,
    `${formatAmount(input.capacity.value)} ${input.unit} par ${input.capacity.period === 'week' ? 'semaine' : 'mois'} pour ${input.owner}, sur ${days(worked)} ${what} (${input.daysLabel})`,
    input,
    input.capacity.value / worked,
    ` Cette capacité ne tient pas compte des autres charges de ${input.owner}.`,
  );
}
