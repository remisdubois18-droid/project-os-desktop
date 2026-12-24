/** Lecture de « À vérifier » : relue après chaque écriture d'ici, et à un rythme lent pour ce qui arrive des autres. */
import type { TeamReviewView } from '../../../../core/contracts/api/team-review';
import { call } from '../../../api/client';
import { useQuery, type QueryState } from '../../../api/hooks';
import { PAGE_EVERY_MS, useReread } from '../use-team';

export function useReview(everyMs = PAGE_EVERY_MS, itemId?: string): QueryState<TeamReviewView> {
  const q = useQuery(() => call('team.review', itemId === undefined ? {} : { itemId }), [itemId], undefined, { everyMs: 1_000 });
  useReread(q.reload, everyMs);
  return q;
}
