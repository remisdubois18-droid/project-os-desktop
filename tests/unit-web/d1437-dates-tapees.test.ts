/** D-1437 : la date tapée est la date voulue ; une date que le champ comprend seul n'est jamais touchée. */
import { describe, expect, it } from 'vitest';
import { typedDate, withCentury } from '../../src/core/domain/typed-date';
import { typedKeys } from '../../src/renderer/shell/date-fields';

const quit = { done: true } as const;

describe('date commencée par l’année', () => {
  it.each([
    ['2026-12-15', '2026-12-15'],
    ['2026/12/15', '2026-12-15'],
    ['2026.12.15', '2026-12-15'],
    ['2028-02-29', '2028-02-29'],
    ['2026-1-05', '2026-01-05'],
  ])('%s est comprise', (typed, value) => {
    expect(typedDate('date', typed)).toBe(value);
  });
  it('un jour qui peut encore continuer attend que la personne quitte le champ', () => {
    expect(typedDate('date', '2026-12-1')).toBeNull();
    expect(typedDate('date', '2026-12-1', quit)).toBe('2026-12-01');
    expect(typedDate('date', '2026-1-5')).toBeNull();
    expect(typedDate('date', '2026-1-5', quit)).toBe('2026-01-05');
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
  it('l’année à deux chiffres est de ce siècle, une fois le champ quitté', () => {
    expect(typedDate('date', '5/1/27')).toBeNull();
    expect(typedDate('date', '5/1/27', quit)).toBe('2027-01-05');
  });
  it('avec ses zéros, le champ a lu le jour et le mois : seul le siècle est rendu', () => {
    for (const typed of ['05/01/27', '050127', '27', '0027']) expect([typedDate('date', typed, quit), withCentury('0027-01-05', typed)], typed).toEqual([null, '2027-01-05']);
    expect(withCentury('0027-01-05', '')).toBeNull();
    expect(withCentury('0027-01-05', '05/01')).toBeNull();
    expect(withCentury('2027-01-05', '27')).toBeNull();
    // Poste qui écrit l'année d'abord : « 26-12-15 » n'y est pas le 26 décembre 2015.
    expect(typedDate('date', '26-12-15', quit)).toBeNull();
  });
  it('écrite en entier, elle vaut aussi quand la frappe commence au mois ou à l’année', () => {
    expect(typedDate('date', '15/12/2026')).toBe('2026-12-15');
    expect(typedDate('date', '15122026')).toBeNull();
  });
});

describe('année reprise par Retour arrière', () => {
  it.each(['7/7/202028', '7/7/20228', '7/7/2028', '7/7/22028', '7/7/228', '07/07/2022028', '070720228'])('%s : 2028, une fois le champ quitté', (typed) => {
    expect(typedDate('date', typed, { erased: true })).toBeNull();
    expect(typedDate('date', typed, { erased: true, done: true })).toBe('2028-07-07');
  });
  it('une année d’avant reste la sienne', () => {
    expect(typedDate('date', '07/07/19774', { erased: true, done: true })).toBe('1974-07-07');
    expect(typedDate('date', '07/07/1851850', { erased: true, done: true })).toBe('1850-07-07');
  });
});

it('sans séparateur : l’année d’abord seulement quand l’autre lecture n’a pas de sens', () => {
  expect(typedDate('date', '20261215')).toBe('2026-12-15');
  expect(typedDate('date', '20102012')).toBeNull();
  expect(typedDate('date', '15061850')).toBeNull();
});

it.each(['2026-02-31', '2027-02-29', '2026-13-01', '0026-12-15', '2026-00-10', '31/2/2027', '1/1/0027'])('« %s » n’existe pas : le champ reste vide', (typed) => {
  expect([typedDate('date', typed), typedDate('date', typed, quit)]).toEqual(['', '']);
});

it.each(['2026-12/15', '5/1', '12', ''])('« %s » n’est pas une date entière : rien n’est touché', (typed) => {
  expect([typedDate('date', typed), typedDate('date', typed, quit)]).toEqual([null, null]);
});

it('un champ de mois s’arrête au mois ; une heure n’est pas lue', () => {
  expect(typedDate('month', '2026-12')).toBe('2026-12');
  expect(typedDate('month', '2026-13')).toBe('');
  expect(typedDate('datetime-local', '2026-12-15')).toBeNull();
  expect(typedDate('text', '2026-12-15')).toBeNull();
});

describe('la frappe, touche par touche', () => {
  /** « < » : Retour arrière. Rend la dernière date posée, puis celle de la sortie du champ, qui vaut alors `current`. */
  const type = (keys: string, current = '') => {
    const typed = typedKeys('date', 'fr-FR');
    let put: string | null = null;
    for (const key of keys) put = typed.press(key === '<' ? 'Backspace' : key) ?? put;
    return [put, typed.leave(current)];
  };
  it.each([
    ['7/7/203<2027', null, '2027-07-07'],
    ['7/7/20<2027', null, '2027-07-07'],
    ['05/01/2027<8', '2027-01-05', '2028-01-05'],
    ['05/01/2027<2028', '2027-01-05', '2028-01-05'],
    ['05/01/2027<<28', '2027-01-05', '2028-01-05'],
    ['05/01/27<8', null, '2028-01-05'],
    ['2026-12-1<09', '2026-12-09', null],
    ['2036010<09', null, '2036-01-09'],
  ])('%s', (keys, put, left) => {
    expect(type(keys)).toEqual([put, left]);
  });
  it('une date commencée par l’année, posée puis reprise : un chiffre finit le jour, plusieurs sont l’année', () => {
    expect(type('2026-12-13<7')).toEqual(['2026-12-13', '2026-12-17']);
    expect(type('2026-12-13<27', '0027-12-13')).toEqual(['2026-12-13', '2027-12-13']);
    expect(type('2026-12-13<2027', '2027-12-13')).toEqual(['2026-12-13', null]);
  });
  it('quitter après un Retour arrière, ou après une autre touche, n’écrit rien', () => {
    expect(type('05/01/2027<')).toEqual(['2027-01-05', null]);
    expect(type('05/01/27<')).toEqual([null, null]);
    expect(type('05/01/27x', '0027-01-05')).toEqual([null, null]);
  });
  it('une date finie laisse la place à la suivante', () => {
    expect(type('05/01/20272026-12-15')).toEqual(['2026-12-15', null]);
    expect(type('050120272026-12-15')).toEqual(['2026-12-15', null]);
  });
});
