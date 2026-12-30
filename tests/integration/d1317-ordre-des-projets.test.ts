/** D-1317 : la page « Projets » range les projets selon la dernière activité, celle dont elle montre la date (« Dernière activité » du portefeuille). */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

const project = (name: string) => app.call('projects.create', { name, methodKey: 'builtin.simple' });
const names = async (order?: 'activity') => (await app.call('projects.list', { status: ['active'], ...(order ? { order } : {}) })).map((p) => p.name);
/** Ordre des dates que la page montre sur les cartes. */
const byShownDate = async () => {
  const { rows } = await app.call('portfolio.overview', { today: '2026-12-30', includeClosed: false });
  return [...rows].sort((a, b) => b.lastActivity!.at.localeCompare(a.lastActivity!.at)).map((r) => r.name);
};
/** Deux gestes dans la même milliseconde porteraient la même date. */
const pause = () => new Promise((done) => setTimeout(done, 5));

it('un élément changé fait remonter son projet, dans l’ordre des dates montrées', async () => {
  const alpha = await project('Alpha');
  await pause();
  await project('Bêta');
  await pause();
  await project('Gamma');
  expect(await names('activity')).toEqual(['Gamma', 'Bêta', 'Alpha']);
  await pause();
  const task = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Appeler le bureau d’études' });
  expect(await names('activity')).toEqual(['Alpha', 'Gamma', 'Bêta']);
  await pause();
  await app.call('projects.list', {});
  await app.call('items.update', { id: task.id, rev: task.rev, title: 'Appeler le bureau de contrôle' });
  expect(await names('activity')).toEqual(await byShownDate());
  // Les autres écrans gardent leur ordre : la fiche du projet Alpha, elle, n'a pas changé.
  expect(await names()).toEqual(['Gamma', 'Bêta', 'Alpha']);
});

it('l’ordre d’activité respecte les filtres de la liste', async () => {
  const alpha = await project('Alpha');
  const beta = await project('Bêta');
  await app.call('projects.delete', { id: beta.id, rev: beta.rev });
  expect((await app.call('projects.list', { order: 'activity' })).map((p) => p.id)).toEqual([alpha.id]);
  expect((await app.call('projects.list', { order: 'activity', deleted: 'only' })).map((p) => p.id)).toEqual([beta.id]);
});
