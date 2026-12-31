/**
 * Demi-journées d'une tâche (D-1368 ; UC-16) : noyau pur. Une tâche garde ses dates en jours ; deux marques disent qu'elle commence l'après-midi de son
 * premier jour, ou qu'elle finit à midi de son dernier. Sans marque, rien ne change nulle part.
 *
 * - Un jour travaillé compte un jour, même si la personne ne le travaille qu'à moitié, comme partout au planning ; une marque y ôte une moitié. Elle ne
 *   compte pas là où la personne n'est pas : commencer l'après-midi d'un jour travaillé le matin seulement. Les deux marques sur un même jour ne
 *   laisseraient rien : elles ne comptent pas.
 * - Un jalon est au soir de sa date ; marqué « à midi », il est au milieu de sa journée, quels que soient les horaires de la personne : il ne dure rien.
 *
 * ## Calcul
 *
 * Le chemin critique, le recalcul et les suivantes repoussées gardent leurs règles, écrites en jours : dès qu'une tâche porte une marque, chaque jour y
 * devient deux places, matin puis après-midi (`halfCalendar`), les décalages de lien doublent, et le résultat revient en jours (`half-plan.ts`). Un jour
 * travaillé vaut toujours deux places, donc une tâche sans marque se place exactement comme avant.
 */
import { dayNumber, fromDayNumber, isIsoDate } from './dates';
import { countWorkdays, MAX_DATE, MIN_DATE, workParts, type WorkCalendar } from './workdays';

export interface DayHalves {
  /** Commence l'après-midi. */
  start: boolean;
  /** Finit à midi. */
  end: boolean;
}
export const WHOLE_DAYS: DayHalves = Object.freeze({ start: false, end: false });

/** Marques d'un élément ; `undefined` : aucune. */
export const halvesOf = (item: { startHalf?: true | undefined; endHalf?: true | undefined }): DayHalves | undefined =>
  item.startHalf || item.endHalf ? { start: !!item.startHalf, end: !!item.endHalf } : undefined;
/** L'élément avec ces demi-journées ; `undefined` : les siennes. */
export function withHalves<T extends { startHalf?: true | undefined; endHalf?: true | undefined }>(item: T, halves: DayHalves | undefined): T {
  if (halves === undefined) return item;
  const { startHalf: _start, endHalf: _end, ...rest } = item;
  return { ...rest, ...(halves.start ? { startHalf: true } : {}), ...(halves.end ? { endHalf: true } : {}) } as T;
}
export const sameHalves = (a: DayHalves | undefined, b: DayHalves | undefined): boolean => !!a?.start === !!b?.start && !!a?.end === !!b?.end;

/** Changement de demi-journées à écrire avec des dates ; rien si l'élément les a déjà, ou si `after` manque (calcul en jours entiers). */
export interface HalvesChange {
  before: DayHalves;
  after: DayHalves;
}
export function halvesChange(item: Parameters<typeof halvesOf>[0], after: DayHalves | undefined): { halves?: HalvesChange } {
  const before = halvesOf(item);
  return after === undefined || sameHalves(before, after) ? {} : { halves: { before: before ?? WHOLE_DAYS, after } };
}
/** Demi-journées à montrer sur ces dates : l'après-midi et midi d'un même jour ne laisseraient rien, elles ne comptent pas. */
export const shownOn = (span: { start: string; end: string }, h: DayHalves | undefined): DayHalves | undefined => (h?.start && h.end && span.start === span.end ? undefined : h);
/** « commence l'après-midi, finit à midi ». */
export const halvesText = (h: DayHalves): string => [h.start ? 'commence l’après-midi' : null, h.end ? 'finit à midi' : null].filter(Boolean).join(', ');

/** Ce qui suit la date de début, puis celle de fin : « (après-midi) », « (midi) » ; sur un seul jour, « (après-midi) » ou « (matin) » après sa date. */
export function halvesAfterDates(s: { start: string; end: string }, h: DayHalves | undefined): [string, string] {
  if (!h || (s.start === s.end && h.start === h.end)) return ['', ''];
  if (s.start === s.end) return [h.start ? ' (après-midi)' : ' (matin)', ''];
  return [h.start ? ' (après-midi)' : '', h.end ? ' (midi)' : ''];
}

/** Période d'une tâche, fin comprise. */
export interface HalvedSpan {
  start: string;
  end: string;
  milestone?: boolean;
  halves?: DayHalves | undefined;
}

/** Demi-journées d'une barre qui couvre ces tâches (un parent) : il ne commence l'après-midi que si rien n'y commence le matin ; de même à midi. */
export function halvesOver(spans: readonly HalvedSpan[], bar: { start: string; end: string }): DayHalves | undefined {
  if (!spans.some((s) => s.halves)) return undefined;
  // Un jalon n'a que sa date : au début du parent, sa journée compte dès le matin, comme en jours entiers.
  const first = spans.filter((s) => s.start === bar.start);
  const last = spans.filter((s) => s.end === bar.end);
  const h = { start: first.length > 0 && first.every((s) => !s.milestone && s.halves?.start), end: last.length > 0 && last.every((s) => s.halves?.end) };
  return h.start || h.end ? { start: !!h.start, end: !!h.end } : undefined;
}

const inBounds = (iso: string): boolean => isIsoDate(iso) && iso >= MIN_DATE && iso <= MAX_DATE;
/** Moitiés travaillées d'un jour. */
const partsOf = (cal: WorkCalendar, iso: string): { am: boolean; pm: boolean } => (inBounds(iso) ? workParts(cal, iso) : { am: false, pm: false });

/** Marques qui comptent vraiment, sur les jours de travail de la tâche. */
export function countedHalves(cal: WorkCalendar, t: HalvedSpan): DayHalves {
  if (!t.halves) return WHOLE_DAYS;
  const start = t.halves.start && !t.milestone && partsOf(cal, t.start).pm;
  const end = t.halves.end && (t.milestone === true || partsOf(cal, t.end).am);
  return start && end && t.start === t.end ? WHOLE_DAYS : { start, end };
}
/** Celles qui laissent du temps libre à la personne : un jour qu'elle ne travaille qu'à moitié est pris en entier (charge). */
export function freeHalves(cal: WorkCalendar, t: HalvedSpan): DayHalves {
  const h = countedHalves(cal, t);
  return { start: h.start && partsOf(cal, t.start).am, end: h.end && partsOf(cal, t.end).pm };
}

/** Durée en jours de travail : 0,5 pour une demi-journée. */
export function workDuration(cal: WorkCalendar, t: HalvedSpan): number {
  const h = countedHalves(cal, t);
  return countWorkdays(cal, t.start, t.end) - (h.start ? 0.5 : 0) - (h.end ? 0.5 : 0);
}

/* ------------------------------------------------------------------------------------------------------------ Durée tapée */

/** Heures d'une demi-journée, comme l'échange avec Microsoft Project (journée de 8 h). */
export const HALF_DAY_HOURS = 4;

/**
 * Durée tapée, en demi-journées : « 3 », « 1,5 j », « une demi-journée », « 4 h », « 1 h 30 ». Le planning se compte en demi-journées : le reste
 * s'arrondit à la demi-journée supérieure. `null` : pas une durée.
 */
export function parseDuration(text: string): number | null {
  const t = text.trim().toLowerCase().replace(',', '.');
  if (/^(une |1 )?(demi-journ[ée]e|½|1\/2)( ?j(our)?)?$/.test(t)) return 1;
  const hours = /^(\d{1,5}(?:\.\d{1,2})?) ?h(?:eures?)?(?: ?([0-5]\d)(?: ?min(?:utes?)?)?)?$/.exec(t);
  if (hours) return Math.ceil((Number(hours[1]) + Number(hours[2] ?? 0) / 60) / HALF_DAY_HOURS);
  const count = /^(\d{1,4}(?:\.\d{1,2})?) ?(j|jours?|demi-journ[ée]es)?$/.exec(t);
  return count ? Math.ceil(Number(count[1]) * (count[2]?.startsWith('demi') ? 1 : 2)) : null;
}

/* ----------------------------------------------------------------------------------------------------- Deux places par jour */

const FIRST = dayNumber(MIN_DATE);
/** Dernier jour dont les deux places tiennent avant 2999. */
const LAST = fromDayNumber(FIRST + Math.floor((dayNumber(MAX_DATE) - FIRST - 1) / 2));

/** Ces dates se comptent-elles en demi-journées ? Au-delà de 2499, non : les marques ne comptent plus. */
export const halvesFit = (dates: readonly (string | null | undefined)[]): boolean => dates.every((d) => !d || !inBounds(d) || d <= LAST);

/** Place d'une moitié de jour ; une date absente ou hors de 2000 à 2999 est rendue telle quelle. */
export const halfAt = <T extends string | null | undefined>(iso: T, half: 0 | 1): T => (iso && inBounds(iso) ? (fromDayNumber(FIRST + 2 * (dayNumber(iso) - FIRST) + half) as T) : iso);
function placeOf(at: string): { iso: string; half: 0 | 1 } {
  const n = dayNumber(at) - FIRST;
  return { iso: fromDayNumber(FIRST + Math.floor(n / 2)), half: (n % 2) as 0 | 1 };
}
/** Matin (0) ou après-midi (1) d'une place. */
export const halfOfPlace = (at: string): 0 | 1 => placeOf(at).half;
/** Le jour d'une place. */
export const dayOfHalf = <T extends string | null>(at: T): T => (at === null ? at : (placeOf(at).iso as T));

const HALVED = new WeakMap<WorkCalendar, WorkCalendar>();
/** Le même calendrier, deux places par jour. */
export function halfCalendar(cal: WorkCalendar): WorkCalendar {
  let h = HALVED.get(cal);
  if (!h) HALVED.set(cal, (h = Object.freeze({ ...cal, halfOf: cal })));
  return h;
}

/** Période d'une tâche en places : du matin (ou de l'après-midi) de son premier jour au soir (ou à midi) du dernier. */
export function toHalves(cal: WorkCalendar, t: HalvedSpan): { start: string; end: string; milestone: boolean } {
  const h = countedHalves(cal, t);
  const end = halfAt(t.end, h.end ? 0 : 1);
  return { start: t.milestone ? end : halfAt(t.start, h.start ? 1 : 0), end, milestone: t.milestone === true };
}

/** La personne travaille ce jour-là, mais pas cette moitié. Toujours faux en jours entiers. */
function awayAt(cal: WorkCalendar, at: string, half: 0 | 1): boolean {
  if (!cal.halfOf) return false;
  const place = placeOf(at);
  if (place.half !== half) return false;
  const parts = partsOf(cal.halfOf, place.iso);
  return half === 1 ? parts.am && !parts.pm : parts.pm && !parts.am;
}
/** Une tâche ne commence pas l'après-midi d'un jour travaillé le matin seulement, et ne finit pas à midi d'un jour travaillé l'après-midi seulement. */
export const fitsHours = (cal: WorkCalendar, t: { start: string; end: string }): boolean => !awayAt(cal, t.start, 1) && !awayAt(cal, t.end, 0);
/** Fin d'une tâche dont le début ne bouge pas : le soir d'un jour travaillé l'après-midi seulement. */
export const closedPlace = (cal: WorkCalendar, end: string): string => (awayAt(cal, end, 0) ? halfAt(placeOf(end).iso, 1) : end);

/** Période lue par la barre d'un parent : la journée d'un jalon y compte dès le matin. */
export const barPart = <T extends { start: string; milestone: boolean }>(cal: WorkCalendar, t: T): T => (cal.halfOf && t.milestone ? { ...t, start: halfAt(placeOf(t.start).iso, 0) } : t);

/** Retour en jours, sur les jours de travail de la tâche. */
export function fromHalves(cal: WorkCalendar, t: { start: string; end: string; milestone: boolean }): { start: string; end: string; milestone: boolean; halves: DayHalves } {
  const [first, last] = [placeOf(t.start), placeOf(t.end)];
  const span = { start: t.milestone ? last.iso : first.iso, end: last.iso, milestone: t.milestone };
  return { ...span, halves: { ...countedHalves(cal, { ...span, halves: { start: first.half === 1, end: last.half === 0 } }) } };
}
