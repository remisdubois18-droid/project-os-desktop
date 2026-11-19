/**
 * BAO-17 (D-259), étape 2 — aide générique du score pondéré (`src/core/domain/weighted-score.ts`, titulaire unique ;
 * BAO-22 l'importe). Formule : valeur = (note − min)/(max − min) ; « plus haut = moins bien » : 1 − valeur ;
 * score = Σ poids × valeur / Σ poids × 100. Bornes, sens, note manquante et égalités : paramètres.
 * Valeurs attendues calculées à la main ; deux jeux de bornes (notes 1-5 / poids 1-10, notes 0-5 / poids 0-100).
 */
import { describe, expect, it } from 'vitest';
import { weightedScores, type WeightedScoreOptions } from '../../src/core/domain/weighted-score';

const SET_A: WeightedScoreOptions = { scoreBounds: { min: 1, max: 5 }, weightBounds: { min: 1, max: 10 }, missing: 'incomplete', ties: { mode: 'competition', epsilon: 1e-9 } };
const SET_B: WeightedScoreOptions = { scoreBounds: { min: 0, max: 5 }, weightBounds: { min: 0, max: 100 }, missing: 'incomplete', ties: { mode: 'competition', epsilon: 1e-9 } };

const criteriaA = [
  { key: 'valeur', weight: 3, direction: 'higher_better' as const },
  { key: 'risque', weight: 1, direction: 'higher_worse' as const },
];
const rowsA = [
  { key: 'X', scores: { valeur: 5, risque: 1 } }, // 3×1 + 1×1 = 4 / 4 → 100
  { key: 'Y', scores: { valeur: 3, risque: 5 } }, // 3×0,5 + 1×0 = 1,5 / 4 → 37,5
  { key: 'Z', scores: { valeur: 4, risque: null } }, // incomplet
  { key: 'W', scores: { valeur: 3, risque: 5 } }, // 37,5 : ex aequo avec Y
  { key: 'V', scores: { valeur: 1, risque: 5 } }, // 0
];

describe('BAO-17 — score pondéré, notes 1-5 et poids 1-10', () => {
  it('scores, sens du critère, rang avec égalité (compétition : 1, 2, 2, 4), incomplet sans valeur ni rang', () => {
    const r = weightedScores({ criteria: criteriaA, rows: rowsA }, SET_A);
    expect(r.rows.map((x) => [x.key, x.status, x.score, x.rank, x.tied])).toEqual([
      ['X', 'complete', 100, 1, false],
      ['Y', 'complete', 37.5, 2, true],
      ['Z', 'incomplete', null, null, false],
      ['W', 'complete', 37.5, 2, true],
      ['V', 'complete', 0, 4, false],
    ]);
    expect(r.ranking).toEqual(['X', 'Y', 'W', 'V']);
    const z = r.rows[2]!;
    expect([z.rated, z.total]).toEqual([1, 2]);
  });

  it('détail par critère : note, poids, valeur, part du score', () => {
    const y = weightedScores({ criteria: criteriaA, rows: rowsA }, SET_A).rows[1]!;
    expect(y.detail).toEqual([
      { criterion: 'valeur', score: 3, weight: 3, value: 0.5, contribution: 37.5 },
      { criterion: 'risque', score: 5, weight: 1, value: 0, contribution: 0 },
    ]);
    const z = weightedScores({ criteria: criteriaA, rows: rowsA }, SET_A).rows[2]!;
    expect(z.detail[1]).toEqual({ criterion: 'risque', score: null, weight: 1, value: null, contribution: null });
  });

  it('égalités « dense » : 1, 2, 2, 3 ; note manquante « ignorée » : score sur les seuls critères notés', () => {
    const dense = weightedScores({ criteria: criteriaA, rows: rowsA }, { ...SET_A, ties: { mode: 'dense', epsilon: 1e-9 } });
    expect(dense.rows.map((x) => x.rank)).toEqual([1, 2, null, 2, 3]);
    const ignore = weightedScores({ criteria: criteriaA, rows: rowsA }, { ...SET_A, missing: 'ignore' });
    // Z : valeur 4 seule → 3 × 0,75 / 3 × 100 = 75 (rang 2 : 100, 75, 37,5, 37,5, 0).
    expect(ignore.rows.map((x) => [x.key, x.status, x.score, x.rank])).toEqual([
      ['X', 'complete', 100, 1],
      ['Y', 'complete', 37.5, 3],
      ['Z', 'incomplete', 75, 2],
      ['W', 'complete', 37.5, 3],
      ['V', 'complete', 0, 5],
    ]);
  });

  it('même entrée → même résultat (reproductible), ordre des lignes d’entrée gardé', () => {
    const a = weightedScores({ criteria: criteriaA, rows: rowsA }, SET_A);
    const b = weightedScores({ criteria: criteriaA, rows: rowsA }, SET_A);
    expect(b).toEqual(a);
    expect(a.rows.map((x) => x.key)).toEqual(['X', 'Y', 'Z', 'W', 'V']);
  });

  it('aucun critère : « sans critère », ni score ni rang', () => {
    const r = weightedScores({ criteria: [], rows: [{ key: 'X', scores: {} }] }, SET_A);
    expect(r.rows[0]).toMatchObject({ status: 'no_criteria', score: null, rank: null, rated: 0, total: 0 });
    expect(r.ranking).toEqual([]);
  });

  it('bornes : note ou poids hors bornes, bornes inversées ou égales → refus', () => {
    expect(() => weightedScores({ criteria: criteriaA, rows: [{ key: 'X', scores: { valeur: 6 } }] }, SET_A)).toThrow(RangeError);
    expect(() => weightedScores({ criteria: criteriaA, rows: [{ key: 'X', scores: { valeur: 0 } }] }, SET_A)).toThrow(RangeError);
    expect(() => weightedScores({ criteria: [{ key: 'v', weight: 11, direction: 'higher_better' }], rows: [] }, SET_A)).toThrow(RangeError);
    expect(() => weightedScores({ criteria: criteriaA, rows: [] }, { ...SET_A, scoreBounds: { min: 5, max: 5 } })).toThrow(RangeError);
    expect(() => weightedScores({ criteria: criteriaA, rows: [] }, { ...SET_A, weightBounds: { min: 10, max: 1 } })).toThrow(RangeError);
  });
});

describe('BAO-17 — score pondéré, notes 0-5 et poids 0-100', () => {
  const criteria = [
    { key: 'c', weight: 60, direction: 'higher_better' as const },
    { key: 'd', weight: 40, direction: 'higher_worse' as const },
    { key: 'e', weight: 0, direction: 'higher_better' as const },
  ];
  it('note 0 permise (jamais confondue avec « manquante »), poids 0 sans effet', () => {
    const r = weightedScores(
      {
        criteria,
        rows: [
          { key: 'P', scores: { c: 5, d: 0, e: 0 } }, // 60×1 + 40×1 + 0 = 100 / 100 → 100
          { key: 'Q', scores: { c: 2, d: 4, e: 5 } }, // 60×0,4 + 40×0,2 + 0 = 32 / 100 → 32
          { key: 'R', scores: { c: 0, d: 5 } }, // e manquante : incomplet
        ],
      },
      SET_B,
    );
    expect(r.rows.map((x) => [x.key, x.status, x.rank])).toEqual([
      ['P', 'complete', 1],
      ['Q', 'complete', 2],
      ['R', 'incomplete', null],
    ]);
    expect(r.rows[0]!.score).toBe(100);
    expect(r.rows[1]!.score).toBeCloseTo(32, 9);
    expect(r.rows[1]!.detail.map((d) => d.contribution)).toEqual([expect.closeTo(24, 9), expect.closeTo(8, 9), 0]);
  });

  it('tous les poids à 0 : « sans poids », ni score ni rang (jamais 0)', () => {
    const r = weightedScores({ criteria: [{ key: 'e', weight: 0, direction: 'higher_better' }], rows: [{ key: 'P', scores: { e: 5 } }] }, SET_B);
    expect(r.rows[0]).toMatchObject({ status: 'no_weight', score: null, rank: null });
  });
});
