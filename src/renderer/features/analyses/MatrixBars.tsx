/**
 * Matrice de décision dessinée en **barres des scores** (ANALYSES-DESSIN, étape AD-3 ; décision du 2026-11-27). Enveloppe de
 * BAO-6 (`components/chart/Chart.tsx`, CH-12) ; le score est celui de l'aide unique de BAO-17 (`weightedScores`, par
 * `scoreDecisionMatrix`), en pour cent du score maximal, sens du critère déjà compté par l'aide. Le modèle a la même forme que
 * `scoreChartModel` (`features/portfolio/priorities/model.ts`, BAO-17) : `unit: { kind: 'percent' }`, `horizontal: true`,
 * `missing` qui reprend le texte du tableau pour une option sans score (jamais 0). **Ce score aide à comparer ; il ne décide pas.**
 */
import type { MatrixScoreResult, MatrixOptionResult } from '../../../core/analyses/decision-matrix';
import { plural } from '../../../core/domain/text';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { MATRIX_AID_NOTE, scoreText } from './analyses-text';

/** Ordre du tableau du résultat : rang proposé (égalités dans l'ordre de saisie), puis les options sans score. */
export function resultOrder(result: MatrixScoreResult): MatrixOptionResult[] {
  const ranked = new Set(result.ranking);
  const byId = new Map(result.rows.map((r) => [r.id, r]));
  return [...result.ranking.map((id) => byId.get(id)!), ...result.rows.filter((r) => !ranked.has(r.id))];
}

const stateText = (r: MatrixOptionResult) => (r.status === 'complete' ? 'Complète' : r.status === 'incomplete' ? `Incomplète : ${plural(r.rated, 'note', 'notes')} sur ${r.total}` : 'Aucun critère');
const rankText = (r: MatrixOptionResult) => (r.rank === null ? null : `Rang proposé : ${r.tied ? `${r.rank} (à égalité)` : String(r.rank)}`);

/** Modèle du graphique : une barre par option, valeur = score de l'aide ; option sans score : texte du tableau. */
export function matrixBarsModel(result: MatrixScoreResult, labelOf: (id: string) => string): ChartModel {
  const rows = resultOrder(result);
  return {
    title: 'Score pondéré par option',
    categoryHeader: 'Option',
    categoryNoun: ['option', 'options'],
    categories: rows.map((r) => labelOf(r.id)),
    series: [{ key: 'score', label: 'Score (pour cent du score maximal)', tone: 'progress', values: rows.map((r) => r.score) }],
    unit: { kind: 'percent' },
    horizontal: true,
    missing: rows.map((r) => (r.score === null ? scoreText(r.score) : null)),
    notes: rows.map((r) => rankText(r) ?? stateText(r)),
  };
}

export function MatrixBars({ result, labelOf }: { result: MatrixScoreResult; labelOf: (id: string) => string }) {
  const model = matrixBarsModel(result, labelOf);
  return (
    <div className="analyses-dessin-bars" data-matrice="barres">
      <p className="analyses-matrix-aid" role="note" data-matrice="aide-barres">
        <strong>{MATRIX_AID_NOTE}</strong>
      </p>
      <Chart model={model} name="matrice-scores" height={Math.max(140, 48 + model.categories.length * 30)} />
    </div>
  );
}
