import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildSync } from 'esbuild';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readBoundedFd, readBoundedFile } from '../../src/backend/util/bounded-file';

vi.mock('node:fs', { spy: true });
const roots: string[] = [];
const source = () => {
  const root = fs.mkdtempSync(join(tmpdir(), 'pos-bounded-')); roots.push(root);
  const path = join(root, 'source'); fs.writeFileSync(path, 'exact'); return { root, path };
};
afterEach(() => { vi.restoreAllMocks(); for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });
describe('lecture FD bornée partagée', () => {
  it('lit les octets inchangés avec les deux contrôles activés', () => {
    const { path } = source(); expect(readBoundedFile(path, 5, 'Source', { noFollow: true, checkMtime: true }).toString()).toBe('exact');
  });
  // D-232 : lecture d'un descripteur déjà ouvert par l'appelant (source choisie lue sur le descripteur contrôlé).
  it('readBoundedFd : lit tout le fichier depuis le début, même sur un descripteur déjà lu ; l’appelant garde le descripteur', async () => {
    const { path } = source(); const fd = fs.openSync(path, 'r');
    // Lecture préalable par le vrai readSync : un espion d'un essai précédent peut survivre à restoreAllMocks (module simulé).
    const actual = await vi.importActual<typeof import('node:fs')>('node:fs');
    try {
      const head = Buffer.alloc(3); expect(actual.readSync(fd, head, 0, 3, null)).toBe(3);
      expect(readBoundedFd(fd, 5, 'Source').toString()).toBe('exact');
      expect(fs.fstatSync(fd).isFile()).toBe(true);
    } finally { fs.closeSync(fd); }
  });
  it('readBoundedFd : taille changée pendant la lecture : le vrai texte « a changé pendant la lecture »', async () => {
    const { path } = source(); const original = (await vi.importActual<typeof import('node:fs')>('node:fs')).readSync;
    const fd = fs.openSync(path, 'r');
    // Espion désarmé à la fin de l'essai (une implémentation d'espion du module simulé survit à restoreAllMocks).
    let armed = true;
    try {
      vi.spyOn(fs, 'readSync').mockImplementation(((...args: Parameters<typeof fs.readSync>) => {
        const n = original(...args); if (armed) fs.appendFileSync(path, '+'); return n;
      }) as typeof fs.readSync);
      expect(() => readBoundedFd(fd, 10, 'Source')).toThrow('Source a changé pendant la lecture');
    } finally { armed = false; vi.restoreAllMocks(); fs.closeSync(fd); }
  });
  it('refuse la limite et conserve le code et message de validation', () => {
    const { path } = source(); expect(() => readBoundedFile(path, 4, 'Source')).toThrow('Source dépasse la limite autorisée');
  });
  it.skipIf(process.platform === 'win32')('suit un lien par défaut ; O_NOFOLLOW le refuse au niveau open', () => {
    const { root, path } = source(); const link = join(root, 'link'); fs.symlinkSync(path, link);
    expect(readBoundedFile(link, 5).toString()).toBe('exact');
    expect(() => readBoundedFile(link, 5, 'Source', { noFollow: true })).toThrow();
  });
  it('une modification réelle de même taille est détectée seulement quand checkMtime est demandé', async () => {
    const { path } = source(); const original = (await vi.importActual<typeof import('node:fs')>('node:fs')).readSync;
    const initial = fs.statSync(path).mtimeMs;
    // D-232 : espions désarmés à la fin (leur implémentation survit à restoreAllMocks sous le module simulé : fuite vers les essais
    // suivants, vue en ordre aléatoire).
    let armed = true;
    try {
      vi.spyOn(fs, 'readSync').mockImplementation(((...args: Parameters<typeof fs.readSync>) => {
        const n = original(...args); if (armed) { fs.writeFileSync(path, 'other'); fs.utimesSync(path, new Date(initial + 10_000), new Date(initial + 10_000)); } return n;
      }) as typeof fs.readSync);
      expect(() => readBoundedFile(path, 5, 'Source', { checkMtime: true })).toThrow('Source a changé pendant la lecture');
      armed = false; vi.restoreAllMocks(); fs.writeFileSync(path, 'exact'); armed = true;
      vi.spyOn(fs, 'readSync').mockImplementation(((...args: Parameters<typeof fs.readSync>) => {
        const n = original(...args); if (armed) fs.utimesSync(path, new Date(initial + 20_000), new Date(initial + 20_000)); return n;
      }) as typeof fs.readSync);
      expect(readBoundedFile(path, 5).toString()).toBe('exact');
    } finally { armed = false; }
  });
  it.skipIf(process.platform === 'win32')('refuse un FIFO sans bloquer avant le contrôle fstat', () => {
    const { root } = source(); const fifo = join(root, 'fifo');
    expect(spawnSync('mkfifo', [fifo]).status).toBe(0);
    const baseline = spawnSync(process.execPath, ['-e', "const fs=require('node:fs'); fs.writeSync(1,'before-open'); fs.openSync(process.argv[1], 'r')", fifo], { timeout: 1000 });
    expect(baseline.stdout.toString()).toBe('before-open');
    expect(baseline.error).toMatchObject({ code: 'ETIMEDOUT' });
    const compiled = join(root, 'bounded.cjs');
    fs.writeFileSync(compiled, buildSync({ entryPoints: [resolve('src/backend/util/bounded-file.ts')], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0]!.contents);
    const checked = spawnSync(process.execPath, ['-e', "try { require(process.argv[1]).readBoundedFile(process.argv[2], 10); process.exitCode=1; } catch(e) { console.log(e.code); }", compiled, fifo], { timeout: 5000, encoding: 'utf8' });
    expect(checked.error).toBeUndefined(); expect(checked.status).toBe(0); expect(checked.stdout.trim()).toBe('UNSUPPORTED');
  });

});
