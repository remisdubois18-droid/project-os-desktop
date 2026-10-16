/**
 * `removeTreeSync` (util/files.ts) : un seul système de fichiers (relecture croisée du 2026-10-16, constat « retraits »).
 *
 * Sous Windows, un « dossier NTFS monté » (jonction `\??\Volume{GUID}\`) n'est pas un lien pour libuv : son `lstat` se
 * replie sur un `stat` qui suit le montage et rend un dossier du volume monté, et `readdirSync` en énumère la racine (lu
 * dans `deps/uv/src/win/fs.c` de Node 24.21.0, non exécuté sous Windows). Le retrait d'un espace qui contient un tel
 * montage (réalignement : `.<espace>.realign-ancien`) effaçait donc les fichiers du volume monté. Sous Linux, même
 * famille : tout montage placé dans l'arbre était parcouru (comme `rm -rf` sans `--one-file-system`).
 *
 * Ces essais IMITENT les appareils à la frontière du système de fichiers (`vi.mock('node:fs')` : `lstatSync`/`statSync`
 * rendent un autre `dev` pour les chemins déclarés montés), ce qui prouve la décision du parcours, pas le comportement
 * de libuv sous Windows. Le cas réel sous Linux (vrai tmpfs monté dans l'arbre) : tests/integration/files-remove-tree-
 * montage-reel.test.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';

/**
 * `lstat+stat` : montage de volume vu par libuv (lstat replié sur stat) ; `stat` : seul ce qui suit le chemin change
 * d'appareil ; `lstat` : seul le dossier lui-même (comparaison du `lstat` éprouvée seule, relecture du correctif).
 */
type MountKind = 'lstat+stat' | 'stat' | 'lstat';
const fault = vi.hoisted(() => ({ mounts: new Map<string, 'lstat+stat' | 'stat' | 'lstat'>(), touched: [] as string[] }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const text = (p: unknown) => (Buffer.isBuffer(p) ? p.toString() : String(p));
  const otherDevice = <S extends object>(s: S): S => {
    const dev = (s as { dev: number | bigint }).dev;
    return Object.assign(Object.create(Object.getPrototypeOf(s) as object) as S, s, { dev: typeof dev === 'bigint' ? dev + 1000n : dev + 1000 });
  };
  const inside = (p: unknown) => [...fault.mounts.keys()].some((m) => text(p) === m || text(p).startsWith(m + sep));
  const touch = (op: string, p: unknown) => {
    if (inside(p)) fault.touched.push(`${op} ${text(p)}`);
  };
  const lstatSync = ((p: Parameters<typeof real.lstatSync>[0], o?: Parameters<typeof real.lstatSync>[1]) => {
    const s = real.lstatSync(p, o);
    const kind = fault.mounts.get(text(p));
    return s && (kind === 'lstat+stat' || kind === 'lstat') ? otherDevice(s) : s;
  }) as typeof real.lstatSync;
  const statSync = ((p: Parameters<typeof real.statSync>[0], o?: Parameters<typeof real.statSync>[1]) => {
    const s = real.statSync(p, o);
    const kind = fault.mounts.get(text(p));
    return s && (kind === 'lstat+stat' || kind === 'stat') ? otherDevice(s) : s;
  }) as typeof real.statSync;
  const readdirSync = ((p: Parameters<typeof real.readdirSync>[0], o?: unknown) => {
    touch('readdir', p);
    return real.readdirSync(p, o as never);
  }) as typeof real.readdirSync;
  const unlinkSync: typeof real.unlinkSync = (p) => {
    touch('unlink', p);
    real.unlinkSync(p);
  };
  const rmdirSync: typeof real.rmdirSync = (p, o) => {
    touch('rmdir', p);
    real.rmdirSync(p, o);
  };
  const faulty = { lstatSync, statSync, readdirSync, unlinkSync, rmdirSync };
  return { ...real, ...faulty, default: { ...real, ...faulty } };
});

const { removeTreeSync } = await import('../../src/backend/util/files');
const roots: string[] = [];
afterEach(() => {
  fault.mounts.clear();
  fault.touched.length = 0;
  for (const d of roots.splice(0)) removeTreeSync(d);
});

/** Espace imité : fichiers avant et après un dossier « monté » qui contient les données d'un autre volume. */
function tree(kind: MountKind): { tree: string; mount: string; witness: string } {
  const r = mkdtempSync(join(tmpdir(), 'pos-remove-tree-montage-'));
  roots.push(r);
  const t = join(r, '.espace.realign-ancien');
  const mount = join(t, 'files', 'volume');
  mkdirSync(join(mount, 'dossier'), { recursive: true });
  writeFileSync(join(t, 'project.db'), 'base');
  writeFileSync(join(t, 'files', 'a.txt'), 'a', { mode: 0o400 });
  writeFileSync(join(t, 'files', 'z.txt'), 'z');
  const witness = join(mount, 'dossier', 'temoin.txt');
  writeFileSync(witness, 'données du volume monté');
  writeFileSync(join(mount, 'racine.txt'), 'racine du volume');
  fault.mounts.set(mount, kind);
  return { tree: t, mount, witness };
}

const caught = (f: () => void): unknown => {
  try {
    f();
    return null;
  } catch (e) {
    return e;
  }
};

describe('removeTreeSync — jamais d’un système de fichiers à un autre (EXDEV, rien n’est effacé dans le montage)', () => {
  it.each<MountKind>(['lstat+stat', 'stat', 'lstat'])('dossier d’un autre appareil (%s) dans l’arbre : EXDEV qui le nomme, rien lu ni effacé dedans', (kind) => {
    const { tree: t, mount, witness } = tree(kind);
    const err = caught(() => removeTreeSync(t));
    expect(err).toMatchObject({ code: 'EXDEV' });
    expect((err as Error).message).toContain(mount);
    expect(fault.touched, 'aucun readdir, unlink ni rmdir dans le montage ni sur lui').toEqual([]);
    expect(readFileSync(witness, 'utf8')).toBe('données du volume monté');
    expect(readFileSync(join(mount, 'racine.txt'), 'utf8')).toBe('racine du volume');
    expect(existsSync(t), 'l’arbre qui contient le montage reste').toBe(true);
  });

  it('racine dont le stat suit vers un autre appareil que son lstat : EXDEV, rien n’est retiré', () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-remove-tree-montage-'));
    roots.push(r);
    const t = join(r, 'racine');
    mkdirSync(t);
    writeFileSync(join(t, 'f.txt'), 'f');
    fault.mounts.set(t, 'stat');
    expect(caught(() => removeTreeSync(t))).toMatchObject({ code: 'EXDEV' });
    expect(fault.touched).toEqual([]);
    expect(readFileSync(join(t, 'f.txt'), 'utf8')).toBe('f');
  });

  it('même appareil partout (aucun montage déclaré) : tout est retiré, comme avant', () => {
    const { tree: t, mount } = tree('lstat+stat');
    fault.mounts.delete(mount);
    removeTreeSync(t);
    expect(existsSync(t)).toBe(false);
  });
});
