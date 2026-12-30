/** D-1083 : un document montré dans tous les projets, rangé dans le sien. */
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

it('une page montrée partout se liste avec son projet ; archivée, supprimée ou retirée, elle ne se montre plus', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  const home = await app.call('projects.create', { name: 'Méthode de travail', methodKey: 'builtin.simple' });
  const page = (title: string) => app.call('documents.createPage', { projectId: home.id, typeKey: 'document', title });
  const rules = await page('Règles communes');
  const other = await page('Annuaire');
  const names = async () => (await app.call('documents.commons', {})).map((d) => d.title);
  expect(await names()).toEqual([]);
  expect(rules.common).toBeUndefined();

  expect((await app.call('documents.setCommon', { documentId: rules.item.id, common: true })).common).toBe(true);
  await app.call('documents.setCommon', { documentId: other.item.id, common: true });
  expect(await app.call('documents.commons', {})).toMatchObject([{ title: 'Annuaire' }, { documentId: rules.item.id, ref: rules.item.ref, projectId: home.id, projectName: 'Méthode de travail' }]);
  // Redemandé : rien ne s'ajoute à l'historique.
  await app.call('documents.setCommon', { documentId: rules.item.id, common: true });
  const events = app.currentSession!.db.all('SELECT 1 AS x FROM events WHERE entity_id = ? AND action = ?', rules.item.id, 'documents.shown_everywhere');
  expect(events).toHaveLength(1);

  await app.call('documents.setArchived', { documentId: rules.item.id, archived: true });
  expect(await names()).toEqual(['Annuaire']);
  await expect(app.call('documents.setCommon', { documentId: rules.item.id, common: false })).resolves.toBeTruthy();
  await expect(app.call('documents.setCommon', { documentId: rules.item.id, common: true })).rejects.toMatchObject({ code: 'IMMUTABLE' });
  await app.call('documents.setCommon', { documentId: other.item.id, common: false });
  expect(await names()).toEqual([]);

  await app.call('documents.setCommon', { documentId: other.item.id, common: true });
  const { project } = await app.call('projects.get', { id: home.id });
  await app.call('projects.delete', { id: home.id, rev: project.rev });
  expect(await names()).toEqual([]);
});
