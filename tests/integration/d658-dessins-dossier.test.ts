/** D-658 : le dessin de chaque schéma est écrit à côté de lui dans le dossier de son projet, et suit ses versions. */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sampleMindmap } from '../fixtures/schemas/models';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let folder: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  folder = join(env.root, 'Intranet');
  mkdirSync(folder);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const move = () => app.call('projectfolder.move', { projectId, folderPath: folder });
const drawings = (at = folder) => readdirSync(join(at, 'Documents')).filter((n) => n.endsWith('.svg')).sort();
const read = (name: string, at = folder) => readFileSync(join(at, 'Documents', name), 'utf8');
const model = (centre: string) => {
  const m = sampleMindmap();
  return { ...m, nodes: m.nodes.map((n, i) => (i === 0 ? { ...n, label: centre } : n)) };
};
const create = (title: string, centre = 'Premier') => app.call('documents.createDiagram', { projectId, typeKey: 'document', title, content: model(centre) });
const save = (documentId: string, baseVersion: number, centre: string) => app.call('documents.saveDiagramVersion', { documentId, baseVersion, content: model(centre) });
const until = async (test: () => boolean) => {
  for (let i = 0; i < 200 && !test(); i++) await new Promise((r) => setTimeout(r, 25));
  expect(test()).toBe(true);
};
/** Laisse passer une écriture qui ne devrait pas avoir lieu. */
const settle = async () => {
  await app.call('projectfolder.state', { projectId });
  await new Promise((r) => setTimeout(r, 300));
};

it('déjà rangé puis créé : un dessin par schéma, refait à chaque version, sans doublon', async () => {
  const a = await create('Atelier');
  await move();
  await until(() => drawings().length === 1);
  const name = drawings()[0]!;
  expect(readdirSync(join(folder, 'Documents'))).toContain(name.replace(/\.svg$/, '.posschema'));
  expect(read(name)).toContain('Premier');
  await save(a.item.id, 1, 'Deuxième');
  await until(() => drawings().length === 1 && read(name).includes('Deuxième'));
  await create('Réseau');
  await until(() => drawings().length === 2);
});

it('retouché : gardé, le nouveau prend un autre nom ; effacé : ne revient qu’à la version suivante', async () => {
  await move();
  const a = await create('Atelier');
  await until(() => drawings().length === 1);
  const name = drawings()[0]!;
  writeFileSync(join(folder, 'Documents', name), 'à moi');
  await save(a.item.id, 1, 'Deuxième');
  await until(() => drawings().length === 2);
  expect(read(name)).toBe('à moi');
  const second = drawings().find((n) => n !== name)!;
  expect(second).toBe(name.replace(/\.svg$/, ' (2).svg'));
  expect(read(second)).toContain('Deuxième');
  rmSync(join(folder, 'Documents', second));
  await settle();
  expect(drawings()).toEqual([name]);
  await save(a.item.id, 2, 'Troisième');
  await until(() => drawings().length === 2);
  expect(read(second)).toContain('Troisième');
});

it('dossier retrouvé ailleurs : le dessin d’une version passée est reconnu et remplacé', async () => {
  await move();
  const a = await create('Atelier');
  await until(() => drawings().length === 1);
  const name = drawings()[0]!;
  const old = join(env.root, 'copie');
  cpSync(folder, old, { recursive: true });
  await save(a.item.id, 1, 'Deuxième');
  await until(() => read(name).includes('Deuxième'));
  renameSync(folder, join(env.root, 'parti'));
  await app.call('projectfolder.relocate', { projectId, folderPath: old });
  await until(() => drawings(old).length === 1 && read(name, old).includes('Deuxième'));
});

it('schéma effacé pour de bon : son dessin part ; projet ramené : les autres aussi, sauf retouchés', async () => {
  await move();
  const a = await create('Atelier');
  await create('Budget');
  await create('Calendrier');
  await until(() => drawings().length === 3);
  const [first, , third] = drawings();
  await app.call('items.delete', { id: a.item.id, rev: (await app.call('items.get', { id: a.item.id })).rev });
  await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: a.item.id }] });
  await until(() => !drawings().includes(first!));
  writeFileSync(join(folder, 'Documents', third!), 'à moi');
  expect(await app.call('projectfolder.bringBack', { projectId })).toMatchObject({ status: 'workspace', move: null });
  expect(readdirSync(join(folder, 'Documents'))).toEqual([third]);
  expect(app.requireSession().db.all('SELECT * FROM project_folder_drawings')).toEqual([]);
});

it('projet effacé : ses dessins partent avec lui', async () => {
  await move();
  await create('Atelier');
  await until(() => drawings().length === 1);
  const p = (await app.call('projects.list', {})).find((x) => x.id === projectId)!;
  await app.call('projects.delete', { id: projectId, rev: p.rev });
  await app.call('trash.purgeProject', { projectId, confirmName: p.name });
  await until(() => !existsSync(join(folder, 'Documents')) || drawings().length === 0);
});
