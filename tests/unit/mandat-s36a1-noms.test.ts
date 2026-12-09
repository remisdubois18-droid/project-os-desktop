/**
 * Mandat D-288, tranche s36a1 (S36-a) — noms d'entrée du dossier d'un projet : ASCII courts, sûrs (`isSafeArchivePath`), sans nom
 * réservé de Windows (`unwritableEntries(…, 'win32')` vide), longueur bornée, références en double distinguées ; jamais tirés du
 * titre. Nom de fichier proposé et extensions réservées aux fichiers chiffrés.
 */
import { describe, expect, it } from 'vitest';
import { unwritableEntries } from '../../src/core/backup/format';
import {
  DOSSIER_ENTRY_MAX,
  documentFolders,
  dossierFileName,
  hasEncryptedExtension,
  isDossierEntryName,
  pieceEntryName,
  pieceExtension,
} from '../../src/core/backup/dossier';
import { isSafeArchivePath, portableFileName } from '../../src/core/domain/archive-paths';

const DOCS = [
  { id: 'a', reference: 'DOC-2' },
  { id: 'b', reference: 'DOC-2' },
  { id: 'c', reference: 'doc-2' },
  { id: 'd', reference: 'Réf. été/2026 : « CON »' },
  { id: 'e', reference: 'CON' },
  { id: 'f', reference: 'nul' },
  { id: 'g', reference: '' },
  { id: 'h', reference: null },
  { id: 'i', reference: 'X'.repeat(300) },
  { id: 'j', reference: '..\\..\\Windows' },
  { id: 'k', reference: 'COM1.' },
];

describe('noms d’entrée', () => {
  const folders = documentFolders(DOCS);

  it('dossiers ASCII, distincts sans tenir compte de la casse, sans nom réservé de Windows', () => {
    expect(folders.get('a')).toBe('DOC-2');
    expect(folders.get('b')).toBe('DOC-2-2');
    expect(folders.get('c')).toBe('doc-2-3');
    expect(folders.get('d')).toBe('Ref-ete-2026-CON');
    expect(folders.get('e')).toBe('CON_');
    expect(folders.get('f')).toBe('nul_');
    expect(folders.get('g')).toBe('document');
    expect(folders.get('h')).toBe('document-2');
    expect(folders.get('i')!.length).toBeLessThanOrEqual(40);
    expect(folders.get('j')).toBe('Windows');
    expect(folders.get('k')).toBe('COM1_');
    const lower = [...folders.values()].map((x) => x.toLowerCase());
    expect(new Set(lower).size).toBe(lower.length);
  });

  it('entrées sûres, courtes, lisibles par l’Explorateur ; jamais le titre', () => {
    const names = DOCS.flatMap((d) => [1, 2, 12].map((v) => pieceEntryName(folders.get(d.id)!, v, 'Compte rendu « final » de l’été.DOCX')));
    for (const n of names) {
      expect(isDossierEntryName(n), n).toBe(true);
      expect(isSafeArchivePath(n, DOSSIER_ENTRY_MAX), n).toBe(true);
      expect(n).toMatch(/^documents\/[A-Za-z0-9_-]+\/v\d+(\.[a-z0-9]+)?$/);
      expect(n).not.toContain('Compte');
    }
    expect(unwritableEntries(names, 'win32')).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
    expect(pieceEntryName('DOC-2', 1, 'Bail.docx')).toBe('documents/DOC-2/v1.docx');
  });

  it('extension : minuscules ASCII, bornée, sinon rien', () => {
    expect(pieceExtension('Bail final.DOCX')).toBe('.docx');
    expect(pieceExtension('archive.tar.gz')).toBe('.gz');
    expect(pieceExtension('sans extension')).toBe('');
    expect(pieceExtension('bizarre.ex€')).toBe('');
    expect(pieceExtension('long.abcdefghijk')).toBe('');
    expect(pieceExtension('.docx')).toBe('.docx');
  });

  it('contrôle d’un nom : refuse non-ASCII, nom réservé, chemin qui remonte, trop long', () => {
    expect(isDossierEntryName('documents/DOC-2/v1.docx')).toBe(true);
    expect(isDossierEntryName('documents/Été/v1.docx')).toBe(false);
    expect(isDossierEntryName('documents/CON/v1.docx')).toBe(false);
    expect(isDossierEntryName('documents/../v1.docx')).toBe(false);
    expect(isDossierEntryName(`documents/${'x'.repeat(DOSSIER_ENTRY_MAX)}/v1`)).toBe(false);
  });
});

describe('nom de fichier proposé', () => {
  const day = new Date(2026, 11, 9, 15, 30);
  it('AAAAMMJJ-<projet>-dossier, .posdossier chiffré, .zip en clair, sans caractère interdit', () => {
    expect(dossierFileName(day, 'Intranet', true)).toBe('20261209-Intranet-dossier.posdossier');
    expect(dossierFileName(day, 'Intranet', false)).toBe('20261209-Intranet-dossier.zip');
    // Règle unique `portableFileName` : caractère interdit remplacé par « _ », nom réservé évité, longueur bornée.
    expect(dossierFileName(day, 'Refonte: site/RH <2027>?', true)).toBe(`20261209-${portableFileName('Refonte: site/RH <2027>?', 'projet', 60)}-dossier.posdossier`);
    expect(dossierFileName(day, 'Refonte: site/RH <2027>?', true)).toBe('20261209-Refonte_ site_RH _2027__-dossier.posdossier');
    expect(dossierFileName(day, '   ', false)).toBe('20261209-projet-dossier.zip');
    expect(dossierFileName(day, 'x'.repeat(200), false).length).toBeLessThanOrEqual(9 + 60 + 12);
  });
  it('extensions réservées aux fichiers chiffrés', () => {
    for (const n of ['a.posdossier', 'A.POSDOSSIER', 'b.posexport', 'c.posbackup']) expect(hasEncryptedExtension(n), n).toBe(true);
    for (const n of ['a.zip', 'a.posdossier.zip', 'posdossier']) expect(hasEncryptedExtension(n), n).toBe(false);
  });
});
