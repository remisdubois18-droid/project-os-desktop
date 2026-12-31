/** « Créés et terminés par mois » (D-1551) : ce qui entre et ce qui sort, sur douze mois au plus, pour tous les éléments à livrer ou un seul type. */
import { useMemo, useState } from 'react';
import { flowItems } from '../../../core/agile/burnup';
import type { BurndownEvent } from '../../../core/agile/burndown';
import type { AgileConfig } from '../../../core/agile/config';
import { FLOW_MONTHS, monthlyFlow } from '../../../core/domain/board-flow';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { Chart } from '../../components/chart/Chart';
import { monthlyChartModel } from '../../components/chart/monthly';
import { isCopy } from '../projects/copy-text';
import type { ProjectContext } from '../types';
import { monthlySentence } from './agile-texts';
import { HistoryCurve } from './HistoryCurve';

/** Premier jour du plus ancien mois montré. */
export function monthsStart(today: string): string {
  const n = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - FLOW_MONTHS;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}-01`;
}

export function ItemsPerMonth({ ctx, config }: { ctx: ProjectContext; config: AgileConfig }) {
  const def = ctx.method.definition;
  const [chosen, setChosen] = useState('');
  const present = config.items.filter((c) => ctx.items.some((i) => i.typeKey === c.typeKey));
  if (present.length === 0) return null;
  const typeKey = present.some((c) => c.typeKey === chosen) ? chosen : '';
  const choice = present.length > 1 && (
    <div className="studio-label">
      <label htmlFor="agile-mois-type">Éléments comptés</label>
      <select id="agile-mois-type" value={typeKey} onChange={(e) => setChosen(e.target.value)}>
        <option value="">Tous</option>
        {present.map((c) => (
          <option key={c.typeKey} value={c.typeKey}>
            {findType(def, c.typeKey)?.pluralLabel ?? findType(def, c.typeKey)?.label ?? c.typeKey}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <section aria-label="Créés et terminés par mois">
      <HistoryCurve title="Créés et terminés par mois" name="mois" projectId={ctx.project.id} copy={isCopy(ctx.project)} start={monthsStart(toIsoDate(new Date()))} controls={choice}>
        {(events) => <Months ctx={ctx} types={typeKey ? [typeKey] : present.map((c) => c.typeKey)} events={events} />}
      </HistoryCurve>
    </section>
  );
}

function Months({ ctx, types, events }: { ctx: ProjectContext; types: string[]; events: readonly BurndownEvent[] }) {
  const def = ctx.method.definition;
  const today = toIsoDate(new Date());
  const wanted = types.join(' ');
  const flow = useMemo(() => {
    const keys = new Set(wanted.split(' '));
    return monthlyFlow(flowItems(ctx.items.filter((i) => keys.has(i.typeKey)), events), (state, card) => stateCategory(def, card.typeKey, state), today);
  }, [def, ctx.items, events, wanted, today]);
  return (
    <>
      <Chart model={monthlyChartModel(flow, 'Éléments créés et terminés par mois', { kind: 'count', label: 'éléments', one: 'élément' })} name="agile-mois" height={240} />
      <p data-agile="mois-phrase">{monthlySentence(flow)}</p>
      <p className="muted small">Un élément rouvert ne compte que par sa dernière fin. Les éléments annulés ou mis à la corbeille ne comptent pas.</p>
    </>
  );
}
