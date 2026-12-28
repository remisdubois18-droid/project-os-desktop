/** Courbe du prévu face au fait (D-780) : combien de lignes devaient avoir passé une étape, et combien l'ont passée. */
import { useMemo, useState } from 'react';
import { curveGap, rolloutCurve, type RolloutCurve as Curve, type RolloutRow } from '../../../core/rollout/compute';
import type { RolloutGrid } from '../../../core/rollout/config';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { plural } from '../../components/text';

const HEADERS = { day: ['Jour', 'jour', 'jours'], week: ['Semaine du', 'semaine', 'semaines'], month: ['Mois', 'mois', 'mois'] } as const;

export function curveModel(curve: Curve, what: string): ChartModel {
  const [header, one, many] = HEADERS[curve.unit];
  return {
    title: `Prévu et fait : ${what}`,
    categoryHeader: header,
    categoryNoun: [one, many],
    categories: curve.points.map((p) => p.label),
    series: [
      { key: 'prevu', label: 'Prévu', tone: 'planned', shape: 'line', dashed: true, values: curve.points.map((p) => p.planned) },
      { key: 'fait', label: 'Fait', tone: 'actual', shape: 'line', values: curve.points.map((p) => p.done) },
    ],
    unit: { kind: 'count', label: 'lignes', one: 'ligne' },
    whole: true,
    manyCategories: curve.points.length > 16,
    missing: curve.points.map((p) => (p.done === null ? 'À venir' : null)),
  };
}

/** « Aujourd'hui, 12 lignes devaient être finies : 9 le sont, 3 de moins que prévu. » */
export function gapSentence(gap: { planned: number; done: number }): string {
  const diff = gap.done - gap.planned;
  const how = diff === 0 ? 'comme prévu' : `${Math.abs(diff)} de ${diff < 0 ? 'moins' : 'plus'} que prévu`;
  return `À ce jour, prévu : ${plural(gap.planned, 'ligne', 'lignes', 'aucune ligne')}. Fait : ${plural(gap.done, 'ligne', 'lignes', 'aucune ligne')}, ${how}.`;
}

export function RolloutCurve({ rows, grid, today }: { rows: readonly RolloutRow[]; grid: RolloutGrid; today: string }) {
  const [step, setStep] = useState('');
  const chosen = grid.steps.find((s) => s.key === step);
  const key = chosen?.key ?? null;
  const curve = useMemo(() => rolloutCurve(rows, key, today), [rows, key, today]);
  return (
    <section className="rollout-curve" aria-labelledby="rollout-curve-title" data-rollout="courbe">
      <div className="section-header">
        <h3 id="rollout-curve-title">Prévu et fait</h3>
        <label className="rollout-tool">
          Suivre
          <select value={step} onChange={(e) => setStep(e.target.value)}>
            <option value="">Les lignes finies</option>
            {grid.steps.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {curve === null ? (
        <p className="muted">Notez une date prévue ou une étape faite : la courbe se dessine alors.</p>
      ) : (
        <>
          <Chart model={curveModel(curve, chosen ? `« ${chosen.label} »` : 'lignes finies')} name="rollout-courbe" height={280} />
          <p data-rollout="ecart">{gapSentence(curveGap(rows, key, today))}</p>
          {curve.unplanned + curve.undated + curve.far > 0 && (
            <p className="muted small">
              {curve.unplanned > 0 && <>{plural(curve.unplanned, 'ligne n’a pas', 'lignes n’ont pas')} de date prévue à la dernière étape. </>}
              {curve.undated > 0 && <>{plural(curve.undated, 'ligne finie est absente', 'lignes finies sont absentes')} de « Fait » : une étape n’a pas sa date. </>}
              {curve.far > 0 && <>{plural(curve.far, 'ligne a une date', 'lignes ont une date')} à plus de dix ans : elle n’est pas dessinée.</>}
            </p>
          )}
        </>
      )}
    </section>
  );
}
