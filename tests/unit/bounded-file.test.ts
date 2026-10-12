import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readBoundedFile } from '../../src/backend/util/bounded-file';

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
    vi.spyOn(fs, 'readSync').mockImplementation(((...args: Parameters<typeof fs.readSync>) => {
      const n = original(...args); fs.writeFileSync(path, 'other'); fs.utimesSync(path, new Date(initial + 10_000), new Date(initial + 10_000)); return n;
    }) as typeof fs.readSync);
    expect(() => readBoundedFile(path, 5, 'Source', { checkMtime: true })).toThrow('Source a changé pendant la lecture');
    vi.restoreAllMocks(); fs.writeFileSync(path, 'exact');
    vi.spyOn(fs, 'readSync').mockImplementation(((...args: Parameters<typeof fs.readSync>) => {
      const n = original(...args); fs.utimesSync(path, new Date(initial + 20_000), new Date(initial + 20_000)); return n;
    }) as typeof fs.readSync);
    expect(readBoundedFile(path, 5).toString()).toBe('exact');
  });
});
