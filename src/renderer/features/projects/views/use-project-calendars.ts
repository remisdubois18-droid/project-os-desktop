/** Jours de travail de l'équipe et des personnes d'un projet, pour les vues qui les montrent (D-557, D-558). `failed` : la vue le dit. */
import { useMemo } from 'react';
import { calendarFor, type WorkcalCalendars } from '../../../../core/domain/workcal-resolve';
import { isWorkday } from '../../../../core/domain/workdays';
import { useQuery } from '../../../api/hooks';
import { loadCalendarsFor } from '../../../api/workcal';
import { planRefresh } from './use-plan-days';

export const DAYS_UNREAD = 'Jours de travail non lus : ni jours fériés, ni absences.';

export function useProjectCalendars(projectId: string): { calendars: WorkcalCalendars | null; failed: boolean } {
  const q = useQuery(() => loadCalendarsFor(projectId), [projectId], planRefresh(projectId));
  return { calendars: q.failed ? null : (q.data ?? null), failed: q.failed };
}

/** « Ce jour est-il travaillé ? » pour l'équipe du projet ; `undefined` : jours pas encore lus, ou illisibles. */
export function useProjectWorkday(projectId: string, today: string): ((iso: string) => boolean) | undefined {
  const { calendars } = useProjectCalendars(projectId);
  return useMemo(() => {
    if (!calendars) return undefined;
    const { calendar } = calendarFor(null, calendars, { asOf: today });
    return (iso: string) => isWorkday(calendar, iso);
  }, [calendars, today]);
}
