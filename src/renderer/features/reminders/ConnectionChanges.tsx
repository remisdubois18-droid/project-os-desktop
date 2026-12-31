/**
 * Agendas et outils surveillés qui ont changé (D-1023), et nouveaux messages des messageries surveillées (D-1399), dans « Rappels ». Rien n'a été appliqué : la personne va comparer, ou dit qu'elle a vu.
 * Une connexion que Project OS ne peut plus relire est dite à part (D-1271).
 */
import { changeText } from '../../../core/connectors/health-words';
import type { ConnectionChange } from '../../../core/contracts/api/connectors-sante';
import { call, toApiError } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import type { Route } from '../../shell/navigation';

export const CHANGES_TITLE = 'Agendas et outils qui ont changé';
export const MAIL_TITLE = 'Nouveaux messages';
export const STOPPED_TITLE = 'Connexions à reconnecter';

/** Monté une fois, avec le bouton « Rappels ». */
export const useConnectionChanges = (): QueryState<ConnectionChange[]> => useQuery(() => call('connectors.healthChanges'), [], (n) => n.some((x) => x.entityKind === 'connector_check' || x.entityKind === 'connector' || x.entityKind === 'project'));

const TEST_IDS: Readonly<Record<string, string>> = { [CHANGES_TITLE]: 'reminders-connections', [MAIL_TITLE]: 'reminders-mail', [STOPPED_TITLE]: 'reminders-connections-stopped' };

type Gesture = { label: string; done(c: ConnectionChange): void };

function Group({ title, hint, list, text, gesture, onOpen }: { title: string; hint: string; list: ConnectionChange[]; text(c: ConnectionChange): string; gesture: Gesture; onOpen(route: Route): void }) {
  if (list.length === 0) return null;
  return (
    <section className="reminders-group" aria-label={title} data-testid={TEST_IDS[title]}>
      <h3>
        {title} ({list.length})
      </h3>
      <p className="muted small">{hint}</p>
      <ul className="reminders-list">
        {list.map((c) => (
          <li key={`${c.family}:${c.id}`} data-notice>
            <button type="button" className="reminders-line" onClick={() => onOpen({ kind: 'project', projectId: c.projectId, tab: 'connectors' })}>
              {c.label}
              <span className="reminders-meta">
                {text(c)} {c.projectName}
              </span>
            </button>
            <button type="button" className="btn btn-sm btn-secondary" aria-label={`${gesture.label} : ${c.label}`} onClick={() => gesture.done(c)}>
              {gesture.label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ConnectionChanges({ read, onOpen }: { read: QueryState<ConnectionChange[]>; onOpen(route: Route): void }) {
  const toast = useToast();
  const list = read.data ?? [];
  const then = (work: Promise<unknown>, failure: string) => void work.then(() => read.reload(), (e: unknown) => toast.error(failure, [refusalText(toApiError(e))]));
  const seen: Gesture = { label: 'J’ai vu', done: (c) => then(call('connectors.healthSeen', { family: c.family, id: c.id }), 'L’avis n’a pas pu être écarté.') };
  const stop: Gesture = { label: 'Ne plus surveiller', done: (c) => then(call('connectors.healthWatch', { family: c.family, id: c.id, watch: false }), 'La surveillance n’a pas pu être arrêtée.') };
  return (
    <>
      <Group title={STOPPED_TITLE} hint="Leurs changements ne vous sont plus annoncés." list={list.filter((c) => c.stopped !== null)} text={(c) => c.stopped ?? ''} gesture={stop} onOpen={onOpen} />
      <Group title={CHANGES_TITLE} hint="Rien n’a été appliqué dans vos projets." list={list.filter((c) => c.stopped === null && c.family !== 'mail')} text={changeText} gesture={seen} onOpen={onOpen} />
      <Group title={MAIL_TITLE} hint="Arrivés dans les messageries surveillées, et pas encore lus." list={list.filter((c) => c.stopped === null && c.family === 'mail')} text={changeText} gesture={seen} onOpen={onOpen} />
    </>
  );
}
