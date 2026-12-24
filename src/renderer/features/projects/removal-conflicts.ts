/** Dépendances signalées en conflit après une mise à la corbeille (UC-21) : la fiche et la liste annoncent le même nombre. */
import { toIsoDate } from '../../../core/domain/dates';
import { conflictsAfterRemoval } from '../../../core/portfolio';
import { call } from '../../api/client';

export async function conflictsAfterDeletion(projectId: string, itemIds: readonly string[]): Promise<number> {
  const { edges } = await call('portfolio.dependencies', { today: toIsoDate(new Date()), projectId });
  return conflictsAfterRemoval(edges, new Set(itemIds));
}
