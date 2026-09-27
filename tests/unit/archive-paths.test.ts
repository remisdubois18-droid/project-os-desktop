/**
 * CH-29, C-I-10 : règle unique de chemin sûr d'une entrée d'archive (sauvegardes, extensions), segments utilisables
 * tels quels sous Windows (point ou espace final, noms de périphériques réservés).
 */
import { describe, expect, it } from 'vitest';
import { isPortableSegment, isSafeArchivePath } from '../../src/core/domain/archive-paths';

describe('chemin sûr d’une entrée d’archive', () => {
  it('accepte les chemins relatifs ordinaires, accents et espaces compris', () => {
    for (const ok of ['a.txt', 'files/réunions/CR 1.docx', 'methods/suivi-1.0.0.json', 'files/console.txt', 'files/com10.txt', 'files/CONx.txt', 'files/.cache/a']) {
      expect(isSafeArchivePath(ok, 1024), ok).toBe(true);
    }
  });

  it('refuse remontée, chemin absolu, lecteur, séparateur Windows, segment vide et caractères réservés', () => {
    for (const ko of ['', '/etc/passwd', '../x', 'a/../b', 'a/./b', 'a//b', 'C:/x', 'a\\b', 'a/b:c', 'a/b?c', 'a/b*c', 'a/b|c', 'a/b"c', 'a/<b>', 'a/b\u0000c', 'a/b\nc']) {
      expect(isSafeArchivePath(ko, 1024), JSON.stringify(ko)).toBe(false);
    }
  });

  it('refuse un segment terminé par un point ou une espace (retirés par Windows)', () => {
    for (const ko of ['files/x.', 'files/x ', 'files/dossier./a.txt', 'files/dossier /a.txt']) expect(isSafeArchivePath(ko, 1024), ko).toBe(false);
  });

  it('refuse les noms de périphériques réservés de Windows, avec ou sans extension, quelle que soit la casse', () => {
    for (const name of ['CON', 'con', 'PRN', 'AUX', 'NUL', 'nul.txt', 'COM1', 'com9.docx', 'LPT1', 'Lpt9.json', 'CON.tar.gz']) {
      expect(isPortableSegment(name), name).toBe(false);
      expect(isSafeArchivePath(`files/${name}`, 1024), name).toBe(false);
    }
    for (const name of ['COM0', 'LPT0', 'COM10', 'CONSOLE', 'aux-notes.txt', 'nullité.txt']) expect(isPortableSegment(name), name).toBe(true);
  });

  it('borne la longueur', () => {
    expect(isSafeArchivePath('a'.repeat(200), 200)).toBe(true);
    expect(isSafeArchivePath('a'.repeat(201), 200)).toBe(false);
  });
});
