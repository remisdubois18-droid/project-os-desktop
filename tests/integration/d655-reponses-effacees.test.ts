/** D-655 : une réponse gardée de l'assistant suit l'effacement définitif de l'élément ou du projet qu'elle cite. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const db = () => app.requireSession().db;
const answer = (id: string, scope: string | null, text: string, sources: object[] = [], question = 'Que faire ?') =>
  db().run(
    `INSERT INTO provider_answers (id, run_id, scope_project_id, by_name, assistant, task, question, answer, sources, warnings, context_reads, at, deleted_at)
     VALUES (?, ?, ?, 'Testeur', ?, 'question', ?, ?, ?, '[]', '[]', '2026-12-20T00:00:00.000Z', NULL)`,
    id, `run-${id}`, scope, scope === null ? 'portfolio' : 'project', question, text, JSON.stringify({ sources, notices: [] }),
  );
/** Réponses qui ont encore leur contenu. */
const full = () => db().all<{ id: string }>("SELECT id FROM provider_answers WHERE answer <> '' ORDER BY id").map((r) => r.id);

async function seed() {
  const project = async (name: string) => (await app.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
  const a = await project('Refonte');
  const b = await project('Déploiement');
  const item = (projectId: string, title: string) => app.call('items.create', { projectId, typeKey: 'action', title });
  const gone = await item(a, 'Relancer l’hébergeur');
  const stays = await item(a, 'Former les équipes');
  await item(b, 'Tirer la fibre');
  return { a, b, gone, stays };
}

it('élément effacé : seules les réponses qui le citent sont vidées', async () => {
  const { a, b, gone, stays } = await seed();
  answer('1-source', a, 'À relancer.', [{ ref: 'X', verified: true, itemId: gone.id }]);
  answer('2-titre', a, 'Pensez à RELANCER L\'HEBERGEUR vite.');
  answer('3-question', a, 'Oui.', [], `Où en est ${gone.ref} ?`);
  answer('4-tous', null, 'Relancer l’hébergeur est en retard.');
  answer('5-autre', a, `${stays.ref} avance.`, [{ ref: stays.ref, verified: true, itemId: stays.id }]);
  answer('6-reference-voisine', a, `${gone.ref}9 avance.`);
  answer('7-reference-ailleurs', b, `${gone.ref} avance.`);
  answer('8-tous-reference', null, `${gone.ref} avance.`);
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  expect(full()).toHaveLength(8);
  await app.call('trash.purge', { projectId: a, targets: [{ kind: 'item', id: gone.id }] });
  expect(full()).toEqual(['5-autre', '6-reference-voisine', '7-reference-ailleurs', '8-tous-reference']);
  expect(db().get<{ question: string; sources: string }>("SELECT question, sources FROM provider_answers WHERE id = '3-question'")).toEqual({ question: '', sources: '[]' });
});

it('titre d’un seul mot, aussi un mot courant : la réponse n’est vidée que si elle cite l’élément', async () => {
  const { a } = await seed();
  const item = await app.call('items.create', { projectId: a, typeKey: 'action', title: 'Budget' });
  answer('1-mot', null, 'Le budget du projet Voirie est tenu.');
  answer('2-source', null, 'À revoir.', [{ ref: item.ref, verified: true, itemId: item.id }]);
  answer('3-reference', a, `${item.ref} est en retard.`);
  await app.call('items.delete', { id: item.id, rev: item.rev });
  await app.call('trash.purge', { projectId: a, targets: [{ kind: 'item', id: item.id }] });
  expect(full()).toEqual(['1-mot']);
});

it('projet effacé : ses réponses partent, celles sur tous les projets qui le citent sont vidées', async () => {
  const { a, b } = await seed();
  answer('1-projet', a, 'Rien à signaler.');
  answer('2-source', null, 'En retard.', [{ ref: 'P-1', verified: true, itemId: null, projectId: a }]);
  answer('3-nom', null, 'La refonte est en retard.');
  answer('4-autre', b, 'Tout va bien.');
  answer('5-tous', null, 'Le déploiement avance.', [{ ref: 'P-2', verified: true, itemId: null, projectId: b }]);
  const p = (await app.call('projects.list', {})).find((x) => x.id === a)!;
  await app.call('projects.delete', { id: a, rev: p.rev });
  await app.call('trash.purgeProject', { projectId: a, confirmName: p.name });
  expect(full()).toEqual(['4-autre', '5-tous']);
  expect(db().get("SELECT id FROM provider_answers WHERE id = '1-projet'")).toBeUndefined();
});
