/**
 * Compte d'un retard et sa seule écriture (D-620) : en jours de travail ou en jours du calendrier, au choix de la personne. « En retard »
 * commence toujours le lendemain de l'échéance (D-136 (4)) ; seul le nombre dépend du choix. Fonctions pures : le calendrier est donné.
 */
import { dayNumber, fromDayNumber, isIsoDate } from './dates';
import { plural } from './text';
import { countWorkdays, MAX_DATE, MIN_DATE, type WorkCalendar } from './workdays';

export const LATE_UNITS = ['work', 'calendar'] as const;
export type LateUnit = (typeof LATE_UNITS)[number];
/** Choix de départ : les jours de travail (D-132 (2), D-136 (4)). */
export const DEFAULT_LATE_UNIT: LateUnit = 'work';

export interface Late {
  /** 0 : aucun nombre à dire (à l'heure, ou aucun jour de travail passé depuis l'échéance). */
  days: number;
  unit: LateUnit;
}

/** `who` : personne responsable (`null` : l'équipe) ; `projectId` : un projet emprunté compte avec les jours portés par son prêt. */
export type LateCounter = (due: string, today: string, who?: string | null, projectId?: string | null) => Late;

/** Jours du calendrier : le choix de la personne, ou le repli quand les jours de travail ne se lisent pas. */
export const calendarLate: LateCounter = (due, today) => ({ days: isIsoDate(due) && isIsoDate(today) ? Math.max(0, dayNumber(today) - dayNumber(due)) : 0, unit: 'calendar' });

const inRange = (iso: string): boolean => iso >= MIN_DATE && iso <= MAX_DATE;

/** Compteur d'après le choix ; `calendarOf` rend `null` si les jours de travail ne se lisent pas : jours du calendrier, et l'unité le dit. */
export function lateCounter(unit: LateUnit, calendarOf: (who: string | null, projectId: string | null) => WorkCalendar | null): LateCounter {
  if (unit === 'calendar') return calendarLate;
  // Une longue liste pose souvent la même question : même échéance, même personne.
  const known = new Map<string, Late>();
  return (due, today, who = null, projectId = null) => {
    if (!isIsoDate(due) || !isIsoDate(today) || due >= today || !inRange(due) || !inRange(today)) return calendarLate(due, today);
    const key = JSON.stringify([due, today, who, projectId]);
    let late = known.get(key);
    if (!late) {
      const cal = calendarOf(who?.trim() ? who : null, projectId);
      known.set(key, (late = cal ? { days: countWorkdays(cal, fromDayNumber(dayNumber(due) + 1), today), unit: 'work' } : calendarLate(due, today)));
    }
    return late;
  };
}

/** « 4 jours de travail », « 6 jours ». */
export const lateDays = (l: Late): string => (l.unit === 'work' ? plural(l.days, 'jour de travail', 'jours de travail') : plural(l.days, 'jour', 'jours'));
/** « 4 jours de travail de retard » ; « En retard » sans nombre à dire. */
export const lateText = (l: Late): string => (l.days > 0 ? `${lateDays(l)} de retard` : 'En retard');
/** « 4 j de retard », dans une case étroite : la phrase entière, avec son unité, est au survol. */
export const lateShort = (l: Late): { days: string; word: string } => ({ days: `${l.days} j`, word: 'de retard' });
/** « en retard de 4 jours de travail », « Fin dépassée de 6 jours » ; le mot seul sans nombre à dire. */
export const lateBy = (word: string, l: Late): string => (l.days > 0 ? `${word} de ${lateDays(l)}` : word);
