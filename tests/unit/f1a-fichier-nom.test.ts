/** F1A étape 1 — nom de fichier proposé : forme, nom portable, idempotence (leçon 7 de l'audit 47). */
import { describe, expect, it } from 'vitest';
import { cardFileName } from '../../src/core/domain/card-notes';
import { isSafeArchivePath, isWindowsReservedName } from '../../src/core/domain/archive-paths';
import { isProgramFile } from '../../src/core/documents/program-files';
import { projectFileName, projectFileStem } from '../../src/core/domain/project-file';

const SHA = '0123456789abcdef'.repeat(4);

describe('F1A — nom proposé du fichier du projet', () => {
  it('forme AAAAMMJJ-<nom>-<8 signes>.posprojet', () => {
    expect(projectFileName('Déménagement', '2026-10-29T10:00:00.000Z', SHA)).toBe('20261029-Déménagement-01234567.posprojet');
  });
  it('nom portable : caractères interdits, espaces, points de bord', () => {
    expect(projectFileName('a/b\\c:d*e?"f<g>h|i', '2026-10-29T10:00:00Z', SHA)).toBe('20261029-a_b_c_d_e__f_g_h_i-01234567.posprojet');
    expect(projectFileName('  ..Mon   projet.. ', '2026-10-29T10:00:00Z', SHA)).toBe('20261029-Mon projet-01234567.posprojet');
    expect(projectFileName('', '2026-10-29T10:00:00Z', SHA)).toBe('20261029-projet-01234567.posprojet');
  });
  it('nom de 200 caractères : coupé à 40 sans casser une paire', () => {
    const n = projectFileName('é'.repeat(200), '2026-10-29T10:00:00Z', SHA);
    expect(n).toBe(`20261029-${'é'.repeat(40)}-01234567.posprojet`);
    const emoji = projectFileName('😀'.repeat(200), '2026-10-29T10:00:00Z', SHA);
    expect(emoji).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
  });
  it('noms réservés de Windows, jamais un nom de périphérique', () => {
    for (const r of ['CON', 'nul', 'COM1', 'lpt9', 'aux.txt', 'PRN']) {
      const n = projectFileName(r, '2026-10-29T10:00:00Z', SHA);
      expect(isWindowsReservedName(n)).toBe(false);
      expect(isSafeArchivePath(n, 255)).toBe(true);
      expect(n.includes(':')).toBe(false);
      expect(isProgramFile(n)).toBe(false);
      expect(n.endsWith('.posprojet')).toBe(true);
    }
  });
  it('date ou code de contrôle invalides : valeurs neutres, jamais d’exception', () => {
    expect(projectFileName('x', 'pas une date', 'zz')).toBe('00000000-x-00000000.posprojet');
  });
  it('la partie « nom » est idempotente sur un grand tirage (noms de 200 caractères et noms réservés compris)', () => {
    let seed = 123456789;
    const rnd = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return (seed >>> 0) / 2 ** 32;
    };
    const alphabet = ['a', 'Z', '0', ' ', '.', '..', '_', '-', '/', '\\', ':', '*', '"', 'é', '😀', '\ud800', '\udc00', '\u0000', 'con', 'NUL', 'com1', 'lpt3', '\t', ' .', '. '];
    let n = 0;
    for (let i = 0; i < 300_000; i++) {
      const len = rnd() < 0.05 ? 150 + Math.floor(rnd() * 100) : Math.floor(rnd() * 70);
      let s = '';
      for (let j = 0; j < len; j++) s += alphabet[Math.floor(rnd() * alphabet.length)];
      const once = projectFileStem(s);
      const twice = projectFileStem(once);
      if (twice !== once) throw new Error(`non idempotent : ${JSON.stringify(s)} → ${JSON.stringify(once)} → ${JSON.stringify(twice)}`);
      expect(once.length).toBeLessThanOrEqual(80);
      n++;
    }
    expect(n).toBe(300_000);
  });
  it('le nom complet reste un nom sûr sur le même tirage', () => {
    for (const s of ['x'.repeat(300), '.', '..', 'a.b.c', ' ', 'nul.', 'COM¹']) {
      const name = projectFileName(s, '2026-10-29T10:00:00Z', SHA);
      expect(isSafeArchivePath(name, 255)).toBe(true);
      expect(isWindowsReservedName(name)).toBe(false);
      expect(name.length).toBeLessThanOrEqual(8 + 1 + 80 + 1 + 8 + 10);
    }
  });
  it('contre-exemple de l’audit : cardFileName est idempotent (la même exigence)', () => {
    for (const s of ['a'.repeat(150) + '.b', 'nul.txt', 'x.' + 'y'.repeat(30)]) expect(cardFileName(cardFileName(s))).toBe(cardFileName(s));
  });
});
