/** D-864 : dates hors de la vague et décalage des dates prévues, sans l'application. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { outsideWave, resolveRolloutConfig, rolloutRow, shiftedDates, withRecommendedRollout } from '../../src/core/rollout';

const def = withRecommendedRollout(simpleMethod);
const grid = resolveRolloutConfig(def).config!.grids[0]!;
const [a, b, c, d] = grid.steps as [(typeof grid.steps)[0], (typeof grid.steps)[0], (typeof grid.steps)[0], (typeof grid.steps)[0]];
const ligne = (fields: Record<string, unknown>, state = 'a_faire') => ({ id: 'l', ref: 'L-1', title: 'Site', typeKey: grid.typeKey, state, fields }) as unknown as Item;

describe('dates hors de la vague', () => {
  const vague = { start: '2031-03-10', end: '2031-03-21' };
  it('avant, dedans, après ; une étape faite ou sans objet ne compte pas', () => {
    const cells = rolloutRow(def, grid, ligne({ [a.plannedField]: '2031-03-07', [b.plannedField]: '2031-03-21', [c.plannedField]: '2031-03-24', [d.plannedField]: '2031-04-01', [grid.skippedField!]: [d.key] }), '2031-03-01').cells;
    expect(cells.map((x) => outsideWave(x, vague))).toEqual(['before', null, 'after', null]);
    expect(cells.map((x) => outsideWave(x, undefined))).toEqual([null, null, null, null]);
    expect(outsideWave(rolloutRow(def, grid, ligne({ [a.plannedField]: '2031-03-07', [a.doneField]: '2031-03-07' }), '2031-03-10').cells[0]!, vague)).toBeNull();
    // Vague sans fin : rien n'est après elle.
    expect(cells.map((x) => outsideWave(x, { start: '2031-03-10', end: null }))).toEqual(['before', null, null, null]);
  });
});

describe('décaler', () => {
  it('une étape faite ou sans objet ne bouge pas ; une ligne finie ou annulée non plus', () => {
    const faits = { [a.plannedField]: '2031-03-10', [a.doneField]: '2031-03-10', [b.plannedField]: '2031-03-11', [c.plannedField]: '2031-03-12', [grid.skippedField!]: [c.key] };
    expect(shiftedDates(def, grid, ligne(faits), 7, null)).toEqual({ [b.plannedField]: '2031-03-18' });
    expect(shiftedDates(def, grid, ligne(faits, 'termine'), 7, null)).toBeNull();
    expect(shiftedDates(def, grid, ligne({}), 7, null)).toBeNull();
  });
  it('un jour de travail reste un jour de travail, en reculant comme en avançant ; un samedi voulu garde son décalage', () => {
    // 2031-03-10 est un lundi, 2031-03-15 un samedi.
    const le = (jour: string, n: number) => shiftedDates(def, grid, ligne({ [a.plannedField]: jour }), n, createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] }))![a.plannedField];
    expect([le('2031-03-10', 5), le('2031-03-10', -1), le('2031-03-10', 7), le('2031-03-15', 1)]).toEqual(['2031-03-17', '2031-03-07', '2031-03-17', '2031-03-16']);
  });
});
