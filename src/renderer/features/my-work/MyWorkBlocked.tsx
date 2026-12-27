/**
 * Ce qui est bloqué, en tête de « Mon travail » (D-516) : un blocage passe avant un retard (D-513), même sans échéance. Chaque ligne
 * dit le projet, depuis quand et pourquoi. Le motif est lu dans l'historique de l'élément, par la règle de la fiche (`blockedReason`) ; non lu ou non écrit, il n'est pas affirmé.
 */
import { formatDateFr } from '../../../core/domain/dates';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { plural } from '../../components/text';
import { useLateCount } from '../../components/late-days';
import { lateText } from '../../../core/domain/late-days';
import { Button } from '../../components/ui';
import { blockedReason } from '../projects/views/use-blocked-since';
import type { MyWorkRow } from './data';

/** Lignes montrées avant « Voir les N éléments ». */
export const BLOCKED_SHOWN = 3;

function BlockedLine({ row: { p, e }, today, onOpen }: { row: MyWorkRow; today: string; onOpen: (projectId: string, itemId: string) => void }) {
  const history = useQuery(() => call('history.list', { entityId: e.id, kinds: ['item'], limit: 50 }), [e.id, e.state], (n) => n.some((x) => x.entityId === e.id));
  const since = history.data && e.state ? blockedReason({ id: e.id, state: e.state }, history.data, today) : null;
  const countLate = useLateCount();
  return (
    <li className="my-work-blocked-line" data-item-ref={e.ref} data-today="blocked">
      <button type="button" className="link-button" onClick={() => onOpen(p.project.id, e.id)}>
        <span className="ref">{qualifiedRef(p.project, e.ref)}</span> {e.title}
      </button>
      {since?.text && <span className="my-work-blocked-reason">{since.text}</span>}
      <span className="small">
        {[
          p.project.name,
          e.assignee,
          since && since.days !== null ? (since.days === 0 ? 'bloqué depuis aujourd’hui' : `bloqué depuis ${plural(since.days, 'jour', 'jours')}`) : null,
          e.date && e.date < today ? lateText(countLate(e.date, today, e.assignee, p.project.id)).replace(/^E/, 'e') : e.date ? `échéance ${formatDateFr(e.date)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </li>
  );
}

export function BlockedSection({ rows, today, onOpen, onFull }: { rows: readonly MyWorkRow[]; today: string; onOpen: (projectId: string, itemId: string) => void; onFull: () => void }) {
  if (rows.length === 0) return null;
  return (
    <section className="my-work-blocked" aria-labelledby="my-work-blocked-title" data-cockpit="my-work-blocked">
      <span className="my-work-blocked-sign">
        <Sign kind="blocked" />
      </span>
      <div>
        <h2 id="my-work-blocked-title">{plural(rows.length, 'élément bloqué', 'éléments bloqués')}</h2>
        <ul className="plain-list">
          {rows.slice(0, BLOCKED_SHOWN).map((row) => (
            <BlockedLine key={row.e.id} row={row} today={today} onOpen={onOpen} />
          ))}
        </ul>
        {rows.length > BLOCKED_SHOWN && (
          <Button variant="ghost" size="sm" onClick={onFull}>
            Voir les {rows.length} éléments<span className="sr-only"> bloqués</span>
          </Button>
        )}
      </div>
    </section>
  );
}
