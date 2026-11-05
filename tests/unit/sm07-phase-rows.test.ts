/**
 * SM-07 — fonction pure des lignes d'étapes (ARB-R-22) : calcule en mémoire ce que `PhaseService.sync` écrivait,
 * sans rien lire ni écrire ailleurs. Mêmes règles que l'ancien `sync` : projet sans ligne = première étape active ;
 * ligne manquante = en attente ; position décalée = réalignée ; une étape passée n'est jamais effacée.
 */
import { describe, expect, it } from 'vitest';
import { planPhaseRows, type PhaseRowData } from '../../src/core/domain/phase-rows';

const row = (key: string, position: number, extra: Partial<PhaseRowData> = {}): PhaseRowData => ({
  project_id: 'p1', phase_key: key, position, status: 'pending', entered_at: null, exited_at: null, planned_end: null, ...extra,
});

describe('SM-07 — planPhaseRows (pure)', () => {
  it('projet sans ligne : toutes les lignes, la première active à l’instant donné', () => {
    const plan = planPhaseRows('p1', ['a', 'b', 'c'], [], '2026-01-01T00:00:00Z');
    expect(plan.rows.map((r) => [r.phase_key, r.position, r.status, r.entered_at])).toEqual([
      ['a', 0, 'active', '2026-01-01T00:00:00Z'], ['b', 1, 'pending', null], ['c', 2, 'pending', null],
    ]);
    expect(plan.inserts).toHaveLength(3);
    expect(plan.moves).toEqual([]);
    expect(plan.currentPhase).toBe('a');
  });

  it('étape ajoutée : ligne en attente en plus, rien d’autre ne bouge', () => {
    const stored = [row('a', 0, { status: 'passed', exited_at: 'x' }), row('b', 1, { status: 'active' })];
    const plan = planPhaseRows('p1', ['a', 'b', 'c'], stored, 'now');
    expect(plan.inserts.map((r) => r.phase_key)).toEqual(['c']);
    expect(plan.moves).toEqual([]);
    expect(plan.currentPhase).toBeUndefined();
    expect(plan.rows.find((r) => r.phase_key === 'a')!.status).toBe('passed');
  });

  it('position décalée : réalignée ; une ligne absente de la méthode est conservée', () => {
    const stored = [row('b', 0), row('a', 1, { status: 'passed' }), row('old', 2, { status: 'passed' })];
    const plan = planPhaseRows('p1', ['a', 'b'], stored, 'now');
    expect(plan.moves).toEqual([{ phase_key: 'b', position: 1 }, { phase_key: 'a', position: 0 }]);
    expect(plan.rows.map((r) => r.phase_key)).toContain('old');
    expect(plan.inserts).toEqual([]);
  });

  it('ne modifie pas ses entrées et ne produit rien sans écart', () => {
    const stored = [row('a', 0, { status: 'active' }), row('b', 1)];
    const copy = JSON.stringify(stored);
    const plan = planPhaseRows('p1', ['a', 'b'], stored, 'now');
    expect(JSON.stringify(stored)).toBe(copy);
    expect(plan.inserts).toEqual([]);
    expect(plan.moves).toEqual([]);
  });

  it('méthode sans étape : aucun plan', () => {
    const plan = planPhaseRows('p1', [], [], 'now');
    expect(plan.rows).toEqual([]);
    expect(plan.currentPhase).toBeUndefined();
  });
});
