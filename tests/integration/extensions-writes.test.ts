/**
 * Écritures autres que la création (point 4 de la mission 3 du chantier N, ADR-N9 ; pré-câblage P3-6) : propositions de
 * modification et de changement d'état par le courtier, dans l'opération de service de l'exécution ; application par
 * une politique accordée (`data.apply`, RC-01, RC-04) hors des catégories sensibles de la liste commune. Plan de
 * sécurité §4 : refus hors accord et portée voisine, révision périmée, révocation pendant l'exécution, épuisement,
 * désactivation.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation, aucun code exécuté).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import type { AccessScope } from '../../src/core/contracts/api/access';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;
let p2: string;
let action1: string;
let action2: string;
let decision1: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  p1 = (await app.call('projects.create', { name: 'Projet 1', methodKey: 'builtin.simple' })).id;
  p2 = (await app.call('projects.create', { name: 'Projet 2', methodKey: 'builtin.simple' })).id;
  action1 = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action 1' })).id;
  action2 = (await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'Action 2' })).id;
  decision1 = (await app.call('items.create', { projectId: p1, typeKey: 'decision', title: 'Décision 1' })).id;
  host = new FakeHost();
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

const ID = 'exemple.lecture';
const file = (n: string) => join(env.root, n);
type Reply = { ok: boolean; data?: Record<string, unknown>; error?: { code: string; message: string } };
type Grant = { permission: string; scope: AccessScope };

async function install(grants: Grant[], permissions = ['data.write', 'data.read']) {
  const path = buildCodeExtension(file(`w${Math.random().toString(36).slice(2)}.posext`), 'return 1;', { permissions });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  return app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants });
}
const run = async (program: (ctx: Parameters<FakeHost['program']>[0]) => Promise<Record<string, unknown>>) => {
  host.program = program;
  return (await app.call('extensions.run', { id: ID })).result as Record<string, Reply>;
};
const proj = (projectId: string): AccessScope => ({ kind: 'project', projectId });

describe('propositions de modification et de changement d’état (P3-6)', () => {
  it('révision lue exposée ; proposition créée dans l’opération de l’extension (source lisible), en attente ; rien n’est modifié', async () => {
    await install([{ permission: 'data.write', scope: proj(p1) }, { permission: 'data.read', scope: proj(p1) }]);
    const r = await run(async (ctx) => {
      const item = (await ctx.call('items.get', { id: action1 })) as Reply;
      const rev = (item.data as { rev: number }).rev;
      return {
        item,
        update: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: rev, title: 'Action 1 (reformulée)', excerpt: 'ligne 4' }),
        transition: await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: rev, to: 'en_cours' }),
      };
    });
    expect(r.item!.data).toMatchObject({ rev: 1 });
    expect(r.update).toMatchObject({ ok: true, data: { kind: 'update', status: 'pending' } });
    expect(r.transition).toMatchObject({ ok: true, data: { kind: 'transition', status: 'pending' } });
    const list = await app.call('proposals.list', { projectId: p1 });
    expect(list.map((p) => [p.kind, p.sourceKind, p.sourceLabel, p.sourceId])).toEqual([
      ['update', 'extension', 'Extension « Lecture d’un projet (exemple) » 1.0.0', null],
      ['transition', 'extension', 'Extension « Lecture d’un projet (exemple) » 1.0.0', null],
    ]);
    expect(list[0]!.sourceExcerpt).toMatch(/: ligne 4$/);
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
    // Validation par une personne : la modification s'applique.
    await app.call('proposals.accept', { id: list[0]!.id });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1 (reformulée)');
  });

  it('hors accord et portée voisine : réponse unique, aucun appel au noyau ; objet d’un autre type ; accord « objet » : cet objet seulement', async () => {
    await install([{ permission: 'data.write', scope: { kind: 'type', typeKey: 'action', projectId: p1 } }]);
    const r = await run(async (ctx) => ({
      otherProject: await ctx.call('proposals.create', { kind: 'update', itemId: action2, baseRev: 1, title: 'x' }),
      otherType: await ctx.call('proposals.create', { kind: 'transition', itemId: decision1, baseRev: 1, to: 'prise' }),
      absent: await ctx.call('proposals.create', { kind: 'update', itemId: 'absent', baseRev: 1, title: 'x' }),
      forged: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'x', expected: { title: 'y' } }),
      remove: await ctx.call('items.delete', { id: action1, rev: 1 }),
      accept: await ctx.call('proposals.accept', { id: 'x' }),
    }));
    expect(r.otherProject).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(r.otherType).toEqual(r.otherProject);
    expect(r.absent).toEqual(r.otherProject);
    expect(r.forged).toMatchObject({ ok: false, error: { code: 'malformed' } });
    for (const k of ['remove', 'accept']) expect(r[k], k).toMatchObject({ ok: false, error: { code: 'write_refused' } });
    expect(await app.call('proposals.list', { projectId: p2 })).toEqual([]);
    expect(await app.call('proposals.list', { projectId: p1 })).toEqual([]);
  });

  it('révision périmée : refus (CONFLICT du noyau) ; transition inexistante, rien de changé : refus', async () => {
    await install([{ permission: 'data.write', scope: proj(p1) }]);
    await app.call('items.update', { id: action1, rev: 1, title: 'Changée par une personne' });
    const r = await run(async (ctx) => ({
      stale: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'x' }),
      noTransition: await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: 2, to: 'inexistant' }),
      same: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 2, title: 'Changée par une personne' }),
    }));
    for (const k of ['stale', 'noTransition', 'same']) expect(r[k], k).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    const act = await app.call('extensions.activity', { id: ID });
    expect(act.calls.map((c) => c.message).join(' ')).toMatch(/CONFLICT/);
    expect(await app.call('proposals.list', { projectId: p1 })).toEqual([]);
  });
});

describe('application par politique (data.apply, RC-01, RC-04)', () => {
  it('appliquée dans la portée de la politique, tracée « policy » ; hors de sa portée : en attente ; sans data.apply : en attente', async () => {
    await install(
      [
        { permission: 'data.write', scope: { kind: 'workspace' } },
        { permission: 'data.apply', scope: proj(p1) },
      ],
      ['data.write', 'data.apply'],
    );
    const r = await run(async (ctx) => ({
      inP1: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'Appliquée' }),
      inP2: await ctx.call('proposals.create', { kind: 'update', itemId: action2, baseRev: 1, title: 'En attente' }),
      create: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'Créée par politique' }),
    }));
    expect(r.inP1).toMatchObject({ ok: true, data: { status: 'accepted', itemId: action1 } });
    expect(r.inP2).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect(r.create).toMatchObject({ ok: true, data: { status: 'accepted', itemId: expect.any(String) } });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Appliquée');
    expect((await app.call('items.get', { id: action2 })).title).toBe('Action 2');
    const applied = (await app.call('proposals.list', { projectId: p1 })).find((p) => p.targetItemId === action1)!;
    expect(applied).toMatchObject({ decisionMode: 'policy', decisionRef: expect.stringMatching(/^extension:exemple\.lecture:accord:/) });
  });

  it('transition vers un état terminé ou qui exige un commentaire : jamais appliquée, reste en attente pour une personne', async () => {
    await install(
      [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.apply', scope: proj(p1) },
      ],
      ['data.write', 'data.apply'],
    );
    // Décision prise par une personne, puis « Rouvrir » (commentaire exigé) proposé par l'extension.
    const d = await app.call('items.update', { id: decision1, rev: 1, fields: { decideur: 'Testeur', date_decision: '2026-09-29' } });
    await app.call('items.transition', { id: decision1, rev: d.rev, to: 'prise' });
    const r = await run(async (ctx) => ({
      terminal: await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: 1, to: 'terminee' }),
      comment: await ctx.call('proposals.create', { kind: 'transition', itemId: decision1, baseRev: 3, to: 'a_instruire' }),
      active: await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: 1, to: 'en_cours' }),
    }));
    expect(r.terminal).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: expect.stringContaining('état terminé') } });
    expect(r.comment).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: expect.stringContaining('commentaire') } });
    expect(r.active).toMatchObject({ ok: true, data: { status: 'accepted' } });
    expect((await app.call('items.get', { id: action1 })).state).toBe('en_cours');
  });

  it('data.apply sans data.write ne crée rien ; data.apply retiré avant l’appel : en attente ; version sans data.apply : en attente', async () => {
    const r0 = await install(
      [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.apply', scope: proj(p1) },
      ],
      ['data.write', 'data.apply'],
    );
    await app.call('extensions.revoke', { id: ID, grantId: r0.extension.grants.find((g) => g.permission === 'data.apply')!.id });
    const r = await run(async (ctx) => ({ p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'x' }) }));
    expect(r.p).toMatchObject({ ok: true, data: { status: 'pending' } });
    await app.call('extensions.grant', { id: ID, grant: { permission: 'data.apply', scope: proj(p1) } });
    await app.call('extensions.revoke', { id: ID, grantId: r0.extension.grants.find((g) => g.permission === 'data.write')!.id });
    const r2 = await run(async (ctx) => ({ p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'y' }) }));
    expect(r2.p).toMatchObject({ ok: false, error: { code: 'permission' } });
  });
});

describe('plan de sécurité §4 : révocation pendant l’exécution, épuisement, désactivation', () => {
  it('data.write retiré pendant l’exécution : arrêtée, appels suivants refusés ; désactivation : aucune exécution', async () => {
    const r0 = await install([{ permission: 'data.write', scope: proj(p1) }]);
    let release: () => void = () => undefined;
    const out: Reply[] = [];
    host.program = async (ctx) => {
      out.push((await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'avant' })) as Reply);
      await new Promise((res) => (release = () => res(null)));
      out.push((await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'après' })) as Reply);
      return null;
    };
    const running = app.call('extensions.run', { id: ID });
    while (out.length === 0) await new Promise((res) => setImmediate(res));
    await app.call('extensions.revoke', { id: ID, grantId: r0.extension.grants[0]!.id });
    const done = await running;
    release();
    await host.programDone;
    expect(done.run.outcome).toBe('stopped');
    expect(out[0]).toMatchObject({ ok: true });
    expect(out[1]).toMatchObject({ ok: false });
    expect((await app.call('proposals.list', { projectId: p1 })).map((p) => p.payload.title)).toEqual(['avant']);
    await app.call('extensions.disable', { id: ID, reason: 'essai' });
    await expect(app.call('extensions.run', { id: ID })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('épuisement : limite d’appels atteinte, exécution arrêtée, propositions bornées', async () => {
    await install([{ permission: 'data.write', scope: proj(p1) }]);
    host.program = async (ctx) => {
      for (let n = 0; n < 600; n++) await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: `v${n}` });
      return null;
    };
    const r = await app.call('extensions.run', { id: ID });
    expect(r.run.outcome).toBe('stopped');
    expect((await app.call('proposals.list', { projectId: p1 })).length).toBeLessThanOrEqual(500);
  });
});

describe('correspondance avec la liste commune des opérations sensibles (D3-4)', () => {
  it('catégories de N ⊆ liste commune ; minimum de RC-04 toujours confirmé ; suppression et état terminé jamais appliqués', async () => {
    const common = await import('../../src/core/contracts/sensitive-operations');
    const n = await import('../../src/core/extensions/sensitive');
    for (const c of n.EXTENSION_CONFIRMED_CATEGORIES) expect(common.SENSITIVE_OPERATION_CATEGORY_IDS).toContain(c);
    for (const c of common.MINIMUM_SENSITIVE_OPERATION_CATEGORIES) expect(n.EXTENSION_CONFIRMED_CATEGORIES).toContain(c);
    for (const kind of ['create', 'update', 'transition', 'delete'] as const) {
      for (const terminal of [false, true]) for (const c of n.extensionWriteCategories(kind, { terminal })) expect(n.isCommonCategory(c)).toBe(true);
    }
    expect(n.extensionWriteAppliable(n.extensionWriteCategories('delete'))).toBe(false);
    expect(n.extensionWriteAppliable(n.extensionWriteCategories('transition', { terminal: true }))).toBe(false);
    expect(n.extensionWriteAppliable(n.extensionWriteCategories('update'))).toBe(true);
  });
});
