/**
 * BAO-15, étape 2 — droits : sans `history.list` (groupe `history`), le chargeur des dates réelles ne lit rien (l'onglet
 * s'affiche alors sans la colonne « Fin réelle ») ; sans `baselines.list`, la comparaison n'est pas lue ; aucun refus
 * inscrit au Journal. Avec le droit, l'historique est lu. Vrais chargeurs de l'écran par un pont d'essai.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

const RUNTIME = { load: '../../src/renderer/features/changes/load-ends', client: '../../src/renderer/api/client' };
let loadItemEvents: (projectId: string, ids: readonly string[]) => Promise<unknown[] | 'no' | 'partial'>;
let loadLatestComparison: (projectId: string) => Promise<unknown>;
let resetExpectedAccount: () => void;
beforeAll(async () => {
  ({ loadItemEvents, loadLatestComparison } = (await import(RUNTIME.load)) as { loadItemEvents: typeof loadItemEvents; loadLatestComparison: typeof loadLatestComparison });
  ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void });
});

let env: TestEnv;
afterEach(() => {
  current = null;
  env.cleanup();
});

describe('dates réelles : droits', () => {
  it('sans history.list ni baselines.list : rien lu, aucun refus ; avec : lus', async () => {
    env = testEnv();
    const app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
    const a = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'A' });
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    await app.call('baselines.capture', { projectId: project.id, label: 'Initiale' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const scope = { kind: 'project' as const, projectId: project.id };
    const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
    const denials = () => app.requireSession().db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)[0]!.n;

    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const reader = await app.call('access.createRole', { name: 'Lecteur sans historique', permissions: [cap('projects.get'), cap('items.get'), cap('items.list')] });
    await app.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'workspace' } });
    const before = denials();
    await app.call('access.selectAccount', { accountId: lou.id });
    resetExpectedAccount();
    expect(await loadItemEvents(project.id, [a.id])).toBe('no');
    expect(await loadLatestComparison(project.id)).toBeNull();
    expect(denials()).toBe(before);

    // Droit limité à un type : « selon l'élément » → rien lu, aucun refus, et dit autrement que l'absence de droit.
    await app.call('access.selectAccount', { accountId: owner.id });
    const max = await app.call('access.createAccount', { name: 'Max' });
    const partial = await app.call('access.createRole', {
      name: 'Historique des actions seulement',
      permissions: [cap('projects.get'), cap('items.get'), cap('items.list'), { grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'type', typeKey: 'action', projectId: project.id } }],
    });
    await app.call('access.assign', { accountId: max.id, roleId: partial.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: max.id });
    resetExpectedAccount();
    expect(await loadItemEvents(project.id, [a.id])).toBe('partial');
    expect(denials()).toBe(before);

    await app.call('access.selectAccount', { accountId: owner.id });
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const full = await app.call('access.createRole', { name: 'Lecteur avec historique', permissions: [cap('projects.get'), cap('items.get'), cap('items.list'), cap('history.list'), cap('baselines.list'), cap('baselines.compare')] });
    await app.call('access.assign', { accountId: zoe.id, roleId: full.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: zoe.id });
    resetExpectedAccount();
    expect(((await loadItemEvents(project.id, [a.id])) as unknown[]).length).toBeGreaterThan(0);
    expect(await loadLatestComparison(project.id)).toMatchObject({ baseline: { number: 1 } });
    expect(denials()).toBe(before);
  });
});
