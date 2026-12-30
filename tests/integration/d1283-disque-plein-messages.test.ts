/**
 * D-1283 — disque plein : la sauvegarde dit combien de place il faut, le changement de mot de passe dit la cause et lequel reste bon.
 * Vérifié aussi hors de la suite sur de vrais disques trop petits.
 */
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const full = vi.hoisted(() => ({ path: null as RegExp | null, fds: new Set<number>(), free: null as number | null, after: Infinity }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const noRoom = (syscall: string) => Object.assign(new Error(`ENOSPC: no space left on device, ${syscall}`), { code: 'ENOSPC', syscall });
  const openSync: typeof real.openSync = (...a: Parameters<typeof real.openSync>) => {
    const refused = full.path?.test(String(a[0])) === true && a[1] !== 'r' && --full.after < 0;
    const fd = real.openSync(...a);
    if (refused) full.fds.add(fd);
    else full.fds.delete(fd);
    return fd;
  };
  const writeSync = ((fd: number, ...rest: unknown[]) => {
    if (full.fds.has(fd)) throw noRoom('write');
    return (real.writeSync as (...x: unknown[]) => number)(fd, ...rest);
  }) as typeof real.writeSync;
  const writeFileSync: typeof real.writeFileSync = (file, ...rest) => {
    if (typeof file === 'number' && full.fds.has(file)) throw noRoom('write');
    real.writeFileSync(file, ...rest);
  };
  const statfsSync = ((path: string) => (full.free === null ? real.statfsSync(path) : { bavail: full.free, bsize: 1 })) as typeof real.statfsSync;
  return { ...real, openSync, writeSync, writeFileSync, statfsSync };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-essai';
const NEXT = 'un-autre-mot-de-passe';
let env: TestEnv;
let app: BackendApp;
let dir: string;
/** `after` : nombre d'ouvertures en écriture encore servies avant le refus. */
const fill = (path: RegExp, after = 0) => Object.assign(full, { path, after });
const empty = () => (Object.assign(full, { path: null, free: null, after: Infinity }), full.fds.clear());
beforeEach(async () => {
  empty();
  env = testEnv();
  dir = join(env.workspacesDir, 'dsi');
  app = env.makeApp();
  await app.call('workspace.create', { directory: dir, name: 'Espace DSI', password: PW });
});
afterEach(() => {
  vi.restoreAllMocks();
  empty();
  env.cleanup();
});
const failure = (p: Promise<unknown>) => p.then(() => Promise.reject(new Error('accepté')), (e: unknown) => e as { code: string; message: string; details?: Record<string, unknown> });

describe('sauvegarde sur un disque trop petit', () => {
  it('la place nécessaire et celle qui reste sont dites ; rien ne reste', async () => {
    const destination = join(env.root, 'support', 'dsi.posbackup');
    mkdirSync(dirname(destination));
    fill(/\.posbackup|sauvegarde-/);
    full.free = 1024;
    const e = await failure(app.call('backup.create', { destination, password: 'mot-de-passe-de-test' }));
    expect(e.message).toMatch(/Espace disque insuffisant à l’emplacement choisi : il faut environ [\d,]+ [KM]o de libre, il reste 1 Ko\. Libérez de la place/);
    expect(readdirSync(dirname(destination))).toEqual([]);
  });

  it('chiffres qui n’expliquent pas le refus (quota) : tus', async () => {
    const destination = join(env.root, 'dsi.posbackup');
    fill(/\.posbackup|sauvegarde-/);
    full.free = 1e12;
    const e = await failure(app.call('backup.create', { destination, password: 'mot-de-passe-de-test' }));
    expect(e.message).toContain('Espace disque insuffisant à l’emplacement choisi. Libérez de la place');
  });
});

describe('mot de passe changé sur un disque plein', () => {
  const opens = async (password: string) => {
    await app.call('workspace.close');
    const other = env.makeApp({ settingsDir: join(env.root, `poste-${password}`) });
    const r = await other.call('workspace.open', { directory: dir, password }).then(() => true, () => false);
    other.dispose();
    return r;
  };

  it.each([true, false])('clé renouvelée : %s ; cause dite, ancien mot de passe toujours bon', async (renewKey) => {
    const before = readFileSync(join(dir, 'project-os-key.json'), 'utf8');
    fill(/project-os-key/);
    const e = await failure(app.call('workspace.setPassword', { current: PW, password: NEXT, renewKey }));
    expect(e).toMatchObject({ code: 'STORAGE', message: 'Le disque est plein : le mot de passe n’a pas pu être enregistré. Rien n’a changé : votre mot de passe actuel reste le bon. Libérez de la place, puis réessayez.' });
    empty();
    expect(readFileSync(join(dir, 'project-os-key.json'), 'utf8')).toBe(before);
    await app.call('workspace.rename', { name: 'Toujours là' });
    expect(await opens(NEXT)).toBe(false);
    expect(await opens(PW)).toBe(true);
  });

  /** Tout geste est refusé au moment d'être validé. */
  const refuseCommits = () => {
    const commit = SqliteDb.prototype.transaction;
    vi.spyOn(SqliteDb.prototype, 'transaction').mockImplementation(function (this: SqliteDb, fn: () => unknown) {
      return commit.call(this, () => {
        fn();
        throw Object.assign(new Error('database or disk is full'), { code: 'SQLITE_FULL' });
      });
    } as never);
  };

  it('fichier de clé écrit, Journal refusé, ancien fichier impossible à remettre : le nouveau mot de passe est annoncé, et il ouvre', async () => {
    refuseCommits();
    fill(/project-os-key/, 2); // le fichier et sa copie passent, plus rien ensuite
    const e = await failure(app.call('workspace.setPassword', { current: PW, password: NEXT, renewKey: false }));
    expect(e).toMatchObject({ code: 'STORAGE', details: { passwordChanged: true } });
    expect(e.message).toContain('seul le nouveau l’ouvre désormais');
    vi.restoreAllMocks();
    empty();
    expect(await opens(PW)).toBe(false);
    expect(await opens(NEXT)).toBe(true);
  });

  it('clé renouvelée, Journal refusé : le changement a eu lieu, et il est annoncé', async () => {
    const renew = SqliteDb.prototype.replaceFile;
    // Le disque se remplit juste après la bascule de la base.
    vi.spyOn(SqliteDb.prototype, 'replaceFile').mockImplementation(function (this: SqliteDb, ...a: Parameters<typeof renew>) {
      const r = renew.apply(this, a);
      refuseCommits();
      return r;
    });
    const e = await failure(app.call('workspace.setPassword', { current: PW, password: NEXT, renewKey: true }));
    expect(e).toMatchObject({ code: 'STORAGE', details: { passwordChanged: true } });
    vi.restoreAllMocks();
    expect(await opens(PW)).toBe(false);
    expect(await opens(NEXT)).toBe(true);
  });
});
