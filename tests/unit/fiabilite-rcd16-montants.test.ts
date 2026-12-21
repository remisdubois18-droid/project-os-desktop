/**
 * RCD-16 (audit du 21/12/2026, chantier Fiabilité des données) — arrondi des montants faussé par la virgule flottante (1,005 → 1),
 * totaux arrondis à chaque addition (3 × 0,105 → 0,33), sommes d'argent affichées « 12,5 ». Valeurs de la sonde de l'audit.
 */
import { describe, expect, it } from 'vitest';
import { formatAmount, formatMoney, roundAmount, sumAmounts } from '../../src/core/finance/format';

describe('RCD-16 — montants', () => {
  it('roundAmount : au plus proche, la moitié s’éloignant de zéro, sans écart de virgule flottante', () => {
    expect(roundAmount(1.005)).toBe(1.01);
    expect(roundAmount(-1.005)).toBe(-1.01);
    expect(roundAmount(2.675)).toBe(2.68);
    expect(roundAmount(0.1 + 0.2)).toBe(0.3);
    expect(roundAmount(12.344)).toBe(12.34);
    expect(roundAmount(-0.001)).toBe(0);
    expect(Object.is(roundAmount(-0.001), -0)).toBe(false);
    expect(roundAmount(1e-7)).toBe(0);
    expect(roundAmount(123456789.125)).toBe(123456789.13);
  });

  it('sumAmounts : somme exacte arrondie une seule fois (3 × 0,105 = 0,32)', () => {
    expect(sumAmounts([0.105, 0.105, 0.105])).toBe(0.32);
    expect(sumAmounts([0.1, 0.2])).toBe(0.3);
    expect(sumAmounts([])).toBe(0);
  });

  it('formatMoney : toujours deux décimales ; formatAmount (quantités) inchangé', () => {
    expect(formatMoney(12.5)).toBe('12,50');
    expect(formatMoney(2000)).toBe('2\u00a0000,00');
    expect(formatMoney(-1234.005)).toBe('−1\u00a0234,01');
    expect(formatMoney(0)).toBe('0,00');
    expect(formatAmount(12.5)).toBe('12,5');
    expect(formatAmount(-2000)).toBe('−2\u00a0000');
  });
});
