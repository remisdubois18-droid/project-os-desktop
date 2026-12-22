/**
 * D-485, demande B : cas trouvés par la relecture indépendante. Liens posés dans le dossier, version enregistrée pendant une sauvegarde,
 * modification juste après la bascule, retraits repris, dossier perdu, documents supprimés.
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { COPY_HOOKS } from '../../src/backend/modules/projectfolder/files-io';
import { SHARED_FOLDER_RULES } from '../../src/backend/modules/projectfolder/shared-folder-rules';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const PASSWORD = 'essai-dossier-projet';
const rules = { ...SHARED_FOLDER_RULES };
let env: TestEnv;
let app: BackendApp;
let ws: string;
let folder: string;
let project: string;
let a: string;

const source = (text: string) => {
  const path = join(env.root, 'source.txt');
  writeFileSync(path, text);
  return path;
};
const addDocument = async (title: string, text: string) => (await app.call('documents.importFile', { projectId: project, typeKey: 'note', title, sourcePath: source(text) })).item.id;
const pathOf = async (documentId: string) => (await app.call('documents.pathToOpen', { documentId })).path;
const documents = () => join(folder, 'Documents');
const state = () => app.call('projectfolder.state', { projectId: project });
const back = () => app.call('projectfolder.bringBack', { projectId: project });
const purge = async (id: string) => {
  await app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
  await app.call('trash.purge', { projectId: project, targets: [{ kind: 'item', id }] });
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  ws = join(env.workspacesDir, 'ws');
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  SHARED_FOLDER_RULES.reachableForMs = 5;
  SHARED_FOLDER_RULES.unreachableForMs = 5;
  await app.call('workspace.create', { password: PASSWORD, rememberOnStation: true, directory: ws, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  project = (await app.call('projects.create', { name: 'École', code: 'ECO', methodKey: NOTE_METHOD_KEY })).id;
  a = await addDocument('Note', 'un');
  await app.call('projectfolder.move', { projectId: project, folderPath: folder });
});
afterEach(() => {
  delete COPY_HOOKS.step;
  Object.assign(SHARED_FOLDER_RULES, rules);
  env.cleanup();
});

it('« Documents » remplacé par un lien : rien n’est lu, écrit ni retiré de l’autre côté', async () => {
  const name = basename(await pathOf(a));
  const elsewhere = join(env.root, 'ailleurs');
  mkdirSync(elsewhere);
  writeFileSync(join(elsewhere, name), 'AUTRE CHOSE');
  renameSync(documents(), join(folder, 'Documents d’avant'));
  symlinkSync(elsewhere, documents(), 'junction');
  expect(await state()).toMatchObject({ status: 'unreachable', cause: 'linkedDir' });
  // Le dernier contrôle est tenu pour récent : le relevé d'avant l'écriture doit suffire.
  await expect(addDocument('Neuf', 'x')).rejects.toMatchObject({ details: expect.objectContaining({ projectFolder: true }) });
  await expect(back()).rejects.toBeTruthy();
  await app.call('projects.delete', { id: project, rev: (await app.call('projects.get', { id: project })).project.rev });
  const report = await app.call('trash.purgeProject', { projectId: project, confirmName: 'École' });
  expect(report.projectFolder?.message).toContain('n’ont pas été retirés');
  expect(readdirSync(elsewhere)).toEqual([name]);
  expect(readFileSync(join(elsewhere, name), 'utf8')).toBe('AUTRE CHOSE');
});

it('sous-dossier « Documents » effacé dans l’Explorateur : un document neuf le recrée', async () => {
  rmSync(documents(), { recursive: true });
  const b = await addDocument('Neuf', 'x');
  expect(readFileSync(await pathOf(b), 'utf8')).toBe('x');
});

it('version enregistrée pendant le relevé d’une sauvegarde : la copie restaurée est celle de cette version', async () => {
  SHARED_FOLDER_RULES.reachableForMs = 60_000;
  writeFileSync(await pathOf(a), 'modifié, pas encore relevé');
  COPY_HOOKS.step = async (name) => {
    if (name !== 'backup') return;
    delete COPY_HOOKS.step;
    await app.call('documents.syncExternal', { documentId: a });
    await app.call('documents.importVersion', { documentId: a, sourcePath: source('version 3') });
  };
  const info = await app.call('backup.create', { destination: join(env.root, 'a.posbackup'), password: PASSWORD });
  expect(info.projectFolders).toMatchObject([{ taken: true, missing: [] }]);
  await app.call('workspace.close', {});
  const directory = join(env.root, 'restauré');
  await app.call('backup.restore', { path: join(env.root, 'a.posbackup'), directory, password: PASSWORD });
  await app.call('workspace.open', { directory, password: PASSWORD });
  const restored = await app.call('documents.get', { documentId: a });
  expect(restored).toMatchObject({ currentVersion: 3, workingCopy: 'unchanged' });
  expect(readFileSync(await pathOf(a), 'utf8')).toBe('version 3');
});

it('documents qui changent sans cesse : la sauvegarde se fait et nomme le projet', async () => {
  SHARED_FOLDER_RULES.reachableForMs = 60_000;
  let n = 1;
  COPY_HOOKS.step = async (name) => {
    if (name === 'backup') await app.call('documents.importVersion', { documentId: a, sourcePath: source(`version ${++n}`) });
  };
  const info = await app.call('backup.create', { destination: join(env.root, 'a.posbackup'), password: PASSWORD });
  expect(info.projectFolders).toMatchObject([{ name: 'École', taken: false, message: expect.stringContaining('changeaient') }]);
});

it('retour : le fichier enregistré dans le dossier juste après la bascule suit le document', async () => {
  const path = await pathOf(a);
  // Premier fichier à retirer : la bascule est faite. Le retrait échoue, le fichier change, puis le rangement reprend.
  COPY_HOOKS.step = (name) => {
    if (name === 'remove') throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
  };
  expect((await back()).move).toMatchObject({ step: 'switched' });
  delete COPY_HOOKS.step;
  writeFileSync(path, 'dernière minute');
  expect(await app.call('projectfolder.resume', { projectId: project })).toMatchObject({ status: 'workspace', move: null });
  expect((await app.call('documents.get', { documentId: a })).workingCopy).toBe('modified');
  expect(readFileSync(await pathOf(a), 'utf8')).toBe('dernière minute');
  expect(existsSync(path)).toBe(false);
});

it('élément effacé : l’original mis de côté disparaît aussi', async () => {
  const aside = join(ws, 'fichiers-mis-de-cote');
  const files = () => (existsSync(aside) ? readdirSync(aside, { recursive: true }).filter((f) => lstatSync(join(aside, String(f))).isFile()) : []);
  expect(files()).toHaveLength(1);
  await purge(a);
  await expect.poll(files).toEqual([]);
});

it('retrait repris : un fichier de la personne posé entre-temps sous le même nom est gardé', async () => {
  const b = await addDocument('Suite', 'deux');
  const [pathA, pathB] = [await pathOf(a), await pathOf(b)];
  COPY_HOOKS.step = (name, path) => {
    if (name === 'remove' && path === pathB) throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
  };
  await app.call('items.delete', { id: a, rev: (await app.call('items.get', { id: a })).rev });
  await app.call('items.delete', { id: b, rev: (await app.call('items.get', { id: b })).rev });
  await app.call('trash.purge', { projectId: project, targets: [{ kind: 'item', id: a }, { kind: 'item', id: b }] });
  await expect.poll(() => existsSync(pathA)).toBe(false);
  expect(existsSync(pathB)).toBe(true);
  expect((await state()).removalsPending).toBe(true);
  writeFileSync(pathA, 'à moi');
  await expect.poll(async () => app.call('workspace.close', {}).then(() => true, () => false)).toBe(true);
  delete COPY_HOOKS.step;
  await app.call('workspace.open', { directory: ws });
  await expect.poll(() => existsSync(pathB)).toBe(false);
  expect(readFileSync(pathA, 'utf8')).toBe('à moi');
});

it('document supprimé dont le fichier manque : il n’empêche pas de ramener le projet, et se retrouve depuis sa version', async () => {
  const b = await addDocument('Suite', 'deux');
  rmSync(await pathOf(b));
  await app.call('items.delete', { id: b, rev: (await app.call('items.get', { id: b })).rev });
  expect(await app.call('projectfolder.issues', { projectId: project })).toEqual([]);
  expect(await back()).toMatchObject({ status: 'workspace', move: null });
  await app.call('items.restore', { id: b, rev: (await app.call('items.get', { id: b })).rev });
  expect(readFileSync(await pathOf(b), 'utf8')).toBe('deux');
});

it('fichier manquant : « Ramener » est refusé avant de commencer, « Retrouver le fichier… » reste possible', async () => {
  const path = await pathOf(a);
  const renamed = join(documents(), 'Autre nom.txt');
  renameSync(path, renamed);
  await expect(back()).rejects.toMatchObject({ details: expect.objectContaining({ reason: 'fileMissing' }) });
  expect((await state()).move).toBeNull();
  await app.call('projectfolder.findFile', { documentId: a, filePath: renamed });
  expect(await back()).toMatchObject({ status: 'workspace' });
});

it('dossier perdu : refusé tant qu’il répond ; ensuite les documents repartent de leur dernière version, et le dossier revenu se reprend', async () => {
  await expect(app.call('projectfolder.recover', { projectId: project })).rejects.toMatchObject({ code: 'CONFLICT' });
  renameSync(folder, `${folder}-perdu`);
  expect(await app.call('projectfolder.recover', { projectId: project })).toMatchObject({ status: 'workspace', folder: null });
  expect(readFileSync(await pathOf(a), 'utf8')).toBe('un');
  renameSync(`${folder}-perdu`, folder);
  await expect(app.call('projectfolder.check', { projectId: project, folderPath: folder })).rejects.toMatchObject({ details: expect.objectContaining({ reason: 'ownFolder' }) });
  expect(await app.call('projectfolder.relocate', { projectId: project, folderPath: folder })).toMatchObject({ status: 'reachable', move: null });
  expect(readdirSync(documents())).toHaveLength(1);
});
