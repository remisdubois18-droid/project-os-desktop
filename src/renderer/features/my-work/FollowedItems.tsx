/** « Fiches suivies » (D-1105) : ce que la personne garde à l'œil, avec ce que d'autres y ont changé depuis sa dernière ouverture. */
import { useState } from 'react';
import type { FollowedItem } from '../../../core/contracts/api/myday';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { formatDayOf, nearDay } from '../../components/dates';
import { plural } from '../../components/text';
import { Button, DashboardCard } from '../../components/ui';

export const FOLLOWS_TITLE = 'Fiches suivies';
const SHOWN = 6;

export function FollowedItems({ rows, today, onOpen }: { rows: readonly FollowedItem[]; today: string; onOpen: (projectId: string, itemId: string) => void }) {
  const [all, setAll] = useState(false);
  return (
    <DashboardCard title={FOLLOWS_TITLE} count={rows.length} testId="my-work-follows">
      <ul className="cockpit-list">
        {(all ? rows : rows.slice(0, SHOWN)).map((f) => (
          <li key={f.id} className="cockpit-entry" data-item-ref={f.ref}>
            <button type="button" className="link-button" onClick={() => onOpen(f.projectId, f.id)}>
              <span className="ref">{qualifiedRef({ code: f.projectCode }, f.ref)}</span> {f.title}
            </button>
            {f.news && <strong className="my-work-when">Du nouveau</strong>}
            <span className="small muted">
              {[f.projectName, f.closed ? 'terminé' : f.dueOn ? `échéance ${nearDay(f.dueOn, today)}` : null, f.news ? `${plural(f.news.count, 'changement', 'changements')}, le dernier ${f.news.by ? `par ${f.news.by} ` : ''}le ${formatDayOf(f.news.at)}` : null].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
        {!all && rows.length > SHOWN && (
          <li className="cockpit-entry">
            <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
              Voir les {rows.length} fiches<span className="sr-only"> suivies</span>
            </Button>
          </li>
        )}
      </ul>
    </DashboardCard>
  );
}
