/**
 * Tranche S1 de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (chantier COLLAB-S1-ROLES ; UC-42, UC-09) : rôles de
 * projet écrits sur plusieurs postes (A6 : compte associé au rôle ; RV1 : colonne JSON des rôles). Chaîne réelle
 * « poste → point → poste » (forme de `sync-capacites-equipe.test.ts`).
 * - le compte seul change des deux côtés : un conflit `roles.<clé>.accountId`, le poste de la seconde écriture s'aligne ;
 * - personne et compte différents : **une** carte, deux clés (Q3 : une paire) ;
 * - compte retiré (`person: null`) contre un autre compte ;
 * - trois postes qui écrivent le même rôle ; rôle A et rôle B dans les deux ordres : même texte JSON partout, trié ;
 * - mode individuel : aucune clé de compte, colonne canonique.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

const clock = { at: Date.now() };

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
}

const ROLES_METHOD = () => ({
  ...structuredClone(phasesMethod),
  key: 'exemple.phases_roles',
  version: '1.0.0',
  name: 'Méthode par phases à rôles (essai)',
  projectRoles: [
    { key: 'chef', label: 'Chef de projet' },
    { key: 'sponsor', label: 'Commanditaire' },
  ],
});

/** Poste A (Camille), projet Gamma à rôles, comptes Lou (poste B) et Mia (poste C), point sur l'archive de A. */
async function chain(opts: { third?: boolean } = {}) {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: ROLES_METHOD() });
  const gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'exemple.phases_roles', methodVersion: '1.0.0' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const mia = await a.call('access.createAccount', { name: 'Mia' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: mia.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const joinAs = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = app(name);
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return x;
  };
  const b = await joinAs('B', lou.id);
  const c = opts.third ? await joinAs('C', mia.id) : null;
  return { a, b, c, p, gamma, camille, lou, mia };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
}
const rolesText = (x: BackendApp, projectId: string) => x.requireSession().db.get<{ r: string | null }>('SELECT role_assignments AS r FROM projects WHERE id = ?', projectId)?.r ?? null;
const rolesOf = (x: BackendApp, projectId: string) => JSON.parse(rolesText(x, projectId) ?? '{}') as Record<string, { person: string; accountId: string | null }>;
const shape = (cs: { kind: string; fields: { key: string; mine: unknown; theirs: unknown }[]; choices: string[] }[]) => cs.map((c) => ({ kind: c.kind, fields: c.fields.map((f) => ({ key: f.key, mine: f.mine, theirs: f.theirs })), choices: c.choices }));

/** A nomme Claire chef sans compte, synchronise ; B tire. Retourne le point de départ commun. */
async function claireChef(s: Awaited<ReturnType<typeof chain>>) {
  await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire' });
  expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
  expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
  if (s.c) expect(await s.c.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
}

describe('S1 — rôles de projet : compte associé (A6) et colonne JSON (RV1)', () => {
  it('compte seul changé des deux côtés : un conflit sur la clé du compte, B aligné sur le point, trois espaces identiques', async () => {
    const s = await chain();
    await claireChef(s);
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.camille.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.lou.id });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, receivedFailed: 0 });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(rolesOf(x, s.gamma).chef).toMatchObject({ person: 'Claire', accountId: s.camille.id });
    expect(shape(await s.b.call('sync.conflicts'))).toEqual([{ kind: 'same-field', fields: [{ key: 'roles.chef.accountId', mine: s.lou.id, theirs: s.camille.id }], choices: ['acknowledge'] }]);
    expect(await s.a.call('sync.conflicts')).toEqual([]);
  });

  it('personne et compte différents : une seule carte, deux clés (une paire)', async () => {
    const s = await chain();
    await claireChef(s);
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Marc', accountId: s.camille.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Noé', accountId: s.lou.id });
    await s.b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    const conflicts = await s.b.call('sync.conflicts');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.fields.map((f) => f.key).sort()).toEqual(['roles.chef', 'roles.chef.accountId']);
    for (const x of [s.p, s.a, s.b]) expect(rolesOf(x, s.gamma).chef).toMatchObject({ person: 'Marc', accountId: s.camille.id });
  });

  it('compte retiré : retirer l’attribution contre un autre compte sur la même personne — conflit, trois espaces identiques', async () => {
    const s = await chain();
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.camille.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: null });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.lou.id });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    await s.a.call('sync.syncNow');
    identical(s.p, s.a, s.b);
    for (const x of [s.p, s.a, s.b]) expect(rolesOf(x, s.gamma).chef).toBeUndefined();
    const keys = (await s.b.call('sync.conflicts')).flatMap((c) => c.fields.map((f) => f.key));
    expect(keys).toContain('roles.chef.accountId');
  });

  it('trois postes qui écrivent le même compte : deux conflits, un par poste refusé, trois espaces et point identiques', async () => {
    const s = await chain({ third: true });
    await claireChef(s);
    await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.camille.id });
    await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.lou.id });
    await s.c!.call('phases.assignRole', { projectId: s.gamma, roleKey: 'chef', person: 'Claire', accountId: s.mia.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    expect(await s.c!.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    identical(s.p, s.a, s.b, s.c!);
    for (const x of [s.p, s.a, s.b, s.c!]) expect(rolesOf(x, s.gamma).chef?.accountId).toBe(s.camille.id);
    for (const x of [s.b, s.c!]) expect((await x.call('sync.conflicts')).map((c) => c.fields.map((f) => f.key))).toEqual([['roles.chef.accountId']]);
  });

  for (const order of ['chef-puis-sponsor', 'sponsor-puis-chef'] as const) {
    it(`rôle A et rôle B (${order}) : aucun conflit, même texte JSON trié partout`, async () => {
      const s = await chain();
      const [first, second] = order === 'chef-puis-sponsor' ? (['chef', 'sponsor'] as const) : (['sponsor', 'chef'] as const);
      await s.a.call('phases.assignRole', { projectId: s.gamma, roleKey: first, person: 'Camille' });
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
      clock.at += 1000;
      await s.b.call('phases.assignRole', { projectId: s.gamma, roleKey: second, person: 'Lou' });
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, received: 1 });
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
      expect(await s.b.call('sync.conflicts')).toEqual([]);
      identical(s.p, s.a, s.b);
      const texts = [s.p, s.a, s.b].map((x) => rolesText(x, s.gamma));
      expect(new Set(texts).size).toBe(1);
      expect(Object.keys(JSON.parse(texts[0]!) as object)).toEqual(['chef', 'sponsor']);
    });
  }

  it('mode individuel : aucune clé de compte, colonne écrite sous forme canonique (rôles triés, forme interne fixe)', async () => {
    env = testEnv();
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'I'), name: 'Seul' });
    await a.call('methods.importDefinition', { definition: ROLES_METHOD() });
    const gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'exemple.phases_roles', methodVersion: '1.0.0' })).id;
    await a.call('phases.assignRole', { projectId: gamma, roleKey: 'sponsor', person: 'Lou' });
    await a.call('phases.assignRole', { projectId: gamma, roleKey: 'chef', person: 'Claire' });
    expect(rolesText(a, gamma)).toBe('{"chef":{"person":"Claire","accountId":null,"label":"Chef de projet"},"sponsor":{"person":"Lou","accountId":null,"label":"Commanditaire"}}');
    const events = a.requireSession().db.all<{ changes: string | null }>(`SELECT changes FROM events WHERE action = 'role_assigned' ORDER BY rowid`);
    for (const e of events) expect(JSON.parse(e.changes ?? '[]').map((c: { field: string }) => c.field)).not.toContain('roles.chef.accountId');
  });
});
