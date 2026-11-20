/**
 * BAO-11, relance 1 de l'étape 4 (B1) — droits du groupe « Échéances des modules » du centre « Rappels » : une revue de
 * risque n'y sort que pour un compte qui lit le registre des risques (`risks.register`), comme dans l'onglet RAID. Le vrai
 * chargeur du centre (`loadReminders`) et le vrai client de l'interface sont exécutés contre une application réelle, par un
 * pont d'essai (comme `raid-droits`). Le droit vient de l'aperçu déjà lu (`rights.forProject`) : aucun appel refusé, donc
 * aucun `access.denied` au Journal, relu ici.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findPreset } from '../../src/core/access/presets';
import type { Reminders } from '../../src/core/reminders/compute';
import { raidMethod } from '../fixtures/raid/projet';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM (comme `raid-droits`). */
const RUNTIME = { client: '../../src/renderer/api/client', data: '../../src/renderer/features/reminders/data' };
type Load = { today: string; reminders: Reminders; skipped: { projects: number; failed: number; phases: number } };
let loadReminders: () => Promise<Load>;
let resetExpectedAccount: () => void;

let current: BackendApp | null = null;
const sent: string[] = [];
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = {
  projectOs: {
    platform: process.platform,
    invoke: async (method: string, params: unknown, options?: InvokeOptions) => {
      sent.push(method);
      return current!.invoke(method, params, options);
    },
    on: () => () => undefined,
  } as unknown as ProjectOsBridge,
};

const WS = { kind: 'workspace' } as const;
const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue' };
const withoutRisks = (key: string): AccessPermission[] => findPreset(key)!.permissions.filter((p) => !(p.grant.kind === 'group' && p.grant.group === 'risks'));

describe('centre « Rappels » : revues de risques selon le droit de lire le registre', () => {
  let env: TestEnv;
  let app: BackendApp;
  let ownerId: string;
  let projectId: string;
  let riskId: string;
  const accounts: Record<string, string> = {};
  const denials = () => app.requireSession().db.all<{ seq: number }>(`SELECT seq FROM events WHERE action = 'access.denied'`).length;
  const modules = (l: Load) => l.reminders.groups.find((g) => g.key === 'modules')!.lines;

  beforeAll(async () => {
    ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void });
    ({ loadReminders } = (await import(RUNTIME.data)) as unknown as { loadReminders: typeof loadReminders });
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.raid', name: 'RAID' });
    const def = { ...raidMethod({ riskReviews: [REVIEW] }), key: draft.key, version: draft.version, name: 'RAID' } as MethodDefinition;
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    projectId = (await app.call('projects.create', { name: 'Projet fictif', methodKey: draft.key })).id;
    // Revue passée depuis longtemps : « en retard » quelle que soit la date du poste (le chargeur lit la date du jour).
    riskId = (await app.call('items.create', { projectId, typeKey: 'risque', title: 'Retard', fields: { probabilite: 'probable', impact: 'fort', prochaine_revue: '2020-01-06' } })).id;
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

  it.each(['Observateur sans risques', 'Contributeur sans risques'])('%s : aucune revue dans les rappels, aucun nombre, aucun refus au Journal', async (name) => {
    await app.call('access.selectAccount', { accountId: accounts[name]! });
    const before = denials();
    const load = await loadReminders();
    // Le projet est bien lu par ce compte (ni sauté, ni en échec) : l'absence de revue vient du droit, pas d'une lecture manquée.
    expect(load.skipped).toMatchObject({ projects: 0, failed: 0 });
    expect(sent).toContain('items.list');
    expect(modules(load)).toEqual([]);
    expect(load.reminders.counts.modules).toBe(0);
    expect(load.reminders.total).toBe(0);
    expect(JSON.stringify(load.reminders)).not.toContain('Revue du risque');
    expect(sent).not.toContain('risks.register');
    expect(denials()).toBe(before);
    // L'élément lui-même reste lisible par ce compte (droit distinct) : seule la revue est cachée.
    expect((await app.call('items.list', { projectId })).map((i) => i.id)).toContain(riskId);
  }, 60_000);

  it.each(['Observateur', 'propriétaire'])('%s : la revue en retard est rappelée, sans refus au Journal', async (name) => {
    await app.call('access.selectAccount', { accountId: name === 'propriétaire' ? ownerId : accounts[name]! });
    const before = denials();
    const load = await loadReminders();
    expect(modules(load).map((l) => [l.itemId, l.title, l.date])).toEqual([[riskId, 'Revue du risque : Retard', '2020-01-06']]);
    expect(load.reminders.counts.modules).toBe(1);
    expect(load.reminders.total).toBe(1);
    expect(denials()).toBe(before);
  }, 60_000);
});
