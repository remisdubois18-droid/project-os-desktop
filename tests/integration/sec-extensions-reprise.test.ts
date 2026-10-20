/**
 * Chantier `sec-fuites-modules`, correctif A, reprise après relecture hostile (UC-38, UC-36 ; décision SEC-2 du
 * propriétaire) : cas qui manquaient à `sec-extensions-activite`.
 *
 * - A-BLQ-1 : une copie partielle détenue par le poste (d'un AUTRE projet) ne fait pas de tout compte actif un « lecteur
 *   de tout l'espace » (la cible d'espace est accordée par la copie ; elle n'est plus un raccourci).
 * - A-AC-1 : dans une exécution masquée, une capacité au nom libre (choisi par l'extension) est neutralisée.
 * - M-1 : un objet qui ne se relit plus (type absent de la méthode) vaut « non lu », jamais une exception.
 * - A6, A7, A8 : compte qui lit la fiche d'un projet et un seul type (liste typée, liste sans types, création appliquée).
 * - A10 : plus de 400 exécutions affichées (`limit` 500) : toutes sont examinées.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import type { AccessPermission, AccessScope } from '../../src/core/contracts/api/access';
import type { ExtensionCallRecord, ExtensionRunRecord } from '../../src/core/contracts/api/extensions';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ID = 'exemple.lecture';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readScope = (scope: AccessScope): AccessPermission => ({ grant: READ, scope });
type Reply = { ok: boolean; data?: unknown };
type Activity = { runs: ExtensionRunRecord[]; calls: ExtensionCallRecord[] };

const NEUTRAL_RUN = 'Détail non présenté : cette exécution a touché un élément ou un projet que ce compte ne lit pas.';
const NEUTRAL_CAPABILITY = 'capacité non présentée';
const KNOWN_CAPABILITIES = ['ui.render', 'projects.get', 'items.list', 'items.get', 'proposals.create', 'files.choose', 'network.fetch', 'isolation'];

const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  const host = new FakeHost();
  registerExtensionHost(app, host);
  const permissions = ['data.read', 'data.write', 'data.apply'];
  const path = buildCodeExtension(join(env.root, 'reprise.posext'), 'return 1;', { permissions });
  const i = await app.call('extensions.inspect', { path });
  await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: permissions.map((permission) => ({ permission, scope: WS })) });
  const secret = await app.call('projects.create', { name: 'Projet SECRET-PNAME', methodKey: 'builtin.simple' });
  const hidden = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'Action SECRET-TITLE' });
  const lu = await app.call('projects.create', { name: 'Projet Lu', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: lu.id, typeKey: 'action', title: 'Action lue' });
  const dec = await app.call('items.create', { projectId: lu.id, typeKey: 'decision', title: 'Décision SECRET-DEC' });
  return { app, host, secret, hidden, lu, dec };
}

/** Compte créé par le propriétaire, rôle à ces permissions assigné sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

/** Copie partielle d'un AUTRE projet (sans rapport avec le projet secret), détenue par ce poste (L5-3b). */
function holdPartialCopy(app: BackendApp) {
  const db = app.requireSession().db;
  const at = '2026-10-09T10:00:00Z';
  db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', 'project', 'p-copie', 1, JSON.stringify({ projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } }), at);
  db.run(
    'INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)',
    'item', 'itm-c1', 1, JSON.stringify({ id: 'itm-c1', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Objet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' }), at,
  );
}

describe('A extensions.activity, reprise après relecture (SEC-2)', () => {
  it('copie partielle posée (A-BLQ-1) : un compte partiel ne lit pas tout ; propriétaire et lecteur de tout : inchangés', async () => {
    const s = await setup();
    const runs: Record<string, string> = {};
    const launch = async (name: string, program: FakeHost['program']) => {
      s.host.program = program;
      runs[name] = (await s.app.call('extensions.run', { id: ID })).run.id;
    };
    await launch('secretMessage', async (ctx) => {
      const item = (await ctx.call('items.get', { id: s.hidden.id })) as Reply;
      throw new Error(`Traitement impossible de « ${(item.data as { title: string }).title} »`);
    });
    await launch('unknownTarget', async (ctx) => {
      await ctx.call('items.get', { id: 'a b' });
      throw new Error('Cible inconnue SECRET-UNKNOWN');
    });
    await launch('noDesignation', async (ctx) => {
      await ctx.call('ui.render', { blocks: [] });
      return null;
    });
    const individual: Activity = await s.app.call('extensions.activity', { id: ID });
    const SECRETS = [s.hidden.id, 'SECRET-TITLE', 'SECRET-UNKNOWN'];
    expect(leaks(individual, SECRETS)).toEqual(SECRETS);

    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    holdPartialCopy(s.app);
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    // La copie est bien en vigueur pour Eve (projet copié lisible), le secret ne l'est pas.
    expect((await s.app.call('projects.get', { id: 'p-copie' })).project.name).toBe('Projet copié');
    await expect(s.app.call('items.get', { id: s.hidden.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.app.call('projects.get', { id: s.secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(eve, SECRETS)).toEqual([]);
    const message = (k: string) => eve.runs.find((r) => r.id === runs[k])!.message;
    expect([message('secretMessage'), message('unknownTarget')]).toEqual([NEUTRAL_RUN, NEUTRAL_RUN]);
    expect(eve.runs.find((r) => r.id === runs.noDesignation)).toEqual(individual.runs.find((r) => r.id === runs.noDesignation));

    // Lecteur de tout l'espace et propriétaire, copie posée : journal entier (cible inconnue comprise).
    await member(s.app, owner.id, 'Wil', [group('extensions'), readScope(WS)]);
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(individual);
    await s.app.call('access.selectAccount', { accountId: owner.id });
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(individual);
  }, 60_000);

  it('capacité au nom libre dans une exécution masquée (A-AC-1) : neutralisée ; capacités connues gardées ; propriétaire inchangé', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      const item = (await ctx.call('items.get', { id: s.hidden.id })) as Reply;
      const title = (item.data as { title: string }).title;
      // Nom hors motif : relevé tel quel par le courtier (64 caractères ASCII imprimables).
      await ctx.raw({ token: ctx.request.token, seq: 999, capability: title, params: {} });
      // Nom au bon format mais inconnu.
      await ctx.call(title.toLowerCase().replace(/[^a-z0-9._]/g, '.'), {});
      return null;
    };
    await s.app.call('extensions.run', { id: ID });
    const individual: Activity = await s.app.call('extensions.activity', { id: ID });
    const SECRETS = ['SECRET-TITLE', 'secret.title'];
    expect(leaks(individual.calls.map((c) => c.capability), SECRETS)).toEqual(SECRETS);

    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await s.app.call('extensions.activity', { id: ID })).toEqual(individual);
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(eve.runs[0]!.message).toBe(NEUTRAL_RUN);
    expect(leaks(eve, SECRETS)).toEqual([]);
    expect(eve.calls.map((c) => c.capability)).toEqual(individual.calls.map((c) => (KNOWN_CAPABILITIES.includes(c.capability) ? c.capability : NEUTRAL_CAPABILITY)));
    expect(eve.calls.map((c) => c.capability)).toContain('items.get');
    expect(eve.calls.filter((c) => c.capability === NEUTRAL_CAPABILITY)).toHaveLength(2);
  }, 60_000);

  it('objet qui ne se relit plus (type absent de la méthode, M-1) : « non lu » pour un compte partiel, jamais une erreur', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      await ctx.call('items.get', { id: s.hidden.id });
      return null;
    };
    await s.app.call('extensions.run', { id: ID });
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    s.app.requireSession().db.run("UPDATE items SET type_key = 'type_disparu' WHERE id = ?", s.hidden.id);
    const ownerView: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(ownerView.runs[0]!.message).not.toBe(NEUTRAL_RUN);
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(eve.runs[0]!.message).toBe(NEUTRAL_RUN);
    expect(leaks(eve, [s.hidden.id, 'type_disparu'])).toEqual([]);
  }, 60_000);

  it('fiche du projet et un seul type (A6, A7, A8) : liste typée, liste sans types et création appliquée → masquées', async () => {
    const s = await setup();
    const titlesOf = (r: Reply) => (r.ok ? (r.data as { title: string }[]).map((x) => x.title).join(' ; ') : 'refus');
    s.host.program = async (ctx) => {
      throw new Error(`Liste : ${titlesOf((await ctx.call('items.list', { projectId: s.lu.id, typeKeys: ['action', 'decision'] })) as Reply)}`);
    };
    await s.app.call('extensions.run', { id: ID });
    s.host.program = async (ctx) => {
      throw new Error(`Liste : ${titlesOf((await ctx.call('items.list', { projectId: s.lu.id })) as Reply)}`);
    };
    await s.app.call('extensions.run', { id: ID });
    let created = '';
    s.host.program = async (ctx) => {
      const r = (await ctx.call('proposals.create', { projectId: s.lu.id, targetTypeKey: 'decision', title: 'Décision créée' })) as Reply;
      created = (r.data as { itemId?: string }).itemId ?? '';
      return null;
    };
    await s.app.call('extensions.run', { id: ID });
    expect(created).not.toBe('');
    const individual: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(individual, ['SECRET-DEC', created])).toEqual(['SECRET-DEC', created]);

    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Bob : fiche des projets (groupe « projects ») et lecture du seul type « action » ; ni décisions, ni tout le projet.
    await member(s.app, owner.id, 'Bob', [group('extensions'), group('projects'), readScope({ kind: 'type', typeKey: 'action' })]);
    expect((await s.app.call('projects.get', { id: s.lu.id })).project.name).toBe('Projet Lu');
    await expect(s.app.call('items.get', { id: s.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.app.call('items.get', { id: created })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const bob: Activity = await s.app.call('extensions.activity', { id: ID });
    expect(leaks(bob, ['SECRET-DEC', created])).toEqual([]);
    expect(bob.runs.map((r) => r.message)).toEqual([NEUTRAL_RUN, NEUTRAL_RUN, NEUTRAL_RUN]);
  }, 60_000);

  it('plus de 400 exécutions affichées (limit 500, A10) : l’exécution la plus ancienne reste examinée', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      const r = (await ctx.call('items.get', { id: s.dec.id })) as Reply;
      throw new Error(`Traitement de « ${(r.data as { title: string }).title} »`);
    };
    const first = (await s.app.call('extensions.run', { id: ID })).run.id;
    const db = s.app.requireSession().db;
    db.exec('BEGIN');
    for (let r = 0; r < 420; r++) {
      db.run(
        "INSERT INTO extension_runs (id, extension_id, version, started_at, started_by, outcome, trigger, node, ended_at, message, calls, refused) VALUES (?, ?, '1.0.0', ?, 'X', 'completed', 'manual', NULL, ?, 'Terminée.', 0, 0)",
        `zz-${r}`, ID, `2099-01-01T00:00:00.${String(r).padStart(3, '0')}Z`, '2099-01-01T01:00:00Z',
      );
    }
    db.exec('COMMIT');
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Eve', [group('extensions')]);
    const eve: Activity = await s.app.call('extensions.activity', { id: ID, limit: 500 });
    expect(eve.runs).toHaveLength(421);
    expect(eve.runs.findIndex((r) => r.id === first)).toBeGreaterThanOrEqual(400);
    expect(leaks(eve, ['SECRET-DEC'])).toEqual([]);
    expect(eve.runs.find((r) => r.id === first)!.message).toBe(NEUTRAL_RUN);
  }, 60_000);
});
