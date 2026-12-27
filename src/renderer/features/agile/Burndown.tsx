/**
 * Burndown d'un sprint dans l'onglet « Suivi des sprints » (BAO-19, étape 3). Courbe des points restants jour par jour et ligne
 * idéale en pointillé (enveloppe `Chart` de BAO-6, forme `line`), tableau équivalent et phrase écrite par le produit. Lecture
 * par `loadBurndownData` : sur une copie partielle, une phrase le dit et rien n'est appelé.
 */
import { useMemo } from 'react';
import type { CarriedItem } from '../../../core/agile/carried';
import type { AgileConfig } from '../../../core/agile/config';
import { computeBurndown, type BurndownResult } from '../../../core/agile/burndown';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { isWorkday } from '../../../core/domain/workdays';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { ErrorBanner, Spinner } from '../../components/ui';
import { loadTeamCalendar } from '../projects/views/use-plan-days';
import { BURNDOWN_PARTIAL_COPY, BURNDOWN_TOO_LONG, burndownSentence } from './agile-texts';
import { burndownRefresh, loadBurndownData, type BurndownData, type BurndownDeps } from './burndown-load';

/** Dépendances réelles du chargement (essai : `tests/unit-web/bao19-burndown-cablage.test.ts`). */
export const BURNDOWN_DEPS: BurndownDeps = {
  listHistory: (params) => call('history.list', params),
  loadTeamCalendar: async (projectId) => {
    const team = await loadTeamCalendar(projectId);
    return team ? (iso: string) => isWorkday(team.calendar, iso) : null;
  },
};

/** Chargement du burndown : rien n'est appelé pour un sprint sans dates ou aux dates inversées ; la copie partielle est transmise. */
export function fetchBurndown(projectId: string, copy: boolean, start: string | null, status: BurndownResult['status'], deps: BurndownDeps = BURNDOWN_DEPS): Promise<BurndownData | null> {
  return start && status !== 'no-dates' && status !== 'invalid-dates' ? loadBurndownData(projectId, copy, start, deps) : Promise.resolve(null);
}

const WEEKDAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' });
function dayLabel(iso: string): string {
  return `${WEEKDAY.format(new Date(`${iso}T12:00:00Z`))} ${formatDateFr(iso).slice(0, 5)}`;
}

export function burndownChartModel(r: BurndownResult, name: string, unit: string): ChartModel {
  return {
    title: `Burndown de ${name} (${unit} restants)`,
    categoryHeader: 'Jour',
    categoryNoun: ['jour', 'jours'],
    categories: r.days.map((d) => dayLabel(d.date)),
    series: [
      { key: 'restant', label: 'Restant', tone: 'actual', shape: 'line', values: r.days.map((d) => d.remaining) },
      { key: 'ideal', label: 'Ligne idéale', tone: 'planned', shape: 'line', dashed: true, values: r.days.map((d) => d.ideal) },
    ],
    unit: { kind: 'count', label: unit },
    missing: r.days.map((d) => (d.remaining === null ? 'À venir' : null)),
  };
}

export function Burndown({ projectId, copy, def, config, sprint, items, carried, name }: { projectId: string; copy: boolean; def: MethodDefinition; config: AgileConfig; sprint: Item; items: readonly Item[]; carried?: readonly CarriedItem[] | undefined; name: string }) {
  const probe = computeBurndown({ def, config, sprint, items, events: [], today: toIsoDate(new Date()), isWorkday: null });
  const start = probe.start;
  const data = useQuery(() => fetchBurndown(projectId, copy, start, probe.status), [projectId, copy, start, probe.status], burndownRefresh(projectId));
  const result = useMemo(() => {
    const d = data.data;
    return d && d.kind === 'ok' ? computeBurndown({ def, config, sprint, items, ...(carried ? { carried } : {}), events: d.events, today: toIsoDate(new Date()), isWorkday: d.isWorkday }) : null;
  }, [data.data, def, config, sprint, items, carried]);

  if (probe.status === 'no-dates') return <p className="muted" data-agile="burndown-phrase">Burndown indisponible : le sprint n’a pas de date de début ou de fin.</p>;
  if (probe.status === 'invalid-dates') return <p className="muted" data-agile="burndown-phrase">Burndown indisponible : la fin du sprint précède son début.</p>;
  if (data.error) return <ErrorBanner error={data.error} />;
  if (!data.data) return <Spinner label="Lecture de l’historique du sprint…" />;
  if (data.data.kind === 'partial-copy') return <p className="muted" data-agile="burndown-phrase">{BURNDOWN_PARTIAL_COPY}</p>;
  if (data.data.kind === 'too-long') return <p className="muted" data-agile="burndown-phrase">{BURNDOWN_TOO_LONG}</p>;
  if (!result) return null;
  if (result.status === 'no-days') return <p className="muted" data-agile="burndown-phrase">Burndown indisponible : aucun jour de travail de l’équipe entre le début et la fin du sprint.</p>;
  return (
    <>
      <Chart model={burndownChartModel(result, name, config.unit)} name="agile-burndown" height={280} />
      <p data-agile="burndown-phrase">{burndownSentence(result, name, config.unit, formatDateFr)}</p>
    </>
  );
}
