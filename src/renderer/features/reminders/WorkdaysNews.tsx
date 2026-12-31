/** Jours de travail de la personne changés par quelqu'un d'autre (D-1482), dans « Rappels » : qui, quand, et quoi. */
import type { WorkcalInTeam } from '../../../core/contracts/api/workcal';
import { call, toApiError } from '../../api/client';
import type { QueryState } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { Route } from '../../shell/navigation';

export const WORKDAYS_NEWS_TITLE = 'Vos jours de travail ont changé';
/** Au-delà, le reste se lit dans la page des jours. */
const SHOWN = 5;
export const newsWords = (label: string, list: readonly string[]): string | null =>
  list.length === 0 ? null : `${label} : ${list.slice(0, SHOWN).join(', ')}${list.length > SHOWN ? ` et ${list.length - SHOWN} de plus` : ''}.`;

export function WorkdaysNews({ read, onOpen }: { read: QueryState<WorkcalInTeam>; onOpen(route: Route): void }) {
  const toast = useToast();
  const { news = [], to = '' } = read.data ?? {};
  if (news.length === 0) return null;
  const seen = () =>
    call('workcal.newsSeen', { to }).then(
      () => read.reload(),
      (e: unknown) => toast.error('L’avis n’a pas pu être écarté.', [refusalText(toApiError(e))]),
    );
  return (
    <section className="reminders-group" aria-label={WORKDAYS_NEWS_TITLE} data-testid="reminders-workdays-news">
      <h3>
        {WORKDAYS_NEWS_TITLE} ({news.length})
      </h3>
      <ul className="reminders-list">
        {news.map((n) => (
          <li key={n.by}>
            <button type="button" className="reminders-line" onClick={() => onOpen({ kind: 'section', key: 'workdays' })}>
              {[newsWords('Ajouté', n.added), newsWords('Retiré', n.removed)].filter((x) => x !== null).join(' ')}
              <span className="reminders-meta">
                Par {n.by}, le {formatDateTime(n.at)}
                {n.late ? ' (heure à vérifier)' : ''}.
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-sm btn-secondary" onClick={() => void seen()}>
        J’ai vu {news.length > 1 ? 'ces changements' : 'ce changement'}
      </button>
    </section>
  );
}
