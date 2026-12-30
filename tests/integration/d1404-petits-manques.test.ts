/** D-1404 : trois refus sans issue. Fichier étranger dans le dossier du verrou, ligne « sep=; » d'un CSV, disque des réglages plein. */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const full = vi.hoisted(() => ({ path: null as string | null, fds: new Set<number>() }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const noRoom = () => Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC', syscall: 'write' });
  const openSync: typeof real.openSync = (...a: Parameters<typeof real.openSync>) => {
    const fd = real.openSync(...a);
    if (full.path !== null && String(a[0]).startsWith(full.path) && a[1] !== 'r' && typeof a[1] === 'string') full.fds.add(fd);
    else full.fds.delete(fd);
    return fd;
  };
  const writeSync = ((fd: number, ...rest: unknown[]) => {
    if (full.fds.has(fd)) throw noRoom();
    return (real.writeSync as (...x: unknown[]) => number)(fd, ...rest);
  }) as typeof real.writeSync;
  const writeFileSync: typeof real.writeFileSync = (file, ...rest) => {
    if (typeof file === 'number' ? full.fds.has(file) : full.path !== null && String(file).startsWith(full.path)) throw noRoom();
    real.writeFileSync(file, ...rest);
  };
  return { ...real, openSync, writeSync, writeFileSync };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { tableRows } from '../../src/core/diagrams/pasted-table';
import { detectDelimiter, readTable } from '../../src/core/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let dir: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'WS' });
});
afterEach(() => {
  Object.assign(full, { path: null });
  full.fds.clear();
  env.cleanup();
});

describe('disque des réglages plein', () => {
  it('ranger un projet dans un dossier : le bon disque est nommé, rien ne change, et le geste passe une fois la place rendue', async () => {
    const projectId = (await app.call('projects.create', { name: 'Agence', methodKey: 'builtin.simple' })).id;
    const folder = join(env.root, 'dossier');
    mkdirSync(folder);
    const before = await app.call('projectfolder.state', { projectId });
    full.path = env.settingsDir;
    await expect(app.call('projectfolder.move', { projectId, folderPath: folder })).rejects.toMatchObject({
      code: 'STORAGE',
      message: `L’opération n’a pas été enregistrée. Le disque où Project OS garde les réglages de cet ordinateur est plein (« ${env.settingsDir} ») : libérez de la place, puis réessayez.`,
      details: { diskFull: true },
    });
    full.path = null;
    expect(readdirSync(folder)).toEqual([]);
    expect(await app.call('projectfolder.state', { projectId })).toEqual(before);
    expect(await app.call('projectfolder.move', { projectId, folderPath: folder })).not.toEqual(before);
  });

  it('deux projets rangés en même temps : aucun n’oublie le dossier de l’autre', async () => {
    const made = [];
    for (const name of ['Agence', 'Dépôt']) {
      const folderPath = join(env.root, name);
      mkdirSync(folderPath);
      made.push({ projectId: (await app.call('projects.create', { name, methodKey: 'builtin.simple' })).id, folderPath });
    }
    await Promise.all(made.map((p) => app.call('projectfolder.move', p)));
    for (const { projectId, folderPath } of made) expect(await app.call('projectfolder.state', { projectId })).toMatchObject({ status: 'reachable', folder: folderPath, move: null });
  });
});

describe('fichier étranger dans le dossier du verrou', () => {
  const lock = () => join(dir, '.project-os.lock');
  const token = '01234567-89ab-cdef-0123-456789abcdef.json';
  const open = async (params: Record<string, unknown> = {}) => {
    const r = await app.invoke('workspace.open', { directory: dir, ...params });
    return r.ok ? null : r.error;
  };
  /** Verrou d'un autre ordinateur, repris après confirmation. */
  const other = { host: 'poste-ailleurs', since: '2026-12-29T08:00:00.000Z' };
  const pose = (...strangers: string[]) => {
    mkdirSync(lock());
    writeFileSync(join(lock(), token), JSON.stringify({ pid: 12, ...other, appVersion: '0.10.11', nonce: token.slice(0, -5) }));
    for (const name of strangers) writeFileSync(join(lock(), name), 'x');
  };

  it.each(['desktop.ini', 'Thumbs.db', '.DS_Store', '._' + token])('%s, posé par le système pendant l’usage : la fermeture et l’ouverture suivante passent', async (name) => {
    writeFileSync(join(lock(), name), 'x');
    await app.call('workspace.close');
    expect(existsSync(lock())).toBe(false);
    mkdirSync(lock());
    writeFileSync(join(lock(), name), 'x');
    expect(await open()).toBeNull();
    expect(readdirSync(lock())).toEqual([expect.stringMatching(/^[a-f0-9-]{36}\.json$/)]);
  });

  it('il ne cache pas qui utilise l’Espace de travail, et la reprise confirmée passe', async () => {
    await app.call('workspace.close');
    pose('desktop.ini');
    expect(await open()).toMatchObject({ code: 'WORKSPACE_LOCKED', details: { ...other, otherHost: true, canTakeOver: true } });
    expect(readdirSync(lock()).sort()).toEqual([token, 'desktop.ini']);
    expect(await open({ takeOverLock: other })).toBeNull();
  });

  it('un autre fichier n’est jamais retiré : il est nommé, avec quoi faire, et la marque d’origine reste', async () => {
    await app.call('workspace.close');
    pose('notes.txt');
    expect(await open()).toMatchObject({ details: { ...other, canTakeOver: true } });
    const refusal = await open({ takeOverLock: other });
    expect(refusal!.message).toBe('Le dossier « .project-os.lock » de cet Espace de travail contient un fichier qui ne vient pas de Project OS (« notes.txt ») et ne peut pas être refait. Fermez Project OS sur tous les ordinateurs, sortez ce fichier de ce dossier, puis recommencez.');
    expect(readdirSync(lock()).sort()).toEqual([token, 'notes.txt']);
    rmSync(join(lock(), token));
    expect((await open())!.message).toContain('« notes.txt »');
    expect(readdirSync(lock())).toEqual(['notes.txt']);
    rmSync(join(lock(), 'notes.txt'));
    expect(await open()).toBeNull();
  });
});

describe('CSV qui commence par « sep=; »', () => {
  const preview = async (text: string, settings: Record<string, unknown> = {}) => {
    const projectId = (await app.call('projects.create', { name: 'Reprise', methodKey: 'builtin.simple' })).id;
    const sourcePath = join(env.root, 'export.csv');
    writeFileSync(sourcePath, text);
    return app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', ...settings } as never);
  };
  it.each([
    ['point-virgule', 'sep=;\r\nTitre;Description\r\nPoser les prises;Étage 1, 2 et 3\r\n', ';'],
    ['tabulation, avec la marque d’Excel', '\ufeffsep=\t\r\nTitre\tDescription\r\nPoser les prises\tÉtage 1, 2 et 3\r\n', '\t'],
    ['entre guillemets, réenregistré par un tableur', '"sep=,",\r\nTitre,Description\r\nPoser les prises,"Étage 1, 2 et 3"\r\n', ','],
  ])('%s : les colonnes sont celles de la ligne suivante', async (_, text, delimiter) => {
    const p = await preview(text);
    expect(p.source).toMatchObject({ delimiter, delimiterDetected: true });
    expect(p.columns.map((c) => c.header)).toEqual(['Titre', 'Description']);
    expect(p.rows).toHaveLength(1);
    expect(JSON.stringify(p.rows[0])).toContain('Étage 1, 2 et 3');
  });
  it('un séparateur choisi à la main reste suivi, et la même ligne ailleurs dans le fichier est une donnée', () => {
    expect(readTable('sep=;\nA,B\n1,2\n', ',').headers).toEqual(['A', 'B']);
    expect(readTable('A;B\nsep=;\n', ';').rows).toHaveLength(1);
    expect(detectDelimiter('sep=|\nA;B\n1;2\n')).toEqual({ delimiter: ';', confident: true });
    expect(tableRows('sep=;\nA;B\n1;2')).toEqual([['A', 'B'], ['1', '2']]);
  });
});
