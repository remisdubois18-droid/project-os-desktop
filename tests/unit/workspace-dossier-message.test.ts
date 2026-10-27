/**
 * Message d'un mauvais dossier des documents (CORR-V11C-RESTES, défaut 17) : le fichier attendu est nommé par son nom
 * lisible, sans identifiant de document ni préfixe de version interne.
 */
import { describe, expect, it } from 'vitest';
import { expectedFileName } from '../../src/backend/workspace/manager';

describe('nom lisible du fichier attendu dans un mauvais dossier', () => {
  it('retire l’identifiant du document, le dossier des versions et le préfixe de version', () => {
    expect(expectedFileName('01a17c30-aaaa-bbbb-cccc-0123456789ab/versions/v1-N-1 Note.docx')).toBe('N-1 Note.docx');
    expect(expectedFileName('01a17c30-aaaa-bbbb-cccc-0123456789ab/versions/v12-Plan.xlsx')).toBe('Plan.xlsx');
  });
  it('garde le nom d’un fichier de travail qui ne porte pas de préfixe de version', () => {
    expect(expectedFileName('01a17c30-aaaa/v2-Note.docx')).toBe('v2-Note.docx');
    expect(expectedFileName('Note.docx')).toBe('Note.docx');
  });
});
