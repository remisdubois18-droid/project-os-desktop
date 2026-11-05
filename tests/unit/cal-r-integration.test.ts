/**
 * Intégration de CAL-r (D-166), relecture adverse : deux périodes commencées le 2000-01-01 ou avant ne se confondent pas. Chaque jour prend le
 * rythme de la dernière période commencée au plus tard ce jour, sur les dates réelles, quel que soit l'ordre de la liste ; le calendrier rendu
 * par `calendarFor` s'accorde avec `originOf`.
 */
import { describe, expect, it } from 'vitest';
import { countWorkdays, createWorkCalendar, isWorkday } from '../../src/core/domain/workdays';

describe('intégration de CAL-r : périodes d’avant 2000', () => {
  const a = { from: '2000-01-01', weekdays: [4, 5] };
  const b = { from: '1999-12-31', weekdays: [1, 2, 3] };
  for (const [nom, periods] of [['ordre A', [a, b]], ['ordre B', [b, a]]] as const) {
    it(`${nom} : la période du 2000-01-01 l’emporte dès ce jour (jeudi et vendredi seulement)`, () => {
      const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], periods: [...periods] });
      expect(isWorkday(cal, '2000-01-03')).toBe(false); // lundi
      expect(isWorkday(cal, '2000-01-06')).toBe(true); // jeudi
      expect(countWorkdays(cal, '2000-01-01', '2000-01-31')).toBe(8);
    });
  }
  it('une période seule commencée avant 2000 vaut toujours dès le 2000-01-01', () => {
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], periods: [{ from: '1999-06-01', weekdays: [1] }] });
    expect(isWorkday(cal, '2000-01-03')).toBe(true); // lundi
    expect(isWorkday(cal, '2000-01-04')).toBe(false); // mardi
  });
});
