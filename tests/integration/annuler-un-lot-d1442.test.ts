/** D-1442 : « Annuler ce lot » dit le travail ajouté depuis sur les éléments créés, et ne l'emporte que si la personne l'a lu. API réelle. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CommentService } from '../../src/backend/modules/comments/service';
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
    added: ['2 commentaires', '1 pièce jointe', '1 ligne de liste à cocher', '1 lien', '1 tâche avec un avancement ou une date imposée', expect.stringMatching(/^3,5 \S+ de temps passé$/)],
    detached: 1,
  });

  // Sans l'avoir lu, ou lu avant un nouveau commentaire : refusé, rien n'a bougé.
  await expect(app.call('imports.revert', { id, reason: 'Mauvais fichier' })).rejects.toThrow(/2 commentaires.*Rien n’a été annulé/);
  await app.call('comment.add', { itemId: first.id, text: 'Encore un' });
  await expect(app.call('imports.revert', { id, reason: 'Mauvais fichier', added: revertible.added })).rejects.toMatchObject({ code: 'CONFLICT' });
  expect(await item('Neuf 1')).toBeDefined();

  const seen = (await lot(id)).revertible;
  expect(seen.added![0]).toBe('3 commentaires');
  // Une sous-tâche ajoutée entre la lecture et le geste : elle resterait seule, il faut l'avoir lu aussi.
  await expect(app.call('imports.revert', { id, reason: 'Mauvais fichier', added: seen.added })).rejects.toMatchObject({ code: 'CONFLICT' });
  await app.call('imports.revert', { id, reason: 'Mauvais fichier', added: seen.added, detached: seen.detached });
  expect(await item('Neuf 1')).toBeUndefined();
  expect((await item('Sous-tâche')).title).toBe('Sous-tâche');
  const gone = app.requireSession().items.get(first.id);
  await app.call('items.restore', { id: first.id, rev: gone.rev });
  expect((await app.call('comment.list', { itemId: first.id })).comments).toHaveLength(2);
});

it('un élément déplacé, ou un avancement saisi puis vidé : rien n’est perdu, rien n’est dit', async () => {
  const id = await importRows('Neuf 1', 'Neuf 2');
  const [first, second] = [await item('Neuf 1'), await item('Neuf 2')];
  await app.call('items.setProgress', { id: second.id, percentComplete: 40, actualStart: '2026-01-05', actualEnd: null });
  expect((await lot(id)).revertible.added).toEqual(['1 tâche avec un avancement ou une date imposée']);
  await app.call('items.setProgress', { id: second.id, percentComplete: 0, actualStart: null, actualEnd: null });
  await app.call('items.setParent', { id: second.id, parentId: first.id });
  await app.call('items.setParent', { id: second.id, parentId: null });
  expect((await lot(id)).revertible).toEqual({ ok: true, reasons: [] });
});

it('commentaire et liste écrits par l’import lui-même, au même instant que l’élément : pas du travail ajouté depuis', async () => {
  const id = await importRows('Neuf 1');
  const { id: itemId, createdAt } = await item('Neuf 1');
  app.requireSession().atInstant(createdAt, () => app.requireSession().service('comments', (s) => new CommentService(s)).add(itemId, 'Repris du fichier'));
  expect((await app.call('comment.list', { itemId })).comments).toHaveLength(1);
  expect((await lot(id)).revertible).toEqual({ ok: true, reasons: [] });
  await app.call('comment.add', { itemId, text: 'Ajouté depuis' });
  expect((await lot(id)).revertible.added).toEqual(['1 commentaire']);
});

it('une réunion importée : son, transcription, pièce et compte rendu ajoutés depuis sont nommés', async () => {
  const id = await importRows('Comité importé');
  const { id: meetingId } = await item('Comité importé');
  const at = '2026-01-06T09:00:00.000Z';
  const { db } = app.currentSession!;
  db.run("INSERT INTO recording_consents (id, project_id, meeting_id, kind, decision, participants_informed, data_sent, at, by_name) VALUES ('ac', ?, ?, 'recording', 'granted', 1, '[]', ?, 'Marie Martin')", projectId, meetingId, at);
  for (const [rec, gone] of [['r1', null], ['r2', at]]) db.run("INSERT INTO recordings (id, project_id, meeting_id, file_name, mime_type, size, sha256, file_path, consent_id, created_at, created_by, audio_deleted_at) VALUES (?, ?, ?, 'son.wav', 'audio/wav', 1, 'x', ?, 'ac', ?, 'Marie Martin', ?)", rec, projectId, meetingId, `files/recordings/${rec}.wav`, at, gone);
  db.run("INSERT INTO meeting_minutes (id, meeting_id, version, meeting_type, sections, published_at, published_by, checksum) VALUES ('cr', ?, 1, 'autre', '[]', ?, 'Marie Martin', 'x')", meetingId, at);
  db.run("INSERT INTO meeting_attachments (id, meeting_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES ('pj', ?, 'a.pdf', 'files/meetings/a.pdf', 1, 'x', ?, 'Marie Martin')", meetingId, at);
  expect((await lot(id)).revertible.added).toEqual(['1 pièce jointe', '1 son', '1 compte rendu']);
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
