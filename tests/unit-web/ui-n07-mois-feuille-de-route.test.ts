/** UI-N07 (audit du 2026-12-16, lot E) : libellés des mois de la feuille de route, entier, abrégé et seul. */
import { describe, expect, it } from 'vitest';
import { monthsOf, scaleOf, shortMonthLabel } from '../../src/renderer/features/portfolio/roadmap/layout';

describe('mois de la feuille de route (UI-N07)', () => {
  it('abrège l’année sur deux chiffres', () => {
    expect(shortMonthLabel('sept. 2026')).toBe('sept. 26');
    expect(shortMonthLabel('mai 2027')).toBe('mai 27');
    expect(shortMonthLabel('autre')).toBe('autre');
  });

  it('donne les trois formes de chaque mois ; janvier porte l’année dans la forme la plus courte', () => {
    const months = monthsOf(scaleOf({ start: '2026-12-01', end: '2027-01-31' }));
    expect(months.map((m) => [m.full, m.short, m.month])).toEqual([
      ['déc. 2026', 'déc. 26', 'déc.'],
      ['janv. 2027', 'janv. 27', '2027'],
    ]);
  });
});
