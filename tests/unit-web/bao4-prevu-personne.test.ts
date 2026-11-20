/** BAO-4 étape 2 — ligne « par personne » du tableau : le réalisé, et le prévu de la personne d'après les affectations, sans mot d'évaluation. */
import { describe, expect, it } from 'vitest';
import { formatAmount } from '../../src/core/finance/format';
import { minePlannedText, personLine } from '../../src/renderer/features/timesheets/model';

describe('BAO-4 étape 2 : prévu par personne (modèle d’écran)', () => {
  it('avec un prévu : « 4 j passés, 6 j prévus » ; sans prévu : le réalisé seul ; aucun mot de jugement', () => {
    expect(personLine({ actual: 4, planned: 6 }, 'j', formatAmount)).toBe('4 j passés, 6 j prévus');
    expect(personLine({ actual: 0, planned: 2.5 }, 'j', formatAmount)).toBe('0 j passé, 2,5 j prévus');
    expect(personLine({ actual: 1.5 }, 'h', formatAmount)).toBe('1,5 h');
    expect(personLine({ actual: 7, planned: 6 }, 'j', formatAmount)).not.toMatch(/retard|dépass|trop|insuffisant/i);
  });

  it('« sur 6 prévus pour moi », « sur 1 prévu pour moi » : accordé comme la ligne par personne', () => {
    expect(minePlannedText(6, formatAmount)).toBe('sur 6 prévus pour moi');
    expect(minePlannedText(2, formatAmount)).toBe('sur 2 prévus pour moi');
    expect(minePlannedText(1, formatAmount)).toBe('sur 1 prévu pour moi');
    expect(minePlannedText(1.5, formatAmount)).toBe('sur 1,5 prévu pour moi');
    expect(minePlannedText(0.5, formatAmount)).toBe('sur 0,5 prévu pour moi');
  });
});
