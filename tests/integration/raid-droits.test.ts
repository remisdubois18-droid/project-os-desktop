/**
 * BAO-11, étape 1 — droits de la vue RAID : la section « Risques » lit `risks.register` par `callIfAllowed`. Un Observateur
 * et un Contributeur **sans le groupe « Risques »** n'appellent rien : aucun refus n'est inscrit au Journal, la section le
 * dit. Le vrai client de l'interface et le vrai chargeur de l'onglet sont exécutés contre une application réelle, par un
 * pont d'essai (comme `d235-course-droits`).
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findPreset } from '../../src/core/access/presets';
import { withProblemExample } from '../../src/core/raid';
import { withRecommendedRisks } from '../../src/core/risks';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM (comme `d235-course-droits`). */
const RUNTIME = { client: '../../src/renderer/api/client', data: '../../src/renderer/features/raid/raid-data' };
type Levels = { status: string; levels?: Map<string, { label: string } | null> };
let loadRiskLevels: (projectId: string) => Promise<Levels>;
let resetExpectedAccount: () => void;

let current: BackendApp | null = null;
const sent: string[] = [];
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: InvokeOptions) => {
    sent.push(method);
    return current!.invoke(method, params, options);
  },
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

const WS = { kind: 'workspace' } as const;
const withoutRisks = (key: string): AccessPermission[] => findPreset(key)!.permissions.filter((p) => !(p.grant.kind === 'group' && p.grant.group === 'risks'));

describe('vue RAID : section « Risques » selon le droit', () => {
  let env: TestEnv;
  let app: BackendApp;
  let ownerId: string;
  let projectId: string;
  let riskId: string;
  const accounts: Record<string, string> = {};
  const denials = () => app.requireSession().db.all<{ seq: number }>(`SELECT seq FROM events WHERE action = 'access.denied'`).length;

  beforeAll(async () => {
    ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void });
    ({ loadRiskLevels } = (await import(RUNTIME.data)) as unknown as { loadRiskLevels: typeof loadRiskLevels });
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.raid', name: 'RAID' });
    const def: MethodDefinition = withProblemExample(withRecommendedRisks(draft.definition)).definition!;
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    projectId = (await app.call('projects.create', { name: 'Projet fictif', methodKey: draft.key })).id;
    riskId = (await app.call('items.create', { projectId, typeKey: 'risque', title: 'Retard', fields: { probabilite: 'probable', impact: 'fort' } })).id;
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    for (const [name, perms] of [
      ['Observateur sans risques', withoutRisks('observateur')],
      ['Contributeur sans risques', withoutRisks('contributeur')],
      ['Observateur', findPreset('observateur')!.permissions],
    ] as const) {
      await app.call('access.selectAccount', { accountId: ownerId });
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: [...perms] });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      accounts[name] = acc.id;
    }
  }, 120_000);
  afterAll(() => {
    current = null;
    env?.cleanup();
  });
  beforeEach(() => {
    sent.length = 0;
    resetExpectedAccount();
  });

  it.each(['Observateur sans risques', 'Contributeur sans risques'])('%s : aucun appel du registre, aucun refus au Journal, la section le dit', async (name) => {
    await app.call('access.selectAccount', { accountId: accounts[name]! });
    const before = denials();
    expect(await loadRiskLevels(projectId)).toEqual({ status: 'denied' });
    expect(sent).not.toContain('risks.register');
    expect(denials()).toBe(before);
    // Les éléments eux-mêmes restent lisibles par ce compte (la vue les montre, sans niveau).
    expect((await app.call('items.list', { projectId })).map((i) => i.id)).toContain(riskId);
  }, 60_000);

  it.each(['Observateur', 'propriétaire'])('%s : niveaux lus dans le registre', async (name) => {
    await app.call('access.selectAccount', { accountId: name === 'propriétaire' ? ownerId : accounts[name]! });
    const before = denials();
    const r = await loadRiskLevels(projectId);
    expect(r.status).toBe('ready');
    expect(r.levels!.get(riskId)).toMatchObject({ label: 'Élevé' });
    expect(sent).toContain('risks.register');
    expect(denials()).toBe(before);
  }, 60_000);
});
