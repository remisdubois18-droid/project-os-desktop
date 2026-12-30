/** Avis automatiques que Project OS a arrêtés lui-même (D-1350), dans « Rappels » : la personne les croit en marche. */
import type { ChannelSummary } from '../../../core/contracts/api/connectors-canaux';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { Route } from '../../shell/navigation';

const TITLE = 'Avis automatiques arrêtés';

export function useAutoStops(): ChannelSummary[] {
  const q = useQuery(() => call('connectors.channels'), [], (n) => n.some((x) => x.entityKind === 'connector_channel' || x.entityKind === 'project'));
  return (q.data ?? []).filter((c) => c.auto?.mine && c.auto.stopped);
}

export function AutoStops({ list, onOpen }: { list: ChannelSummary[]; onOpen(route: Route): void }) {
  if (list.length === 0) return null;
  return (
    <section className="reminders-group" aria-label={TITLE} data-testid="reminders-auto-stops">
      <h3>
        {TITLE} ({list.length})
      </h3>
      <ul className="reminders-list">
        {list.map((c) => (
          <li key={c.id}>
            <button type="button" className="reminders-line" onClick={() => onOpen({ kind: 'section', key: 'connectors' })}>
              {c.label}
              <span className="reminders-meta">
                {c.auto!.stopped} Projet « {c.projectName} ».
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
