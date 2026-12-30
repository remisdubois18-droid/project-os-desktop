/** D-1437 : la date tapée est la date voulue ; une date que le champ comprend seul n'est jamais touchée. */
import { describe, expect, it } from 'vitest';
import { typedDate } from '../../src/renderer/shell/date-fields';

const quit = { done: true } as const;

describe('date commencée par l’année', () => {
  it.each([
    ['2026-12-15', '2026-12-15'],
    ['2026/12/15', '2026-12-15'],
    ['2026.12.15', '2026-12-15'],
    ['2028-02-29', '2028-02-29'],
    ['2026-1-05', '2026-01-05'],
    ['2026-1-5', '2026-01-05'],
  ])('%s est comprise', (typed, value) => {
    expect(typedDate('date', typed)).toBe(value);
  });
  it('un jour qui peut encore continuer attend que la personne quitte le champ', () => {
    expect(typedDate('date', '2026-12-1')).toBeNull();
    expect(typedDate('date', '2026-12-1', quit)).toBe('2026-12-01');
    expect(typedDate('date', '2026-1-2', quit)).toBe('2026-01-02');
  });
});

describe('date dans l’ordre du champ', () => {
  it.each([
    ['5/1/2027', '2027-01-05', '2027-05-01'],
    ['5/12/2027', '2027-12-05', '2027-05-12'],
    ['05.1.2027', '2027-01-05', '2027-05-01'],
  ])('%s, sans ses zéros, suit l’ordre du poste', (typed, french, american) => {
    expect(typedDate('date', typed)).toBe(french);
    expect(typedDate('date', typed, { locale: 'en-US' })).toBe(american);
  });
  it.each(['05/01/27', '5/1/27', '050127'])('%s : l’année à deux chiffres est de ce siècle, une fois le champ quitté', (typed) => {
    expect(typedDate('date', typed)).toBeNull();
    expect(typedDate('date', typed, quit)).toBe('2027-01-05');
  });
  it('écrite en entier, le champ la comprend seul', () => {
    for (const typed of ['15/12/2026', '15122026']) expect([typedDate('date', typed), typedDate('date', typed, quit)], typed).toEqual([null, null]);
  });
});

it.each(['20261215', '2026-12/15', '2026-02-31', '2027-02-29', '2026-13-01', '0026-12-15', '2026-00-10', '31/2/2027', '1/1/0027', '5/1', '12', ''])('« %s » n’est pas touchée', (typed) => {
  expect([typedDate('date', typed), typedDate('date', typed, quit)]).toEqual([null, null]);
});

it('un champ de mois s’arrête au mois ; une heure n’est pas lue', () => {
  expect(typedDate('month', '2026-12')).toBe('2026-12');
  expect(typedDate('month', '2026-13')).toBeNull();
  expect(typedDate('datetime-local', '2026-12-15')).toBeNull();
  expect(typedDate('text', '2026-12-15')).toBeNull();
});
