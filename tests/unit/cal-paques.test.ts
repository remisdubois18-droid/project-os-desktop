/**
 * CAL-a — Pâques (calcul seul, Meeus/Jones/Butcher, calendrier grégorien) : 17 dates connues, écrites en dur, jamais
 * recalculées par la fonction essayée ; bornes 2000 à 2999. La liste des jours fériés relève de CAL-b.
 */
import { describe, expect, it } from 'vitest';
import { easterSunday } from '../../src/core/domain/public-holidays';

const KNOWN: ReadonlyArray<readonly [number, string]> = [
  [2000, '2000-04-23'],
  [2001, '2001-04-15'],
  [2002, '2002-03-31'],
  [2003, '2003-04-20'],
  [2004, '2004-04-11'],
  [2005, '2005-03-27'],
  [2011, '2011-04-24'],
  [2018, '2018-04-01'],
  [2019, '2019-04-21'],
  [2020, '2020-04-12'],
  [2021, '2021-04-04'],
  [2022, '2022-04-17'],
  [2023, '2023-04-09'],
  [2024, '2024-03-31'],
  [2025, '2025-04-20'],
  [2026, '2026-04-05'],
  [2038, '2038-04-25'],
];

describe('CAL-a — easterSunday', () => {
  it.each(KNOWN)('Pâques %i tombe le %s', (year, iso) => {
    expect(easterSunday(year)).toBe(iso);
  });

  it('les 17 dates connues sont bien 17, toutes des dimanches de mars ou d’avril', () => {
    expect(KNOWN).toHaveLength(17);
    for (const [year, iso] of KNOWN) {
      expect(easterSunday(year)).toBe(iso);
      expect(new Date(`${iso}T00:00:00Z`).getUTCDay()).toBe(0);
      expect(iso.slice(5, 7) === '03' || iso.slice(5, 7) === '04').toBe(true);
    }
  });

  it('sur toute la plage permise, c’est un dimanche entre le 22 mars et le 25 avril', () => {
    for (let y = 2000; y <= 2999; y += 1) {
      const iso = easterSunday(y);
      expect(iso.startsWith(`${y}-`)).toBe(true);
      expect(new Date(`${iso}T00:00:00Z`).getUTCDay()).toBe(0);
      const md = iso.slice(5);
      expect(md >= '03-22' && md <= '04-25').toBe(true);
    }
  });

  it('refuse une année hors 2000 à 2999 ou non entière', () => {
    for (const bad of [1999, 3000, 2026.5, Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(() => easterSunday(bad)).toThrow(RangeError);
    }
  });
});
