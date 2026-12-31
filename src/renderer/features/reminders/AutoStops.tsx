/**
 * Avis automatiques à regarder, dans « Rappels » : ceux que Project OS a arrêtés lui-même (D-1350), que la personne croit en marche, et ceux
 * partis sans réponse sûre de l'outil (D-1488), jusqu'à « J'ai vu ».
 */
import { autoUnsureText } from '../../../core/connectors/channels/auto';
import type { ChannelSummary } from '../../../core/contracts/api/connectors-canaux';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import type { Route } from '../../shell/navigation';

const STOPPED = 'Avis automatiques arrêtés';
const UNSURE = 'Avis automatiques à vérifier';

export interface AutoAlerts {
  stopped: ChannelSummary[];
  unsure: ChannelSummary[];
}

export function useAutoStops(): AutoAlerts {
  const q = useQuery(() => call('connectors.channels'), [], (n) => n.some((x) => x.entityKind === 'connector_channel' || x.entityKind === 'connector_check' || x.entityKind === 'project'));
  const mine = (q.data ?? []).filter((c) => c.auto?.mine);
  return { stopped: mine.filter((c) => c.auto!.stopped), unsure: mine.filter((c) => c.auto!.unsure > 0) };
}

function Group({ title, testId, list, text, onOpen, onSeen }: { title: string; testId: string; list: ChannelSummary[]; text(c: ChannelSummary): string; onOpen(route: Route): void; onSeen?: (c: ChannelSummary) => void }) {
  if (list.length === 0) return null;
  return (
    <section className="reminders-group" aria-label={title} data-testid={testId}>
      <h3>
        {title} ({list.length})
      </h3>
      <ul className="reminders-list">
        {list.map((c) => (
          <li key={c.id} data-notice>
            <button type="button" className="reminders-line" onClick={() => onOpen({ kind: 'section', key: 'connectors' })}>
              {c.label}
              <span className="reminders-meta">
                {text(c)} Projet « {c.projectName} ».
              </span>
            </button>
            {onSeen && (
              <button type="button" className="btn btn-sm btn-secondary" aria-label={`J’ai vu : ${c.label}`} onClick={() => onSeen(c)}>
                J’ai vu
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AutoStops({ list, onOpen }: { list: AutoAlerts; onOpen(route: Route): void }) {
  const toast = useToast();
  const seen = (c: ChannelSummary) => void call('connectors.healthSeen', { family: 'channel', id: c.id }).catch((e: unknown) => toast.error('L’avis n’a pas pu être écarté.', [refusalText(toApiError(e))]));
  return (
    <>
      <Group title={STOPPED} testId="reminders-auto-stops" list={list.stopped} text={(c) => c.auto!.stopped ?? ''} onOpen={onOpen} />
      <Group title={UNSURE} testId="reminders-auto-unsure" list={list.unsure} text={(c) => autoUnsureText(c.auto!.unsure)} onOpen={onOpen} onSeen={seen} />
    </>
  );
}
