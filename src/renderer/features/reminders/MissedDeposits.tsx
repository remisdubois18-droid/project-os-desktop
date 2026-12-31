/** Rapports que Project OS n'a pas pu déposer tout seul (D-1545), dans « Rappels » : la personne les croit à leur place. */
import type { ReportDeposit } from '../../../core/contracts/api/portfolio-reports';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { formatDateTime } from '../../components/dates';
import { reportAnchor, type Route } from '../../shell/navigation';

const TITLE = 'Rapports non déposés';

export function useMissedDeposits(): ReportDeposit[] {
  const q = useQuery(() => call('portfolio.reportDeposits'), [], (n) => n.some((x) => x.entityKind === 'portfolio_report'));
  return (q.data ?? []).filter((d) => d.problem && !d.setAside);
}

export function MissedDeposits({ list, onOpen }: { list: ReportDeposit[]; onOpen(route: Route): void }) {
  if (list.length === 0) return null;
  return (
    <section className="reminders-group" aria-label={TITLE} data-testid="reminders-deposits">
      <h3>
        {TITLE} ({list.length})
      </h3>
      <ul className="reminders-list">
        {list.map((d) => (
          <li key={d.reportId}>
            <button type="button" className="reminders-line" onClick={() => onOpen({ kind: 'section', key: 'reports', anchor: reportAnchor(d.reportId) })}>
              {d.name}
              <span className="reminders-meta">
                Essai du {formatDateTime(d.problem!.at)}. {d.problem!.message}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
