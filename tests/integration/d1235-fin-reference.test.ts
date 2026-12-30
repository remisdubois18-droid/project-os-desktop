/** D-1235 (UC-19) : la fin d'une référence reste celle qu'elle avait, même si des tâches sont découpées, annulées ou supprimées depuis. API réelle. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { referenceSpans } from '../../src/core/domain/reference-spans';
import { trendRows } from '../../src/core/whatif/trend';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  projectId = (await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const add = (title: string, debut: string, echeance: string, parentId?: string): Promise<Item> =>
  app.call('items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance }, ...(parentId ? { parentId } : {}) });
const compare = (baselineId: string, typeKeys?: string[]) => app.call('baselines.compare', { projectId, baselineId, ...(typeKeys ? { typeKeys } : {}) });
const list = () => app.call('items.list', { projectId });

it('découper, supprimer puis annuler la dernière tâche : la fin de la référence ne bouge pas, au Gantt ni dans les jalons qui glissent', async () => {
  const lot = await add('Lot', '2031-10-01', '2031-10-02');
  const early = await add('Étude', '2031-10-06', '2031-10-10', lot.id);
  const kept = await add('Pose', '2031-10-13', '2031-10-17', lot.id);
  const last = await add('Bilan', '2031-10-20', '2031-10-31');
  const base = await app.call('baselines.capture', { projectId, label: 'Départ' });
  // La même référence, comme une version d'avant l'aurait enregistrée : sans son découpage.
  const db = app.requireSession().db;
  const row = db.get<{ snapshot: string }>('SELECT snapshot FROM project_baselines WHERE id = ?', base.id)!;
  const old = JSON.parse(row.snapshot) as { items: { parentId?: string | null }[] };
  expect(old.items.some((i) => i.parentId === lot.id)).toBe(true);
  for (const i of old.items) delete i.parentId;
  db.run(
    `INSERT INTO project_baselines (id, project_id, number, label, change_id, captured_at, captured_by, snapshot)
     SELECT 'ancienne', project_id, number + 1, label, change_id, captured_at, captured_by, ? FROM project_baselines WHERE id = ?`,
    JSON.stringify(old),
    base.id,
  );
  const check = async () => {
    for (const id of [base.id, 'ancienne']) {
      const cmp = await compare(id);
      expect(cmp.plan.finish).toBe('2031-10-31');
      expect(referenceSpans(cmp, await list()).get(lot.id)).toEqual({ start: '2031-10-06', end: '2031-10-17' });
    }
    const def = (await app.call('projects.get', { id: projectId })).method.definition;
    expect(trendRows(def, [await compare(base.id)], await list()).find((r) => r.key === 'end')!.dates[0]).toBe('2031-10-31');
  };
  await check();
  await add('Bilan, première partie', '2031-10-20', '2031-10-22', last.id);
  await check();
  await app.call('items.delete', { id: kept.id, rev: kept.rev });
  await check();
  await app.call('items.delete', { id: last.id, rev: (await app.call('items.get', { id: last.id })).rev });
  await check();
  await app.call('items.transition', { id: early.id, rev: early.rev, to: 'annulee', comment: 'Hors du projet' });
  await check();
});

it('types de la vue : la fin ne compte qu’eux', async () => {
  await add('Pose', '2031-10-13', '2031-10-17');
  const base = await app.call('baselines.capture', { projectId, label: 'Départ' });
  expect((await compare(base.id, ['action'])).plan.finish).toBe('2031-10-17');
  expect((await compare(base.id, ['decision'])).plan).toEqual({ bars: [], finish: null });
});
