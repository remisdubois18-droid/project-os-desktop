/**
 * Dépôt des copies vers un serveur qui se tait (D-485, D-490), sans réseau : à chaque étape, l'application répond, la copie attend, et la
 * suivante aboutit sans rien laisser. Puis un dépôt entier par le vrai programme des dossiers partagés.
 */
import { existsSync, mkdirSync, readdirSync, symlinkSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { sharedFolders } from '../../src/backend/shared/folders';
import type { GestureName } from '../../src/backend/shared/gestures';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere, programLauncher } from '../../src/backend/shared/runner';
import { childProcessHost, registerNodeProcessHost } from '../../src/backend/util/node-process';
import { parseProjectCopyName, type ProjectCopyState } from '../../src/core/contracts/project-copy';
import { PartageMuet } from '../helpers/partage-muet';
import { METHOD_KEY, poste, testEnv, type TestEnv } from './f1a-montage';

const rules = { ...SHARED_FOLDER_RULES };
const times = { ...COPY_TIMES };
let env: TestEnv;
let app: BackendApp;
let directory: string;
let partage: PartageMuet;
let projectId: string;
let folder: string;

const call = (m: string, p?: unknown): Promise<any> => (app.call as (m: string, p?: unknown) => Promise<any>).call(app, m, p);
const update = (): Promise<ProjectCopyState> => call('projectcopy.update', { projectId });
const work = (title: string) => call('items.create', { projectId, typeKey: 'action', title });
const inside = () => readdirSync(join(folder, '.project-os'));
const copies = () => inside().filter((name) => parseProjectCopyName(name) !== null);
const leftovers = () => inside().filter((name) => name.endsWith('.project-os-tmp'));
const back = async () => {
  partage.muetA = null;
  partage.retour();
  await new Promise((done) => setTimeout(done, 30));
};
const quickly = async <T>(what: string, gesture: () => Promise<T>): Promise<T> => {
  const t0 = Date.now();
  const answer = await gesture();
  expect(Date.now() - t0, what).toBeLessThan(1_000);
  return answer;
};

beforeEach(async () => {
  Object.assign(COPY_TIMES, { tickMs: 24 * 3600_000 });
  env = testEnv();
  const server = join(env.root, 'serveur');
  folder = join(server, 'École');
  mkdirSync(folder, { recursive: true });
  partage = new PartageMuet(server);
  sharedFolders.useProgram(partage.launch);
  ({ app, directory } = await poste(env, 'Alice'));
  projectId = (await call('projects.create', { name: 'École', methodKey: METHOD_KEY })).id;
  await call('projectfolder.move', { projectId, folderPath: folder });
  await update();
});
afterEach(() => {
  partage.retour();
  env.cleanup();
  sharedFolders.useProgram(launchHere);
  registerNodeProcessHost(null);
  Object.assign(SHARED_FOLDER_RULES, rules);
  Object.assign(COPY_TIMES, times);
});

it.each<GestureName>(['state', 'readSmallFile', 'listAppFiles', 'readStart', 'stageAppFile', 'publishAppFile', 'bring', 'writeSmallFile'])('silence au geste « %s » : la copie attend, l’application répond, la suivante aboutit sans reste', async (gesture) => {
  await work('Suite');
  Object.assign(SHARED_FOLDER_RULES, { probeMs: 300, gestureMs: 300, chunkMs: 300, unreachableForMs: 0, reachableForMs: 0 });
  partage.muetA = gesture;
  const waiting = update();
  await quickly('liste des projets', () => call('projects.list'));
  await quickly('état de la copie', () => call('projectcopy.state', { projectId }));
  const after = await waiting;
  // La marque de passage n'est qu'un avis : la copie, elle, est déjà posée et relue.
  if (gesture === 'writeSmallFile') expect(after).toMatchObject({ status: 'upToDate' });
  else expect(after).toMatchObject({ status: 'waiting', waiting: { cause: 'noAnswer' } });
  await back();
  expect(await update()).toMatchObject({ status: 'upToDate', waiting: null, others: [] });
  expect(copies()).toHaveLength(2);
  expect(leftovers()).toEqual([]);
  expect(existsSync(join(directory, '.passage'))).toBe(false);
});

it('fermeture : un serveur muet ne la retient pas, avant ou pendant un dépôt', async () => {
  await work('À copier');
  partage.muet = true;
  await quickly('fermer, dépôt à faire', () => call('workspace.close'));
  sharedFolders.stopAll();
  await back();
  await call('workspace.open', { directory, password: 'essai-chiffrement' });
  partage.muetA = 'stageAppFile';
  void update().catch(() => undefined);
  await vi.waitFor(() => expect(partage.gestes.at(-1)).toBe('stageAppFile'));
  await quickly('fermer, dépôt en cours', () => call('workspace.close'));
  expect(copies()).toHaveLength(1);
});

it('« .project-os » remplacé par un lien : rien n’y est lu ni écrit, la copie attend', async () => {
  await work('Suite');
  const elsewhere = join(env.root, 'ailleurs');
  renameSync(join(folder, '.project-os'), elsewhere);
  const before = readdirSync(elsewhere);
  symlinkSync(elsewhere, join(folder, '.project-os'));
  expect(await update()).toMatchObject({ status: 'waiting', waiting: { cause: 'notAFolder' } });
  expect(readdirSync(elsewhere)).toEqual(before);
});

it('par le vrai programme des dossiers partagés : copies posées, relues, tournées, puis retirées au retour', async () => {
  const program = join(env.root, 'shared-program.cjs');
  await build({ entryPoints: ['src/backend/shared/program.ts'], outfile: program, bundle: true, platform: 'node', format: 'cjs', logLevel: 'error' });
  registerNodeProcessHost(childProcessHost);
  sharedFolders.useProgram(programLauncher(program));
  for (let i = 0; i < 4; i++) {
    await work(`Étape ${i}`);
    expect(await update()).toMatchObject({ status: 'upToDate', waiting: null });
  }
  expect(copies()).toHaveLength(3);
  expect(await update()).toMatchObject({ status: 'upToDate' });
  expect(leftovers()).toEqual([]);
  await call('projectfolder.bringBack', { projectId });
  expect(readdirSync(folder)).toEqual([]);
});
