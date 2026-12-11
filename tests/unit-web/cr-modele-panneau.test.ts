/**
 * CR-MODELE étape 2 (UC-32, UC-23, UC-25) : règles pures de l'export avec un modèle dans l'onglet « Compte rendu » —
 * formats offerts selon le format du modèle et la présence de LibreOffice, présélection du dernier modèle publié (C-b).
 * Le parcours complet à l'écran est prouvé par l'e2e `cr-modele.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import { PDF_ABSENT_NOTE, preselectedTemplate, templatedFormats } from '../../src/renderer/features/meetings/MinutesPanel';

describe('formats avec un modèle', () => {
  it('modèle Word : Word, jamais ODT ni page web ; PDF seulement si LibreOffice est présent', () => {
    expect(templatedFormats('docx', true).map((f) => f.format)).toEqual(['docx', 'pdf']);
    expect(templatedFormats('docx', true).every((f) => !f.disabledReason)).toBe(true);
    const none = templatedFormats('docx', false);
    expect(none.find((f) => f.format === 'pdf')).toMatchObject({ disabledReason: PDF_ABSENT_NOTE });
    expect(none.find((f) => f.format === 'docx')?.disabledReason).toBeUndefined();
  });
  it('modèle ODT : ODT, jamais Word ; pas de conversion croisée', () => {
    expect(templatedFormats('odt', true).map((f) => f.format)).toEqual(['odt', 'pdf']);
    expect(templatedFormats('odt', false).map((f) => f.format)).not.toContain('docx');
  });
  it('message PDF absent : propose Word ou ODT', () => {
    expect(PDF_ABSENT_NOTE).toMatch(/LibreOffice/);
    expect(PDF_ABSENT_NOTE).toMatch(/Word ou en ODT/);
  });
});

describe('présélection (C-b)', () => {
  it('le premier de la liste (le dernier publié) ; aucun modèle : vide', () => {
    expect(preselectedTemplate([{ id: 'recent' }, { id: 'ancien' }])).toBe('recent');
    expect(preselectedTemplate([])).toBe('');
  });
});
