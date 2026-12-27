/** D-656 : un fichier CSV exporté par Project OS se relit sans l'apostrophe posée devant « = », « + », « - » ou « @ ». */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Voyage', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

it('réimporté dans son projet, l’export ne propose aucun changement ; dans un autre, le titre est exact', async () => {
  const titles = ['- 5 postes à retirer', '=SOMME', '\'entre apostrophes\''];
  for (const title of titles) await app.call('items.create', { projectId, typeKey: 'action', title });
  const { method } = await app.call('projects.get', { id: projectId });
  const view = method.definition.views.find((v) => v.typeKeys.length === 1 && v.typeKeys[0] === 'action')!;
  const sourcePath = join(env.root, 'actions.csv');
  await app.call('documents.exportView', { projectId, viewKey: view.key, format: 'csv', targetPath: sourcePath });
  expect(readFileSync(sourcePath, 'utf8')).toContain("'- 5 postes");
  const same = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action' });
  expect(same.rows.map((r) => r.status)).toEqual(['unchanged', 'unchanged', 'unchanged']);
  const target = { newProject: { name: 'Autre', methodKey: 'builtin.simple' } };
  const other = await app.call('imports.preview', { target, sourcePath, typeKey: 'action' });
  expect(other.rows.map((r) => r.title).sort()).toEqual([...titles].sort());
});

it('aperçu : un nombre « 1.500 » d’un fichier CSV est signalé', async () => {
  const sourcePath = join(env.root, 'couts.csv');
  writeFileSync(sourcePath, 'Titre;Charge\nA;1.500\n');
  const { method } = await app.call('projects.get', { id: projectId });
  const number = method.definition.objectTypes.flatMap((t) => t.fields.filter((f) => f.type === 'number' && !f.formula).map((f) => ({ type: t.key, key: f.key })))[0]!;
  const p = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: number.type, settings: { mapping: ['title', `field:${number.key}`] } });
  expect(p.rows[0]!.warnings.some((w) => w.startsWith('Nombres à trois décimales : 1 nombre de la colonne « Charge »'))).toBe(true);
});
