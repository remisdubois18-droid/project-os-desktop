/**
 * Contenu d'une matrice de décision (BAO-22, étape 1b) : des critères (nom, poids, sens), des options et une note par option et
 * par critère, puis le résultat : score pondéré et rang proposé, calculés **sur le poste par l'aide de BAO-17**
 * (`scoreDecisionMatrix`, qui appelle `core/domain/weighted-score.ts`) ; aucun calcul de score ici. Montrée en **tableaux**
 * (question 1 au propriétaire).
 *
 * **La matrice est une aide, jamais une décision** : l'écran le dit à côté du score ; aucune option n'est « retenue » ni mise en
 * avant ; aucun bouton « Décider » ; rien n'est écrit dans le registre des décisions. Aucun appel au noyau depuis ce contenu.
 */
import { trackedItems, vatOf } from '../../../core/vat';
import { useMemo, type ReactNode } from 'react';
import { scoreDecisionMatrix, type MatrixScoreResult } from '../../../core/analyses/decision-matrix';
import {
  MATRIX_CRITERIA_MAX,
  MATRIX_DIRECTION_LABELS,
  MATRIX_DIRECTIONS,
  MATRIX_OPTIONS_MAX,
  MATRIX_SCORE_BOUNDS,
  MATRIX_WEIGHT_BOUNDS,
  type DecisionMatrixCriterion,
  type DecisionMatrixData,
  type DecisionMatrixOption,
  type MatrixDirection,
} from '../../../core/analyses/model';
import { stateCategory } from '../../../core/domain/method-model';
import { plural } from '../../../core/domain/text';
import { resolveProcurementConfig } from '../../../core/procurement/config';
import { PRICE_CRITERION_ID, PRICE_NOTES_RULE, withPriceNotes } from '../../../core/procurement/offers';
import { Button } from '../../components/ui';
import type { ProjectContext } from '../types';
import { MATRIX_AID_NOTE, MATRIX_EMPTY, MATRIX_MISSING_NOTE, MATRIX_NOT_A_DECISION, MATRIX_RULE_NOTE, nextMatrixId, scoreText } from './analyses-text';
import { AnalysisViewToggle, useAnalysisView } from './AnalysisViewToggle';
import { MatrixBars } from './MatrixBars';
import { MATRIX_DRAWING_INVALID, MatrixGrid, validatedMatrix } from './MatrixGrid';

interface Props {
  data: DecisionMatrixData;
  editable: boolean;
  onChange: (d: DecisionMatrixData) => void;
  ctx: ProjectContext;
}

const range = (b: { min: number; max: number }) => Array.from({ length: b.max - b.min + 1 }, (_, i) => b.min + i);
const criterionName = (c: DecisionMatrixCriterion, i: number) => c.label.trim() || `critère ${i + 1}`;
const optionName = (o: DecisionMatrixOption, i: number) => o.label.trim() || `option ${i + 1}`;
const criterionHead = (c: DecisionMatrixCriterion, i: number) => `${c.label.trim() || `Critère ${i + 1}`} (poids ${c.weight}, ${MATRIX_DIRECTION_LABELS[c.direction]})`;

/** Résultat de l'aide ; une saisie hors bornes (impossible par les listes) donne une phrase plutôt qu'une erreur. */
function useScores(data: DecisionMatrixData): MatrixScoreResult | null {
  return useMemo(() => {
    try {
      return scoreDecisionMatrix(data);
    } catch {
      return null;
    }
  }, [data]);
}

/** Note du prix tirée des montants des devis comparés (D-797) ; rien pour une matrice qui ne vient pas des achats. Un devis écarté ne compte pas. */
function PriceNotes({ ctx, data, onChange }: Pick<Props, 'ctx' | 'data' | 'onChange'>) {
  const def = ctx.method?.definition;
  const quotes = useMemo(() => new Map((def ? (resolveProcurementConfig(def).config?.pieces ?? []) : []).filter((p) => p.kind === 'quote').map((p) => [p.typeKey, p.amountField])), [def]);
  if (!def || quotes.size === 0) return null;
  // Tous dans la même base, HT ou TTC (D-1151).
  const items = trackedItems(def, ctx.items, vatOf(ctx.project.fields));
  const amounts = data.options.flatMap((o) => {
    const item = items.find((i) => i.id === o.id);
    const field = item && quotes.get(item.typeKey);
    const amount = field && stateCategory(def, item.typeKey, item.state) !== 'cancelled' ? item.fields[field] : null;
    return typeof amount === 'number' ? [{ id: o.id, amount }] : [];
  });
  if (amounts.length < 2) return null;
  return (
    <p className="small analyses-row" data-matrice="prix">
      <Button size="sm" onClick={() => onChange(withPriceNotes(data, amounts))}>
        Noter le prix d’après les montants
      </Button>
      <span className="muted">{PRICE_NOTES_RULE}</span>
    </p>
  );
}

export function DecisionMatrixContent({ data, editable, onChange, ctx }: Props) {
  const result = useScores(data);
  const ids = [...data.criteria.map((c) => c.id), ...data.options.map((o) => o.id)];
  const setCriterion = (i: number, c: DecisionMatrixCriterion) => onChange({ ...data, criteria: data.criteria.map((x, k) => (k === i ? c : x)) });
  const setOption = (i: number, o: DecisionMatrixOption) => onChange({ ...data, options: data.options.map((x, k) => (k === i ? o : x)) });
  const removeCriterion = (i: number) => {
    const gone = data.criteria[i]!.id;
    onChange({
      criteria: data.criteria.filter((_, k) => k !== i),
      options: data.options.map((o) => ({ ...o, scores: Object.fromEntries(Object.entries(o.scores).filter(([key]) => key !== gone)) })),
    });
  };
  const setScore = (oi: number, criterionId: string, raw: string) => {
    const o = data.options[oi]!;
    const scores = { ...o.scores };
    if (raw === '') delete scores[criterionId];
    else scores[criterionId] = Number(raw);
    setOption(oi, { ...o, scores });
  };
  const empty = data.criteria.length === 0 && data.options.length === 0;
  // Vue dessinée (ANALYSES-DESSIN) : depuis le contenu validé seulement ; chaque dessin remplace en lecture le tableau qu'il montre.
  const viewState = useAnalysisView();
  const drawn = viewState.view.decision_matrix === 'drawing' ? viewState.view.matrixDrawing : null;
  const valid = useMemo(() => (drawn === null ? null : validatedMatrix(data)), [drawn, data]);
  const invalidDrawing = drawn !== null && valid === null ? <p className="muted" role="status" data-matrice="dessin-refuse">{MATRIX_DRAWING_INVALID}</p> : null;
  const grid = drawn === 'grid' && valid !== null && valid.criteria.length > 0 && valid.options.length > 0 ? <MatrixGrid data={valid} /> : null;
  const bars = drawn === 'bars' && valid !== null ? <MatrixBars result={scoreDecisionMatrix(valid)} labelOf={(id) => { const i = valid.options.findIndex((o) => o.id === id); return valid.options[i]?.label || `Option ${i + 1}`; }} /> : null;

  return (
    <div className="analyses-matrix" data-analyses="matrice">
      <AnalysisViewToggle kind="decision_matrix" state={viewState} />
      {invalidDrawing}
      {empty && <p className="muted">{MATRIX_EMPTY}</p>}
      {editable && (
        <section className="analyses-matrix-edit" aria-label="Critères">
          <h3>Critères</h3>
          <ul className="analyses-lines">
            {data.criteria.map((c, i) => (
              <li key={c.id} className="analyses-row" data-matrice-critere={c.id}>
                <input aria-label={`Nom du critère ${i + 1}`} value={c.label} maxLength={500} onChange={(e) => setCriterion(i, { ...c, label: e.target.value })} />
                <select aria-label={`Poids de ${criterionName(c, i)}`} value={String(c.weight)} onChange={(e) => setCriterion(i, { ...c, weight: Number(e.target.value) })}>
                  {range(MATRIX_WEIGHT_BOUNDS).map((w) => (
                    <option key={w} value={String(w)}>
                      {`poids ${w}`}
                    </option>
                  ))}
                </select>
                <select aria-label={`Sens de ${criterionName(c, i)}`} value={c.direction} onChange={(e) => setCriterion(i, { ...c, direction: e.target.value as MatrixDirection })}>
                  {MATRIX_DIRECTIONS.map((d) => (
                    <option key={d} value={d}>
                      {MATRIX_DIRECTION_LABELS[d]}
                    </option>
                  ))}
                </select>
                <Button size="sm" onClick={() => removeCriterion(i)}>
                  {`Retirer le critère ${criterionName(c, i)}`}
                </Button>
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            disabled={data.criteria.length >= MATRIX_CRITERIA_MAX}
            onClick={() => onChange({ ...data, criteria: [...data.criteria, { id: nextMatrixId('c', ids), label: '', weight: MATRIX_WEIGHT_BOUNDS.min, direction: 'higher_better' }] })}
          >
            Ajouter un critère
          </Button>
          <h3>Options</h3>
          <ul className="analyses-lines">
            {data.options.map((o, i) => (
              <li key={o.id} className="analyses-row" data-matrice-option={o.id}>
                <input aria-label={`Nom de l’option ${i + 1}`} value={o.label} maxLength={500} onChange={(e) => setOption(i, { ...o, label: e.target.value })} />
                <Button size="sm" onClick={() => onChange({ ...data, options: data.options.filter((_, k) => k !== i) })}>
                  {`Retirer l’option ${optionName(o, i)}`}
                </Button>
              </li>
            ))}
          </ul>
          <Button size="sm" disabled={data.options.length >= MATRIX_OPTIONS_MAX} onClick={() => onChange({ ...data, options: [...data.options, { id: nextMatrixId('o', ids), label: '', scores: {} }] })}>
            Ajouter une option
          </Button>
          <p className="small muted">
            {`Au plus ${MATRIX_CRITERIA_MAX} critères et ${MATRIX_OPTIONS_MAX} options. Les critères et options sans nom ni note ne sont pas gardés à l’enregistrement.`}
          </p>
        </section>
      )}
      {editable && data.criteria.some((c) => c.id === PRICE_CRITERION_ID) && <PriceNotes ctx={ctx} data={data} onChange={onChange} />}
      {data.criteria.length > 0 && data.options.length > 0 && (editable || grid === null) && (
        <div className="table-wrap">
          <table className="analyses-table" data-matrice="notes">
            <caption>{`Notes de ${MATRIX_SCORE_BOUNDS.min} à ${MATRIX_SCORE_BOUNDS.max}, par option et par critère`}</caption>
            <thead>
              <tr>
                <th scope="col">Option</th>
                {data.criteria.map((c, i) => (
                  <th key={c.id} scope="col">
                    {criterionHead(c, i)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.options.map((o, oi) => (
                <tr key={o.id}>
                  <th scope="row">{o.label.trim() || `Option ${oi + 1}`}</th>
                  {data.criteria.map((c, ci) => {
                    const v = o.scores[c.id];
                    return (
                      <td key={c.id} className="analyses-num">
                        {editable ? (
                          <select aria-label={`Note de ${optionName(o, oi)} pour ${criterionName(c, ci)}`} value={v === undefined ? '' : String(v)} onChange={(e) => setScore(oi, c.id, e.target.value)}>
                            <option value="">non notée</option>
                            {range(MATRIX_SCORE_BOUNDS).map((n) => (
                              <option key={n} value={String(n)}>
                                {String(n)}
                              </option>
                            ))}
                          </select>
                        ) : v === undefined ? (
                          <span className="muted">—</span>
                        ) : (
                          v
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {grid}
      {data.options.length > 0 && <MatrixResult data={data} result={result} bars={bars} />}
    </div>
  );
}

function MatrixResult({ data, result, bars }: { data: DecisionMatrixData; result: MatrixScoreResult | null; bars: ReactNode }) {
  if (result === null) {
    return (
      <section className="analyses-matrix-result" data-matrice="resultat">
        <p role="alert">Score impossible : une note ou un poids est hors des bornes.</p>
        <p className="small">{MATRIX_AID_NOTE}</p>
      </section>
    );
  }
  // Ordre du score (égalités dans l'ordre de saisie), puis les options sans score, dans l'ordre de saisie.
  const ranked = new Set(result.ranking);
  const byId = new Map(result.rows.map((r) => [r.id, r]));
  const rows = [...result.ranking.map((id) => byId.get(id)!), ...result.rows.filter((r) => !ranked.has(r.id))];
  const position = new Map(data.options.map((o, i) => [o.id, i]));
  return (
    <section className="analyses-matrix-result" data-matrice="resultat" aria-label="Score pondéré">
      <p className="analyses-matrix-aid" role="note" data-matrice="aide">
        {/* Avec les barres, la phrase est déjà à côté d'elles. */}
        {!bars && <strong>{MATRIX_AID_NOTE}</strong>} {MATRIX_NOT_A_DECISION}
      </p>
      {bars ?? <div className="table-wrap">
        <table className="analyses-table" data-matrice="score">
          <caption>Score pondéré et rang proposé</caption>
          <thead>
            <tr>
              <th scope="col">Option</th>
              <th scope="col" className="analyses-num">
                Score
              </th>
              <th scope="col" className="analyses-num">
                Rang proposé
              </th>
              <th scope="col">État</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} data-matrice-ligne={r.id}>
                <th scope="row">{r.label.trim() || `Option ${(position.get(r.id) ?? 0) + 1}`}</th>
                <td className="analyses-num">{scoreText(r.score)}</td>
                <td className="analyses-num">{r.rank === null ? '—' : r.tied ? `${r.rank} (à égalité)` : String(r.rank)}</td>
                <td>{r.status === 'complete' ? 'Complète' : r.status === 'incomplete' ? `Incomplète : ${plural(r.rated, 'note', 'notes')} sur ${r.total}` : 'Aucun critère'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
      <p className="small muted">{MATRIX_RULE_NOTE}</p>
      <p className="small muted">{MATRIX_MISSING_NOTE}</p>
    </section>
  );
}
