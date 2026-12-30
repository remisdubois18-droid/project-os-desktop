/** D-1437 : une date tapée en commençant par l'année est comprise ; une date tapée dans l'ordre du champ n'est jamais touchée. */
import { describe, expect, it } from 'vitest';
import { yearFirstValue } from '../../src/renderer/shell/date-fields';

describe('date commencée par l’année', () => {
  it.each([
    ['2026-12-15', '2026-12-15'],
    ['2026/12/15', '2026-12-15'],
    ['2026.12.15', '2026-12-15'],
    ['2028-02-29', '2028-02-29'],
  ])('%s est comprise', (typed, value) => {
    expect(yearFirstValue('date', typed)).toBe(value);
  });
  it.each(['15/12/2026', '15122026', '20261215', '2026-12-1', '2026-12/15', '2026-02-31', '2027-02-29', '2026-13-01', '0026-12-15', '2026-00-10', ''])('« %s » n’est pas touchée', (typed) => {
    expect(yearFirstValue('date', typed)).toBeNull();
  });
  it('un champ de mois s’arrête au mois ; une heure n’est pas lue', () => {
    expect(yearFirstValue('month', '2026-12')).toBe('2026-12');
    expect(yearFirstValue('month', '2026-13')).toBeNull();
    expect(yearFirstValue('datetime-local', '2026-12-15')).toBeNull();
    expect(yearFirstValue('text', '2026-12-15')).toBeNull();
  });
});
