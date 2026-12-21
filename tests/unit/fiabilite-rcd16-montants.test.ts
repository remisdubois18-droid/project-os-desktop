/**
 * RCD-16 (audit du 21/12/2026, chantier Fiabilité des données) — arrondi des montants faussé par la virgule flottante (1,005 → 1),
 * totaux arrondis à chaque addition (3 × 0,105 → 0,33), sommes d'argent affichées « 12,5 ». Valeurs de la sonde de l'audit.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { formatAmount, formatMoney, roundAmount, sumAmounts } from '../../src/core/finance/format';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';

const line = (n: number, prevu: number): Item =>
  ({
    id: `l${n}`, projectId: 'p', typeKey: 'ligne_budgetaire', ref: `L-${n}`, title: `Ligne ${n}`, state: 'demande',
    fields: { categorie: 'materiel', montant_prevu: prevu }, phase: null, origin: { kind: 'manual' },
    createdAt: '2026-10-01T08:00:00.000Z', createdBy: 'a', updatedAt: '2026-10-01T08:00:00.000Z', updatedBy: 'a', rev: 1, deletedAt: null,
  }) as Item;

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

  it('sumAmounts : chaque montant arrondi comme affiché, puis somme exacte (règle du propriétaire : 3 × 0,105 = 0,33)', () => {
    expect(sumAmounts([0.105, 0.105, 0.105])).toBe(0.33);
    expect(sumAmounts([0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1])).toBe(1);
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

  it('budget réel : le total prévu est la somme des montants affichés des lignes (règle du propriétaire, 3 × 0,105 = 0,33)', () => {
    const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod_1_3_0, key: 'test.rcd16', version: '1.0.0' });
    const b = computeBudget(def, resolveFinanceConfig(def), [line(1, 0.105), line(2, 0.105), line(3, 0.105)]);
    expect(b.totals.planned).toBe(0.33);
    expect(b.totals.planned).toBe(sumAmounts(b.lines.map((l) => l.planned ?? 0)));
    // Sommes en centimes entiers : pas d'écart de virgule flottante sur beaucoup de lignes.
    const many = computeBudget(def, resolveFinanceConfig(def), Array.from({ length: 10 }, (_, i) => line(i, 0.1)));
    expect(many.totals.planned).toBe(1);
  });
});
