/** « Travail fait et prévu » d'une version (D-1550), sous le tableau des versions : deux courbes, leur tableau et une phrase. */
import { useMemo, useState } from 'react';
import { computeBurnup, type Burnup } from '../../../core/agile/burnup';
import type { BurndownEvent } from '../../../core/agile/burndown';
import type { AgileConfig } from '../../../core/agile/config';
import type { VersionTotals } from '../../../core/agile/versions';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr, localDay, toIsoDate } from '../../../core/domain/dates';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { MoreHelp } from '../../components/MoreHelp';
import { isCopy } from '../projects/copy-text';
import type { ProjectContext } from '../types';
import { burnupSentence, sprintName } from './agile-texts';
import { HistoryCurve } from './HistoryCurve';

export function burnupChartModel({ points }: Burnup, name: string, unit: string): ChartModel {
  return {
    title: `Travail fait et prévu de ${name} (${unit})`,
    categoryHeader: 'Jour',
    categoryNoun: ['jour', 'jours'],
    categories: points.map((p) => formatDateFr(p.date)),
    series: [
      { key: 'fait', label: 'Fait', tone: 'actual', shape: 'line', values: points.map((p) => p.done) },
      { key: 'prevu', label: 'Prévu', tone: 'planned', shape: 'line', dashed: true, values: points.map((p) => p.planned) },
    ],
    unit: { kind: 'count', label: unit },
    manyCategories: true,
  };
}

/** Version montrée au départ : la prochaine à livrer qui contient quelque chose, sinon la dernière. */
export const firstVersion = (versions: readonly VersionTotals[]): VersionTotals | undefined => versions.find((v) => v.category !== 'done' && v.category !== 'cancelled' && v.items.length > 0) ?? versions.at(-1);

export function VersionBurnup({ ctx, config, versions }: { ctx: ProjectContext; config: AgileConfig; versions: readonly VersionTotals[] }) {
  const [chosen, setChosen] = useState('');
  const shown = versions.find((v) => v.id === chosen) ?? firstVersion(versions);
  const version = shown && ctx.items.find((i) => i.id === shown.id);
  if (!shown || !version) return null;
  const choice = versions.length > 1 && (
    <div className="studio-label">
      <label htmlFor="agile-burnup-version">Version de la courbe</label>
      <select id="agile-burnup-version" value={shown.id} onChange={(e) => setChosen(e.target.value)}>
        {versions.map((v) => (
          <option key={v.id} value={v.id}>
            {sprintName(v)}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <HistoryCurve title="Travail fait et prévu, au fil des jours" name="burnup" projectId={ctx.project.id} copy={isCopy(ctx.project)} start={localDay(version.createdAt)} controls={choice}>
      {(events) => <Curve ctx={ctx} config={config} version={version} name={sprintName(shown)} events={events} />}
    </HistoryCurve>
  );
}

function Curve({ ctx, config, version, name, events }: { ctx: ProjectContext; config: AgileConfig; version: Item; name: string; events: readonly BurndownEvent[] }) {
  const def = ctx.method.definition;
  const today = toIsoDate(new Date());
  const burnup = useMemo(() => computeBurnup({ def, config, version, items: ctx.items, events, today }), [def, config, version, ctx.items, events, today]);
  return (
    <>
      {burnup.points.length > 1 && burnup.points.some((p) => p.planned > 0) && <Chart model={burnupChartModel(burnup, name, config.unit)} name="agile-burnup" height={280} />}
      <p data-agile="burnup-phrase">{burnupSentence(burnup.points, burnup.withoutPoints, config.unit)}</p>
      <MoreHelp label="Comment lire cette courbe" testId="burnup-aide">
        <ul>
          <li>« Prévu » monte quand du travail est ajouté à la version, et descend quand on en retire ou qu’on en annule.</li>
          <li>« Fait » monte quand un élément est terminé. La version est finie quand les deux courbes se rejoignent.</li>
          <li>Les points sont ceux d’aujourd’hui. Un élément mis à la corbeille n’est pas compté.</li>
        </ul>
      </MoreHelp>
    </>
  );
}
