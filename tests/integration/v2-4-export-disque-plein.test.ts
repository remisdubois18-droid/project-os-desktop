/** V2-4 (D-7 d'AUD-5) : un export sur disque plein dit la cause (espace insuffisant), il ne répond pas une erreur interne muette. */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

const panne = vi.hoisted(() => ({ active: false, fds: new Set<number>() }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const openSync: typeof real.openSync = (...a: Parameters<typeof real.openSync>) => {
    const fd = real.openSync(...a);
    if (panne.active && String(a[0]).endsWith('.project-os-tmp')) panne.fds.add(fd);
    return fd;
  };
  const writeSync = ((fd: number, ...rest: unknown[]) => {
    if (panne.fds.has(fd)) throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC', syscall: 'write' });
    return (real.writeSync as (...x: unknown[]) => number)(fd, ...rest);
  }) as typeof real.writeSync;
  return { ...real, openSync, writeSync };
});

let env: TestEnv;
afterEach(() => {
  panne.active = false;
  panne.fds.clear();
  env?.cleanup();
});

describe('V2-4 : export sur disque plein', () => {
  it.each([
    ['en clair', { plain: true }],
    ['chiffré', { password: 'mot-de-passe-de-test' }],
  ])('%s : le message dit l’espace insuffisant, rien ne reste à la destination', async (_nom, options) => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'espaces', 'e'), name: 'E' });
    const sortie = join(env.root, 'sortie');
    const destination = join(sortie, 'export.json');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(sortie);
    panne.active = true;
    const erreur = await app.call('backup.exportData', { destination, ...options } as never).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(erreur).not.toBeNull();
    expect(erreur!.message).toContain('Espace disque insuffisant');
    expect(existsSync(destination)).toBe(false);
    expect(readdirSync(sortie)).toEqual([]);
  });
});
