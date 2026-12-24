/** Jours de travail de l'équipe et des personnes d'un projet, pour les vues qui les montrent (D-557, D-558). `failed` : la vue le dit. */
import type { WorkcalCalendars } from '../../../../core/domain/workcal-resolve';
import { useQuery } from '../../../api/hooks';
import { loadCalendarsFor } from '../../../api/workcal';
import { planRefresh } from './use-plan-days';

export const DAYS_UNREAD = 'Jours de travail non lus : ni jours fériés, ni absences.';

export function useProjectCalendars(projectId: string): { calendars: WorkcalCalendars | null; failed: boolean } {
  const q = useQuery(() => loadCalendarsFor(projectId), [projectId], planRefresh(projectId));
  return { calendars: q.failed ? null : (q.data ?? null), failed: q.failed };
}
