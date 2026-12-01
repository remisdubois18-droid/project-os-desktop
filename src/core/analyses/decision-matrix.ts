/**
 * Matrice de décision (BAO-22, étape 1b) — emploi du score pondéré. **Aucun calcul de score ici** : le score est celui de
 * l'aide unique de BAO-17 (`src/core/domain/weighted-score.ts`, `weightedScores`, CH-12), importée et appelée avec les bornes
 * de la matrice en paramètres. Ce fichier ne fait que passer critères et options à l'aide, puis rattacher son résultat aux
 * libellés des options.
 *
 * **La matrice est une aide, jamais une décision** : rien n'est écrit, rien n'est « retenu » ; le résultat est calculé sur le
 * poste à chaque lecture, jamais stocké.
 */
import { weightedScores, type WeightedScoreOptions, type WeightedStatus } from '../domain/weighted-score';
import { MATRIX_SCORE_BOUNDS, MATRIX_WEIGHT_BOUNDS, type DecisionMatrixData } from './model';

/** Phrase unique de l'aide, lue par l'écran, les barres et le dossier imprimé (CH-12). */
export const MATRIX_AID_NOTE = 'Ce score aide à comparer ; il ne décide pas.';

/**
 * Paramètres passés à l'aide : bornes de BAO-17, note manquante → option « incomplète » (ni score ni rang, jamais 0),
 * égalités de compétition (1, 1, 3) avec une tolérance d'arrondi de calcul seulement.
 */
export const MATRIX_SCORE_OPTIONS: WeightedScoreOptions = {
  scoreBounds: { ...MATRIX_SCORE_BOUNDS },
  weightBounds: { ...MATRIX_WEIGHT_BOUNDS },
  missing: 'incomplete',
  ties: { mode: 'competition', epsilon: 1e-9 },
};

export interface MatrixOptionResult {
  id: string;
  label: string;
  /** `complete`, `incomplete` (une note au moins manque) ou `no_criteria` (aucun critère). */
  status: WeightedStatus;
  /** Pour cent du score maximal (0 à 100) ; null sans score. */
  score: number | null;
  rated: number;
  total: number;
  /** Rang proposé (1 = meilleur) ; null sans score. */
  rank: number | null;
  /** Rang partagé avec une autre option (« à égalité »). */
  tied: boolean;
}

export interface MatrixScoreResult {
  /** Une entrée par option, dans l'ordre de saisie. */
  rows: MatrixOptionResult[];
  /** Identifiants des options classées, du meilleur score au moins bon ; égalités dans l'ordre de saisie ; sans score exclues. */
  ranking: string[];
}

/** Score de chaque option par l'aide de BAO-17. Contenu supposé valide (schéma strict de `model.ts`). */
export function scoreDecisionMatrix(data: DecisionMatrixData): MatrixScoreResult {
  const computed = weightedScores(
    {
      criteria: data.criteria.map((c) => ({ key: c.id, weight: c.weight, direction: c.direction })),
      rows: data.options.map((o) => ({ key: o.id, scores: o.scores })),
    },
    MATRIX_SCORE_OPTIONS,
  );
  const labels = new Map(data.options.map((o) => [o.id, o.label]));
  return {
    rows: computed.rows.map((r) => ({ id: r.key, label: labels.get(r.key) ?? r.key, status: r.status, score: r.score, rated: r.rated, total: r.total, rank: r.rank, tied: r.tied })),
    ranking: computed.ranking,
  };
}
