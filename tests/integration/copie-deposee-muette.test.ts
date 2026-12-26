/**
 * Dépôt des copies vers un serveur qui se tait (D-485, D-490), sans réseau : à chaque étape, l'application répond, la copie attend, et la
 * suivante aboutit sans rien laisser. Puis un dépôt entier par le vrai programme des dossiers partagés.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { LISTING } from '../../src/backend/modules/projectcopy/store';
import { SharedFolders, sharedFolders } from '../../src/backend/shared/folders';
import type { GestureName } from '../../src/backend/shared/gestures';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere, programLauncher } from '../../src/backend/shared/runner';
import { childProcessHost, registerNodeProcessHost } from '../../src/backend/util/node-process';
import { parseProjectCopyName, type ProjectCopyState } from '../../src/core/contracts/project-copy';
import { PartageMuet } from '../helpers/partage-muet';
import { METHOD_KEY, poste, sql, testEnv, type TestEnv } from './f1a-montage';

const rules = { ...SHARED_FOLDER_RULES };
const times = { ...COPY_TIMES };
const listing = { ...LISTING };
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
/** Le serveur revient, avec les attentes ordinaires : sur une machine chargée, une réponse lente n'est pas un silence. */
const back = async () => {
  partage.muetA = null;
  await partage.revenu();
  Object.assign(SHARED_FOLDER_RULES, { probeMs: rules.probeMs, gestureMs: rules.gestureMs, chunkMs: rules.chunkMs });
};
/** Juste avant un geste demandé au dossier : ce qui arrive entre deux gestes. */
const before = (gesture: GestureName, act: (args: any) => void) =>
  sharedFolders.useProgram((events) => {
    const real = partage.launch(events);
    return {
      stop: () => real.stop(),
      send: (m) => {
        if ('do' in m && m.do === gesture) act(m.args);
        real.send(m);
      },
    };
  });
const recorded = () => sql<{ file_name: string }>(app, 'SELECT file_name FROM project_copies ORDER BY file_name').map((r) => r.file_name);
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
  partage.retire();
  env.cleanup();
  registerNodeProcessHost(null);
  Object.assign(SHARED_FOLDER_RULES, rules);
  Object.assign(COPY_TIMES, times);
  Object.assign(LISTING, listing);
});

it.each<GestureName>(['state', 'readSmallFile', 'listAppFiles', 'readStart', 'stageAppFile', 'publishAppFile', 'bring', 'writeSmallFile'])('silence au geste « %s » : la copie attend, l’application répond, la suivante aboutit sans reste', async (gesture) => {
  await work('Suite');
  Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0, reachableForMs: 0 });
  partage.attenteCourte(300);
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
  const there = readdirSync(elsewhere);
  symlinkSync(elsewhere, join(folder, '.project-os'));
  expect(await update()).toMatchObject({ status: 'waiting', waiting: { cause: 'notAFolder' } });
  expect(readdirSync(elsewhere)).toEqual(there);
  expect(await projectKeysOf(app.requireSession()).former(projectId)).toEqual({ state: 'waiting', cause: 'notAFolder' });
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

it('serveur qui se tait juste après le contrôle de fermeture : elle n’attend pas pour autant', async () => {
  await work('À copier');
  partage.muetA = 'readSmallFile';
  const t0 = Date.now();
  await call('workspace.close');
  expect(Date.now() - t0).toBeLessThan(2_000);
});

it.each<GestureName>(['listAppFiles', 'readStart', 'stageAppFile', 'publishAppFile', 'bring', 'content'])('disque retiré avant « %s » : tout y répond « absent », aucune copie n’est dite disparue ni oubliée', async (gesture) => {
  for (const title of ['Un', 'Deux']) {
    await work(title);
    await update();
  }
  await work('Trois');
  let gone = false;
  before(gesture, () => {
    if (!gone) renameSync(folder, `${folder} (retiré)`);
    gone = true;
  });
  const after = await update();
  expect(gone).toBe(true);
  expect(after.lostAt).toBeNull();
  sharedFolders.useProgram(partage.launch);
  renameSync(`${folder} (retiré)`, folder);
  await call('projectfolder.state', { projectId, retry: true });
  expect(await update()).toMatchObject({ status: 'upToDate', lostAt: null, others: [] });
  expect(recorded()).toEqual(copies().sort());
  expect(copies()).toHaveLength(3);
  expect(leftovers()).toEqual([]);
});

it('copie publiée après coup par un geste abandonné : suivie de nouveau, puis retirée avec ce qui est effacé pour de bon', async () => {
  const { id } = await work('SECRET-A-OUBLIER');
  Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0, reachableForMs: 0 });
  // Machine chargée : attente courte pour la seule publication (un geste lent d'avant passerait pour le silence attendu), et chaque
  // passage est attendu jusqu'au bout.
  Object.assign(COPY_TIMES, { answerMs: 60_000 });
  partage.attenteCourte(300);
  partage.muetA = 'publishAppFile';
  const kept = join(env.root, 'en-retard');
  let late = '';
  before('publishAppFile', ({ dir, temp, name }) => {
    copyFileSync(join(dir, temp), kept);
    late = name;
  });
  expect(await update()).toMatchObject({ status: 'waiting' });
  expect(late).not.toBe('');
  sharedFolders.useProgram(partage.launch);
  await back();
  // Le passage suivant voit le dossier avant que le serveur n'ait fini : la ligne est oubliée, puis le fichier apparaît.
  await update();
  expect(recorded()).not.toContain(late);
  copyFileSync(kept, join(folder, '.project-os', late));
  await work('Suite');
  expect(await update()).toMatchObject({ status: 'upToDate', others: [] });
  expect(recorded()).toContain(late);
  await call('items.delete', { id, rev: (await call('items.get', { id })).rev });
  await call('trash.purge', { projectId, targets: [{ kind: 'item', id }] });
  await update();
  expect(copies()).toHaveLength(1);
  expect(recorded()).toEqual(copies());
  // De retour après l'effacement : reconnue, puis retirée au même passage.
  copyFileSync(kept, join(folder, '.project-os', late));
  await update();
  expect(copies()).not.toContain(late);
});

it('attribut changé pendant le retrait d’une ancienne copie : elle part quand même', async () => {
  for (const title of ['Un', 'Deux']) {
    await work(title);
    await update();
  }
  let touched = 0;
  before('remove', ({ file }) => {
    if (touched++ > 0) return;
    // Dates retouchées, contenu intact. Sous Windows, `chmod` ne changerait rien d'un fichier ordinaire.
    const at = join(file.root, file.name);
    utimesSync(at, new Date(0), statSync(at).mtime);
  });
  await work('Trois');
  await update();
  expect(touched).toBe(2);
  expect(copies()).toHaveLength(3);
  expect(recorded()).toEqual(copies().sort());
});

it('dossier trop rempli pour être vu en entier : la clé reste avec les copies qu’on n’a pas vues', async () => {
  LISTING.ms = -1;
  const { move } = await call('projectfolder.bringBack', { projectId });
  expect(move).toMatchObject({ direction: 'back' });
  expect(inside().some((name) => name.startsWith('cle-'))).toBe(true);
  expect(sql(app, 'SELECT 1 FROM project_copy_keys')).toHaveLength(1);
  Object.assign(LISTING, listing);
  expect((await call('projectfolder.resume', { projectId })).move).toBeNull();
  expect(readdirSync(folder)).toEqual([]);
});

it('disque du poste en cause : ni le dossier ni la copie en place ne sont accusés', async () => {
  const [there] = copies();
  writeFileSync(join(directory, '.passage'), '');
  expect(await update()).toMatchObject({ status: 'waiting', waiting: { cause: 'failed' }, lostAt: null });
  expect(copies()).toEqual([there]);
  expect(recorded()).toEqual([there]);
});

it('dépôt abandonné : la pose en cours cesse, son fichier provisoire part', async () => {
  const source = join(env.root, 'gros');
  writeFileSync(source, Buffer.alloc(96 * 1024 * 1024, 1));
  const shared = new SharedFolders(launchHere);
  const abandon = new AbortController();
  const args = { source, folder, dir: join(folder, '.project-os'), temp: 'provisoire-essai.project-os-tmp' };
  const answer = shared.run('essai', folder, 'stageAppFile', args, { signal: abandon.signal });
  await vi.waitFor(() => expect(leftovers()).toHaveLength(1), { interval: 1 });
  abandon.abort();
  expect(await answer).toEqual({ silent: 'notChecked' });
  await vi.waitFor(() => expect(leftovers()).toEqual([]), 2_000);
  expect(await shared.run('essai', folder, 'stageAppFile', args, { signal: abandon.signal })).toEqual({ silent: 'notChecked' });
  expect(leftovers()).toEqual([]);
  shared.stopAll();
});
