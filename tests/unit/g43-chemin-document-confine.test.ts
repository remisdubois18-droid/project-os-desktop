// Intégration g43 (point ouvert de la revue de SM-34, D-212) : le chemin d'un document lu dans la base ne sort jamais de son dossier
// (l'espace, ou le dossier des documents réglé sur ce poste) : un `..` est refusé, jamais suivi.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Db } from '../../src/backend/db/sqlite';
import { attachDocumentsFolder, resolveDocumentPath } from '../../src/backend/workspace/integrity';

const base = (): Db => ({}) as Db;
const ESPACE = join('/', 'tmp', 'espace');
const DOCS = join('/', 'tmp', 'mes-documents');

describe('g43 — chemin d’un document confiné', () => {
  it('témoins : un chemin ordinaire reste dans son dossier', () => {
    const db = base();
    expect(resolveDocumentPath(db, ESPACE, 'files/documents/a/b.docx')).toBe(join(ESPACE, 'files', 'documents', 'a', 'b.docx'));
    attachDocumentsFolder(db, DOCS);
    expect(resolveDocumentPath(db, ESPACE, 'files/documents/a/b.docx')).toBe(join(DOCS, 'a', 'b.docx'));
    expect(resolveDocumentPath(db, ESPACE, 'files/imports/x.csv')).toBe(join(ESPACE, 'files', 'imports', 'x.csv'));
  });
  it('un « .. » qui sort de l’espace est refusé', () => {
    expect(() => resolveDocumentPath(base(), ESPACE, '../x')).toThrow();
    expect(() => resolveDocumentPath(base(), ESPACE, 'files/../../etc/passwd')).toThrow();
  });
  it('un « .. » qui sort du dossier des documents réglé est refusé', () => {
    const db = base();
    attachDocumentsFolder(db, DOCS);
    expect(() => resolveDocumentPath(db, ESPACE, 'files/documents/../../etc/passwd')).toThrow();
    expect(() => resolveDocumentPath(db, ESPACE, 'files/documents/../x')).toThrow();
  });
});
