/**
 * Chantier M, mission 3, point 7 (D3-3, A3-M-1 ; pré-câblage P3-2) : les propositions créées par l'assistant
 * (`providers.run`) passent par la décision d'accès des écritures de service, au nom du compte qui a lancé l'assistant.
 * Deux séries : décision **simulée** (port `writes` du module `access`) et décision **réelle** du module `access`
 * (point 4 de K, intégré). Un refus touche sa seule proposition (signalé), jamais une annulation surprise de l'ensemble.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext, ServiceWriteInput } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'cle-factice-ACCES-QXZW-0004';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
const contexts = new Map<string, ModuleContext>();

function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());
beforeEach(async () => {
  env = testEnv();
  contexts.clear();
  app = new BackendApp({
    settingsDir: join(env.root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Camille',
    secrets: new MemorySecretStore(),
    modules: withContexts(),
    // Hors objet : la sélection de compte reste libre (le défaut produit est `by-team`, D-50).
    codeRequirement: 'off',
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => {
  app.dispose();
  env.cleanup();
});

describe('propositions de l’assistant sous la décision d’accès (D3-3)', () => {
  it('une proposition refusée est signalée ; les autres sont créées ; compte qui lance transmis', async () => {
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    c = await app.call('providers.get', { id: c.id });
    c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    const seen: ServiceWriteInput[] = [];
    contexts.get('access')!.writes.setAuthorizer((input) => {
      seen.push(input);
      return /budget/i.test(input.target.subject?.title ?? '') ? { allowed: false, message: 'Proposition refusée pour ce compte.' } : { allowed: true };
    });
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Comité : Alice envoie le compte rendu ; Bob prépare le budget révisé.' };
    const preview = await app.call('providers.preview', input);
    const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(r.run.outcome).toBe('proposed');
    expect(r.proposals.map((p) => p.payload.title)).toEqual(['Envoyer le compte rendu aux participants']);
    expect(r.run.warnings.join(' ')).toMatch(/« Préparer le budget révisé » : proposition refusée pour le compte « Camille »/);
    const actor = (await app.call('profile.get')).id;
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((x) => x.operation.kind === 'assistant' && x.operation.accountId === actor && x.operation.operationId === r.run.id)).toBe(true);
    expect((await app.call('proposals.list', { projectId, sourceKind: 'ai' })).map((p) => p.payload.title)).toEqual(['Envoyer le compte rendu aux participants']);
    const events = await app.call('history.list', { projectId, limit: 20 });
    expect(events.find((e) => e.entityKind === 'provider_run')!.data).toMatchObject({ summary: expect.stringMatching(/1 proposition\(s\) à valider, 1 refusée\(s\) pour le compte « Camille »/) });
  });
});

describe('décision réelle du module access (K, point 4) : propositions de l’assistant', () => {
  it('compte sans droit de proposer : propositions refusées et signalées, rien créé ; compte autorisé sur le type : créées', async () => {
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    c = await app.call('providers.get', { id: c.id });
    c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const WS = { kind: 'workspace' } as const;
    const make = async (name: string, permissions: AccessPermission[]) => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc;
    };
    const read: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
    const run: AccessPermission = { grant: { kind: 'capability', method: 'providers.run' }, scope: WS };
    const noe = await make('Noé', [read, run]);
    const pia = await make('Pia', [read, run, { grant: { kind: 'capability', method: 'proposals.create' }, scope: { kind: 'type', typeKey: 'action' } }]);
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Comité : Alice envoie le compte rendu ; Bob prépare le budget révisé.' };

    await app.call('access.selectAccount', { accountId: noe.id });
    const p1 = await app.call('providers.preview', input);
    const r1 = await app.call('providers.run', { ...input, fingerprint: p1.fingerprint });
    expect(r1.proposals).toEqual([]);
    expect(r1.run.warnings.join(' ')).toMatch(/proposition refusée pour le compte « Noé »/);
    expect(await app.call('proposals.list', { projectId, sourceKind: 'ai' })).toEqual([]);

    await app.call('access.selectAccount', { accountId: pia.id });
    const p2 = await app.call('providers.preview', input);
    const r2 = await app.call('providers.run', { ...input, fingerprint: p2.fingerprint });
    expect(r2.proposals.length).toBeGreaterThan(0);
    expect(r2.run.warnings.join(' ')).not.toMatch(/refusée pour le compte/);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('proposals.list', { projectId, sourceKind: 'ai' })).length).toBe(r2.proposals.length);
  });
});
