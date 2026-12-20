/**
 * C1 (audit du 18/12/2026, PIL-04) : une échéance ou un début posé un jour non travaillé de l'équipe est signalé à la saisie, sans rien bloquer
 * (« dimanche 27/12/2026 : jour non travaillé de l'équipe. Gardez cette date si c'est voulu. »). Jours lus par `loadTeamCalendar` (la même
 * lecture que le Gantt) ; non lus : rien n'est dit.
 */
import { formatDateFr } from '../../../core/domain/dates';
import { workParts, type WorkCalendar } from '../../../core/domain/workdays';
import { useQuery } from '../../api/hooks';
import { loadTeamCalendar, planRefresh } from './views/use-plan-days';

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** Phrase pour une date non travaillée de l'équipe, sinon `null` (date travaillée, même une demi-journée, ou illisible). */
export function offDaySentence(calendar: WorkCalendar | null, iso: unknown): string | null {
  if (!calendar || typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  try {
    const { am, pm } = workParts(calendar, iso);
    if (am || pm) return null;
  } catch {
    return null;
  }
  const day = WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
  return `${day} ${formatDateFr(iso)} : jour non travaillé de l’équipe. Gardez cette date si c’est voulu.`;
}

export function OffDayNote({ projectId, value, id }: { projectId: string; value: unknown; id: string }) {
  const team = useQuery(() => loadTeamCalendar(projectId), [projectId], planRefresh(projectId));
  const text = offDaySentence(team.data?.calendar ?? null, value);
  if (!text) return null;
  return (
    <p className="muted small" id={id} role="status" data-testid="item-off-day">
      {text.charAt(0).toUpperCase() + text.slice(1)}
    </p>
  );
}
