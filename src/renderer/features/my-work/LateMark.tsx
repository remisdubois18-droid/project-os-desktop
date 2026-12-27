/** « 3 jours de travail de retard » d'une ligne de « Mon travail » dont la date est passée ; rien sinon (UX-11, D-641). */
import { lateText } from '../../../core/domain/late-days';
import { useLateCount } from '../../components/late-days';

export function LateMark({ date, today, who, projectId }: { date: string | null | undefined; today: string | undefined; who: string | null; projectId: string }) {
  const count = useLateCount();
  if (!date || !today || date >= today) return null;
  const late = count(date, today, who, projectId);
  return <strong className="my-work-late">{late && late.days > 0 ? lateText(late) : 'En retard'}</strong>;
}
