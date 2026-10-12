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
import { runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import type { AccessScope } from '../../src/core/contracts/api/access';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

// RW-N-1 (recette Windows du 2026-10-04) : essai de charge (500 appels, chacun tracé dans SQLite en `synchronous FULL`).
// Mesuré sous Linux, suite complète en concurrence par défaut : ~2 à 3 s ; sous Windows (NTFS, 4 processus d'essai), plus
// de 20 s. Délai propre à cet essai, plus long sous `win32` ; ailleurs, délai global de `vitest.config.mts` (MC56-N-3).
// La charge et la propriété vérifiée restent les mêmes. La durée est écrite sur la sortie, sans assertion (MC56-N-1).
const LOAD_TEST_TIMEOUT_MS = process.platform === 'win32' ? 120_000 : undefined;

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;
let p2: string;
let action1: string;
let action2: string;
let decision1: string;
let fixtureTime: number | null;

beforeEach(async () => {
  env = testEnv();
  fixtureTime = null;
  app = env.makeApp({ clock: () => new Date(fixtureTime ?? Date.now()) });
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

/**
 * SEC-G-1 (CH-86) : accord « network.hosts » posé en base, hôtes non vides (copie de l'accord data.write en vigueur,
 * `granted_at` réel au moment de l'insertion — comme tout accord de l'API, pour que le compte rendu `appliedWrites`
 * ne le lise pas rétroactivement dans des exécutions antérieures). Un manifeste déclarant les deux permissions est
 * refusé à l'inspection depuis CH-86 : l'accord simule une version installée avant la règle, ou un contournement.
 */
const insertNetworkGrant = (id = 'net-force') => {
  const db = app.currentSession!.db;
  const w = db.get<{ id: string }>("SELECT id FROM extension_grants WHERE extension_id = ? AND permission = 'data.write' AND revoked_at IS NULL", ID)!.id;
  db.run(
    "INSERT INTO extension_grants (id, extension_id, permission, scope, version, granted_at, granted_by, hosts) SELECT ?, extension_id, 'network.hosts', scope, version, ?, granted_by, ? FROM extension_grants WHERE id = ?",
    id,
    app.requireSession().now(),
    JSON.stringify([{ origin: 'https://api.exemple.org', local: false }]),
    w,
  );
};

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

  it('révision lue puis changée par une personne : refus (CONFLICT du noyau) ; transition inexistante, rien de changé : refus', async () => {
    await install([{ permission: 'data.write', scope: proj(p1) }, { permission: 'data.read', scope: proj(p1) }]);
    const r = await run(async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      // Une personne change l'objet pendant l'exécution.
      await app.call('items.update', { id: action1, rev: 1, title: 'Changée par une personne' });
      const stale = await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'x' });
      await ctx.call('items.get', { id: action1 });
      return {
        stale,
        noTransition: await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: 2, to: 'inexistant' }),
        same: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 2, title: 'Changée par une personne' }),
      };
    });
    for (const k of ['stale', 'noTransition', 'same']) expect(r[k], k).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    const act = await app.call('extensions.activity', { id: ID });
    expect(act.calls.map((c) => c.message).join(' ')).toMatch(/CONFLICT/);
    expect(await app.call('proposals.list', { projectId: p1 })).toEqual([]);
  });

  it('L3a, L3d (LN3-1) : data.write sans lecture — révision, valeur ou état devinés : même réponse unique, aucun appel au noyau, rien de créé', async () => {
    await install([{ permission: 'data.write', scope: proj(p1) }]);
    // Objet réel : révision 3, priorité « haute », état « a_faire ».
    const u = await app.call('items.update', { id: action1, rev: 1, fields: { priorite: 'haute' } });
    await app.call('items.update', { id: action1, rev: u.rev, title: 'Action 1 bis' });
    const r = await run(async (ctx) => {
      const out: Record<string, unknown> = { read: await ctx.call('items.get', { id: action1 }) };
      for (const rev of [1, 2, 3, 4, 5]) out[`rev${rev}`] = await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: rev, title: 'x' });
      for (const v of ['basse', 'normale', 'haute']) out[v] = await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 3, fields: { priorite: v } });
      for (const to of ['a_faire', 'en_cours']) out[to] = await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: 3, to });
      out.absent = await ctx.call('proposals.create', { kind: 'update', itemId: 'absent', baseRev: 1, title: 'x' });
      return out;
    });
    expect(r.read).toMatchObject({ ok: false, error: { code: 'permission' } });
    for (const k of ['rev1', 'rev2', 'rev3', 'rev4', 'rev5', 'basse', 'normale', 'haute', 'a_faire', 'en_cours']) expect(r[k], k).toEqual(r.absent);
    expect(r.absent).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(await app.call('proposals.list', { projectId: p1 })).toEqual([]);
    const messages = (await app.call('extensions.activity', { id: ID })).calls.filter((c) => c.capability === 'proposals.create').map((c) => c.message);
    expect(messages.filter((m) => /non remise à l’extension/.test(m))).toHaveLength(10);
    expect(messages.join(' ')).not.toMatch(/CONFLICT|VALIDATION|ne change rien|Aucune transition/);
  });

  it('L3b, L3e (LN3-1) : révision lue dans une exécution précédente, révision d’un autre objet, objet retenu par la portée de lecture : non servies', async () => {
    await install([
      { permission: 'data.write', scope: proj(p1) },
      { permission: 'data.read', scope: { kind: 'type', typeKey: 'decision', projectId: p1 } },
      { permission: 'data.read', scope: { kind: 'object', objectId: action1 } },
    ]);
    const other = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Autre action' })).id;
    await run(async (ctx) => ({ read: await ctx.call('items.get', { id: action1 }) }));
    const r = await run(async (ctx) => {
      const previous = await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'x' });
      const list = (await ctx.call('items.list', { projectId: p1 })) as Reply;
      return {
        previous,
        listed: list.data,
        // Révision 1 servie pour « decision1 » et « action1 », jamais pour « other » (retenue par la portée de lecture).
        otherObject: await ctx.call('proposals.create', { kind: 'update', itemId: other, baseRev: 1, title: 'x' }),
        decision: await ctx.call('proposals.create', { kind: 'update', itemId: decision1, baseRev: 1, title: 'Décision reformulée' }),
      };
    });
    expect(r.previous).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect((r.listed as unknown as { id: string }[]).map((i) => i.id).sort()).toEqual([action1, decision1].sort());
    expect(r.otherObject).toEqual(r.previous);
    expect(r.decision).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect((await app.call('proposals.list', { projectId: p1 })).map((p) => p.targetItemId)).toEqual([decision1]);
  });
});

describe('application par politique (data.apply, RC-01, RC-04)', () => {
  it('appliquée dans la portée de la politique, tracée « policy » ; hors de sa portée : en attente ; sans data.apply : en attente', async () => {
    await install(
      [
        { permission: 'data.write', scope: { kind: 'workspace' } },
        { permission: 'data.apply', scope: proj(p1) },
        { permission: 'data.read', scope: { kind: 'workspace' } },
      ],
      ['data.write', 'data.apply', 'data.read'],
    );
    const r = await run(async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      await ctx.call('items.list', { projectId: p2 });
      return {
        inP1: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'Appliquée' }),
        inP2: await ctx.call('proposals.create', { kind: 'update', itemId: action2, baseRev: 1, title: 'En attente' }),
        create: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'Créée par politique' }),
      };
    });
    expect(r.inP1).toMatchObject({ ok: true, data: { status: 'accepted', itemId: action1 } });
    expect(r.inP2).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect(r.inP2!.data).not.toHaveProperty('pendingReason');
    expect(r.create).toMatchObject({ ok: true, data: { status: 'accepted', itemId: expect.any(String) } });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Appliquée');
    expect((await app.call('items.get', { id: action2 })).title).toBe('Action 2');
    const applied = (await app.call('proposals.list', { projectId: p1 })).find((p) => p.targetItemId === action1)!;
    expect(applied).toMatchObject({ decisionMode: 'policy', decisionRef: expect.stringMatching(/^extension:exemple\.lecture:accord:/) });
  });

  it('transition vers un état terminé ou qui exige un commentaire : jamais appliquée, reste en attente ; motif fermé au code, texte au journal (M3-N-1)', async () => {
    await install(
      [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.apply', scope: proj(p1) },
        { permission: 'data.read', scope: proj(p1) },
      ],
      ['data.write', 'data.apply', 'data.read'],
    );
    // Décision prise par une personne, puis « Rouvrir » (commentaire exigé) proposé par l'extension.
    const d = await app.call('items.update', { id: decision1, rev: 1, fields: { decideur: 'Testeur', date_decision: '2026-09-29' } });
    await app.call('items.transition', { id: decision1, rev: d.rev, to: 'prise' });
    const r = await run(async (ctx) => {
      await ctx.call('items.list', { projectId: p1 });
      return {
        terminal: await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: 1, to: 'terminee' }),
        comment: await ctx.call('proposals.create', { kind: 'transition', itemId: decision1, baseRev: 3, to: 'a_instruire' }),
        active: await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: 1, to: 'en_cours' }),
      };
    });
    expect(r.terminal).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: 'refused' } });
    expect(r.comment).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: 'refused' } });
    expect(r.active).toMatchObject({ ok: true, data: { status: 'accepted' } });
    expect((await app.call('items.get', { id: action1 })).state).toBe('en_cours');
    const journal = (await app.call('extensions.activity', { id: ID })).calls.map((c) => c.message);
    expect(journal).toContainEqual(expect.stringMatching(/^Accepté, application refusée : .*état terminé/));
    expect(journal).toContainEqual(expect.stringMatching(/^Accepté, application refusée : .*commentaire/));
    expect(journal).toContainEqual('Accepté, appliqué par politique.');
  });

  it('règle bloquante (échéance avant le début, TRANSITION_BLOCKED) : proposition laissée en attente, motif fermé, appel tracé « application refusée » (M3-N-2)', async () => {
    await install(
      [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.apply', scope: proj(p1) },
        { permission: 'data.read', scope: proj(p1) },
      ],
      ['data.write', 'data.apply', 'data.read'],
    );
    // L'API refuse d'enregistrer une échéance avant le début : donnée posée en base, comme une donnée antérieure à la
    // règle (import, méthode mise à jour). La transition proposée est alors bloquée par la règle.
    const a = await app.call('items.update', { id: action1, rev: 1, fields: { debut: '2026-10-10' } });
    const row = app.currentSession!.db.get<{ fields: string }>('SELECT fields FROM items WHERE id = ?', action1)!;
    app.currentSession!.db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(row.fields), echeance: '2026-10-01' }), action1);
    const r = await run(async (ctx) => {
      const item = (await ctx.call('items.get', { id: action1 })) as Reply;
      return { t: await ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: (item.data as { rev: number }).rev, to: 'en_cours' }) };
    });
    expect(r.t).toEqual({ ok: true, data: { id: expect.any(String), kind: 'transition', status: 'pending', pendingReason: 'refused' } });
    expect((await app.call('items.get', { id: action1 })).rev).toBe(a.rev);
    expect((await app.call('proposals.list', { projectId: p1 })).map((p) => p.status)).toEqual(['pending']);
    const calls = (await app.call('extensions.activity', { id: ID })).calls;
    expect(calls.find((c) => c.capability === 'proposals.create')).toMatchObject({ allowed: true, message: expect.stringMatching(/^Accepté, application refusée : TRANSITION_BLOCKED : L’échéance ne peut pas précéder la date de début\./) });
  });

  it('révision de base non remise pendant l’exécution : refusée avant le noyau (LN3-1) ; relue : appliquée ; révision de sa propre application : refusée', async () => {
    await install(
      [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.apply', scope: proj(p1) },
        { permission: 'data.read', scope: proj(p1) },
      ],
      ['data.write', 'data.apply', 'data.read'],
    );
    // Une personne change l'objet ; l'extension propose sur la révision courante sans l'avoir lue : rien d'écrasé.
    await app.call('items.update', { id: action1, rev: 1, title: 'Changée par une personne' });
    const r = await run(async (ctx) => {
      const blind = await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 2, title: 'Écrasée ?' });
      const item = (await ctx.call('items.get', { id: action1 })) as Reply;
      const read = await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: (item.data as { rev: number }).rev, title: 'Relue puis écrite' });
      // Révision produite par sa propre application : jamais remise, donc en attente.
      const next = await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 3, title: 'Suite' });
      return { blind, read, next };
    });
    expect(r.blind).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(r.read).toMatchObject({ ok: true, data: { status: 'accepted' } });
    expect(r.next).toEqual(r.blind);
    expect((await app.call('items.get', { id: action1 })).title).toBe('Relue puis écrite');
    expect((await app.call('proposals.list', { projectId: p1 })).map((p) => p.payload.title)).toEqual(['Relue puis écrite']);
  });

  it('data.apply retiré avant l’appel : en attente ; data.apply sans data.write : refusé, rien de créé', async () => {
    const r0 = await install(
      [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.apply', scope: proj(p1) },
        { permission: 'data.read', scope: proj(p1) },
      ],
      ['data.write', 'data.apply', 'data.read'],
    );
    await app.call('extensions.revoke', { id: ID, grantId: r0.extension.grants.find((g) => g.permission === 'data.apply')!.id });
    const readThen = (title: string) => async (ctx: Parameters<FakeHost['program']>[0]) => {
      await ctx.call('items.get', { id: action1 });
      return { p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title }) };
    };
    const r = await run(readThen('x'));
    expect(r.p).toMatchObject({ ok: true, data: { status: 'pending' } });
    await app.call('extensions.grant', { id: ID, grant: { permission: 'data.apply', scope: proj(p1) } });
    await app.call('extensions.revoke', { id: ID, grantId: r0.extension.grants.find((g) => g.permission === 'data.write')!.id });
    const r2 = await run(readThen('y'));
    expect(r2.p).toMatchObject({ ok: false, error: { code: 'permission' } });
  });
});

describe('application refusée par le contrôle d’accès du compte (mode équipe, module access réel ; M3-N-1)', () => {
  it('refus de K : proposition en attente, code fermé « refused » au code, texte exact au seul journal', async () => {
    await install(
      [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.apply', scope: proj(p1) },
        { permission: 'data.read', scope: proj(p1) },
      ],
      ['data.write', 'data.apply', 'data.read'],
    );
    const WS = { kind: 'workspace' } as const;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    // Bob lance l'extension, lit et propose, mais ne modifie pas les objets : l'application par politique lui est refusée.
    const role = await app.call('access.createRole', {
      name: 'Proposer seulement',
      permissions: [
        { grant: { kind: 'capability', method: 'extensions.run' }, scope: WS },
        { grant: { kind: 'capability', method: 'items.get' }, scope: WS },
        { grant: { kind: 'capability', method: 'items.list' }, scope: WS },
        { grant: { kind: 'capability', method: 'proposals.create' }, scope: WS },
      ],
    });
    await app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bob.id });
    const r = await run(async (ctx) => {
      const item = (await ctx.call('items.get', { id: action1 })) as Reply;
      return { item, p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: (item.data as { rev: number }).rev, title: 'Par Bob' }) };
    });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(r.item).toMatchObject({ ok: true });
    expect(r.p).toEqual({ ok: true, data: { id: expect.any(String), kind: 'update', status: 'pending', pendingReason: 'refused' } });
    const call = (await app.call('extensions.activity', { id: ID })).calls.find((c) => c.capability === 'proposals.create')!;
    expect(call.message).toMatch(/^Accepté, application refusée : FORBIDDEN : ./);
    const kText = call.message.replace(/^Accepté, application refusée : FORBIDDEN : /, '');
    // Aucun texte du contrôle d'accès remis au code.
    expect(JSON.stringify(r.p)).not.toContain(kText.slice(0, 30));
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
    expect((await app.call('proposals.list', { projectId: p1 })).map((p) => [p.status, p.sourceLabel])).toEqual([['pending', 'Extension « Lecture d’un projet (exemple) » 1.0.0']]);
  });
});

describe('version et plafond sans data.apply (essais E11, E7 ; M3-N-4)', () => {
  it('E11 : mise à jour de même clé vers une version sans data.apply → en attente', async () => {
    const key = publisherKey();
    const all = ['data.write', 'data.apply', 'data.read'];
    const v1 = buildCodeExtension(file('v1.posext'), 'return 1;', { permissions: all, sign: { key, publisher: 'Éditeur' } });
    const i1 = await app.call('extensions.inspect', { path: v1 });
    await app.call('extensions.install', {
      path: v1,
      checksum: i1.checksum,
      grants: all.map((permission) => ({ permission, scope: proj(p1) })),
    });
    const program = async (ctx: Parameters<FakeHost['program']>[0]) => {
      const item = (await ctx.call('items.get', { id: action1 })) as Reply;
      return { p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: (item.data as { rev: number }).rev, title: `v${Math.random()}` }) };
    };
    const v2 = buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0', permissions: ['data.write', 'data.read'], sign: { key, publisher: 'Éditeur' } });
    const i2 = await app.call('extensions.inspect', { path: v2 });
    expect(i2.grantsNeedReconfirmation).toBe(false);
    const up = await app.call('extensions.install', { path: v2, checksum: i2.checksum });
    expect(up.extension.version).toBe('1.1.0');
    const r = await run(program);
    expect(r.p).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect(r.p!.data).not.toHaveProperty('pendingReason');
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
  });

  it('E7 : plafond de l’espace sans data.apply → en attente (l’accord hors plafond n’applique rien)', async () => {
    await install(
      [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.apply', scope: proj(p1) },
        { permission: 'data.read', scope: proj(p1) },
      ],
      ['data.write', 'data.apply', 'data.read'],
    );
    await app.call('extensions.setPolicy', {
      requireSignature: false,
      approvedPublishers: [],
      ceiling: [
        { permission: 'data.write', scope: proj(p1) },
        { permission: 'data.read', scope: proj(p1) },
      ],
    });
    const r = await run(async (ctx) => {
      const item = (await ctx.call('items.get', { id: action1 })) as Reply;
      return { p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: (item.data as { rev: number }).rev, title: 'Plafond' }) };
    });
    expect(r.p).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect(r.p!.data).not.toHaveProperty('pendingReason');
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
  });
});

describe('sortie d’IA relayée et réseau (EC-53, choix réversible sous D-08 ; M3-N-11)', () => {
  it('extension qui déclare relayer une IA : avertie, data.apply jamais accordé ; data.apply + réseau : refusée (bloquant, CH-86)', async () => {
    const ai = buildCodeExtension(file('ia.posext'), 'return 1;', { permissions: ['data.write', 'data.apply'], mutate: (m) => (m.relaysAiOutput = true) });
    const i = await app.call('extensions.inspect', { path: ai });
    expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
    expect(i.findings.map((f) => f.code)).toContain('ai_output_apply');
    expect(i.manifest?.relaysAiOutput).toBe(true);
    await expect(
      app.call('extensions.install', { path: ai, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'data.apply', scope: proj(p1) }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('relayer la sortie d’un assistant') });
    await app.call('extensions.install', { path: ai, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'data.write', scope: proj(p1) }] });
    await expect(app.call('extensions.grant', { id: ID, grant: { permission: 'data.apply', scope: proj(p1) } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const bad = buildCodeExtension(file('ia2.posext'), 'return 1;', { mutate: (m) => (m.relaysAiOutput = 'oui') });
    await expect(app.call('extensions.inspect', { path: bad })).rejects.toThrow(/mal formé/);
    const net = buildCodeExtension(file('net.posext'), 'return 1;', {
      id: 'exemple.reseau',
      permissions: ['data.write', 'data.apply', 'network.hosts'],
      network: { hosts: [{ url: 'https://api.example.org' }] },
    });
    const n = await app.call('extensions.inspect', { path: net });
    // SEC-G-1 (CH-86) : le constat est devenu bloquant — la combinaison est refusée, jamais accordée.
    expect(n.findings.find((f) => f.code === 'apply_network')).toMatchObject({ severity: 'blocking', message: expect.stringContaining('y compris la réponse d’un assistant (IA)') });
    expect(n.installable).toBe(false);
  });
});

describe('EC-53 à la mise à jour (LN3-2, essai L6a)', () => {
  it('mise à jour de même clé vers une version qui déclare relayer une IA : accord data.apply retiré, motif tracé ; rien appliqué', async () => {
    const key = publisherKey();
    const all = ['data.write', 'data.apply', 'data.read'];
    const v1 = buildCodeExtension(file('v1.posext'), 'return 1;', { permissions: all, sign: { key, publisher: 'Éditeur' } });
    const i1 = await app.call('extensions.inspect', { path: v1 });
    await app.call('extensions.install', { path: v1, checksum: i1.checksum, grants: all.map((permission) => ({ permission, scope: proj(p1) })) });
    const v2 = buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0', permissions: all, sign: { key, publisher: 'Éditeur' }, mutate: (m) => (m.relaysAiOutput = true) });
    const i2 = await app.call('extensions.inspect', { path: v2 });
    expect(i2.findings.find((f) => f.code === 'ai_output_apply_revoked')).toMatchObject({ severity: 'warning' });
    expect(i2.permissionRequests.find((r) => r.permission === 'data.apply')!.granted).toBe(false);
    const up = await app.call('extensions.install', { path: v2, checksum: i2.checksum });
    expect(up.extension.grants.filter((g) => g.revokedAt === null).map((g) => g.permission).sort()).toEqual(['data.read', 'data.write']);
    expect(up.extension.grants.find((g) => g.permission === 'data.apply')!.revokeReason).toContain('relayer la sortie d’un assistant');
    const r = await run(async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      return { p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'IA' }) };
    });
    expect(r.p).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
    expect(app.currentSession!.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'extensions.permission_revoked' AND data LIKE '%relayer la sortie%'")!.n).toBe(1);
  });

  it('V3a (LN4-1) : mise à jour non signée, tous les accords reconduits explicitement : data.apply retiré quand même, absent de grantsKept', async () => {
    const all = ['data.write', 'data.apply', 'data.read'];
    const r1 = await install(all.map((permission) => ({ permission, scope: proj(p1) })), all);
    const v2 = buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0', permissions: all, mutate: (m) => (m.relaysAiOutput = true) });
    const i2 = await app.call('extensions.inspect', { path: v2 });
    expect(i2.grantsNeedReconfirmation).toBe(true);
    expect(i2.findings.map((f) => f.code)).toContain('ai_output_apply_revoked');
    const up = await app.call('extensions.install', { path: v2, checksum: i2.checksum, acceptUnsigned: true, keepGrants: r1.extension.grants.map((g) => g.id) });
    expect(up.extension.grants.filter((g) => g.revokedAt === null).map((g) => g.permission).sort()).toEqual(['data.read', 'data.write']);
    expect(up.extension.grants.find((g) => g.permission === 'data.apply')!.revokeReason).toContain('relayer la sortie d’un assistant');
    const ev = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.installed' ORDER BY rowid DESC")!;
    expect((JSON.parse(ev.data) as { grantsKept: { permission: string }[] }).grantsKept.map((g) => g.permission).sort()).toEqual(['data.read', 'data.write']);
    const r = await run(async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      return { p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'IA' }) };
    });
    expect(r.p).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
  });

  it('V3c (LN4-1) : exécution de la v1 en cours pendant la mise à jour : arrêtée, appel suivant refusé, rien appliqué', async () => {
    const key = publisherKey();
    const all = ['data.write', 'data.apply', 'data.read'];
    const v1 = buildCodeExtension(file('v1.posext'), 'return 1;', { permissions: all, sign: { key, publisher: 'Éditeur' } });
    const i1 = await app.call('extensions.inspect', { path: v1 });
    await app.call('extensions.install', { path: v1, checksum: i1.checksum, grants: all.map((permission) => ({ permission, scope: proj(p1) })) });
    const gate: { release: (() => void) | null } = { release: null };
    const out: Reply[] = [];
    host.program = async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      await new Promise<void>((res) => (gate.release = res));
      out.push((await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'Après la mise à jour' })) as Reply);
      return null;
    };
    const running = app.call('extensions.run', { id: ID });
    while (!gate.release) await new Promise((res) => setImmediate(res));
    const v2 = buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0', permissions: all, sign: { key, publisher: 'Éditeur' }, mutate: (m) => (m.relaysAiOutput = true) });
    const i2 = await app.call('extensions.inspect', { path: v2 });
    await app.call('extensions.install', { path: v2, checksum: i2.checksum });
    const done = await running;
    gate.release();
    await host.programDone;
    expect(done.run).toMatchObject({ outcome: 'stopped', message: expect.stringContaining('accord « Appliquer sans confirmation » retiré (sortie d’IA relayée)') });
    expect(out).toEqual([expect.objectContaining({ ok: false, error: expect.objectContaining({ code: 'token' }) })]);
    expect(await app.call('proposals.list', { projectId: p1 })).toEqual([]);
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
  });

  it('défense en profondeur : accord data.apply posé en base pour une version qui relaie une IA — le courtier n’applique rien', async () => {
    const all = ['data.write', 'data.apply', 'data.read'];
    const path = buildCodeExtension(file('ia.posext'), 'return 1;', { permissions: all, mutate: (m) => (m.relaysAiOutput = true) });
    const i = await app.call('extensions.inspect', { path });
    const r0 = await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'data.write', scope: proj(p1) }, { permission: 'data.read', scope: proj(p1) }] });
    // Accord inséré directement (contournement simulé du refus d'accord) : copie de l'accord data.write.
    const db = app.currentSession!.db;
    const w = r0.extension.grants.find((g) => g.permission === 'data.write')!.id;
    db.run(
      "INSERT INTO extension_grants (id, extension_id, permission, scope, version, granted_at, granted_by) SELECT 'apply-force', extension_id, 'data.apply', scope, version, granted_at, granted_by FROM extension_grants WHERE id = ?",
      w,
    );
    const r = await run(async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      return { p: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'IA' }) };
    });
    expect(r.p).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: 'confirmation_required' } });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
  });
});

describe('SEC-G-1 (CH-86, décision du propriétaire) : accord réseau en vigueur — jamais d’application sans validation humaine consignée', () => {
  const all = ['data.write', 'data.apply', 'data.read'];
  const applyAll = () => [
    { permission: 'data.write', scope: proj(p1) },
    { permission: 'data.apply', scope: proj(p1) },
    { permission: 'data.read', scope: proj(p1) },
  ];
  const writeRead = async (ctx: Parameters<FakeHost['program']>[0]) => {
    const item = (await ctx.call('items.get', { id: action1 })) as Reply;
    const rev = (item.data as { rev: number }).rev;
    return {
      u: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: rev, title: `Appliquée ${rev}` }),
      c: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'Créée par politique' }),
    };
  };

  it('accord réseau en vigueur : propositions en attente (motif fermé), rien d’écrit, tracé au journal ; retiré : appliqué', async () => {
    await install(applyAll(), all);
    insertNetworkGrant();
    const r = await run(writeRead);
    expect(r.u).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: 'confirmation_required' } });
    expect(r.c).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: 'confirmation_required' } });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action 1');
    expect((await app.call('proposals.list', { projectId: p1 })).map((p) => p.status)).toEqual(['pending', 'pending']);
    expect((await app.call('extensions.activity', { id: ID })).calls.filter((c) => c.capability === 'proposals.create').map((c) => c.message).join(' ')).toMatch(/Réseau : hôtes déclarés.*en vigueur|accord réseau/i);
    // Retiré : l'application par politique reprend aussitôt (l'accord est relu à chaque appel) — rien ne change
    // pour une extension sans réseau ni relais d'IA (cas négatif, absence de régression).
    await app.call('extensions.revoke', { id: ID, grantId: 'net-force' });
    const r2 = await run(writeRead);
    expect(r2.u).toMatchObject({ ok: true, data: { status: 'accepted', itemId: action1 } });
    expect(r2.c).toMatchObject({ ok: true, data: { status: 'accepted', itemId: expect.any(String) } });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Appliquée 1');
  });

  it('réseau déclaré par la version en service mais non accordé : appliqué — seul l’accord en vigueur verrouille', async () => {
    await install(applyAll(), all);
    // Version en service qui déclare le réseau (installée avant la règle, manifeste conservé) : posée en base.
    const db = app.currentSession!.db;
    const row = db.get<{ manifest: string }>('SELECT manifest FROM extension_versions WHERE extension_id = ? AND version = ?', ID, '1.0.0')!;
    const m = JSON.parse(row.manifest) as { permissions: string[]; network?: unknown };
    m.permissions = [...m.permissions, 'network.hosts'];
    m.network = { hosts: [{ origin: 'https://api.exemple.org', local: false }] };
    db.run('UPDATE extension_versions SET manifest = ? WHERE extension_id = ? AND version = ?', JSON.stringify(m), ID, '1.0.0');
    // Déclaré non accordé : rien ne peut venir du réseau, l'application par politique fonctionne.
    const r = await run(writeRead);
    expect(r.u).toMatchObject({ ok: true, data: { status: 'accepted' } });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Appliquée 1');
    // Accordé : tout bascule en attente (défense en profondeur pour une version installée avant la règle).
    insertNetworkGrant();
    const r2 = await run(writeRead);
    expect(r2.u).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: 'confirmation_required' } });
  });

  it('« Appliquer sans confirmation » refusé à l’accord quand la version en service déclare l’accès au réseau', async () => {
    await install([{ permission: 'data.write', scope: proj(p1) }, { permission: 'data.read', scope: proj(p1) }], all);
    const db = app.currentSession!.db;
    const row = db.get<{ manifest: string }>('SELECT manifest FROM extension_versions WHERE extension_id = ? AND version = ?', ID, '1.0.0')!;
    const m = JSON.parse(row.manifest) as { permissions: string[]; network?: unknown };
    m.permissions = [...m.permissions, 'network.hosts'];
    m.network = { hosts: [{ origin: 'https://api.exemple.org', local: false }] };
    db.run('UPDATE extension_versions SET manifest = ? WHERE extension_id = ? AND version = ?', JSON.stringify(m), ID, '1.0.0');
    await expect(app.call('extensions.grant', { id: ID, grant: { permission: 'data.apply', scope: proj(p1) } })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('réseau') });
  });

  it('manifeste déclarant « data.apply » et l’accès au réseau : constat bloquant, installation refusée', async () => {
    const net = buildCodeExtension(file('net-both.posext'), 'return 1;', {
      id: 'exemple.reseau',
      permissions: ['data.write', 'data.apply', 'network.hosts'],
      network: { hosts: [{ url: 'https://api.exemple.org' }] },
    });
    const n = await app.call('extensions.inspect', { path: net });
    expect(n.findings.find((f) => f.code === 'apply_network')).toMatchObject({ severity: 'blocking', message: expect.stringContaining('y compris la réponse d’un assistant (IA)') });
    expect(n.installable).toBe(false);
    await expect(
      app.call('extensions.install', { path: net, checksum: n.checksum, acceptUnsigned: true, grants: [{ permission: 'data.write', scope: proj(p1) }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('constats bloquants') });
  });
});

describe('avertissement au moment des écritures (décision R-36 du propriétaire)', () => {
  const all = ['data.write', 'data.apply', 'data.read'];
  // Fonction : `p1` n'est connu qu'après `beforeEach`.
  const apply = () => [
    { permission: 'data.write', scope: proj(p1) },
    { permission: 'data.apply', scope: proj(p1) },
    { permission: 'data.read', scope: proj(p1) },
  ];
  const writeRead = async (ctx: Parameters<FakeHost['program']>[0]) => {
    await ctx.call('items.get', { id: action1 });
    return {
      u: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'Appliquée' }),
      c: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'Créée par politique' }),
    };
  };

  it('affiché après une exécution qui applique : nombre, objets touchés ; événement ; absent quand rien n’est appliqué', async () => {
    await install(apply(), all);
    host.program = writeRead;
    const done = await app.call('extensions.run', { id: ID });
    const created = (done.result as { c: Reply }).c.data!.itemId as string;
    expect(done.run.appliedWrites).toEqual({
      count: 2,
      items: [
        { itemId: action1, projectId: p1, kind: 'update', kinds: ['update'] },
        { itemId: created, projectId: p1, kind: 'create', kinds: ['create'] },
      ],
      networkOrigins: [],
    });
    const ev = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.run_completed' ORDER BY rowid DESC")!;
    expect(JSON.parse(ev.data)).toMatchObject({ appliedWrites: 2, summary: expect.stringContaining('2 écriture(s) appliquée(s) sans confirmation') });
    // Exécution qui ne fait que proposer (hors politique) : aucun compte rendu.
    host.program = async (ctx) => ({ c: await ctx.call('proposals.create', { projectId: p2, targetTypeKey: 'action', title: 'Hors politique' }) });
    await app.call('extensions.grant', { id: ID, grant: { permission: 'data.write', scope: proj(p2) } });
    const quiet = await app.call('extensions.run', { id: ID });
    expect((quiet.result as { c: Reply }).c).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect(quiet.run.appliedWrites).toBeNull();
    const ev2 = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.run_completed' ORDER BY rowid DESC")!;
    expect(JSON.parse(ev2.data)).toMatchObject({ appliedWrites: 0 });
    expect(JSON.parse(ev2.data).summary).not.toContain('sans confirmation');
    // Historique des exécutions : le compte rendu reste attaché à l'exécution qui a appliqué.
    const runs = (await app.call('extensions.activity', { id: ID })).runs;
    expect(runs.map((r) => r.appliedWrites?.count ?? 0)).toEqual([0, 2]);
  });

  it('rappel réseau (réaligné CH-86) : origine accordée pendant l’exécution rapportée ; les écritures qui suivent restent en attente', async () => {
    // Avant SEC-G-1 : un manifeste « data.apply » + « network.hosts » accordé appliquait les écritures et rapportait
    // les origines. La combinaison est désormais refusée à l'inspection (constat bloquant) : le manifeste déclare
    // seulement les écritures ; l'accord réseau est posé en base PENDANT l'exécution (accord en vigueur d'une
    // version installée avant la règle) — l'écriture faite avant est appliquée et rapportée, la suivante attend.
    await install(apply(), all);
    host.program = async (ctx) => {
      const item = (await ctx.call('items.get', { id: action1 })) as Reply;
      const u = await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: (item.data as { rev: number }).rev, title: 'Appliquée' });
      insertNetworkGrant('net-run');
      const c = await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'Après l’accord réseau' });
      return { u, c };
    };
    const done = await app.call('extensions.run', { id: ID });
    expect((done.result as { u: Reply }).u).toMatchObject({ ok: true, data: { status: 'accepted' } });
    expect((done.result as { c: Reply }).c).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: 'confirmation_required' } });
    expect(done.run.appliedWrites).toMatchObject({ count: 1, networkOrigins: ['https://api.exemple.org'] });
    expect((await app.call('items.get', { id: action1 })).title).toBe('Appliquée');
  });

  it('E2 (LN5-2) : exécution planifiée qui applique — compte rendu complet, événement « planifiée »', async () => {
    const r0 = await install([...apply(), { permission: 'schedule', scope: { kind: 'workspace' }, schedule: { everyMinutes: 60 } } as never], [...all, 'schedule']);
    const g = r0.extension.grants.find((x) => x.permission === 'schedule')!;
    host.program = writeRead;
    const tick = await runScheduledTick(app, new Date(Date.parse(g.grantedAt) + 60 * 60_000).toISOString());
    expect(tick.started).toEqual([ID]);
    const run = (await app.call('extensions.activity', { id: ID })).runs[0]!;
    expect(run.trigger).toBe('schedule');
    expect(run.appliedWrites).toEqual({
      count: 2,
      items: [
        { itemId: action1, projectId: p1, kind: 'update', kinds: ['update'] },
        { itemId: expect.any(String), projectId: p1, kind: 'create', kinds: ['create'] },
      ],
      networkOrigins: [],
    });
    const ev = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.run_completed' ORDER BY rowid DESC")!;
    expect(JSON.parse(ev.data)).toMatchObject({ trigger: 'schedule', appliedWrites: 2, summary: expect.stringMatching(/^Exécution planifiée .*2 écriture\(s\) appliquée\(s\) sans confirmation/) });
  });

  it('E4 (LN5-2, réaligné CH-86) : accord réseau posé puis retiré — rien d’appliqué tant qu’il est en vigueur', async () => {
    // Événements séquentiels de la fixture à des millisecondes distinctes : un accord injecté après la fin
    // d’une exécution ne doit pas porter exactement le même horodatage que cette fin.
    fixtureTime = Date.now();
    // Avant : « déclaré non accordé / accordé / retiré » via un manifeste déclarant les deux permissions — combinaison
    // désormais refusée à l'inspection. L'accord réseau est posé en base (version installée avant la règle) puis retiré.
    await install(apply(), all);
    host.program = async (ctx) => {
      const item = (await ctx.call('items.get', { id: action1 })) as Reply;
      const rev = (item.data as { rev: number }).rev;
      return { u: await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: rev, title: `v${rev}` }) };
    };
    const once = async () => app.call('extensions.run', { id: ID });
    let done = await once();
    expect((done.result as { u: Reply }).u).toMatchObject({ ok: true, data: { status: 'accepted' } });
    expect(done.run.appliedWrites).toMatchObject({ count: 1, networkOrigins: [] });
    fixtureTime++;
    insertNetworkGrant('net-force');
    fixtureTime++;
    done = await once();
    expect((done.result as { u: Reply }).u).toMatchObject({ ok: true, data: { status: 'pending', pendingReason: 'confirmation_required' } });
    expect(done.run.appliedWrites).toBeNull();
    fixtureTime++;
    await app.call('extensions.revoke', { id: ID, grantId: 'net-force' });
    fixtureTime++;
    done = await once();
    expect((done.result as { u: Reply }).u).toMatchObject({ ok: true, data: { status: 'accepted' } });
    expect(done.run.appliedWrites).toMatchObject({ count: 1, networkOrigins: [] });
    const runs = (await app.call('extensions.activity', { id: ID })).runs;
    expect(runs.map((r) => r.appliedWrites?.networkOrigins ?? null)).toEqual([[], null, []]);
  });

  it('E5 (LN5-2, LN5-3) : même objet modifié puis changé d’état — 2 écritures, un objet, genres réunis', async () => {
    await install(apply(), all);
    host.program = async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'Modifiée' });
      await ctx.call('items.get', { id: action1 });
      return ctx.call('proposals.create', { kind: 'transition', itemId: action1, baseRev: 2, to: 'en_cours' });
    };
    const done = await app.call('extensions.run', { id: ID });
    expect(done.run.appliedWrites).toEqual({ count: 2, items: [{ itemId: action1, projectId: p1, kind: 'update', kinds: ['update', 'transition'] }], networkOrigins: [] });
  });

  it('exécution lancée depuis un panneau : le compte rendu est rendu avec l’exécution', async () => {
    await install([...apply(), { permission: 'ui.panel', scope: { kind: 'workspace' } }], [...all, 'ui.panel']);
    host.program = async (ctx) => {
      const r = await writeRead(ctx);
      await ctx.call('ui.render', { blocks: [{ kind: 'heading', text: 'Fait' }] });
      return r;
    };
    const r = await app.call('extensions.panelAction', { id: ID, placement: 'workspace', projectId: null });
    expect(r.run).toMatchObject({ trigger: 'panel', appliedWrites: { count: 2, networkOrigins: [] } });
  });
});

describe('plan de sécurité §4 : révocation pendant l’exécution, épuisement, désactivation', () => {
  it('data.write retiré pendant l’exécution : arrêtée, appels suivants refusés ; désactivation : aucune exécution', async () => {
    const r0 = await install([{ permission: 'data.write', scope: proj(p1) }, { permission: 'data.read', scope: proj(p1) }]);
    let release: () => void = () => undefined;
    const out: Reply[] = [];
    host.program = async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      out.push((await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'avant' })) as Reply);
      await new Promise((res) => (release = () => res(null)));
      out.push((await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: 'après' })) as Reply);
      return null;
    };
    const running = app.call('extensions.run', { id: ID });
    while (out.length === 0) await new Promise((res) => setImmediate(res));
    await app.call('extensions.revoke', { id: ID, grantId: r0.extension.grants.find((g) => g.permission === 'data.write')!.id });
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

  it('X4, « Désactivation » : coupée pendant une suite d’écritures — arrêtée, aucune écriture partielle (propositions entières ou absentes)', async () => {
    await install([{ permission: 'data.write', scope: proj(p1) }, { permission: 'data.read', scope: proj(p1) }]);
    const out: Reply[] = [];
    host.program = async (ctx) => {
      await ctx.call('items.get', { id: action1 });
      out.push((await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'Avant', fields: { priorite: 'haute' } })) as Reply);
      await app.call('extensions.disable', { id: ID, reason: 'coupure' });
      out.push((await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'Après', fields: { priorite: 'haute' } })) as Reply);
      return null;
    };
    const r = await app.call('extensions.run', { id: ID });
    await host.programDone;
    expect(r.run.outcome).toBe('stopped');
    expect(out[0]).toMatchObject({ ok: true });
    expect(out[1]).toMatchObject({ ok: false });
    const list = await app.call('proposals.list', { projectId: p1 });
    expect(list.map((p) => [p.payload.title, p.payload.fields])).toEqual([['Avant', { priorite: 'haute' }]]);
    expect((await app.call('items.list', { projectId: p1 })).map((i) => i.title).sort()).toEqual(['Action 1', 'Décision 1']);
  });

  it('épuisement : limite d’appels atteinte, exécution arrêtée, propositions bornées', async () => {
    const started = performance.now();
    await install([{ permission: 'data.write', scope: proj(p1) }, { permission: 'data.read', scope: proj(p1) }]);
    host.program = async (ctx) => {
      // Révision lue d'abord (LN3-1) : les propositions sont réellement créées, puis bornées par la limite d'appels.
      await ctx.call('items.get', { id: action1 });
      for (let n = 0; n < 600; n++) await ctx.call('proposals.create', { kind: 'update', itemId: action1, baseRev: 1, title: `v${n}` });
      return null;
    };
    const r = await app.call('extensions.run', { id: ID });
    expect(r.run.outcome).toBe('stopped');
    const created = (await app.call('proposals.list', { projectId: p1 })).length;
    expect(created).toBeGreaterThan(400);
    expect(created).toBeLessThanOrEqual(500);
    console.info(`RW-N-1, épuisement : ${Math.round(performance.now() - started)} ms (délai : ${LOAD_TEST_TIMEOUT_MS === undefined ? 'global' : `${LOAD_TEST_TIMEOUT_MS} ms`}, ${process.platform})`);
  }, LOAD_TEST_TIMEOUT_MS);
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
