/**
 * Repli sur LibreOffice quand Microsoft Office échoue (souhait du propriétaire, recette de son poste du 18/12/2026 :
 * PowerPoint refusait une présentation, « HRESULT E_FAIL », alors que le LibreOffice de Project OS était installé).
 * Office est simulé par le lanceur d'essai (`fake-office.ts`) ; LibreOffice est le vrai, trouvé comme le produit le trouve
 * (PATH en développement) : essai sauté sans lui.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONVERTER_ENV, convertFile, locateLibreOffice } from '../../src/backend/modules/documents/converter';
import { writeFakeOffice } from '../fixtures/formats/fake-office';
import { writePptx } from '../fixtures/formats/pptx-builder';

const libreOffice = (() => {
  const saved = process.env[CONVERTER_ENV];
  delete process.env[CONVERTER_ENV];
  try {
    return locateLibreOffice();
  } finally {
    if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
  }
})();

let scratch: string;
let office: string;
beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'repli-office-'));
  office = `office:${writeFakeOffice(scratch)}`;
  delete process.env[CONVERTER_ENV];
  process.env.FAKE_OFFICE_FAIL = 'Une erreur HRESULT E_FAIL a été retournée à partir d’un appel à un composant COM.';
});
afterEach(() => {
  for (const k of [CONVERTER_ENV, 'FAKE_OFFICE_FAIL']) delete process.env[k];
  rmSync(scratch, { recursive: true, force: true });
});

const isPdf = (b: Buffer) => b.subarray(0, 5).toString('latin1') === '%PDF-';

describe.skipIf(!libreOffice)('Office en échec : LibreOffice du poste fait la conversion', () => {
  it('présentation refusée par PowerPoint : PDF produit par LibreOffice', async () => {
    const deck = writePptx(join(scratch, 'comite.pptx'), {});
    expect(isPdf(await convertFile(office, deck, 'pdf', 'Diapositives'))).toBe(true);
  }, 120_000);

  it('document Word refusé : PDF produit par LibreOffice', async () => {
    expect(isPdf(await convertFile(office, resolve('tests/fixtures/formats/texte/note.docx'), 'pdf', 'Voir le document'))).toBe(true);
  }, 120_000);

  it('Office imposé par la variable de développement : pas de repli, le refus d’Office est rendu', async () => {
    process.env[CONVERTER_ENV] = office;
    await expect(convertFile(office, resolve('tests/fixtures/formats/texte/note.docx'), 'pdf', 'Voir le document')).rejects.toThrow(/Microsoft Office n’a produit aucun fichier/);
  });
});
