/**
 * Mandat D-288, tranche suites-libelles, point 2 (suite de la vague 2) : deux libellés du catalogue des droits disent ce que fait la
 * méthode. `documents.exportNative` exporte une copie à l'identique de tout format (`original` : DOCX, XLSX, PPTX, PDF…) ou le PDF
 * imprimé ; `meetings.slideDeck` montre les diapositives d'une pièce jointe (présentation convertie, PDF ou image lus tels quels).
 * Libellés seulement : même groupe, même nature, même cible, mêmes compteurs.
 */
import { describe, expect, it } from 'vitest';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import { NATIVE_EXPORT_FORMATS } from '../../src/core/contracts/api/documents';

describe('suites-libelles, point 2 — libellés du catalogue des droits', () => {
  it('documents.exportNative ne dit plus « (DOCX, PDF) » seulement', () => {
    const e = CAPABILITY_PRECISIONS['documents.exportNative']!;
    expect(e.label).toBe('Exporter un document sans programme tiers (copie à l’identique de tout format, ou PDF)');
    expect(e.label).not.toContain('(DOCX, PDF)');
    expect(e.group).toBe('documents');
    expect(e.nature).toBe('read');
    // La méthode exporte bien la copie d'origine (XLSX, PPTX…) en plus du DOCX et du PDF.
    expect([...NATIVE_EXPORT_FORMATS]).toEqual(['docx', 'pdf', 'original']);
  });

  it('meetings.slideDeck ne dit plus « Dériver le PDF d’une présentation jointe »', () => {
    const e = CAPABILITY_PRECISIONS['meetings.slideDeck']!;
    expect(e.label).toBe('Afficher les diapositives d’une pièce jointe (présentation, PDF ou image)');
    expect(e.group).toBe('meetings');
    expect(e.nature).toBe('read');
  });
});
