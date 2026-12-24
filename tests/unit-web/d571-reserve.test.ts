/** Relecture d'ensemble, registres-5 : la phrase de la réserve pour imprévus quand un virement en retire plus que le prévu. */
import { describe, expect, it } from 'vitest';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import { formatMoney } from '../../src/core/finance/format';
import { reserveSentence } from '../../src/renderer/features/finance/BudgetTransfers';

const summary = (planned: number, remaining: number) => ({ currency: '€', reserve: { planned, remaining } }) as BudgetSummary;

describe('réserve pour imprévus', () => {
  it('dit ce qui reste, et si les risques en demandent plus', () => {
    expect(reserveSentence(summary(700, 600), null)).toEqual({ text: 'Réserve pour imprévus : il reste 600,00 € sur 700,00 €.', short: false });
    expect(reserveSentence(summary(700, 600), 650)).toEqual({ text: 'Réserve pour imprévus : il reste 600,00 € sur 700,00 €. Les risques en demandent 650,00 €.', short: true });
  });

  it('un prévu négatif : dit ce qui manque, jamais « il reste 0,00 € sur −1 000,00 € »', () => {
    expect(reserveSentence(summary(-1000, 0), null)).toEqual({ text: `Réserve pour imprévus : il manque ${formatMoney(1000)} €, les virements en retirent trop.`, short: true });
  });
});
