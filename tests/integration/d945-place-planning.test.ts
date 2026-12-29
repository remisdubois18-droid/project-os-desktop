/** `items.setPlanPlace` (D-945, UC-16), API réelle : rang et parent ensemble ou pas du tout, fiche inchangée, copie de projet dans le même ordre. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { comparePlanOrder } from '../../src/core/domain/rank';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  projectId = (await app.call('projects.create', { name: 'Modèle', methodKey: 'builtin.phases' })).id;
});
afterEach(() => env.cleanup());

const add = (title: string) => app.call('items.create', { projectId, typeKey: 'action', title }) as Promise<Item>;
const order = async (id: string) => (await app.call('items.list', { projectId: id })).filter((i) => ['A', 'B', 'C'].includes(i.title)).sort(comparePlanOrder).map((i) => i.title);

describe('place dans le planning', () => {
  it('écrit le rang et le parent, sans toucher ni à la fiche ni au rang de la carte ; un refus n’écrit rien', async () => {
    const [a, b, c] = [await add('A'), await add('B'), await add('C')];
    const moved = await app.call('items.setPlanPlace', { id: c.id, parentId: a.id, planRank: '1' });
    expect([moved.planRank, moved.parentId, moved.rev, moved.updatedAt, moved.rank]).toEqual(['1', a.id, c.rev, c.updatedAt, c.rank]);
    await expect(app.call('items.setPlanPlace', { id: a.id, parentId: c.id, planRank: '2' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('items.setPlanPlace', { id: b.id, parentId: a.id, planRank: 'é' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.get', { id: b.id })).not.toHaveProperty('parentId');
    const back = await app.call('items.setPlanPlace', { id: c.id, parentId: null, planRank: null });
    expect('planRank' in back || 'parentId' in back).toBe(false);
  });
  it('la copie d’un projet garde l’ordre choisi', async () => {
    const [, , c] = [await add('A'), await add('B'), await add('C')];
    await app.call('items.setPlanPlace', { id: c.id, planRank: '00000000z' });
    expect(await order(projectId)).toEqual(['C', 'A', 'B']);
    const out = await performProjectCopy((m, p) => (app.call as CopyCall)(m, p), { sourceId: projectId, name: 'Copie', typeKeys: ['action'], dates: { mode: 'keep' } }, await lotOf<CopyCall>(app));
    expect(await order(out.result!.project!.id)).toEqual(['C', 'A', 'B']);
  });
});
