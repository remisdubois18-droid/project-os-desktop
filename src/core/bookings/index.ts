/**
 * Matériel et salles partagés (D-806 à D-808) : règles communes à la partie locale et aux écrans. Noyau pur.
 *
 * Un moment s'écrit `AAAA-MM-JJTHH:MM`, à l'heure du lieu, sans fuseau : une salle est réservée à 9 h là où elle se trouve. La fin n'est pas comprise :
 * une réservation de 9 h à 10 h laisse la place à une autre qui commence à 10 h. Une journée entière va de minuit à minuit le lendemain.
 */
import { addDays, isIsoDate } from '../domain/dates';

export const BOOKINGS_MODULE_ID = 'bookings';

export const THING_KINDS = ['room', 'equipment'] as const;
export type ThingKind = (typeof THING_KINDS)[number];
export const THING_KIND_LABELS: Readonly<Record<ThingKind, string>> = { room: 'Salle', equipment: 'Matériel' };

export const THING_NAME_MAX = 120;
export const THING_PLACE_MAX = 200;
export const THING_NOTES_MAX = 2000;
export const THING_COUNT_MAX = 10_000;
export const BOOKING_LABEL_MAX = 200;
/** Motif d'une réservation montrée à l'équipe sans dire pourquoi (D-1210). */
export const BUSY_LABEL = 'Occupé';
/** Une réservation plus longue est presque toujours une année mal saisie. */
export const BOOKING_DAYS_MAX = 366;

const MOMENT = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/;
export const isMoment = (value: unknown): value is string => typeof value === 'string' && isIsoDate(MOMENT.exec(value)?.[1]);

export const dayOf = (moment: string): string => moment.slice(0, 10);
export const timeOf = (moment: string): string => moment.slice(11);

export interface Span {
  startAt: string;
  endAt: string;
}

/** Des journées entières, dernier jour compris. */
export const wholeDays = (from: string, to: string): Span => ({ startAt: `${from}T00:00`, endAt: `${addDays(to, 1)}T00:00` });
export const isWholeDays = (s: Span): boolean => s.endAt > s.startAt && timeOf(s.startAt) === '00:00' && timeOf(s.endAt) === '00:00';
/** Dernier jour touché : une fin à minuit n'entame pas le jour suivant. */
export const lastDayOf = (s: Span): string => (timeOf(s.endAt) === '00:00' && s.endAt > s.startAt ? addDays(dayOf(s.endAt), -1) : dayOf(s.endAt));

/** Pourquoi ces moments ne font pas une réservation ; `null` : tout va bien. */
export function spanProblem(s: Span): string | null {
  if (!isMoment(s.startAt) || !isMoment(s.endAt)) return 'Indiquez un début et une fin.';
  if (s.endAt <= s.startAt) return 'La fin doit venir après le début.';
  if (dayOf(s.endAt) > addDays(dayOf(s.startAt), BOOKING_DAYS_MAX)) return `Une réservation dure ${BOOKING_DAYS_MAX} jours au plus.`;
  return null;
}

export const overlaps = (a: Span, b: Span): boolean => a.startAt < b.endAt && b.startAt < a.endAt;

export interface Taken extends Span {
  id: string;
  quantity: number;
}

/** Moments où le nombre d'exemplaires pris change dans une période, avec ce qui est pris à partir de là. */
function* levels(taken: readonly Taken[], span: Span): Generator<{ at: string; used: number }> {
  const changes = new Map<string, number>();
  for (const t of taken) {
    if (!overlaps(t, span)) continue;
    const from = t.startAt > span.startAt ? t.startAt : span.startAt;
    changes.set(from, (changes.get(from) ?? 0) + t.quantity);
    if (t.endAt < span.endAt) changes.set(t.endAt, (changes.get(t.endAt) ?? 0) - t.quantity);
  }
  let used = 0;
  for (const at of [...changes.keys()].sort()) {
    used += changes.get(at)!;
    yield { at, used };
  }
}

/** Exemplaires pris au même moment, au plus, pendant la période. */
export function mostTaken(taken: readonly Taken[], span: Span): number {
  let most = 0;
  for (const { used } of levels(taken, span)) if (used > most) most = used;
  return most;
}

/** Réservations d'une même chose présentes à un moment où il en faudrait plus que `count`. */
export function overbooked(taken: readonly Taken[], count: number): Set<string> {
  const out = new Set<string>();
  if (taken.length === 0) return out;
  const byStart = [...taken].sort((a, b) => (a.startAt < b.startAt ? -1 : a.startAt > b.startAt ? 1 : 0));
  // Le nombre pris n'augmente qu'à un début : c'est là qu'il se regarde.
  let running: Taken[] = [];
  for (let i = 0; i < byStart.length; ) {
    const at = byStart[i]!.startAt;
    running = running.filter((t) => t.endAt > at);
    while (i < byStart.length && byStart[i]!.startAt === at) running.push(byStart[i++]!);
    if (running.reduce((n, t) => n + t.quantity, 0) > count) for (const t of running) out.add(t.id);
  }
  return out;
}

/** Le bloc `modules.bookings` d'une méthode ne porte aucun réglage : sa présence montre l'onglet « Matériel et salles ». */
export const validateBookingsBlock = (block: unknown): { path: string; message: string }[] =>
  typeof block === 'object' && block !== null && !Array.isArray(block) && Object.keys(block).length === 0 ? [] : [{ path: `modules.${BOOKINGS_MODULE_ID}`, message: 'Matériel et salles : ce réglage ne contient rien.' }];
