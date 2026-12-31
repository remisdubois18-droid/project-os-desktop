/** D-1431 (UC-37) : durée des données personnelles dans un projet qui dure. Noyau pur. */
import { expect, it } from 'vitest';
import { isOld, monthsBefore, monthsText, oldDataSentence } from '../../src/core/retention/old-data';

it('le même jour, des mois plus tôt ; dernier jour du mois quand il n’existe pas', () => {
  expect(monthsBefore('2026-12-30', 6)).toBe('2026-06-30');
  expect(monthsBefore('2026-03-31', 1)).toBe('2026-02-28');
  expect(monthsBefore('2028-03-31', 1)).toBe('2028-02-29');
  expect(monthsBefore('2026-01-15', 1)).toBe('2025-12-15');
  expect(monthsBefore('2026-01-15', 36)).toBe('2023-01-15');
});
it('ce qui date de ce jour ou d’avant a dépassé la durée ; une date absente ou illisible, jamais', () => {
  expect(['2026-06-29', '2026-06-30', '2026-07-01', null, 'bientôt', ''].map((d) => isOld(d, '2026-06-30'))).toEqual([true, true, false, false, false, false]);
});
it('les phrases', () => {
  expect([1, 6, 12, 24].map(monthsText)).toEqual(['1 mois', '6 mois', '1 an', '2 ans']);
  expect(oldDataSentence([{ count: null }, { count: 0 }])).toBeNull();
  expect(oldDataSentence([{ count: 1 }, { count: null }])).toBe('1 donnée personnelle dépasse la durée que vous avez choisie.');
  expect(oldDataSentence([{ count: 2 }, { count: 3 }])).toBe('5 données personnelles dépassent la durée que vous avez choisie.');
});
