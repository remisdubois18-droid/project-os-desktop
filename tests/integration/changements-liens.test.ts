/**
 * BAO-15, étape 1 — éléments concernés par une demande (lien `changes.affects`) par l'API réelle et les vrais chargeurs
 * de l'écran (`src/renderer/features/changes/load.ts`) branchés sur l'application par un pont d'essai : lier, délier,
 * refus d'un élément d'un autre projet (règle existante des liens) ; en équipe, un compte sans `links.list` ne lit rien
 * et aucun refus n'est inscrit au Journal ; sans `links.create` ni `links.delete`, les gestes sont dits absents.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Link } from '../../src/core/contracts/entities';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/* Code de l'interface chargé à l'exécution (comme `d235-course-droits-chargements`) : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = { load: '../../src/renderer/features/changes/load', client: '../../src/renderer/api/client' };
interface Load {
  AFFECTS_LINK: string;
  loadAffectsLinks(projectId: string): Promise<Link[] | null>;
  loadChangeRights(projectId: string): Promise<{ link: boolean; unlink: boolean }>;
}
let load: Load;
let resetExpectedAccount: () => void;
beforeAll(async () => {
  load = (await import(RUNTIME.load)) as Load;
  ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void });
});

let env: TestEnv;
afterEach(() => {
  current = null;
  env.cleanup();
});

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  current = app;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
  const other = await app.call('projects.create', { name: 'Autre', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
  const change = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title: 'Ajouter un lot', fields: { impact_delai: 5 } });
  const action = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
  const foreign = await app.call('items.create', { projectId: other.id, typeKey: 'action', title: 'Ailleurs' });
  return { app, project, change, action, foreign };
}

const denials = (app: BackendApp) => app.requireSession().db.all<{ entity_id: string }>(`SELECT entity_id FROM events WHERE action = 'access.denied'`).map((e) => e.entity_id);

describe('lien changes.affects', () => {
  it('lier, lire par le chargeur de l’écran, délier', async () => {
    const { app, project, change, action } = await setup();
    const link = await app.call('links.create', { projectId: project.id, fromId: change.id, toId: action.id, kind: load.AFFECTS_LINK });
    expect(link.kind).toBe('changes.affects');
    const read = await load.loadAffectsLinks(project.id);
    expect(read!.map((l) => [l.fromId, l.toId])).toEqual([[change.id, action.id]]);
    expect(await load.loadChangeRights(project.id)).toEqual({ link: true, unlink: true });
    await app.call('links.delete', { id: link.id });
    expect(await load.loadAffectsLinks(project.id)).toEqual([]);
  });

  it('un élément d’un autre projet est refusé (règle existante des liens)', async () => {
    const { app, project, change, foreign } = await setup();
    await expect(app.call('links.create', { projectId: project.id, fromId: change.id, toId: foreign.id, kind: load.AFFECTS_LINK })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await load.loadAffectsLinks(project.id)).toEqual([]);
  });

  it('équipe : sans links.list, rien n’est lu ; sans links.create/delete, gestes absents ; aucun refus inscrit', async () => {
    const { app, project, change, action } = await setup();
    await app.call('links.create', { projectId: project.id, fromId: change.id, toId: action.id, kind: load.AFFECTS_LINK });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const scope = { kind: 'project' as const, projectId: project.id };
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecteur', permissions: [cap('projects.get'), cap('items.get'), cap('items.list')] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    const before = denials(app).length;
    await app.call('access.selectAccount', { accountId: lou.id });
    resetExpectedAccount();
    expect(await load.loadAffectsLinks(project.id)).toBeNull();
    expect(await load.loadChangeRights(project.id)).toEqual({ link: false, unlink: false });
    expect(denials(app).length).toBe(before);

    // Avec la lecture des liens mais sans écriture : la liste est lue, les gestes restent absents.
    await app.call('access.selectAccount', { accountId: owner.id });
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const reader = await app.call('access.createRole', { name: 'Lecteur des liens', permissions: [cap('projects.get'), cap('items.get'), cap('items.list'), cap('links.list')] });
    await app.call('access.assign', { accountId: zoe.id, roleId: reader.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: zoe.id });
    resetExpectedAccount();
    expect((await load.loadAffectsLinks(project.id))!.map((l) => l.toId)).toEqual([action.id]);
    expect(await load.loadChangeRights(project.id)).toEqual({ link: false, unlink: false });
    expect(denials(app).length).toBe(before);
  });
});
