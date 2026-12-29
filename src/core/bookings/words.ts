/** Phrases des réservations, les mêmes au Journal et à l'écran. */
import type { Booking } from '../contracts/api/bookings';
import { formatDateFr } from '../domain/dates';
import { dayOf, isWholeDays, lastDayOf, timeOf, type Span } from './index';

/** « 9 h », « 9 h 30 ». */
export const hourText = (moment: string): string => {
  const [h, m] = timeOf(moment).split(':');
  return `${Number(h)} h${m === '00' ? '' : ` ${m}`}`;
};

/** « le 12/01/2027, de 9 h à 12 h », « du 12/01/2027 au 14/01/2027 », « du 12/01/2027 à 9 h au 13/01/2027 à 18 h ». */
export function spanText(s: Span): string {
  const from = formatDateFr(dayOf(s.startAt));
  const to = formatDateFr(lastDayOf(s));
  if (isWholeDays(s)) return from === to ? `le ${from}, toute la journée` : `du ${from} au ${to}`;
  if (from === to) return `le ${from}, de ${hourText(s.startAt)} à ${timeOf(s.endAt) === '00:00' ? 'minuit' : hourText(s.endAt)}`;
  return `du ${from} à ${hourText(s.startAt)} au ${formatDateFr(dayOf(s.endAt))} à ${hourText(s.endAt)}`;
}

/** « 12 dates, du 05/01/2027 au 23/03/2027 » ; une seule : sa phrase entière. Dans l'ordre des dates. */
export function datesText(spans: readonly Span[]): string {
  if (spans.length < 2) return spans[0] ? spanText(spans[0]) : 'aucune date';
  return `${spans.length} dates, du ${formatDateFr(dayOf(spans[0]!.startAt))} au ${formatDateFr(dayOf(spans.at(-1)!.startAt))}`;
}

export const thingText = (name: string, quantity: number): string => (quantity > 1 ? `${name} (${quantity})` : name);

/** Ce qu'une réservation prend d'un jour donné, en très court : « 9 h à 12 h », « dès 14 h », « jusqu’à 10 h », « Journée ». */
export function dayPart(s: Span, day: string): string {
  const starts = dayOf(s.startAt) === day && timeOf(s.startAt) !== '00:00';
  const ends = dayOf(s.endAt) === day;
  if (starts && ends) return `${hourText(s.startAt)} à ${hourText(s.endAt)}`;
  if (starts) return `dès ${hourText(s.startAt)}`;
  return ends ? `jusqu’à ${hourText(s.endAt)}` : 'Journée';
}

/** Pour qui ou pour quoi : le motif, sinon l'élément, le projet ou la personne. */
export function bookingFor(b: Pick<Booking, 'label' | 'item' | 'project' | 'createdBy'>): string {
  if (b.label) return b.label;
  if (b.item) return b.item.title;
  return b.project !== null && b.project !== 'unknown' ? b.project.name : b.createdBy;
}
/** Une réservation en une ligne : « le 12/01/2027, de 9 h à 12 h, Atelier (Camille) ». */
export const bookingLine = (b: Booking): string => `${spanText(b)}, ${bookingFor(b)}${bookingFor(b) === b.createdBy ? '' : ` (${b.createdBy})`}`;
