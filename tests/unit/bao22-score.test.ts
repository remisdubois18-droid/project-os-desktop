/**
 * BAO-22 (D-259), étape 1b — emploi du score pondéré par la matrice de décision. Le score est **celui de BAO-17**
 * (`src/core/domain/weighted-score.ts`, importé) : aucun calcul de score dans `src/core/analyses/`. Valeurs attendues
 * **écrites à la main** (jamais recalculées par la fonction essayée).
 *
 * Règle de BAO-17 (rappel, pour lire les valeurs) : valeur d'une note = (note − 1) / 4 ; critère « plus haut = moins bien » :
 * 1 − cette valeur ; score = Σ poids × valeur / Σ poids × 100.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scoreDecisionMatrix, MATRIX_SCORE_OPTIONS } from '../../src/core/analyses/decision-matrix';
import { MATRIX_SCORE_BOUNDS, MATRIX_WEIGHT_BOUNDS, emptyAnalysisData, parseAnalysisData, type DecisionMatrixData } from '../../src/core/analyses/model';
import { PRIORITY_BOUNDS } from '../../src/backend/modules/portfolio/priorities';

const crit = (id: string, label: string, weight: number, direction: 'higher_better' | 'higher_worse' = 'higher_better') => ({ id, label, weight, direction });
const opt = (id: string, label: string, scores: Record<string, number>) => ({ id, label, scores });

/** Coût (poids 3, plus haut = moins bien) et Qualité (poids 2). */
const MATRIX: DecisionMatrixData = {
  criteria: [crit('c1', 'Coût', 3, 'higher_worse'), crit('c2', 'Qualité', 2)],
  options: [
    opt('o1', 'Logiciel A', { c1: 2, c2: 5 }), // coût 0,75 ; qualité 1 → (2,25 + 2) / 5 = 85
    opt('o2', 'Logiciel B', { c1: 4, c2: 3 }), // coût 0,25 ; qualité 0,5 → (0,75 + 1) / 5 = 35
    opt('o3', 'Logiciel C', { c1: 1 }), // qualité non notée → incomplète
    opt('o4', 'Logiciel D', { c1: 3, c2: 5 }), // coût 0,5 ; qualité 1 → (1,5 + 2) / 5 = 70
    opt('o5', 'Logiciel E', { c1: 2, c2: 5 }), // comme A → 85, à égalité
  ],
};

describe('score de la matrice : l’aide de BAO-17, importée', () => {
  it('scores écrits à la main, rang proposé, égalité dans l’ordre de saisie', () => {
    const r = scoreDecisionMatrix(MATRIX);
    expect(r.rows.map((x) => x.id)).toEqual(['o1', 'o2', 'o3', 'o4', 'o5']);
    const score = (id: string) => r.rows.find((x) => x.id === id)!.score;
    expect(score('o1')).toBeCloseTo(85, 9);
    expect(score('o2')).toBeCloseTo(35, 9);
    expect(score('o4')).toBeCloseTo(70, 9);
    expect(score('o5')).toBeCloseTo(85, 9);
    // Égalité : A et E partagent le rang 1, A d'abord (ordre de saisie) ; D vient au rang 3 (rang de compétition).
    expect(r.ranking).toEqual(['o1', 'o5', 'o4', 'o2']);
    expect(r.rows.map((x) => [x.label, x.rank, x.tied])).toEqual([
      ['Logiciel A', 1, true],
      ['Logiciel B', 4, false],
      ['Logiciel C', null, false],
      ['Logiciel D', 3, false],
      ['Logiciel E', 1, true],
    ]);
  });

  it('note absente : jamais comptée comme 0, l’option est « incomplète », sans score ni rang', () => {
    const r = scoreDecisionMatrix(MATRIX);
    const c = r.rows.find((x) => x.id === 'o3')!;
    expect(c).toMatchObject({ status: 'incomplete', score: null, rank: null, rated: 1, total: 2 });
    // Avec la note absente comptée comme la plus basse (1), C aurait 1 × 3 / 5 = 60 : ce n'est pas ce que fait la matrice.
    expect(c.score).not.toBe(60);
  });

  it('aucun critère : aucune option n’a de score ; aucune option : rien à classer', () => {
    const none = scoreDecisionMatrix({ criteria: [], options: [opt('o1', 'Seule', {})] });
    expect(none.rows).toEqual([expect.objectContaining({ id: 'o1', status: 'no_criteria', score: null, rank: null })]);
    expect(none.ranking).toEqual([]);
    expect(scoreDecisionMatrix({ criteria: [crit('c1', 'Coût', 1)], options: [] })).toEqual({ rows: [], ranking: [] });
  });

  it('paramètres passés à l’aide : bornes de BAO-17, note manquante « incomplète », égalités de compétition', () => {
    expect(MATRIX_SCORE_BOUNDS).toEqual({ min: 1, max: 5 });
    expect(MATRIX_WEIGHT_BOUNDS).toEqual({ min: 1, max: 10 });
    // Alignement : mêmes bornes que les priorités du portefeuille (BAO-17).
    expect(MATRIX_SCORE_BOUNDS).toEqual(PRIORITY_BOUNDS.score);
    expect(MATRIX_WEIGHT_BOUNDS).toEqual(PRIORITY_BOUNDS.weight);
    expect(MATRIX_SCORE_OPTIONS).toEqual({ scoreBounds: { min: 1, max: 5 }, weightBounds: { min: 1, max: 10 }, missing: 'incomplete', ties: { mode: 'competition', epsilon: 1e-9 } });
  });

  it('garde de source : aucun calcul de score dans `src/core/analyses/`, l’aide de BAO-17 est importée', () => {
    const dir = join(process.cwd(), 'src/core/analyses');
    const files = readdirSync(dir);
    expect(files).not.toContain('weighted-score.ts');
    const src = readFileSync(join(dir, 'decision-matrix.ts'), 'utf8');
    expect(src).toMatch(/import \{[^}]*\bweightedScores\b[^}]*\} from '\.\.\/domain\/weighted-score'/);
    for (const f of files) {
      const text = readFileSync(join(dir, f), 'utf8');
      expect(text, f).not.toMatch(/\.weight\s*\*|\*\s*[a-z.]*weight\b/i);
    }
  });
});

describe('bornes de la matrice : celles de BAO-17, refusées avec une phrase', () => {
  const withScore = (n: unknown) => ({ criteria: [crit('c1', 'Coût', 3)], options: [{ id: 'o1', label: 'A', scores: { c1: n } }] });
  const withWeight = (w: unknown) => ({ criteria: [{ id: 'c1', label: 'Coût', weight: w, direction: 'higher_better' }], options: [] });
  const NOTE = 'Matrice : une note est un entier de 1 à 5 ; laissez la case vide si l’option n’est pas notée.';
  const POIDS = 'Matrice : le poids d’un critère est un entier de 1 à 10.';

  it('notes : 1 et 5 acceptées ; 0, 6, 2,5 et un texte refusés', () => {
    expect(parseAnalysisData('decision_matrix', withScore(1)).ok).toBe(true);
    expect(parseAnalysisData('decision_matrix', withScore(5)).ok).toBe(true);
    for (const bad of [0, 6, 2.5, '3']) expect(parseAnalysisData('decision_matrix', withScore(bad))).toMatchObject({ ok: false, message: NOTE });
  });

  it('poids : 1 et 10 acceptés ; 0, 11, 1,5 refusés', () => {
    expect(parseAnalysisData('decision_matrix', withWeight(1)).ok).toBe(true);
    expect(parseAnalysisData('decision_matrix', withWeight(10)).ok).toBe(true);
    for (const bad of [0, 11, 1.5]) expect(parseAnalysisData('decision_matrix', withWeight(bad))).toMatchObject({ ok: false, message: POIDS });
  });

  it('sens inconnu, note sur un critère absent, libellés en double, nom vide, trop d’options ou de critères', () => {
    expect(parseAnalysisData('decision_matrix', { criteria: [{ ...crit('c1', 'Coût', 3), direction: 'lower' }], options: [] })).toMatchObject({
      ok: false,
      message: 'Matrice : le sens d’un critère est « plus haut = mieux » ou « plus haut = moins bien ».',
    });
    expect(parseAnalysisData('decision_matrix', { criteria: [crit('c1', 'Coût', 3)], options: [opt('o1', 'A', { c9: 3 })] })).toMatchObject({
      ok: false,
      message: 'Matrice : l’option « A » porte une note sur un critère absent ; retirez cette note.',
    });
    expect(parseAnalysisData('decision_matrix', { criteria: [crit('c1', 'Coût', 3), crit('c2', ' coût ', 1)], options: [] })).toMatchObject({
      ok: false,
      message: 'Matrice : le critère « coût » est écrit deux fois.',
    });
    expect(parseAnalysisData('decision_matrix', { criteria: [], options: [opt('o1', 'A', {}), opt('o2', 'a', {})] })).toMatchObject({
      ok: false,
      message: 'Matrice : l’option « a » est écrite deux fois.',
    });
    expect(parseAnalysisData('decision_matrix', { criteria: [crit('c1', 'Coût', 3), crit('c1', 'Délai', 1)], options: [] })).toMatchObject({
      ok: false,
      message: 'Matrice : contenu illisible (identifiant en double).',
    });
    expect(parseAnalysisData('decision_matrix', { criteria: [crit('c1', '  ', 3)], options: [] })).toMatchObject({
      ok: false,
      message: 'Matrice, critère : une ligne vide n’est pas gardée ; écrivez un texte ou retirez la ligne.',
    });
    const many = (n: number, p: string) => Array.from({ length: n }, (_, i) => ({ id: `${p}${i + 1}`, label: `${p.toUpperCase()}${i + 1}` }));
    expect(parseAnalysisData('decision_matrix', { criteria: many(21, 'c').map((c) => ({ ...c, weight: 1, direction: 'higher_better' })), options: [] })).toMatchObject({
      ok: false,
      message: 'Matrice : 20 critères au plus.',
    });
    expect(parseAnalysisData('decision_matrix', { criteria: [], options: many(21, 'o').map((o) => ({ ...o, scores: {} })) })).toMatchObject({
      ok: false,
      message: 'Matrice : 20 options au plus.',
    });
    expect(parseAnalysisData('decision_matrix', { criteria: [], options: [], retenue: 'o1' })).toMatchObject({ ok: false });
  });

  it('contenu vide d’une matrice : ni critère ni option (aucun critère proposé d’office)', () => {
    expect(emptyAnalysisData('decision_matrix')).toEqual({ criteria: [], options: [] });
    expect(parseAnalysisData('decision_matrix', MATRIX)).toEqual({ ok: true, data: MATRIX });
  });
});
