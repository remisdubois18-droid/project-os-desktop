/**
 * T5b, étape 5 — règle pure du collage `board-paste.ts` (UC-16). Aucun accès à la base, aucun `.tsx`, aucune date.
 * Essai écrit dans la même passe que le code (écart à « essais d'abord », dit au journal de la fiche).
 */
import { describe, expect, it } from 'vitest';
import { cleanLine, isMultiLinePaste, normalizePaste, PASTE_LINE_MAX, PASTE_MAX_LINES, PASTE_TEXT_MAX } from '../../src/core/domain/board-paste';

const lines = (text: string): string[] => {
  const r = normalizePaste(text);
  if (!r.ok) throw new Error(`refusé : ${JSON.stringify(r.refusal)}`);
  return r.lines;
};
const refusal = (text: string) => {
  const r = normalizePaste(text);
  if (r.ok) throw new Error('accepté');
  return r.refusal;
};

describe('normalizePaste', () => {
  it('une, deux, 50 lignes acceptées ; 51 refusées en entier avec leur nombre', () => {
    expect(lines('a')).toEqual(['a']);
    expect(lines('a\nb')).toEqual(['a', 'b']);
    expect(lines(Array.from({ length: PASTE_MAX_LINES }, (_, i) => `l${i}`).join('\n'))).toHaveLength(50);
    expect(refusal(Array.from({ length: PASTE_MAX_LINES + 1 }, (_, i) => `l${i}`).join('\n'))).toEqual({ kind: 'tooManyLines', count: 51 });
  });
  it('lignes vides et blancs seuls ignorés ; un texte sans aucune ligne est refusé', () => {
    expect(lines('\n\n  a \n \t \n\nb\n')).toEqual(['a', 'b']);
    expect(refusal('')).toEqual({ kind: 'empty' });
    expect(refusal('  \n\t\n \u200B ')).toEqual({ kind: 'empty' });
  });
  it('tous les séparateurs : \\r\\n, \\r, \\n, U+2028, U+2029, U+0085', () => {
    expect(lines('a\r\nb\rc\nd\u2028e\u2029f\u0085g')).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  });
  it('la puce du début de ligne est retirée une seule fois ; sans espace derrière elle reste', () => {
    expect(lines('- a\n* b\n• c\n– d')).toEqual(['a', 'b', 'c', 'd']);
    expect(lines('- - a')).toEqual(['- a']);
    expect(lines('-a\n*b\n--c')).toEqual(['-a', '*b', '--c']);
    expect(lines('  •   a')).toEqual(['a']);
  });
  it('contrôle, bidirectionnel et largeur nulle supprimés ; tabulation → espace', () => {
    expect(lines('a\u0000b\u0007c')).toEqual(['abc']);
    expect(lines('\u202Eabc\u202C')).toEqual(['abc']);
    expect(lines('a\u200Bb\u200Fc\uFEFFd\u2066e\u2069')).toEqual(['abcde']);
    expect(lines('a\tb')).toEqual(['a b']);
    expect(lines('\t- a')).toEqual(['a']);
  });
  it('500 signes acceptés, 501 refusés en entier avec leur numéro ; rien n’est coupé', () => {
    expect(lines('x'.repeat(PASTE_LINE_MAX))[0]).toHaveLength(500);
    expect(refusal(`a\n${'x'.repeat(501)}\nc`)).toEqual({ kind: 'lineTooLong', line: 2, length: 501 });
  });
  it('20 000 signes acceptés au plus ; 20 001 refusés sans parcours', () => {
    expect(refusal('a'.repeat(PASTE_TEXT_MAX + 1))).toEqual({ kind: 'tooLong', length: PASTE_TEXT_MAX + 1 });
    expect(refusal(`${'a\n'.repeat(10_000)}b`)).toMatchObject({ kind: 'tooLong' });
    expect(lines(`${'a'.repeat(PASTE_LINE_MAX)}\n`.repeat(39)).length).toBe(39);
  });
  it('texte hostile : gardé tel quel (aucune interprétation)', () => {
    const hostile = ['=2+2', '<img src=x onerror=alert(1)>', 'javascript:alert(1)', '__proto__', '😀 emoji', '@SUM(A1)', 'x'.repeat(100)];
    expect(lines(hostile.join('\n'))).toEqual(hostile);
    expect(lines('+cmd|calc\n- =1+1')).toEqual(['+cmd|calc', '=1+1']);
  });
  it('idempotence : renormaliser le résultat (hors double puce) ne change rien', () => {
    for (const text of ['  a  \n\n\tb\u200B\r\n- c\n= d', '\u202Eabc\n\u0000x\ny']) {
      const once = lines(text);
      expect(lines(once.join('\n'))).toEqual(once);
    }
    const w = 'é'.repeat(100);
    expect(lines(`${w}\n${w}`)).toEqual([w, w]);
  });
});

describe('cleanLine et isMultiLinePaste', () => {
  it('cleanLine ne coupe pas, ne retire pas la puce et est idempotente', () => {
    expect(cleanLine('  - a\u0000\t')).toBe('- a');
    const long = `${'x'.repeat(1000)}\u200B`;
    expect(cleanLine(long)).toHaveLength(1000);
    expect(cleanLine(cleanLine(' \u202Ea\tb '))).toBe(cleanLine(' \u202Ea\tb '));
  });
  it('un texte à une seule ligne non vide garde le comportement normal du champ', () => {
    expect(isMultiLinePaste('a')).toBe(false);
    expect(isMultiLinePaste('a\n')).toBe(false);
    expect(isMultiLinePaste('\n  a \n\n')).toBe(false);
    expect(isMultiLinePaste('a\nb')).toBe(true);
    expect(isMultiLinePaste('a\u2028b')).toBe(true);
    expect(isMultiLinePaste('a'.repeat(PASTE_TEXT_MAX + 1))).toBe(true);
  });
});
