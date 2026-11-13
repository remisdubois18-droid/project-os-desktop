/**
 * V2-3 (Demande AUD-4-D2) : le résumé « Proposition acceptée … malgré n alerte(s) à vérifier » est produit par le module des réunions
 * et relu par `access/service.ts` et `backup/audit.ts` : un seul texte, accordé (« 1 alerte », « 2 alertes »), et les résumés déjà
 * écrits avec l’ancien « alerte(s) » restent relus.
 */
import { describe, expect, it } from 'vitest';
import { acceptedAlertsSuffix, withoutAcceptedAlertsSuffix } from '../../src/core/meetings';

describe('suffixe d’alertes du résumé d’une proposition acceptée', () => {
  it('singulier, pluriel, aucune alerte', () => {
    expect(acceptedAlertsSuffix(0)).toBe('');
    expect(acceptedAlertsSuffix(1)).toBe(' malgré 1 alerte à vérifier');
    expect(acceptedAlertsSuffix(2)).toBe(' malgré 2 alertes à vérifier');
  });
  it('retire le suffixe écrit pour n alertes, ancien libellé compris ; sinon rien', () => {
    expect(withoutAcceptedAlertsSuffix('Proposition acceptée : A-1 « T »' + acceptedAlertsSuffix(2), 2)).toBe('Proposition acceptée : A-1 « T »');
    expect(withoutAcceptedAlertsSuffix('Proposition acceptée : A-1 « T » malgré 1 alerte(s) à vérifier', 1)).toBe('Proposition acceptée : A-1 « T »');
    expect(withoutAcceptedAlertsSuffix('Proposition acceptée : A-1 « T »', 0)).toBe('Proposition acceptée : A-1 « T »');
    expect(withoutAcceptedAlertsSuffix('Proposition acceptée : A-1 « T » malgré 2 alertes à vérifier', 1)).toBeNull();
  });
});
