/**
 * SM-34 (audit §57, A-3) — `add_days` ne rend jamais une date invalide : un nombre de jours démesuré donne `null`
 * (champ calculé vide), jamais « NaN-NaN-NaN ».
 */
import { describe, expect, it } from 'vitest';
import { isIsoDate } from '../../src/core/domain/dates';
import { evaluateExpression } from '../../src/core/domain/expressions';

const ajouter = (jours: number) => evaluateExpression({ op: 'add_days', date: { value: '2026-01-31' }, days: { value: jours } } as never, {}, '');

describe('SM-34 A-3 — add_days borné', () => {
  it('un nombre de jours démesuré rend null', () => {
    expect(ajouter(1e9)).toBeNull();
    expect(ajouter(-1e9)).toBeNull();
  });
  it('tout résultat non nul est une date valide', () => {
    for (const n of [0, 1, 365, 36500, -36500]) expect(isIsoDate(ajouter(n) as string)).toBe(true);
  });
  it('intégration g42 : aucune borne arbitraire — 100 001 jours donnent une date valide, comme avant SM-34 (seule une date invalide rend null)', () => {
    expect(ajouter(100001)).toBe('2299-11-17');
    expect(ajouter(-100001)).toBe('1752-04-16');
  });
  it('témoin : 31 jours après le 31 janvier', () => {
    expect(ajouter(31)).toBe('2026-03-03');
  });
});
