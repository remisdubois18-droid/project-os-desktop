/** D-1442 : « Annuler ce lot » dit le travail ajouté depuis sur les éléments créés, et ne l'emporte que si la personne l'a lu. API réelle. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportBatch } from '../../src/core/contracts/api/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Suivi', code: 'S', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const item = async (title: string) => (await app.call('items.list', { projectId })).find((i) => i.title === title)!;
const lot = async (id: string): Promise<ImportBatch> => (await app.call('imports.list', { projectId })).find((b) => b.id === id)!;
async function importRows(...titles: string[]): Promise<string> {
  const sourcePath = join(env.root, `lot-${titles.length}.csv`);
  writeFileSync(sourcePath, `\ufeffTitre;Responsable\n${titles.map((t) => `${t};Camille Martin`).join('\n')}\n`);
  const target = { target: { projectId }, sourcePath, typeKey: 'action' };
  const { fingerprint } = await app.call('imports.preview', target);
  const r = await app.call('imports.execute', { ...target, fingerprint });
  return r.id;
}

it('le travail ajouté est nommé ; l’annulation attend qu’il ait été lu, puis l’emporte, et la corbeille le rend', async () => {
  const own = await app.call('items.create', { projectId, typeKey: 'action', title: 'À moi' });
  const id = await importRows('Neuf 1', 'Neuf 2');
  expect((await lot(id)).revertible).toEqual({ ok: true, reasons: [] });
  const [first, second] = [await item('Neuf 1'), await item('Neuf 2')];

  const people = await app.call('people.add', { name: 'Camille Durand' });
  await app.call('people.setMe', { id: people.people.find((p) => p.name === 'Camille Durand')!.id });
  await app.call('timesheets.set', { projectId, entries: [{ itemId: first.id, day: '2026-01-05', quantity: 2.5 }, { itemId: second.id, day: '2026-01-05', quantity: 1 }, { itemId: own.id, day: '2026-01-05', quantity: 3 }] });
  await app.call('comment.add', { itemId: first.id, text: 'À garder' });
  await app.call('comment.add', { itemId: second.id, text: 'Aussi' });
  await app.call('comment.add', { itemId: own.id, text: 'Hors du lot' });
  mkdirSync(join(env.root, 'pieces'));
  writeFileSync(join(env.root, 'pieces', 'plan.txt'), 'plan');
  await app.call('cardfile.add', { itemId: first.id, sourcePath: join(env.root, 'pieces', 'plan.txt') });
  await app.call('checklist.add', { itemId: second.id, text: 'Vérifier' });
  await app.call('links.create', { projectId, fromId: own.id, toId: first.id, kind: 'relates_to' });
  await app.call('items.setProgress', { id: second.id, percentComplete: 40, actualStart: '2026-01-05', actualEnd: null });
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Sous-tâche', parentId: first.id });

  const { revertible } = await lot(id);
  expect(revertible).toEqual({
    ok: true,
    reasons: [],
    added: ['2 commentaires', '1 pièce jointe', '1 ligne de liste à cocher', '1 lien', '1 avancement ou date imposée saisis', expect.stringMatching(/^3,5 \S+ de temps passé$/)],
    detached: 1,
  });

  // Sans l'avoir lu, ou lu avant un nouveau commentaire : refusé, rien n'a bougé.
  await expect(app.call('imports.revert', { id, reason: 'Mauvais fichier' })).rejects.toThrow(/2 commentaires.*Rien n’a été annulé/);
  await app.call('comment.add', { itemId: first.id, text: 'Encore un' });
  await expect(app.call('imports.revert', { id, reason: 'Mauvais fichier', added: revertible.added })).rejects.toMatchObject({ code: 'CONFLICT' });
  expect(await item('Neuf 1')).toBeDefined();

  const seen = (await lot(id)).revertible.added!;
  expect(seen[0]).toBe('3 commentaires');
  await app.call('imports.revert', { id, reason: 'Mauvais fichier', added: seen });
  expect(await item('Neuf 1')).toBeUndefined();
  expect((await item('Sous-tâche')).title).toBe('Sous-tâche');
  const gone = app.requireSession().items.get(first.id);
  await app.call('items.restore', { id: first.id, rev: gone.rev });
  expect((await app.call('comment.list', { itemId: first.id })).comments).toHaveLength(2);
});

it('un élément mis à jour garde ce qu’on y a ajouté : rien à dire', async () => {
  const own = await app.call('items.create', { projectId, typeKey: 'action', title: 'À moi' });
  const id = await importRows('À moi');
  await app.call('comment.add', { itemId: own.id, text: 'Reste' });
  expect((await lot(id)).counts).toMatchObject({ created: 0, updated: 1 });
  expect((await lot(id)).revertible).toEqual({ ok: true, reasons: [] });
  await app.call('imports.revert', { id, reason: 'Mauvais fichier' });
  expect((await app.call('comment.list', { itemId: own.id })).comments).toHaveLength(1);
});
