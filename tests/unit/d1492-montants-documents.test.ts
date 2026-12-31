/** D-1491 et D-1492 : un montant s'écrit de la même façon partout, et son unité reste avec lui. */
import { describe, expect, it } from 'vitest';
import { shownProjectField } from '../../src/core/domain/amount-fields';
import { formatNumber, isMoney } from '../../src/core/domain/number-format';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const plain = (s: string) => s.replace(/\u202f/g, ' ');

describe('montants et unités', () => {
  it('une unité de monnaie donne des centimes, avec ou sans présentation « Montant »', () => {
    for (const unit of ['€', '€ HT', 'EUR', 'euros', '€/jour', 'CHF']) expect(plain(formatNumber({ unit }, 1430.9)), unit).toBe(`1 430,90\u00a0${unit}`);
    expect(plain(formatNumber({ format: 'amount' }, 1430.9))).toBe('1 430,90\u00a0€');
    expect(plain(formatNumber({ unit: '€' }, 1430))).toBe('1 430\u00a0€');
  });

  it('une autre unité, ou un nombre de décimales choisi, ne change pas', () => {
    for (const unit of ['k€', 'M€', 'jours', 'européens', 'kg']) expect(isMoney({ unit }), unit).toBe(false);
    expect(formatNumber({ unit: 'k€' }, 1.5)).toBe('1,5\u00a0k€');
    expect(formatNumber({ unit: '€', decimals: 1 }, 2.25)).toBe('2,3\u00a0€');
    expect(formatNumber({ unit: 'jours' }, 3.5)).toBe('3,5\u00a0jours');
  });

  it('l’unité ne passe jamais seule à la ligne', () => {
    for (const def of [{ unit: '€' }, { unit: 'jours' }, { format: 'percent' as const }, { format: 'amount' as const }]) expect(formatNumber(def, 12)).not.toMatch(/ /);
  });

  it('le budget envisagé d’un projet s’écrit dans la devise du budget', () => {
    const def = METHOD_LIBRARY.map((e) => e.definition).find((m) => m.key.endsWith('flux') && m.projectFields.some((f) => f.key === 'enveloppe_budgetaire'))!;
    const field = def.projectFields.find((f) => f.key === 'enveloppe_budgetaire')!;
    expect(plain(formatNumber(shownProjectField(def, field), 1250000))).toBe('1 250 000\u00a0€');
  });
});
