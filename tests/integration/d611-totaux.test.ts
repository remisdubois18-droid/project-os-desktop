/** D-611 par l'API réelle : les totaux suivent les éléments, sans rien écrire dedans, et sortent dans un export. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { viewTable, DEFAULT_VIEW_TABLE_OPTIONS } from '../../src/core/domain/view-table';
import { testEnv, type TestEnv } from '../helpers/backend';
import { methodeTotaux } from '../fixtures/totaux';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeTotaux() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'essai.totaux' })).id;
});
afterEach(() => env.cleanup());

const KEYS = ['rollup.budget', 'rollup.reserves', 'rollup.sous_cout', 'rollup.absent'];
const values = () => app.call('projects.columnValues', { projectId, keys: KEYS });

it('le total suit une création, une modification, un changement de statut, un lien et une suppression', async () => {
  const lot = await app.call('items.create', { projectId, typeKey: 'lot', title: 'Lot 1', fields: {} });
  const action = (cout: number, parentId?: string) => app.call('items.create', { projectId, typeKey: 'action', title: `Action ${cout}`, fields: { lot: lot.id, cout }, ...(parentId ? { parentId } : {}) });
  const a = await action(100);
  const b = await action(50.5, a.id);
  const reserve = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Peinture', fields: {} });
  await app.call('links.create', { projectId, fromId: reserve.id, toId: lot.id, kind: 'relates_to' });
  let v = await values();
  expect(v['rollup.budget']![lot.id]!.sort).toBe(150.5);
  expect(v['rollup.reserves']![lot.id]!.text).toBe('1');
  expect(v['rollup.sous_cout']![a.id]!.sort).toBe(50.5);
  expect(v['rollup.absent']).toEqual({});

  const detail = await app.call('projects.get', { id: projectId });
  const items = await app.call('items.list', { projectId });
  const table = viewTable(detail.method.definition, detail.method.definition.views[0]!, items, DEFAULT_VIEW_TABLE_OPTIONS, v);
  expect(JSON.stringify(table)).toContain('"150,5"');

  await app.call('items.update', { id: a.id, rev: a.rev, fields: { cout: 10 } });
  await app.call('items.transition', { id: b.id, rev: b.rev, to: 'annule' });
  v = await values();
  expect(v['rollup.budget']![lot.id]!.sort).toBe(10);
  const now = await app.call('items.get', { id: lot.id });
  expect(now).toMatchObject({ rev: lot.rev, fields: {} });
  await app.call('items.delete', { id: a.id, rev: (await app.call('items.get', { id: a.id })).rev });
  expect((await values())['rollup.budget']![lot.id]).toBeUndefined();
});
