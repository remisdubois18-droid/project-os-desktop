/** D-658 : le dessin de chaque schéma est écrit à côté de lui dans le dossier de son projet, et suit ses versions. */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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
/** Attend l'état voulu. Un dessin en cours de remplacement manque un instant du dossier : ce n'est pas encore l'état voulu, pas un échec. */
const until = async (test: () => boolean) => {
  const reached = () => {
    try {
      return test();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw e;
    }
  };
  await expect.poll(reached, { timeout: 15_000, interval: 25 }).toBe(true);
};
/** Attend que le dessin du dossier soit aussi noté dans la base : le fichier est écrit d'abord, sa ligne ensuite. */
const noted = (name: string) =>
  until(() => app.requireSession().db.get<{ sha256: string }>('SELECT sha256 FROM project_folder_drawings')?.sha256 === createHash('sha256').update(readFileSync(join(folder, 'Documents', name))).digest('hex'));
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
  // Sous Windows, un dossier ne se renomme pas pendant qu'un de ses fichiers est ouvert : le dernier dessin finit de s'écrire.
  await vi.waitFor(() => renameSync(folder, join(env.root, 'parti')), { timeout: 15_000, interval: 50 });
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

it('SVG exporté par la personne, au même nom et au même contenu : jamais touché', async () => {
  await move();
  const a = await create('Atelier');
  await until(() => drawings().length === 1);
  const name = drawings()[0]!;
  const mine = read(name).replace(/\n<!-- project-os:dessin .*-->\n$/, '');
  expect(mine).not.toBe(read(name));
  await app.call('projectfolder.bringBack', { projectId });
  mkdirSync(join(folder, 'Documents'), { recursive: true });
  writeFileSync(join(folder, 'Documents', name), mine);
  await move();
  await until(() => drawings().length === 2);
  await save(a.item.id, 1, 'Deuxième');
  await until(() => drawings().some((n) => read(n).includes('Deuxième')));
  expect(drawings()).toHaveLength(2);
  expect(read(name)).toBe(mine);
});

it('schéma à la corbeille pendant que le dossier change de place : son dessin part quand même avec lui', async () => {
  await move();
  const a = await create('Atelier');
  await until(() => drawings().length === 1);
  const name = drawings()[0]!;
  await app.call('items.delete', { id: a.item.id, rev: (await app.call('items.get', { id: a.item.id })).rev });
  const moved = join(env.root, 'ailleurs');
  renameSync(folder, moved);
  await app.call('projectfolder.relocate', { projectId, folderPath: moved });
  await until(() => app.requireSession().db.get<{ n: string }>('SELECT file_name AS n FROM project_folder_drawings')?.n === name);
  await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: a.item.id }] });
  await until(() => drawings(moved).length === 0);
});

it('dessin refait par un collègue, ou écrit sous un ancien titre : reconnu, sans doublon', async () => {
  await move();
  const a = await create('Atelier');
  await until(() => drawings().length === 1);
  const name = drawings()[0]!;
  await noted(name);
  const first = app.requireSession().db.get<{ sha256: string }>('SELECT sha256 FROM project_folder_drawings')!.sha256;
  await save(a.item.id, 1, 'Deuxième');
  await until(() => read(name).includes('Deuxième'));
  await noted(name);
  // Ce poste n'a noté que la première version ; le fichier vient d'un autre.
  app.requireSession().db.run('UPDATE project_folder_drawings SET sha256 = ?', first);
  await save(a.item.id, 2, 'Troisième');
  await until(() => drawings().length === 1 && read(name).includes('Troisième'));
  await noted(name);
  app.requireSession().db.run('DELETE FROM project_folder_drawings');
  app.requireSession().db.run("UPDATE items SET title = 'Atelier renommé' WHERE id = ?", a.item.id);
  await save(a.item.id, 3, 'Quatrième');
  await until(() => drawings().length === 1 && read(name).includes('Quatrième'));
});
