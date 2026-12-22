/**
 * Matrice de décision dessinée en **grille colorée** (ANALYSES-DESSIN, étape AD-3 ; décision du 2026-11-27) : options en
 * lignes, critères en colonnes. La teinte d'une case suit la **valeur de la note dans le sens du critère**
 * (`(note − min) / (max − min)`, inversée pour « plus haut = moins bien »), **lue depuis l'aide unique** `weightedScores`
 * (`detail[].value`, `core/domain/weighted-score.ts`), jamais recalculée ici. La note reste écrite dans la case, le sens dans
 * l'en-tête de colonne ; note absente : case neutre « — ». Jetons `--analysis-…` (clair et sombre, `jetons.css`) ; la couleur
 * n'est jamais la seule information.
 */
import { MATRIX_SCORE_OPTIONS } from '../../../core/analyses/decision-matrix';
import { decisionMatrixSchema, MATRIX_DIRECTION_LABELS, type DecisionMatrixData } from '../../../core/analyses/model';
import { weightedScores } from '../../../core/domain/weighted-score';
import { cleanMatrix } from './analyses-text';

export const MATRIX_DRAWING_INVALID = 'Le dessin attend un contenu valide : voyez le tableau.';

/** Contenu validé : la saisie nettoyée comme à l'enregistrement (`cleanMatrix`), puis le schéma strict de BAO-22 ; sinon `null`. */
export function validatedMatrix(data: DecisionMatrixData): DecisionMatrixData | null {
  const parsed = decisionMatrixSchema.safeParse(cleanMatrix(data));
  return parsed.success ? parsed.data : null;
}

/** Nombre de teintes (de la moins bonne à la meilleure valeur). */
export const GRID_STEPS = 5;

export interface GridCell {
  criterionId: string;
  /** Note écrite ; `null` : non notée. */
  score: number | null;
  /** Valeur de l'aide (0 à 1, sens compris) ; `null` : non notée. */
  value: number | null;
  /** Teinte 1 (moins bien) à `GRID_STEPS` (mieux) ; `null` : case neutre. */
  step: number | null;
}

export interface GridModel {
  columns: { id: string; label: string; direction: string; weight: number }[];
  rows: { id: string; label: string; cells: GridCell[] }[];
}

/** Teinte d'une valeur de l'aide. */
export const stepOf = (value: number) => 1 + Math.round(Math.min(1, Math.max(0, value)) * (GRID_STEPS - 1));

/** Modèle de la grille : valeurs lues dans le détail de `weightedScores`, avec les paramètres de la matrice. */
export function matrixGridModel(data: DecisionMatrixData): GridModel {
  const computed = weightedScores(
    {
      criteria: data.criteria.map((c) => ({ key: c.id, weight: c.weight, direction: c.direction })),
      rows: data.options.map((o) => ({ key: o.id, scores: o.scores })),
    },
    MATRIX_SCORE_OPTIONS,
  );
  return {
    columns: data.criteria.map((c, i) => ({ id: c.id, label: c.label.trim() || `Critère ${i + 1}`, direction: MATRIX_DIRECTION_LABELS[c.direction], weight: c.weight })),
    rows: data.options.map((o, i) => ({
      id: o.id,
      label: o.label.trim() || `Option ${i + 1}`,
      cells: computed.rows[i]!.detail.map((d) => ({ criterionId: d.criterion, score: d.score, value: d.value, step: d.value === null ? null : stepOf(d.value) })),
    })),
  };
}

export function MatrixGrid({ data }: { data: DecisionMatrixData }) {
  const grid = matrixGridModel(data);
  return (
    <div className="table-wrap" data-matrice="grille">
      <table className="analyses-table analyses-dessin-grid">
        <caption>Grille des notes : plus la case est foncée, meilleure est la note dans le sens du critère</caption>
        <thead>
          <tr>
            <th scope="col">Option</th>
            {grid.columns.map((c) => (
              <th key={c.id} scope="col">
                {`${c.label} (poids ${c.weight}, ${c.direction})`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.label}</th>
              {r.cells.map((cell) => (
                <td key={cell.criterionId} className={`analyses-num analyses-dessin-cell analyses-dessin-step-${cell.step ?? 0}`} data-teinte={cell.step ?? 0}>
                  {cell.score === null ? '—' : String(cell.score)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
