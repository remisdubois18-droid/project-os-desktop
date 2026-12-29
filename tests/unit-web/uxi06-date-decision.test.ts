/** UXI-06 : une décision pas encore prise ne montre jamais une date de décision. */
import { describe, expect, it } from 'vitest';
import type { DecisionEntry } from '../../src/core/decisions';
import { undecidedDate } from '../../src/renderer/features/decisions/DecisionRegister';

const e = (outcome: string, date: string | null, due?: string) => ({ outcome, date, ...(due ? { followUp: { due } } : {}) }) as unknown as DecisionEntry;

describe('date d’une décision à prendre', () => {
  it('l’échéance d’abord, puis la date attendue, sinon « Non datée »', () => {
    expect(undecidedDate(e('pending', '2027-01-20', '2027-01-15'))).toBe('À décider avant le 15/01/2027');
    expect(undecidedDate(e('pending', '2027-01-20'))).toBe('Attendue le 20/01/2027');
    expect(undecidedDate(e('pending', null))).toBe('Non datée');
    expect(undecidedDate(e('taken', null))).toBe('Non datée');
  });
});
