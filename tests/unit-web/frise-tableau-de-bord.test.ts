/** Fenêtre de temps de la frise du tableau de bord (D-513) : semaines entières, aujourd'hui toujours dedans, bornes. */
import { describe, expect, it } from 'vitest';
import { axisMarks, friseWindow, frisePlace } from '../../src/renderer/features/projects/frise-window';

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

  it.each(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'])('ne laisse aucune date sous le mot « Aujourd’hui » (%s)', (today) => {
    // Frise de 450 px (fenêtre de 1 280 px) : une date fait 45 px, à droite de son repère ; le mot, 84 px, est centré sur le sien.
    const w = friseWindow([{ start: today, due: '2026-12-30' }], today);
    const now = frisePlace(w, today) * 4.5;
    const shown = axisMarks(w, today);
    expect(shown.length).toBeGreaterThan(0);
    for (const m of shown) {
      const left = frisePlace(w, m) * 4.5;
      expect(left + 45 <= now - 42 || left >= now + 42).toBe(true);
    }
  });
});
