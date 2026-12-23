/** Aide commune « chemin dans un dossier » sur le chemin réel (écart EC-32 ; CH-29, NOUVEAU-J-2). */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isWithinDirectory, realPathOf, refuseInsideDirectory, relativeWithin } from '../../src/backend/util/paths';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});
function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-chemins-'));
  roots.push(r);
  return realPathOf(r);
}

describe('chemin dans un dossier (chemin réel)', () => {
  it('dossier lui-même, fichier dedans, voisin et parent', () => {
    const r = root();
    const ws = join(r, 'espace');
    mkdirSync(ws);
    expect(isWithinDirectory(ws, ws)).toBe(true);
    expect(isWithinDirectory(ws, ws, { strict: true })).toBe(false);
    expect(isWithinDirectory(ws, join(ws, 'a.txt'), { strict: true })).toBe(true);
    expect(isWithinDirectory(ws, join(r, 'espace-voisin', 'a.txt'))).toBe(false);
    expect(isWithinDirectory(ws, r)).toBe(false);
    expect(isWithinDirectory(ws, join(ws, '..', 'a.txt'))).toBe(false);
  });

  it('un dossier nommé « ..x » dans le dossier est dedans ; un voisin « ..voisin » à côté ne l’est pas', () => {
    const r = root();
    const ws = join(r, 'espace');
    mkdirSync(join(ws, '..x'), { recursive: true });
    expect(isWithinDirectory(ws, join(ws, '..x', 'b.posbackup'))).toBe(true);
    expect(isWithinDirectory(ws, join(r, '..voisin', 'b.posbackup'))).toBe(false);
  });

  it('liens symboliques résolus, y compris vers des dossiers encore absents', () => {
    const r = root();
    const ws = join(r, 'espace');
    const outside = join(r, 'dehors');
    mkdirSync(ws);
    mkdirSync(outside);
    symlinkSync(ws, join(r, 'lien-espace'), 'dir');
    symlinkSync(outside, join(ws, 'lien-dehors'), 'dir');
    expect(isWithinDirectory(ws, join(r, 'lien-espace', 'c.posbackup'))).toBe(true);
    expect(isWithinDirectory(ws, join(r, 'lien-espace', 'absent', 'plus-loin', 'd.csv'))).toBe(true);
    expect(isWithinDirectory(ws, join(ws, 'lien-dehors', 'e.txt'), { strict: true })).toBe(false);
    expect(realPathOf(join(r, 'lien-espace', 'absent', 'f.csv'))).toBe(join(ws, 'absent', 'f.csv'));
  });

  it('casse ignorée sous Windows seulement', () => {
    const r = root();
    const ws = join(r, 'Espace');
    mkdirSync(ws);
    expect(isWithinDirectory(ws, join(r, 'ESPACE', 'a.csv'), { platform: 'win32' })).toBe(true);
    // Le vrai système de fichiers résout la casse avant l'option de comparaison :
    // sous Windows, simuler « linux » ne rend pas le volume sensible à la casse.
    expect(isWithinDirectory(ws, join(r, 'ESPACE', 'a.csv'), { platform: 'linux' })).toBe(process.platform === 'win32');
  });
});

describe('chemin relatif dans un dossier (relativeWithin, R2-K-1)', () => {
  it('même règle que isWithinDirectory : dedans, dossier lui-même, voisin, parent, « ..x », lien', () => {
    const r = root();
    const ws = join(r, 'espace');
    mkdirSync(join(ws, 'files', 'documents'), { recursive: true });
    mkdirSync(join(ws, '..x'));
    expect(relativeWithin(ws, join(ws, 'files', 'documents', 'a.docx'))).toBe('files/documents/a.docx');
    expect(relativeWithin(ws, ws)).toBe('');
    expect(relativeWithin(ws, join(ws, '..x', 'f.docx'))).toBe('..x/f.docx');
    expect(isWithinDirectory(ws, join(ws, '..x', 'f.docx'), { strict: true })).toBe(true);
    expect(relativeWithin(ws, join(ws, 'files', '..', '..', 'a.txt'))).toBeNull();
    expect(relativeWithin(ws, join(r, 'espace-voisin', 'a.txt'))).toBeNull();
    expect(relativeWithin(ws, r)).toBeNull();
    // Lien symbolique hors du dossier : son chemin réel est hors du dossier.
    mkdirSync(join(r, 'ailleurs'));
    symlinkSync(join(r, 'ailleurs'), join(ws, 'lien'));
    expect(relativeWithin(ws, join(ws, 'lien', 'x.txt'))).toBeNull();
  });
});

describe('destination refusée dans l’espace (R3-K-2)', () => {
  it('refuse le dossier, la base et un lien vers l’espace ; accepte un voisin « ..x » et l’absence d’espace', () => {
    const root = mkdtempSync(join(tmpdir(), 'pos-dest-'));
    try {
      const ws = join(root, 'espace');
      mkdirSync(join(ws, 'files'), { recursive: true });
      symlinkSync(ws, join(root, 'lien'));
      for (const target of [ws, join(ws, 'workspace.sqlite'), join(ws, 'files', 'nouveau', 'a.csv'), join(root, 'lien', 'workspace.sqlite')]) {
        expect(() => refuseInsideDirectory(ws, target, 'L’export')).toThrow(/L’export doit se trouver en dehors du dossier de l’Espace de travail ouvert/);
      }
      expect(() => refuseInsideDirectory(ws, join(root, 'espace..x', 'a.csv'), 'L’export')).not.toThrow();
      expect(() => refuseInsideDirectory(ws, join(root, 'a.csv'), 'L’export')).not.toThrow();
      expect(() => refuseInsideDirectory(null, join(ws, 'workspace.sqlite'), 'L’export')).not.toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
