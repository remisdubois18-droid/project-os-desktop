/**
 * `removeTreeSync` (util/files.ts) : retrait synchrone sans `rmSync`. Sous Windows, le `rmSync` du Node d'Electron (lié à
 * libc++) refuse un fichier à l'attribut lecture seule (recette Windows du 2026-10-15) ; ces essais tournent sous `node`,
 * qui ne montre pas ce défaut : `rmSync` est donc rendu inutilisable ici pour prouver qu'il n'est jamais appelé.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const rmSync = (): never => {
    throw Object.assign(new Error('EPERM, Permission denied (rmSync interdit dans cet essai)'), { code: 'EPERM' });
  };
  return { ...real, default: { ...real, rmSync }, rmSync };
});

const { removeTreeSync } = await import('../../src/backend/util/files');
const roots: string[] = [];
const root = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-remove-tree-'));
  roots.push(d);
  return d;
};
afterEach(() => {
  for (const d of roots.splice(0)) removeTreeSync(d);
});

describe('removeTreeSync — retrait sans rmSync (fichiers en lecture seule, liens jamais suivis)', () => {
  it('dossier imbriqué avec des fichiers en 0o400 et 0o444 : tout est retiré', () => {
    const r = root();
    const tree = join(r, 'espace');
    mkdirSync(join(tree, 'files', '.contents', 'ab'), { recursive: true, mode: 0o700 });
    writeFileSync(join(tree, 'files', '.contents', 'ab', 'abcdef'), 'contenu', { mode: 0o400 });
    writeFileSync(join(tree, 'version.docx'), 'version');
    chmodSync(join(tree, 'version.docx'), 0o444);
    writeFileSync(join(tree, 'project.db'), 'base');
    removeTreeSync(tree);
    expect(existsSync(tree)).toBe(false);
  });

  it('un lien vers un dossier extérieur est retiré lui-même, jamais suivi', () => {
    const r = root();
    const outside = join(r, 'dehors');
    mkdirSync(outside);
    writeFileSync(join(outside, 'temoin.txt'), 'témoin', { mode: 0o400 });
    const tree = join(r, 'travail');
    mkdirSync(tree);
    symlinkSync(outside, join(tree, 'lien'), process.platform === 'win32' ? 'junction' : 'dir');
    removeTreeSync(tree);
    expect(existsSync(tree)).toBe(false);
    expect(readFileSync(join(outside, 'temoin.txt'), 'utf8')).toBe('témoin');
  });

  it.skipIf(process.platform !== 'linux')('nom de fichier qui n’est pas de l’UTF-8 (Linux) : retiré tel quel, dossier retiré', () => {
    const r = root();
    const tree = join(r, 'noms');
    mkdirSync(tree);
    // `caf\xe9` en Latin-1 : octets permis par Linux, illisibles en UTF-8 (décodés en « caf\uFFFD » par un parcours en chaînes).
    const name = Buffer.concat([Buffer.from(tree), Buffer.from('/caf'), Buffer.from([0xe9])]);
    writeFileSync(name, 'x', { mode: 0o400 });
    symlinkSync('cible-absente', Buffer.concat([Buffer.from(tree), Buffer.from('/lien-'), Buffer.from([0xe9])]));
    removeTreeSync(tree);
    expect(existsSync(tree)).toBe(false);
  });

  it('fichier seul en lecture seule, chemin absent : retiré, puis rien (aucune erreur)', () => {
    const r = root();
    const file = join(r, 'seul.bin');
    writeFileSync(file, 'x', { mode: 0o400 });
    removeTreeSync(file);
    expect(existsSync(file)).toBe(false);
    expect(() => removeTreeSync(join(r, 'absent', 'rien'))).not.toThrow();
  });
});
