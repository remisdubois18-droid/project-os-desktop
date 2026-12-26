/** Espaces insécables : un guillemet, un montant ou un pourcentage reste avec son mot ou son nombre. */
import { describe, expect, it } from 'vitest';
import { percentText, tied, withUnit } from '../../src/core/domain/spacing';

describe('espaces insécables', () => {
  it('le nombre garde son unité', () => {
    expect(withUnit('1 000,00', '€')).toBe('1 000,00\u00a0€');
    expect(percentText(39.6)).toBe('40\u00a0%');
  });

  it('un texte composé ailleurs : guillemets, « € » et « % », sans toucher au reste ni à ce qui est déjà juste', () => {
    expect(tied('La tâche « Plan A » : 40 %, puis 12 €')).toBe('La tâche «\u00a0Plan A\u00a0» : 40\u00a0%, puis 12\u00a0€');
    expect(tied('«\u00a0Plan\u00a0»')).toBe('«\u00a0Plan\u00a0»');
    expect(tied('Rien à lier ici')).toBe('Rien à lier ici');
  });
});
