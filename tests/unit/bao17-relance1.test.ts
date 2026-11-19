/**
 * BAO-17 (D-259), relance 1 — mineurs du calcul :
 * - la règle de la valeur d'une note est écrite à partir des bornes (`PRIORITY_BOUNDS`), pas à la main ;
 * - étape en cours introuvable parmi les étapes de la méthode : état neutre « unknown », jamais « toutes passées » ;
 *   « aucune étape en cours » (projet arrivé au bout) reste « toutes passées » ;
 * - tolérance des égalités du score : elle s'enchaîne d'une ligne à la suivante (comportement écrit, essayé).
 */
import { describe, expect, it } from 'vitest';
import { PRIORITY_BOUNDS, PRIORITY_RULES, valueRuleText } from '../../src/backend/modules/portfolio/priorities';
import type { ProjectStatus } from '../../src/core/contracts/entities';
import { weightedScores, type WeightedScoreOptions } from '../../src/core/domain/weighted-score';
import { computeRoadmapRow, type RoadmapProjectInput } from '../../src/core/portfolio/roadmap';
import { roadmapMethod } from '../fixtures/bao17/methods';

describe('BAO-17 — règle de la valeur d’une note, générée à partir des bornes', () => {
  it('bornes du produit : « (note − 1) / 4 » ; autres bornes : le texte suit', () => {
    expect(valueRuleText(PRIORITY_BOUNDS.score)).toContain('(note − 1) / 4');
    expect(PRIORITY_RULES.some((r) => r.includes('(note − 1) / 4'))).toBe(true);
    expect(valueRuleText({ min: 0, max: 10 })).toContain('(note − 0) / 10');
    expect(valueRuleText({ min: 2, max: 7 })).toContain('(note − 2) / 5');
  });
});

const def = roadmapMethod();
const view = (current: string | null) => ({ phases: def.phases.map((p) => ({ key: p.key, label: p.label, plannedEnd: '2026-12-31' })), current, milestoneLabel: null });
const input = (current: string | null): RoadmapProjectInput => ({
  project: { id: 'p-1', code: 'P1', name: 'Projet 1', status: 'active' as ProjectStatus },
  def,
  items: [],
  phases: view(current),
  card: true,
  dependencyConflicts: 0,
});

describe('BAO-17 — étape en cours', () => {
  it('introuvable : état neutre pour chaque étape, aucune « dépassée »', () => {
    const row = computeRoadmapRow(input('etape-inconnue'), '2027-06-15');
    expect(row.phases.applicable && row.phases.value.map((p) => [p.state, p.late])).toEqual([
      ['unknown', false],
      ['unknown', false],
      ['unknown', false],
    ]);
  });
  it('aucune étape en cours (null) : toutes passées, comme avant', () => {
    const row = computeRoadmapRow(input(null), '2027-06-15');
    expect(row.phases.applicable && row.phases.value.map((p) => p.state)).toEqual(['passed', 'passed', 'passed']);
  });
});

describe('BAO-17 — tolérance des égalités : elle s’enchaîne', () => {
  const options: WeightedScoreOptions = { scoreBounds: { min: 0, max: 100 }, weightBounds: { min: 1, max: 10 }, missing: 'incomplete', ties: { mode: 'competition', epsilon: 1 } };
  it('A≈B et B≈C à moins d’epsilon : les trois partagent le rang, même si A et C diffèrent de plus d’epsilon', () => {
    // Écarts de 0,8 point entre voisins (sous epsilon = 1), 1,6 point entre A et C (au-dessus).
    const r = weightedScores({ criteria: [{ key: 'c', weight: 1, direction: 'higher_better' }], rows: [{ key: 'A', scores: { c: 90 } }, { key: 'B', scores: { c: 89.2 } }, { key: 'C', scores: { c: 88.4 } }] }, options);
    expect(Math.abs(r.rows[0]!.score! - r.rows[2]!.score!)).toBeGreaterThan(1);
    expect(r.rows.map((x) => x.rank)).toEqual([1, 1, 1]);
    expect(r.rows.every((x) => x.tied)).toBe(true);
  });
});
