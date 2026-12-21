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
import { addDays, dayNumber, fromDayNumber, isIsoDate } from '../domain/dates';

export const MEETING_RHYTHMS = ['weekly', 'biweekly', 'monthly_day', 'monthly_weekday'] as const;
export type MeetingRhythm = (typeof MEETING_RHYTHMS)[number];

/** Nombre maximal de séances d'une série (un peu plus d'un an chaque semaine ; cinq ans chaque mois). */
export const SERIES_MAX_SESSIONS = 60;
/** Nombre de séances proposé par défaut à l'écran. */
export const SERIES_DEFAULT_COUNT = 10;
/**
 * R2 (D-480) : une série **sans fin** n'a jamais toutes ses séances : elles sont créées par tranches, jusqu'à cet horizon (en jours)
 * devant la date du jour, à la planification puis à l'ouverture de l'espace des réunions.
 */
export const SERIES_HORIZON_DAYS = 92;
/** Borne de lecture des dates d'une série déjà longue (série sans fin complétée par tranches, export d'agenda). */
export const SERIES_READ_LIMIT = 2000;
/**
 * R3 (D-481) : champ de la fiche du projet qui porte sa date de fin prévue (« Date de fin prévue » de toutes les méthodes livrées).
 * Une série « jusqu'à la fermeture du projet » (série sans fin) a toujours ses séances au moins jusqu'à cette date.
 */
export const PROJECT_PLANNED_END_FIELD = 'date_fin';

/** Date de fin prévue du projet (AAAA-MM-JJ), ou `null` : champ absent de la méthode, vide ou illisible. */
export function projectPlannedEnd(project: { fields?: Readonly<Record<string, unknown>> | null | undefined }): string | null {
  const v = project.fields?.[PROJECT_PLANNED_END_FIELD];
  return typeof v === 'string' && isIsoDate(v) ? v : null;
}

/**
 * R3 (D-481) : jour jusqu'où une série sans fin doit avoir ses séances : la date de fin prévue du projet, et jamais moins de
 * `SERIES_HORIZON_DAYS` jours devant `from` (date du jour, ou ancrage s'il est plus tard). Ainsi la série n'est jamais à court de
 * séances tant que le projet est ouvert, même une fois la date prévue dépassée ; sans date prévue, l'horizon reste trois mois.
 */
export function endlessHorizon(from: string, plannedEnd?: string | null): string {
  const floor = addDays(from, SERIES_HORIZON_DAYS);
  return plannedEnd && plannedEnd > floor ? plannedEnd : floor;
}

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
 * Dates des séances de `first` à `until` comprises, dans l'ordre, au plus `limit` (par défaut `SERIES_MAX_SESSIONS + 1` : au-delà,
 * la série est refusée par `seriesProblem` ; une série sans fin, qui grandit par tranches, se lit avec une borne plus large).
 * `until` avant `first` : aucune date.
 */
export function seriesDates(first: string, rhythm: MeetingRhythm, until: string, limit = SERIES_MAX_SESSIONS + 1): string[] {
  const out: string[] = [];
  for (let n = 0; n < limit; n++) {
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

/**
 * R2 (D-480) : dernière date d'une tranche de série sans fin, depuis la date d'ancrage `anchor` (première séance du rythme) : la
 * dernière séance au plus tard `SERIES_HORIZON_DAYS` jours après `today` (ou après l'ancrage s'il est plus tard), et au moins la
 * deuxième séance. R3 (D-481) : au moins jusqu'à la date de fin prévue du projet `plannedEnd` (`endlessHorizon`). Le nombre de séances créées d'un coup est borné ailleurs (`endlessProblem` à la planification, tranches de
 * `SERIES_MAX_SESSIONS` au plus ensuite) : une série sans fin peut compter plus de séances au fil des années.
 */
export function endlessUntil(anchor: string, rhythm: MeetingRhythm, today: string, plannedEnd?: string | null): string {
  const horizon = endlessHorizon(today > anchor ? today : anchor, plannedEnd);
  let last = sessionDate(anchor, rhythm, 1);
  for (let n = 2; n < SERIES_READ_LIMIT; n++) {
    const date = sessionDate(anchor, rhythm, n);
    if (date > horizon) break;
    last = date;
  }
  return last;
}

/**
 * R3 (D-481) : dates d'une tranche, au plus `SERIES_MAX_SESSIONS` (jamais un nombre illimité d'un coup) ; `until` : dernière date
 * couverte par la tranche (la dernière gardée si la tranche est coupée, sinon `target`), d'où la tranche suivante repartira.
 */
export function trancheOf(dates: readonly string[], target: string): { dates: string[]; until: string } {
  if (dates.length <= SERIES_MAX_SESSIONS) return { dates: [...dates], until: target };
  const kept = dates.slice(0, SERIES_MAX_SESSIONS);
  return { dates: kept, until: kept.at(-1)! };
}

/**
 * R2 (D-480) : refus d'une série sans fin à sa planification : sa première tranche (de la première séance à l'horizon) ne compte
 * jamais plus de `SERIES_MAX_SESSIONS` séances ; `null` : acceptable.
 */
export function endlessProblem(first: string, rhythm: MeetingRhythm, today: string): string | null {
  if (!isIsoDate(first)) return 'Choisissez la date de la première séance.';
  if (seriesDates(first, rhythm, endlessUntil(first, rhythm, today)).length > SERIES_MAX_SESSIONS) {
    return `Une série sans fin crée d’avance au plus ${SERIES_MAX_SESSIONS} séances : choisissez une première séance plus récente.`;
  }
  return null;
}

/**
 * Refus d'une nouvelle dernière date pour une série dont le rythme part de `anchor` (première séance, ou date du dernier
 * changement de rythme) : même texte que `seriesProblem` ; `minSessions` : 2 depuis la première séance, 1 après un changement de rythme ;
 * `currentUntil` : dernière date actuelle, seules les séances ajoutées au-delà comptent dans la borne.
 */
export function untilProblem(anchor: string, rhythm: MeetingRhythm, until: string, minSessions: 1 | 2, currentUntil?: string): string | null {
  if (!isIsoDate(until)) return minSessions === 2 ? 'Choisissez la date de la dernière séance, ou un nombre de séances.' : 'Choisissez la date de la dernière séance.';
  if (until < anchor) return minSessions === 2 ? 'La dernière séance doit être après la première.' : 'La dernière séance doit être après le changement de rythme.';
  const dates = seriesDates(anchor, rhythm, until, SERIES_READ_LIMIT);
  if (minSessions === 2 && dates.length < 2) return 'Une série compte au moins deux séances : sinon, planifiez une seule réunion.';
  // R2 (D-480) : une série déjà longue (sans fin, complétée par tranches) se finit toujours ; seules les séances ajoutées comptent.
  const added = currentUntil === undefined ? dates.length : dates.filter((d) => d > currentUntil).length;
  if (added > SERIES_MAX_SESSIONS) return `Une série compte au plus ${SERIES_MAX_SESSIONS} séances : choisissez une fin plus proche.`;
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
