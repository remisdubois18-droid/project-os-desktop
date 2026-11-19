/**
 * IA-REF (UC-41) — champs proposés par « Remplir un champ avec l'assistant » : un champ « référence » non calculé est
 * proposé (réponse du propriétaire du 2026-11-19, question 23 : « Non, l'ouvrir ») ; un champ calculé reste exclu.
 */
import { describe, expect, it } from 'vitest';
import { FILL_INTRO, FILL_LIST_NOTICE_TEXT, fillableFields } from '../../src/renderer/features/providers/anonymize-texts';

describe('champs que l’assistant peut remplir', () => {
  it('le champ « référence » est proposé ; un champ calculé, même de type « référence », reste exclu', () => {
    const fields = [
      { key: 'resume', label: 'Résumé', type: 'text' },
      { key: 'histoire', label: 'Élément du carnet', type: 'reference', refType: 'histoire' },
      { key: 'calcule', label: 'Calculé', type: 'number', formula: { value: 1 } },
      { key: 'lien_calcule', label: 'Lien calculé', type: 'reference', formula: { field: 'x' } },
    ];
    expect(fillableFields(fields)).toEqual([
      { key: 'resume', label: 'Résumé' },
      { key: 'histoire', label: 'Élément du carnet' },
    ]);
  });

  it('le texte de présentation ne dit plus que la référence est exclue : il dit la liste envoyée et le contrôle de la réponse', () => {
    expect(FILL_INTRO).toContain('autre élément');
    expect(FILL_INTRO).toContain('la liste des éléments');
    expect(FILL_INTRO).toContain('référence de cette liste');
    expect(FILL_LIST_NOTICE_TEXT).toBe('Les titres de N éléments partent ; seuls les noms, montants et coordonnées connus de ce poste sont masqués : relisez la liste.');
  });
});
