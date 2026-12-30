/** « Confié par vos collègues » (D-540) : parmi les éléments ouverts à votre nom, ceux que quelqu'un d'autre de l'équipe vous a donnés, le plus récent d'abord. */
import { useState } from 'react';
import type { TeamHandedOver } from '../../../core/contracts/api/team-life';
import { formatDateFr } from '../../../core/domain/dates';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { formatDayOf } from '../../components/dates';
import { Button, DashboardCard } from '../../components/ui';
import { scopeWork, workRows, type MyWork, type MyWorkRow } from './data';

export const HANDED_TITLE = 'Confié par vos collègues';
const SHOWN = 6;
/** Borne de l'appel (`team.handedOver`). */
const ASKED = 500;

export interface HandedRow extends MyWorkRow {
  by: string | null;
  at: string;
}

/** Réunit les éléments et ce que l'historique en dit. */
export function handedRows(rows: readonly MyWorkRow[], handed: readonly TeamHandedOver[]): HandedRow[] {
  const byId = new Map(rows.map((r) => [r.e.id, r]));
  return handed.flatMap(({ itemId, by, at }) => (byId.has(itemId) ? [{ ...byId.get(itemId)!, by, at }] : [])).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
/** Éléments ouverts de la personne de l'écran, chacun une fois. */
function ownRows(work: MyWork): MyWorkRow[] {
  const mine = scopeWork(work, 'mine');
  const found = new Map<string, MyWorkRow>();
  for (const kind of ['open', 'blocked'] as const) for (const row of workRows(mine, kind)) found.set(row.e.id, row);
  return [...found.values()].slice(0, ASKED);
}

/** Vide sans équipe. Une lecture en échec ne montre rien : ces éléments sont aussi dans les autres listes de l'écran. */
export function useHandedOver(work: MyWork | undefined): HandedRow[] {
  const name = work?.me?.name ?? '';
  const rows = work && name !== '' ? ownRows(work) : [];
  const itemIds = rows.map((r) => r.e.id);
  const q = useQuery<TeamHandedOver[]>(() => (itemIds.length === 0 ? Promise.resolve([]) : call('team.handedOver', { name, itemIds })), [name, itemIds.join(' ')], (n) => n.some((x) => x.entityKind === 'item'), { everyMs: 1_000 });
  return handedRows(rows, q.data ?? []);
}

export function HandedOver({ rows, onOpen }: { rows: readonly HandedRow[]; onOpen: (projectId: string, itemId: string) => void }) {
  const [all, setAll] = useState(false);
  return (
    <DashboardCard title={HANDED_TITLE} count={rows.length} testId="my-work-handed">
      <ul className="cockpit-list">
        {(all ? rows : rows.slice(0, SHOWN)).map(({ p, e, by, at }) => (
          <li key={e.id} className="cockpit-entry" data-item-ref={e.ref}>
            <button type="button" className="link-button" onClick={() => onOpen(p.project.id, e.id)}>
              <span className="ref">{qualifiedRef(p.project, e.ref)}</span> {e.title}
            </button>
            <span className="small muted">
              {[`par ${by ?? 'une personne de l’équipe'}, le ${formatDayOf(at)}`, e.date ? `${e.dateLabel ? `${e.dateLabel} :` : 'échéance'} ${formatDateFr(e.date)}` : null].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
        {!all && rows.length > SHOWN && (
          <li className="cockpit-entry">
            <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
              Voir les {rows.length} éléments<span className="sr-only"> confiés</span>
            </Button>
          </li>
        )}
      </ul>
    </DashboardCard>
  );
}
