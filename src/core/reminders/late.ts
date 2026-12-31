/**
 * Compteur d'un retard (D-620) d'après le choix de la personne et les jours de travail lus (`workcal.get`) : le même pour les écrans et pour
 * les fichiers exportés. Un projet emprunté compte avec les jours portés par son prêt, un projet qui a ses propres jours avec les siens ; illisibles, avec les jours du calendrier.
 */
import type { WorkcalState } from '../contracts/api/workcal';
import { calendarLate, lateCounter, type LateCounter, type LateUnit } from '../domain/late-days';
import { calendarsForProject, LentCopyError, projectsWithDays } from '../domain/workcal-lent';
import { calendarsOf } from '../domain/workcal-resolve';
import { calendarOfPersons, type CalendarOfPerson } from './compute';

/** `state` : `null` si les jours de travail n'ont pas pu être lus. */
export function lateCounterFrom(unit: LateUnit, state: WorkcalState | null, today: string): LateCounter {
  if (unit === 'calendar' || !state) return calendarLate;
  const common = calendarOfPersons(calendarsOf(state), today);
  const carried = new Map<string, CalendarOfPerson | null>();
  for (const projectId of projectsWithDays(state)) {
    try {
      carried.set(projectId, calendarOfPersons(calendarsForProject(state, projectId), today));
    } catch (e) {
      if (!(e instanceof LentCopyError)) throw e;
      carried.set(projectId, null);
    }
  }
  return lateCounter(unit, (who, projectId) => {
    const own = projectId === null ? undefined : carried.get(projectId);
    return own === undefined ? common(who) : (own?.(who) ?? null);
  });
}
