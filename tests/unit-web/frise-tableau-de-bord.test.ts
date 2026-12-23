/** Fenêtre de temps de la frise du tableau de bord (D-513) : semaines entières, aujourd'hui toujours dedans, bornes. */
import { describe, expect, it } from 'vitest';
import { friseWindow, frisePlace } from '../../src/renderer/features/projects/frise-window';

const TODAY = '2026-12-23'; // mercredi

describe('frise du tableau de bord : fenêtre de temps', () => {
  it('commence un lundi, compte des semaines entières et contient aujourd’hui, même sans élément', () => {
    const w = friseWindow([], TODAY);
    expect(w.from).toBe('2026-12-14');
    expect(w.days % 7).toBe(0);
    expect(w.marks[0]).toBe(w.from);
    expect(frisePlace(w, TODAY)).toBeGreaterThan(0);
    expect(frisePlace(w, TODAY)).toBeLessThan(100);
  });

  it('s’étend du premier début à la dernière échéance', () => {
    const w = friseWindow([{ start: '2026-12-01', due: '2026-12-10' }, { start: '2027-01-04', due: '2027-01-06' }], TODAY);
    expect(w.from).toBe('2026-11-30');
    expect(frisePlace(w, '2027-01-06', true)).toBeLessThanOrEqual(100);
    expect(frisePlace(w, '2026-12-01')).toBeGreaterThan(0);
  });

  it('ne dépasse pas six semaines de chaque côté : une date plus lointaine est ramenée au bord', () => {
    const w = friseWindow([{ start: '2020-01-01', due: '2020-02-01' }, { start: '2026-12-24', due: '2031-01-01' }], TODAY);
    expect(w.days).toBeLessThanOrEqual(7 * 14);
    expect(w.marks.length).toBeLessThanOrEqual(6 + 1);
    expect(frisePlace(w, '2020-01-01')).toBe(0);
    expect(frisePlace(w, '2031-01-01', true)).toBe(100);
  });
});
