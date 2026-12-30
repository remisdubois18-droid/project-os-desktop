/** Agendas et outils surveillés qui ont changé (D-1023), dans « Rappels ». Rien n'a été appliqué : la personne va comparer, ou dit qu'elle a vu. */
import { changeText } from '../../../core/connectors/health-words';
import type { ConnectionChange } from '../../../core/contracts/api/connectors-sante';
import { call, toApiError } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import type { Route } from '../../shell/navigation';

export const CHANGES_TITLE = 'Agendas et outils qui ont changé';

/** Monté une fois, avec le bouton « Rappels ». */
export const useConnectionChanges = (): QueryState<ConnectionChange[]> => useQuery(() => call('connectors.healthChanges'), [], (n) => n.some((x) => x.entityKind === 'connector_check' || x.entityKind === 'connector' || x.entityKind === 'project'));

export function ConnectionChanges({ read, onOpen }: { read: QueryState<ConnectionChange[]>; onOpen(route: Route): void }) {
  const toast = useToast();
  const list = read.data ?? [];
  if (list.length === 0) return null;
  const seen = (c: ConnectionChange) =>
    call('connectors.healthSeen', { family: c.family, id: c.id }).then(
      () => read.reload(),
      (e: unknown) => toast.error('L’avis n’a pas pu être écarté.', [refusalText(toApiError(e))]),
    );
  return (
    <section className="reminders-group" aria-label={CHANGES_TITLE} data-testid="reminders-connections">
      <h3>
        {CHANGES_TITLE} ({list.length})
      </h3>
      <p className="muted small">Rien n’a été appliqué dans vos projets.</p>
      <ul className="reminders-list">
        {list.map((c) => (
          <li key={`${c.family}:${c.id}`}>
            <button type="button" className="reminders-line" onClick={() => onOpen({ kind: 'project', projectId: c.projectId, tab: 'connectors' })}>
              {c.label}
              <span className="reminders-meta">
                {changeText(c)} {c.projectName}
              </span>
            </button>
            <button type="button" className="btn btn-sm btn-secondary" aria-label={`J’ai vu : ${c.label}`} onClick={() => void seen(c)}>
              J’ai vu
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
