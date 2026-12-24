/** Jours de travail de l'équipe, les mêmes pour tous les projets (D-615, D-616) : jours non travaillés, fériés, absences. `failed` : l'écran le dit. */
import { useMemo } from 'react';
import { calendarFor, type ResolvedCalendar, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';

export function useTeamDays(): { days: { all: WorkcalCalendars; team: ResolvedCalendar } | null; failed: boolean } {
  const q = useQuery(() => loadCalendarsFor(), [], (notices) => notices.some((n) => n.action.startsWith('workcal.')));
  const days = useMemo(() => (q.data && !q.failed ? { all: q.data, team: calendarFor(null, q.data) } : null), [q.data, q.failed]);
  return { days, failed: q.failed };
}
