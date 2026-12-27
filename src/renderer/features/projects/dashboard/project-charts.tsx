/** Graphiques du tableau de bord d'un projet (D-699) : lus en une fois, chacun montré dans son encart ; un clic ouvre les lignes d'une valeur. */
import { useState, type ReactNode } from 'react';
import type { ProjectChart } from '../../../../core/contracts/api/portfolio-reports';
import { widgetTitle } from '../../../../core/portfolio/reporting';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { READ_LOADING, ReadFailed } from '../../../components/query-state';
import { RowsDialog } from '../../../components/report/RowsDialog';
import { WidgetCard } from '../../../components/report/WidgetCard';

export interface ChartCard {
  id: string;
  chart: ProjectChart;
}

interface Target {
  chart: ProjectChart;
  group?: string | undefined;
  split?: string | undefined;
}

export function useProjectCharts(projectId: string, today: string, cards: readonly ChartCard[]): { render: (card: ChartCard, wide: boolean, room: number | null) => ReactNode; dialog: ReactNode } {
  const [rows, setRows] = useState<Target | null>(null);
  const run = useQuery(
    async () => (cards.length === 0 ? null : { of: cards, ...(await call('portfolio.projectCharts', { projectId, today, charts: cards.map((c) => c.chart) })) }),
    [projectId, today, JSON.stringify(cards)],
    (n) => n.some((x) => x.projectId === projectId),
  );
  return {
    render: ({ id, chart }, wide, room) => {
      // Le résultat reste avec les réglages qui l'ont donné ; deux graphiques peuvent porter le même identifiant, l'un de la méthode, l'autre à la personne.
      const at = run.data?.of.findIndex((c) => c.id === id) ?? -1;
      if (run.data && at >= 0 && !run.error) {
        const { chart: of } = run.data.of[at]!;
        const result = run.data.widgets[at]!;
        return (
          <WidgetCard
            widget={of}
            result={result}
            currency={run.data.currency}
            wide={wide}
            room={room}
            onPick={(i) => setRows({ chart: of, group: result.groups[i]?.key })}
            onRows={of.source === 'projects' ? undefined : (group, split) => setRows({ chart: of, group, split })}
          />
        );
      }
      return (
        <section className="report-card" aria-label={widgetTitle(chart)}>
          <h2>{widgetTitle(chart)}</h2>
          {run.error ? <ReadFailed what="ce graphique" error={run.error} onRetry={run.reload} testId="graphique-non-lu" /> : <p className="muted small">{READ_LOADING}</p>}
        </section>
      );
    },
    dialog: rows && (
      <RowsDialog
        read={() => call('portfolio.projectChartRows', { projectId, today, chart: rows.chart, ...(rows.group === undefined ? {} : { group: rows.group }), ...(rows.split === undefined ? {} : { split: rows.split }) })}
        readKey={JSON.stringify([projectId, today, rows])}
        currency={run.data?.currency ?? '€'}
        onClose={() => setRows(null)}
      />
    ),
  };
}
