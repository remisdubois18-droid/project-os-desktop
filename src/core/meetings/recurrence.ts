/**
 * Réunions récurrentes (chantier R1 de l'audit du 18/12/2026, D-478) : calcul des dates des séances d'une série.
 *
 * Plus petit modèle simple : un rythme (chaque semaine, toutes les deux semaines, chaque mois à la même date, chaque mois le même
 * jour de la semaine), une première date qui donne le jour, et une fin (dernière date, ou nombre de séances converti en dernière
 * date). Calcul sur des **dates civiles** (AAAA-MM-JJ, `dayNumber`) : aucun fuseau, aucune heure. Les heures d'une séance sont des
 * heures d'horloge du fuseau du poste (`MeetingHours`) : 10 h 00 reste 10 h 00 de part et d'autre d'un changement d'heure.
 *
 * Mois courts : « chaque mois, le 31 » tombe le dernier jour d'un mois qui n'a pas de 31 (30 avril, 28 ou 29 février).
 * « Chaque mois, le 5e mardi » n'existe pas : une première date dans la dernière semaine du mois donne « le dernier mardi ».
 */
import { dayNumber, fromDayNumber, isIsoDate } from '../domain/dates';

export const MEETING_RHYTHMS = ['weekly', 'biweekly', 'monthly_day', 'monthly_weekday'] as const;
export type MeetingRhythm = (typeof MEETING_RHYTHMS)[number];

/** Nombre maximal de séances d'une série (un peu plus d'un an chaque semaine ; cinq ans chaque mois). */
export const SERIES_MAX_SESSIONS = 60;
/** Nombre de séances proposé par défaut à l'écran. */
export const SERIES_DEFAULT_COUNT = 10;

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const;
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'] as const;

const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return { y, m, d };
};
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** 0 = lundi … 6 = dimanche (le 1er janvier 1970 était un jeudi). */
export const weekdayIndex = (date: string) => (((dayNumber(date) + 3) % 7) + 7) % 7;

/** Rang du jour de la semaine dans le mois : 1 à 4, ou -1 (« le dernier ») pour un jour de la dernière semaine du mois. */
export function weekdayRank(date: string): number {
  const { y, m, d } = parts(date);
  if (d + 7 > daysInMonth(y, m)) return -1;
  return Math.ceil(d / 7);
}

/** Date du `rank`-ième (ou dernier, -1) jour de semaine `weekday` du mois. */
function nthWeekday(y: number, m: number, weekday: number, rank: number): string {
  if (rank === -1) {
    const last = daysInMonth(y, m);
    const shift = (weekdayIndex(iso(y, m, last)) - weekday + 7) % 7;
    return iso(y, m, last - shift);
  }
  const shift = (weekday - weekdayIndex(iso(y, m, 1)) + 7) % 7;
  return iso(y, m, 1 + shift + (rank - 1) * 7);
}

/** Date de la séance numéro `n` (0 = la première) d'une série. */
export function sessionDate(first: string, rhythm: MeetingRhythm, n: number): string {
  if (rhythm === 'weekly') return fromDayNumber(dayNumber(first) + 7 * n);
  if (rhythm === 'biweekly') return fromDayNumber(dayNumber(first) + 14 * n);
  const { y, m, d } = parts(first);
  const total = y * 12 + (m - 1) + n;
  const ty = Math.floor(total / 12);
  const tm = (total % 12) + 1;
  if (rhythm === 'monthly_day') return iso(ty, tm, Math.min(d, daysInMonth(ty, tm)));
  return nthWeekday(ty, tm, weekdayIndex(first), weekdayRank(first));
}

/**
 * Dates des séances de `first` à `until` comprises, dans l'ordre, au plus `SERIES_MAX_SESSIONS + 1` (au-delà, la série est
 * refusée par `seriesProblem`). `until` avant `first` : aucune date.
 */
export function seriesDates(first: string, rhythm: MeetingRhythm, until: string): string[] {
  const out: string[] = [];
  for (let n = 0; n <= SERIES_MAX_SESSIONS; n++) {
    const date = sessionDate(first, rhythm, n);
    if (date > until) break;
    out.push(date);
  }
  return out;
}

/** Dernière date d'une série de `count` séances. */
export function untilFromCount(first: string, rhythm: MeetingRhythm, count: number): string {
  return sessionDate(first, rhythm, Math.max(1, Math.floor(count)) - 1);
}

/** Refus d'une série, dit en clair (écran et partie locale : même texte) ; `null` : série acceptable. */
export function seriesProblem(first: string, rhythm: MeetingRhythm, until: string): string | null {
  if (!isIsoDate(first)) return 'Choisissez la date de la première séance.';
  if (!(MEETING_RHYTHMS as readonly string[]).includes(rhythm)) return 'Rythme inconnu.';
  if (!isIsoDate(until)) return 'Choisissez la date de la dernière séance, ou un nombre de séances.';
  if (until < first) return 'La dernière séance doit être après la première.';
  const n = seriesDates(first, rhythm, until).length;
  if (n < 2) return 'Une série compte au moins deux séances : sinon, planifiez une seule réunion.';
  if (n > SERIES_MAX_SESSIONS) return `Une série compte au plus ${SERIES_MAX_SESSIONS} séances : choisissez une fin plus proche.`;
  return null;
}

const RANK_WORDS = ['', '1er', '2e', '3e', '4e'] as const;

/** Rythme en mots simples, d'après la première date : « chaque mardi », « un mardi sur deux », « chaque mois, le 15 »… */
export function rhythmLabel(rhythm: MeetingRhythm, first: string): string {
  const day = WEEKDAYS[weekdayIndex(first)]!;
  if (rhythm === 'weekly') return `chaque ${day}`;
  if (rhythm === 'biweekly') return `un ${day} sur deux`;
  const { d } = parts(first);
  if (rhythm === 'monthly_day') return d > 28 ? `chaque mois, le ${d} (ou le dernier jour du mois)` : `chaque mois, le ${d === 1 ? '1er' : d}`;
  const rank = weekdayRank(first);
  return rank === -1 ? `chaque mois, le dernier ${day}` : `chaque mois, le ${RANK_WORDS[rank]} ${day}`;
}

/** Date en toutes lettres courtes : « mardi 6 janvier 2026 ». */
export function longDate(date: string): string {
  const { y, m, d } = parts(date);
  return `${WEEKDAYS[weekdayIndex(date)]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`;
}

/** Phrase d'aperçu : « 10 séances, du mardi 6 janvier 2026 au mardi 10 mars 2026. » */
export function seriesSentence(dates: readonly string[]): string {
  if (dates.length === 0) return 'Aucune séance.';
  if (dates.length === 1) return `Une séance, le ${longDate(dates[0]!)}.`;
  return `${dates.length} séances, du ${longDate(dates[0]!)} au ${longDate(dates.at(-1)!)}.`;
}
