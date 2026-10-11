/**
 * CH-80 / SEC-01, constat D-6 : écritures confinées sous une racine (`within`). Un ancêtre qui est un
 * lien (jonction Windows, lien symbolique POSIX) ou autre chose qu'un dossier refuse l'écriture avant
 * tout effet ; une cible qui est elle-même un lien est refusée — jamais suivie, jamais écrite au-dehors.
 *
 * Limite documentée : sous Windows, la création d'un lien symbolique peut exiger un privilège
 * administrateur ; une jonction de dossier n'en exige pas. L'essai se saute proprement quand la création
 * du lien est refusée par le système (`ctx.skip()`), sans rien conclure sur la protection.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { copyFileAtomic, createAppendWriter, publishWithoutReplace, writeFileAtomic } from '../../src/backend/util/files';
import { requireTrustedAncestry } from '../../src/backend/util/ancestry';

let root = '';
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = '';
});

function layout() {
  root = mkdtempSync(join(tmpdir(), 'pos-anc-'));
  const within = join(root, 'files');
  const outside = join(root, 'dehors');
  mkdirSync(within, { recursive: true });
  mkdirSync(outside, { recursive: true });
  return { within, outside };
}

/** Lien `link` → `target` ; `null` si le système refuse de le créer (privilège absent sous Windows). */
function link(target: string, linkPath: string, ctx: { skip: (m?: string) => never }): string | null {
  try {
    symlinkSync(target, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
    return linkPath;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES' || code === 'ENOTSUP' || code === 'EOPNOTSUPP') {
      ctx.skip(`Création de lien impossible sur ce poste (${code}) : contrôle non exercé.`);
    }
    throw e;
  }
}

describe('confinement des écritures sous une racine (D-6)', () => {
  it('ancêtre jonction : writeFileAtomic refuse avant toute écriture au-dehors', async (ctx) => {
    const { within, outside } = layout();
    const lien = link(outside, join(within, 'lien'), ctx);
    if (!lien) return;
    let caught: unknown = null;
    try {
      writeFileAtomic(join(lien, 'x.txt'), 'données', { within, failure: 'échec' });
    } catch (e) {
      caught = e;
    }
    expect(PosError.is(caught)).toBe(true);
    expect((caught as PosError).code).toBe('VALIDATION');
    expect(existsSync(join(outside, 'x.txt'))).toBe(false);
  });

  it('la cible elle-même est un lien : refusée, jamais écrite au-dehors', async (ctx) => {
    const { within, outside } = layout();
    // Jonction vers le dossier extérieur : la cible de l'écriture EST le lien.
    const cible = link(outside, join(within, 'cible-lien'), ctx);
    if (!cible) return;
    expect(() => writeFileAtomic(cible, 'données', { within, failure: 'échec' })).toThrowError(PosError);
    expect(existsSync(join(outside, 'données'))).toBe(false);
  });

  it('la racine within est un lien : refusée', async (ctx) => {
    const { within, outside } = layout();
    const filesLink = link(outside, join(root, 'files-lien'), ctx);
    if (!filesLink) return;
    expect(() => writeFileAtomic(join(filesLink, 'x.txt'), 'données', { within: filesLink, failure: 'échec' })).toThrowError(PosError);
    expect(existsSync(join(outside, 'x.txt'))).toBe(false);
  });

  it('copyFileAtomic : ancêtre jonction refusé', async (ctx) => {
    const { within, outside } = layout();
    const source = join(root, 'source.txt');
    writeFileSync(source, 'contenu');
    const lien = link(outside, join(within, 'lien'), ctx);
    if (!lien) return;
    await expect(copyFileAtomic(source, join(lien, 'x.txt'), { within, failure: 'échec' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(outside, 'x.txt'))).toBe(false);
  });

  it('createAppendWriter : ancêtre jonction refusé avant ouverture', async (ctx) => {
    const { within, outside } = layout();
    const lien = link(outside, join(within, 'lien'), ctx);
    if (!lien) return;
    await expect(createAppendWriter(join(lien, 'x.wav'), { within, failure: 'échec', maxBytes: 1024 })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(outside, 'x.wav'))).toBe(false);
    expect(existsSync(join(outside, 'x.wav.project-os-partial'))).toBe(false);
  });

  it('publishWithoutReplace : ancêtre jonction refusé', async (ctx) => {
    const { within, outside } = layout();
    const temp = join(within, 'temporaire');
    writeFileSync(temp, 'contenu');
    const lien = link(outside, join(within, 'lien'), ctx);
    if (!lien) return;
    expect(() => publishWithoutReplace(temp, join(lien, 'x.txt'), { within })).toThrowError(PosError);
    expect(existsSync(join(outside, 'x.txt'))).toBe(false);
  });

  it('cible hors de la racine : refusée même sans lien', () => {
    const { within, outside } = layout();
    expect(() => writeFileAtomic(join(outside, 'x.txt'), 'données', { within, failure: 'échec' })).toThrowError(PosError);
    expect(existsSync(join(outside, 'x.txt'))).toBe(false);
  });

  it('écriture ordinaire sous la racine : admise', () => {
    const { within } = layout();
    const cible = join(within, 'sous', 'dossier', 'f.txt');
    writeFileAtomic(cible, 'contenu', { within, failure: 'échec' });
    expect(existsSync(cible)).toBe(true);
  });

  it('limite SEC-01 vérifiée (CH-91) : marche d’ascendance éteinte sous Windows, active sous POSIX', () => {
    const { within } = layout();
    const walk = requireTrustedAncestry(within);
    if (process.platform === 'win32') {
      // Documenté : `null` sous Windows — aucune marche, aucun contrôle de propriété ; le refus des
      // jonctions repose sur le relevé `lstat` de chaque élément (essais ci-dessus).
      expect(walk).toBeNull();
    } else {
      expect(walk).not.toBeNull();
      expect(walk!.stoppedAt).toBeNull();
    }
  });
});
