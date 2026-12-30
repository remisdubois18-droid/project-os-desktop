/**
 * D-1281 et D-1282 — une restauration n'est dite faite qu'une fois son dossier à sa place sur le disque, et ce qu'une coupure en laisse est
 * retiré à la suivante. La coupure de courant elle-même se rejoue hors de la suite (disque sur fichier image, programme figé) ; ici,
 * l'ordre des gestes et les restes tels qu'elle les laisse.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ settled: [] as { dir: string; there: string[] }[], locked: null as RegExp | null }));
vi.mock('../../src/backend/util/files', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/util/files')>();
  return {
    ...real,
    settleRename: (dir: string) => {
      calls.settled.push({ dir, there: readdirSync(dir) });
      real.settleRename(dir);
    },
    removeTreeSync: (path: string, ...more: []) => {
      if (calls.locked?.test(path)) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      real.removeTreeSync(path, ...more);
    },
  };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { cleanStaleTemps, MARKER_FILE, sweepTemps, writeMarker } from '../../src/backend/modules/backup/operation';
import { settleRename } from '../../src/backend/util/files';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-essai';
let env: TestEnv;
let app: BackendApp;
let backup: string;
beforeEach(async () => {
  Object.assign(calls, { settled: [], locked: null });
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'dsi'), name: 'Espace DSI', password: PW, rememberOnStation: true });
  backup = join(env.root, 'dsi.posbackup');
  await app.call('backup.create', { destination: backup, password: PW });
});
afterEach(() => env.cleanup());

const restore = (directory: string) => app.call('backup.restore', { path: backup, directory, password: PW });
/** Programme qui tourne, et qui n'est pas le nôtre. */
const ALIVE = process.ppid;
const BEFORE_BOOT = '2001-01-01T00:00:00.000Z';

/** Reste d'une restauration vers `name` ; `marker` : ce que dit sa marque, `null` sans marque. */
function leftover(parent: string, name: string, marker: string | null, written?: Date): string {
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(join(parent, `.${name}.restauration-`));
  writeFileSync(join(dir, 'workspace.sqlite'), 'copie de données');
  if (marker !== null) {
    writeFileSync(join(dir, MARKER_FILE), marker);
    if (written) utimesSync(join(dir, MARKER_FILE), written, written);
  }
  return dir;
}
const marked = (pid: number, startedAt: string) => JSON.stringify({ pid, host: hostname(), startedAt, kind: 'restauration' });

describe('fin d’une restauration', () => {
  it('le dossier est à sa place avant l’attente du disque, qui passe avant l’annonce ; dossiers créés compris', async () => {
    const parent = join(env.root, 'neuf', 'dossier');
    await restore(join(parent, 'rendu'));
    // Windows : `mkdirSync` rend le dossier créé sous sa forme longue (`\\\\?\\C:\\…`), le même dossier.
    expect(calls.settled.map((s) => ({ ...s, dir: s.dir.replace(/^\\\\\?\\/, '') }))).toEqual([
      { dir: parent, there: ['rendu'] },
      { dir: env.root, there: expect.arrayContaining(['neuf']) as string[] },
    ]);
  });

  it('sous Windows, un témoin est écrit jusqu’au disque puis retiré ; un refus ne fait rien échouer', async () => {
    const real = await vi.importActual<typeof import('../../src/backend/util/files')>('../../src/backend/util/files');
    const dir = join(env.root, 'cible');
    mkdirSync(dir);
    real.settleRename(dir, 'win32');
    expect(readdirSync(dir)).toEqual([]);
    expect(() => real.settleRename(join(dir, 'absent'), 'win32')).not.toThrow();
    expect(() => settleRename(join(dir, 'absent'))).toThrow(); // l'espion lit le dossier ; la vraie aide, elle, ne lève pas
    expect(() => real.settleRename(join(dir, 'absent'))).not.toThrow();
  });
});

describe('restes d’une restauration interrompue', () => {
  it('la marque prend son nom entière, sans exemplaire provisoire', () => {
    const dir = join(env.root, 'travail');
    mkdirSync(dir);
    writeMarker(dir, 'restauration');
    expect(readdirSync(dir)).toEqual([MARKER_FILE]);
    expect(JSON.parse(readFileSync(join(dir, MARKER_FILE), 'utf8'))).toMatchObject({ pid: process.pid, host: hostname(), kind: 'restauration' });
  });

  it('numéro de programme repris après un redémarrage : retiré ; programme en cours depuis : laissé', () => {
    const parent = join(env.root, 'restes');
    const old = leftover(parent, 'x', marked(ALIVE, BEFORE_BOOT));
    const running = leftover(parent, 'x', marked(ALIVE, new Date().toISOString()));
    expect(cleanStaleTemps(parent, '.x.restauration-')).toEqual([old]);
    expect(existsSync(running)).toBe(true);
  });

  it('marque vidée par la coupure : retirée après le redémarrage, laissée sinon', () => {
    const parent = join(env.root, 'restes');
    const old = leftover(parent, 'x', '', new Date(BEFORE_BOOT));
    const recent = leftover(parent, 'x', '');
    expect(cleanStaleTemps(parent, '.x.restauration-')).toEqual([old]);
    expect(existsSync(recent)).toBe(true);
  });

  it('marque que le système refuse de lire : le dossier reste, et il est nommé', () => {
    const parent = join(env.root, 'restes');
    const dir = leftover(parent, 'x', null);
    mkdirSync(join(dir, MARKER_FILE)); // une lecture qui échoue autrement qu'un texte abîmé
    utimesSync(join(dir, MARKER_FILE), new Date(BEFORE_BOOT), new Date(BEFORE_BOOT));
    expect(sweepTemps(parent, '.x.restauration-')).toEqual({ removed: [], left: [dir] });
    expect(existsSync(join(dir, 'workspace.sqlite'))).toBe(true);
  });

  it('retirés même si la restauration est refusée, et même s’ils visaient un autre dossier ; sans marque, seulement les siens', async () => {
    const parent = env.workspacesDir;
    const own = leftover(parent, 'mon-fichier.txt', null);
    const other = leftover(parent, 'ailleurs', marked(ALIVE, BEFORE_BOOT));
    const unmarked = leftover(parent, 'inconnu', null);
    writeFileSync(join(parent, 'mon-fichier.txt'), 'à moi');
    await expect(restore(join(parent, 'mon-fichier.txt'))).rejects.toMatchObject({ code: 'WORKSPACE_EXISTS' });
    expect([own, other].filter(existsSync)).toEqual([]);
    expect(existsSync(unmarked)).toBe(true);
  });

  it('reste retenu ou douteux : restauration faite, dossiers signalés ; aucun : rien de signalé', async () => {
    const parent = env.workspacesDir;
    const held = leftover(parent, 'ailleurs', marked(ALIVE, BEFORE_BOOT));
    const doubtful = leftover(parent, 'autre', '');
    const unmarked = leftover(parent, 'rendu', null);
    calls.locked = /(ailleurs|rendu)\.restauration/;
    const done = await restore(join(parent, 'rendu'));
    expect([...(done.leftovers ?? [])].sort()).toEqual([held, doubtful, unmarked].sort());
    calls.locked = null;
    expect((await restore(join(env.root, 'propre', 'rendu'))).leftovers).toBeUndefined();
  });
});
