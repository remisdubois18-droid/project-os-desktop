/** Dans une question de suppression : l'élément se répète, sa suppression arrête la répétition (taches-29). */
import type { AutomationState } from '../../../../core/contracts/api/automations';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { deletedRepeats } from './status-repeat-messages';

export function RepeatNotice({ projectId, itemIds }: { projectId: string; itemIds: readonly string[] }) {
  const state = useQuery<AutomationState>(() => call('automation.list', { projectId }), [projectId], () => false);
  const text = deletedRepeats((state.data?.dueRepeats ?? []).filter((r) => r.archivedAt === null && itemIds.includes(r.cardId)));
  return text ? (
    <p className="banner banner-warning small" role="note" data-testid="repeat-notice">
      {text}
    </p>
  ) : null;
}
