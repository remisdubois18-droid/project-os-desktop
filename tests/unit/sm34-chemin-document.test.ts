/**
 * SM-34 (R2 de SM-29, D-210) — une seule fonction de chemin d'un document : `resolveDocumentPath`
 * (`src/backend/workspace/integrity.ts`, partagée : le module `core` ne peut pas importer le module `documents`). `methods.ts` ne recopie plus sa règle (« files/documents/… sous le dossier
 * réglé, tout le reste dans l'espace »). Essai de source : la copie réapparaît, il devient rouge.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const lire = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');

describe('SM-34 R2 — une seule fonction de chemin d’un document', () => {
  const methods = lire('src/backend/modules/core/methods.ts');
  it('methods.ts appelle documentPath, qui l’appelle après le magasin (D-500)', () => {
    expect(methods).toMatch(/documentPath\(/);
  });
  it('methods.ts ne recopie pas la règle (ni préfixe files/documents, ni DOCUMENTS_FILES_PREFIX, ni documentsFolderOf)', () => {
    expect(methods).not.toContain("'files/documents'");
    expect(methods).not.toContain('DOCUMENTS_FILES_PREFIX');
    expect(methods).not.toContain('documentsFolderOf');
  });
  it('la règle n’est écrite qu’une fois : définie dans workspace/integrity.ts, reprise par documents/folder.ts', () => {
    expect(lire('src/backend/workspace/integrity.ts')).toContain('export function resolveDocumentPath');
    const folder = lire('src/backend/modules/documents/folder.ts');
    expect(folder).not.toContain('export function resolveDocumentPath');
    expect(folder).toContain("export { resolveDocumentPath } from '../../workspace/integrity'");
  });
});
