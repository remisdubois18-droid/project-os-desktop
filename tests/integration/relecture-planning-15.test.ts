/**
 * planning-15 (relecture d'ensemble) — ce que l'application rend au Gantt pour un lien vers un élément supprimé ou d'un autre projet : la corbeille garde
 * les liens, la lecture des dépendances (`portfolio.dependencies`) les nomme, et le modèle du Gantt en dit la vraie raison.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { simpleMethod } from '../../src/core/methods/builtin';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

it('supprimé dans les deux sens, autre projet dans les deux sens ; restauré, l’élément reprend sa place', async () => {
  const project = async (name: string) => (await app.call('projects.create', { name, methodKey: simpleMethod.key })).id;
  const [here, there] = [await project('Atelier'), await project('Beta')];
  const add = (projectId: string, title: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { debut: '2027-02-01', echeance: '2027-02-03' } });
  const [kept, before, after] = [await add(here, 'Poncer'), await add(here, 'Acheter'), await add(here, 'Peindre')];
  const [otherBefore, otherAfter] = [await add(there, 'Livrer'), await add(there, 'Monter')];
  const depends = (projectId: string, fromId: string, toId: string) => app.call('links.create', { projectId, fromId, toId, kind: 'depends_on' });
  await depends(here, kept.id, before.id);
  await depends(here, after.id, kept.id);
  await depends(here, kept.id, otherBefore.id);
  await depends(there, otherAfter.id, kept.id);
  for (const x of [before, after]) await app.call('items.delete', { id: x.id, rev: (await app.call('items.get', { id: x.id })).rev });

  const read = async (withEnds: boolean) => {
    const items = await app.call('items.list', { projectId: here });
    const { edges } = await app.call('portfolio.dependencies', { today: '2027-01-04', projectId: here });
    const ends = new Map(edges.flatMap((e) => [e.downstream, e.upstream]).map((x) => [x.itemId, x]));
    return buildGanttModel({ def: simpleMethod, viewItems: items, kept: items, projectItems: items, links: await app.call('links.list', { projectId: here, kind: 'depends_on', includeIncoming: true }), ends: withEnds ? ends : null, phases: null });
  };
  const said = (m: Awaited<ReturnType<typeof read>>) => m.external.map((x) => [x.direction, x.why, x.otherRef]).sort();
  const model = await read(true);
  expect(said(model)).toEqual([
    ['pred', 'deleted', before.ref],
    ['pred', 'other_project', `Beta\u00a0·\u00a0${otherBefore.ref}`],
    ['succ', 'deleted', after.ref],
    ['succ', 'other_project', `Beta\u00a0·\u00a0${otherAfter.ref}`],
  ]);
  expect(model.cpmLinks).toHaveLength(2);
  expect(said(await read(false))).toEqual([['pred', null, null], ['pred', null, null], ['succ', null, null], ['succ', 'deleted', null]]);

  await app.call('items.restore', { id: before.id, rev: (await app.call('items.get', { id: before.id })).rev });
  expect((await read(true)).links).toMatchObject([{ pred: before.id, succ: kept.id }]);
});
