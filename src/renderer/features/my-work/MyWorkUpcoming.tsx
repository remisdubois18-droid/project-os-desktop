/**
 * « À venir (30 jours) » et « Tous mes éléments ouverts » de « Mon travail » (constat UX-N11 de l'audit du 16/12/2026, D-422).
 *
 * Sous « À faire cette semaine », une partie repliée par défaut liste les éléments ouverts dont l'échéance tombe après la semaine de
 * l'écran et au plus tard dans 30 jours ; un bouton ouvre la liste complète de tous les éléments ouverts (en retard, à venir, sans
 * échéance ; D-1225), avec la recherche et le filtre par projet de `MyWorkFullList`. Données déjà chargées par `data.ts` : aucune
 * lecture de plus.
 */
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { formatDateFr } from '../../../core/domain/dates';
import { Button } from '../../components/ui';
import './my-work-upcoming.css';
import { rowMeta, UPCOMING_DAYS, workRows, type MyWork, type MyWorkListKind, type MyWorkScope } from './data';

/** Titres des listes complètes propres à ce module ; « Tous mes éléments ouverts » suit l'étendue de l'écran. */
export const LIST_TITLES: Partial<Record<MyWorkListKind, (scope: MyWorkScope) => string>> = {
  blocked: () => 'Éléments bloqués',
  overdue: () => 'En retard',
  week: () => 'À faire cette semaine',
  upcoming: () => `À venir (${UPCOMING_DAYS} jours)`,
  open: (scope) => (scope === 'mine' ? 'Tous mes éléments ouverts' : 'Tous les éléments ouverts'),
};

/** Nombre de lignes montrées dans la partie dépliée avant le bouton « Voir les N éléments ». */
const SHOWN = 12;

export function UpcomingSection({
  w,
  mine,
  onOpen,
  onAll,
  onFull,
}: {
  w: MyWork | undefined;
  mine: boolean;
  onOpen: (projectId: string, itemId: string) => void;
  /** Ouvre la liste de tous les éléments ouverts. */
  onAll: () => void;
  /** Ouvre la liste complète « À venir ». */
  onFull: () => void;
}) {
  const rows = workRows(w, 'upcoming');
  const all = workRows(w, 'open').length;
  const until = w?.upcomingEnd ? ` jusqu’au ${formatDateFr(w.upcomingEnd)}` : '';
  return (
    <div className="my-work-upcoming" data-testid="my-work-upcoming">
      <details>
        <summary>
          À venir ({UPCOMING_DAYS} jours) <span className="cockpit-count">{rows.length}</span>
        </summary>
        {rows.length === 0 ? (
          <p className="muted small">
            Aucun élément{mine ? ' qui vous concerne' : ''} à rendre ni prévu après cette semaine{until}.
          </p>
        ) : (
          <ul className="cockpit-list">
            {rows.slice(0, SHOWN).map(({ p, e }) => (
              <li key={e.id} className="cockpit-entry" data-item-ref={e.ref}>
                <button type="button" className="link-button" onClick={() => onOpen(p.project.id, e.id)}>
                  <span className="ref">{qualifiedRef(p.project, e.ref)}</span> {e.title}
                </button>
                <span className="small muted">{rowMeta('upcoming', { p, e })}</span>
              </li>
            ))}
            {rows.length > SHOWN && (
              <li className="cockpit-entry">
                <Button variant="ghost" size="sm" onClick={onFull}>
                  Voir les {rows.length} éléments
                  <span className="sr-only"> à venir</span>
                </Button>
              </li>
            )}
          </ul>
        )}
      </details>
      <Button variant="ghost" size="sm" onClick={onAll} data-testid="my-work-open-all">
        {LIST_TITLES.open!(mine ? 'mine' : 'all')} ({all})
      </Button>
    </div>
  );
}
