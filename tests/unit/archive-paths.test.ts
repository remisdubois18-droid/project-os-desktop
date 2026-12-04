/**
 * CH-29, C-I-10 : règle unique de chemin sûr d'une entrée d'archive (sauvegardes, extensions : point ou espace final
 * refusés) ; noms de périphériques réservés de Windows reconnus à part et évités dans les noms écrits (NOUVEAU-C-1).
 */
import { describe, expect, it } from 'vitest';
import { avoidReservedName, isPortableSegment, isSafeArchivePath, isWindowsReservedName, portableFileName, windowsReservedSegment } from '../../src/core/domain/archive-paths';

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

  it('reconnaît les noms de périphériques réservés de Windows, avec ou sans extension, quelle que soit la casse (NOUVEAU-C-3)', () => {
    const reserved = ['CON', 'con', 'PRN', 'AUX', 'NUL', 'nul.txt', 'COM1', 'com9.docx', 'LPT1', 'Lpt9.json', 'CON.tar.gz', 'COM0', 'LPT0', 'COM¹', 'lpt³.txt', 'CONIN$', 'conout$.log', 'nul .txt'];
    for (const name of reserved) {
      expect(isWindowsReservedName(name), name).toBe(true);
      expect(isPortableSegment(name), name).toBe(false);
      // Pas une question de sécurité : le chemin reste sûr, le refus dépend du système où il serait écrit.
      expect(isSafeArchivePath(`files/${name.replace(/ /g, '')}`, 1024), name).toBe(true);
    }
    for (const name of ['COM10', 'LPT10', 'CONSOLE', 'aux-notes.txt', 'nullité.txt', 'xcon', 'con-1.txt']) {
      expect(isWindowsReservedName(name), name).toBe(false);
      expect(isPortableSegment(name), name).toBe(true);
    }
    expect(windowsReservedSegment('files/aux/rapport.txt')).toBe('aux');
    expect(windowsReservedSegment('files/pieces/nul.txt')).toBe('nul.txt');
    expect(windowsReservedSegment('files/pieces/nullité.txt')).toBeNull();
  });

  it('rend portable un nom réservé et un nom quelconque (règle unique des fichiers écrits par le logiciel)', () => {
    expect(avoidReservedName('aux.csv')).toBe('aux_.csv');
    expect(avoidReservedName('CON')).toBe('CON_');
    expect(avoidReservedName('com1.tar.gz')).toBe('com1_.tar.gz');
    expect(avoidReservedName('nul .txt')).toBe('nul_.txt');
    expect(avoidReservedName('rapport.docx')).toBe('rapport.docx');
    expect(portableFileName('aux.csv', 'fichier', 150)).toBe('aux_.csv');
    expect(portableFileName('  Compte  rendu : v2?.docx. ', 'fichier', 150)).toBe('Compte rendu _ v2_.docx');
    expect(portableFileName('...', 'fichier', 150)).toBe('fichier');
    expect(portableFileName('abc. def', 'fichier', 4)).toBe('abc');
    // Revue MC50-CO-1 : jamais une moitié de paire UTF-16, ni coupée par la borne ni reçue isolée.
    const wellFormed = (s: string) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);
    expect(portableFileName('ab\u{1f600}', 'fichier', 3)).toBe('ab');
    expect(portableFileName('a\ud800b', 'fichier', 150)).toBe('a_b');
    // Revue MC51-CO-1 : moitié basse isolée remplacée ; borne d'un nom réservé raccourci sans couper une paire.
    expect(portableFileName('a\udc00b', 'fichier', 150)).toBe('a_b');
    expect(portableFileName('aux.\u{1f600}', 'f', 6)).toBe('aux_');
    for (let n = 1; n <= 12; n++) {
      for (const name of ['\u{1f600}'.repeat(10), `x${'\u{1f600}'.repeat(10)}`, 'aux\u{1f600}.txt']) {
        const out = portableFileName(name, 'f', n);
        expect(out.length <= n && wellFormed(out), `${JSON.stringify(name)} ${n} → ${JSON.stringify(out)}`).toBe(true);
      }
    }
    // BAO-16-D13 (FINITIONS-D280 F3) : contrôles C1 (U+0080 à U+009F) et non-caractères (U+FDD0 à U+FDEF, U+xFFFE et U+xFFFF de
    // chaque plan) remplacés par `_`, comme les autres caractères refusés ; une paire de non-caractère du plan astral donne un seul `_`.
    expect(portableFileName('A\u0080B\u0085C\u009FD', 'fichier', 150)).toBe('A_B_C_D');
    expect(portableFileName('\uFFFEa\uFFFF', 'fichier', 150)).toBe('_a_');
    expect(portableFileName('x\uFDD0y\uFDEFz', 'fichier', 150)).toBe('x_y_z');
    expect(portableFileName('p\u{1FFFE}q\u{10FFFF}r', 'fichier', 150)).toBe('p_q_r');
    // Témoins juste avant et après les plages : U+007F (DEL) est remplacé (RESTES-D281 point 2) ; les autres restent inchangés (U+00A0 est un blanc).
    expect(portableFileName('a\u007Fb', 'fichier', 150)).toBe('a_b'); // DEL remplacé
    expect(portableFileName('a\u00A0b\u00A1c', 'fichier', 150)).toBe('a b\u00A1c');
    expect(portableFileName('a\uFDCFb\uFDF0c\uFFFDd\u{1FFFD}e', 'fichier', 150)).toBe('a\uFDCFb\uFDF0c\uFFFDd\u{1FFFD}e');
    // Le `_` d'un nom réservé ne fait pas dépasser la longueur (NOUVEAU-D-15).
    expect(portableFileName('auxx', 'fichier', 3)).toBe('au');
    expect(portableFileName('aux.csv', 'fichier', 7)).toBe('aux_.cs');
    for (const n of ['aux.csv', 'x'.repeat(300), 'a/b\\c', ' NUL ', 'lpt¹.json']) {
      const out = portableFileName(n, 'fichier', 120);
      expect(isPortableSegment(out), out).toBe(true);
      expect(out.length).toBeLessThanOrEqual(122);
    }
  });

  it('borne la longueur', () => {
    expect(isSafeArchivePath('a'.repeat(200), 200)).toBe(true);
    expect(isSafeArchivePath('a'.repeat(201), 200)).toBe(false);
  });
});
