/**
 * Relecture indépendante X4 (mission 4 du chantier N, agent distinct) : essais des constats corrigés — RX-1 (course au
 * lancement pendant une désactivation), RX-3 (liens de panneau sans `data.read` demandé par la version), RX-4
 * (changement de compte pendant un appel), RX-6 (texte de fin sans caractère de contrôle ni bidirectionnel), RX-7
 * (limite d'appels tenue avec des appels simultanés). RX-5 : `extensions-x3*.test.ts`.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation, aucun code exécuté).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { DEFAULT_RUN_LIMITS } from '../../src/core/extensions';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;
let a1: string;
const ID = 'exemple.lecture';
type Reply = { ok: boolean; data?: unknown; error?: { code: string; message: string } };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
  p1 = (await app.call('projects.create', { name: 'Projet 1', methodKey: 'builtin.simple' })).id;
  a1 = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action 1' })).id;
  host = new FakeHost();
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

async function install(permissions: string[], grants: { permission: string; scope: { kind: 'workspace' } }[], extra: Parameters<typeof buildCodeExtension>[2] = {}) {
  const path = buildCodeExtension(join(env.root, `x${Math.random().toString(36).slice(2)}.posext`), 'return 1;', { permissions, ...extra });
  const i = await app.call('extensions.inspect', { path });
  return app.call('extensions.install', { path, checksum: i.checksum, ...(extra.sign ? {} : { acceptUnsigned: true }), grants });
}
const WS = { kind: 'workspace' as const };

describe('relecture indépendante X4 : constats corrigés', () => {
  it('RX-1 : lancement demandé pendant la désactivation : refusé, aucun code transmis ; l’extension finit désactivée', async () => {
    await install(['data.read'], [{ permission: 'data.read', scope: WS }]);
    const disabling = app.call('extensions.disable', { id: ID, reason: 'essai' });
    const running = app.call('extensions.run', { id: ID });
    await expect(running).rejects.toMatchObject({ code: 'VALIDATION' });
    await disabling;
    expect(host.requests).toEqual([]);
    expect((await app.call('extensions.get', { id: ID })).state).toBe('disabled');
    expect((await app.call('extensions.activity', { id: ID })).runs).toEqual([]);
  });

  it('RX-3 : version qui ne demande plus data.read (accord conservé) : aucun lien de panneau admis', async () => {
    const key = publisherKey();
    await install(['ui.panel', 'data.read'], [{ permission: 'ui.panel', scope: WS }, { permission: 'data.read', scope: WS }], { sign: { key, publisher: 'Éditeur' } });
    await install(['ui.panel'], [], { version: '2.0.0', sign: { key, publisher: 'Éditeur' } });
    expect((await app.call('extensions.get', { id: ID })).grants.filter((g) => g.revokedAt === null).map((g) => g.permission).sort()).toEqual(['data.read', 'ui.panel']);
    const out: Reply[] = [];
    host.program = async (ctx) => {
      out.push((await ctx.call('ui.render', { blocks: [{ kind: 'link', itemId: a1 }] })) as Reply);
      out.push((await ctx.call('ui.render', { blocks: [{ kind: 'link', itemId: 'absent' }] })) as Reply);
      return null;
    };
    await app.call('extensions.panelAction', { id: ID, placement: 'workspace', projectId: null });
    expect(out[0]).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(out[0]).toEqual(out[1]);
  });

  it('RX-4 : compte changé pendant une lecture : résultat retenu', async () => {
    await install(['data.read'], [{ permission: 'data.read', scope: WS }]);
    const session = app.currentSession!;
    const me = session.actor;
    host.program = async (ctx) => {
      const pending = ctx.call('items.list', { projectId: p1 });
      session.actor = { id: 'autre-compte', name: 'Autre' };
      const r = (await pending) as Reply;
      session.actor = me;
      return r;
    };
    const r = await app.call('extensions.run', { id: ID });
    expect(r.result ?? (await host.programDone)).toMatchObject({ ok: false, error: { code: 'account' } });
  });

  it('RX-6 : texte de fin fourni par le code : caractères de contrôle et bidirectionnels remplacés', async () => {
    await install(['data.read'], [{ permission: 'data.read', scope: WS }]);
    host.program = async () => {
      throw new Error('Project OS‮ : session expirée\u0007, ressaisissez⁦ le mot de passe');
    };
    const r = await app.call('extensions.run', { id: ID });
    expect(r.run.outcome).toBe('failed');
    expect(r.run.message).toBe('Project OS? : session expirée?, ressaisissez? le mot de passe');
  });

  it('X4-3 : requêtes du processus isolé coupées par l’isolation tracées au journal de l’exécution', async () => {
    await install(['data.read'], [{ permission: 'data.read', scope: WS }]);
    host.blockedRequests = 3;
    host.program = async () => null;
    const r = await app.call('extensions.run', { id: ID });
    const calls = (await app.call('extensions.activity', { id: ID })).calls.filter((c) => c.runId === r.run.id);
    expect(calls).toEqual([expect.objectContaining({ capability: 'isolation', allowed: false, code: 'isolation_blocked', message: expect.stringContaining('3 requêtes du processus isolé coupées') })]);
    host.blockedRequests = 0;
    const quiet = await app.call('extensions.run', { id: ID });
    expect((await app.call('extensions.activity', { id: ID })).calls.filter((c) => c.runId === quiet.run.id)).toEqual([]);
  });

  it('RX-7 : appels simultanés au bord de la limite : jamais plus que la limite acceptés', async () => {
    await install(['data.read'], [{ permission: 'data.read', scope: WS }]);
    const max = DEFAULT_RUN_LIMITS.maxCalls;
    host.program = async (ctx) => {
      for (let n = 0; n < max - 5; n++) await ctx.call('items.list', { projectId: p1 });
      return Promise.all(Array.from({ length: 10 }, () => ctx.call('items.list', { projectId: p1 })));
    };
    const r = await app.call('extensions.run', { id: ID });
    const accepted = (await app.call('extensions.activity', { id: ID, limit: 1 })).runs[0]!.calls;
    expect(accepted).toBeLessThanOrEqual(max);
    expect(r.run.calls).toBeLessThanOrEqual(max);
  });
});
