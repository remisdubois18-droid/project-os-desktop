/** Statuts passés des cartes (D-553) : lus seulement quand une carte ou la fenêtre « Mesures du tableau » les montre. */
import { useMemo } from 'react';
import type { BoardFlowState } from '../../../../core/contracts/api/boards';
import { daysSince, sinceOf } from '../../../../core/domain/board-flow';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

export function useBoardFlow(projectId: string, viewKey: string, active: boolean, today: string): { state: BoardFlowState | null; failed: boolean; daysOf: (itemId: string) => number | undefined } {
  const q = useQuery(
    async (): Promise<BoardFlowState | null> => (active ? await call('board.getFlow', { projectId, viewKey }) : null),
    [projectId, viewKey, active],
    (notices) => active && notices.some((n) => n.entityKind === 'item' && n.projectId === projectId),
  );
  const state = q.data && q.data.projectId === projectId && q.data.viewKey === viewKey ? q.data : null;
  const days = useMemo(() => new Map((state?.cards ?? []).filter((c) => c.state !== null).map((c) => [c.itemId, daysSince(sinceOf(c), today)])), [state, today]);
  return { state, failed: q.failed, daysOf: (id) => days.get(id) };
}
