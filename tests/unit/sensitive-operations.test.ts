import { describe, expect, it } from 'vitest';
import {
  MINIMUM_SENSITIVE_OPERATION_CATEGORIES,
  SENSITIVE_OPERATION_CATEGORIES,
  SENSITIVE_OPERATION_CATEGORY_IDS,
  sensitiveOperationLabel,
} from '../../src/core/contracts/sensitive-operations';

describe('liste commune des opérations sensibles (RC-04, EC-47)', () => {
  it('contient une seule entrée par identifiant, dans l’ordre des identifiants', () => {
    expect(SENSITIVE_OPERATION_CATEGORIES.map((c) => c.id)).toEqual([...SENSITIVE_OPERATION_CATEGORY_IDS]);
    expect(new Set(SENSITIVE_OPERATION_CATEGORIES.map((c) => c.id)).size).toBe(SENSITIVE_OPERATION_CATEGORIES.length);
  });

  it('garde le minimum de RC-04 : suppression ou archivage, écrasement des deux côtés, décision dans un état terminé', () => {
    expect([...MINIMUM_SENSITIVE_OPERATION_CATEGORIES]).toEqual(['deletion', 'overwrite_both_sides', 'terminal_state_decision']);
  });

  it('nomme le domaine de chaque catégorie hors minimum et donne un libellé lisible à chacune', () => {
    for (const c of SENSITIVE_OPERATION_CATEGORIES) {
      expect(c.label.length).toBeGreaterThan(10);
      expect(sensitiveOperationLabel(c.id)).toBe(c.label);
      if (!c.minimum) expect(c.domain).toBeTruthy();
    }
  });
});
