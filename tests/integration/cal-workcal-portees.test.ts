/**
 * CAL-b (D-60 (1), D-136 Q2 et Q8, D-142) — portée et réplication : tables de portée **espace** déclarées (rien ne refuse un oubli),
 * classées « espace » par F1A (aucune `carried` par erreur), `id` d'une seule colonne ; deux postes qui convergent (règle actuelle : le dernier
 * écrit au point l'emporte) ; un compte limité à un projet reçoit les jours de l'équipe (ils ne disent rien de personnel) ; **un poste sans
 * `workcal.0001` qui reçoit une opération `workcal.*` la refuse proprement et rien n'est perdu**.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const TABLES = ['workcal_team', 'workcal_team_days', 'workcal_people', 'workcal_person_days'];
const day = (d: string) => ({ from: d, to: d, part: 'day' as const });
const base = { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };

let env: TestEnv | undefined;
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
  env = undefined;
});

describe('CAL-b : déclarations de portée', () => {
  it('chaque table est répliquée, de portée espace, avec un `id` d’une seule colonne ; aucune classée « carried » par F1A', () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'workcal')!;
    expect(mod).toBeDefined();
    expect([...(mod.replication?.replicatedTables ?? [])].sort()).toEqual([...TABLES].sort());
    expect(mod.tableScopes).toEqual(Object.fromEntries(TABLES.map((t) => [t, { kind: 'workspace' }])));
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const mig of m.migrations) mig.up(db);
      for (const t of TABLES) {
        const pk = db.all<{ name: string; pk: number }>(`PRAGMA table_info(${t})`).filter((c) => c.pk > 0);
        expect(pk.map((c) => c.name), t).toEqual(['id']);
      }
      const schema = db.all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'table'");
      expect(schema.length).toBeGreaterThan(0);
      const { classes } = classifyTables(BACKEND_MODULES, schemaOf(db));
      for (const t of TABLES) expect(classes.get(t)?.kind, t).toBe('workspace');
    } finally {
      db.close();
    }
  });
});

/** Schéma lu comme le fait l'essai `f1a-classement-tables` (tables, colonnes, clés étrangères). */
function schemaOf(db: SqliteDb) {
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((r) => r.name);
  return tables.map((name) => ({
    name,
    columns: db.all<{ name: string; pk: number }>(`PRAGMA table_info(${name})`).map((c) => c.name),
    foreignKeys: db.all<{ table: string; from: string }>(`PRAGMA foreign_key_list(${name})`).map((f) => ({ table: f.table, from: f.from })),
  }));
}

const clock = { at: Date.now() - 3_600_000 };
const app = (name: string, modules?: typeof BACKEND_MODULES): BackendApp =>
  env!.makeApp({ settingsDir: join(env!.root, `reglages-${name}`), defaultWorkspacesDir: join(env!.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at), ...(modules ? { modules } : {}) });
const fp = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
const identical = (p: BackendApp, ...xs: BackendApp[]) => {
  for (const x of xs) expect(differingTables(fp(x), fp(p))).toEqual([]);
  clock.at += 1000;
};
const rowsOf = (x: BackendApp) => x.requireSession().db.all<{ kind: string; from_day: string; removed_at: string | null }>('SELECT kind, from_day, removed_at FROM workcal_team_days ORDER BY from_day, kind');

async function chain() {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  await a.call('workcal.setTeam', { ...base, closed: [day('2026-08-06')] });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const admin = await a.call('access.createRole', { name: 'Administration', permissions: [{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }] });
  const ro = await a.call('access.createRole', { name: 'Lecture d’Alpha', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: admin.id, scope: { kind: 'workspace' } });
  await a.call('access.assign', { accountId: bob.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const joinAs = async (name: string, accountId: string, modules?: typeof BACKEND_MODULES) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const x = app(name, modules);
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(env!.root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return x;
  };
  return { a, p, alpha, camille, lou, bob, joinAs };
}

describe('CAL-b : réplication entre postes', () => {
  it('les jours de l’équipe posés sur A arrivent sur B (administrateur) et sur C (compte limité à un projet) : trois espaces identiques', async () => {
    const s = await chain();
    const b = await s.joinAs('B', s.lou.id);
    const c = await s.joinAs('C', s.bob.id);
    identical(s.p, s.a, b);
    expect(rowsOf(c)).toEqual([{ kind: 'closed', from_day: '2026-08-06', removed_at: null }]);
    await s.a.call('workcal.setTeam', { ...base, closed: [day('2026-08-06'), day('2026-12-24')], worked: [day('2026-08-08')] });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    for (const x of [b, c]) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    identical(s.p, s.a, b);
    expect(rowsOf(b)).toEqual(rowsOf(s.a));
    expect(rowsOf(c)).toEqual(rowsOf(s.a));
    expect((await c.call('workcal.get')).team.closed.map((x) => x.from)).toEqual(['2026-08-06', '2026-12-24']);
    // Retrait marqué (D-64) : la ligne voyage avec sa marque, jamais supprimée.
    await b.call('workcal.setTeam', { ...base, closed: [day('2026-08-06')] });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    identical(s.p, s.a, b);
    expect(rowsOf(s.a).filter((r) => r.removed_at !== null).map((r) => r.from_day)).toEqual(['2026-08-08', '2026-12-24']);
    expect((await s.a.call('workcal.get')).withdrawn).toHaveLength(2);
  }, 300_000);

  it('deux postes écrivent en même temps : le dernier écrit au point l’emporte (règle actuelle, D-60 (1)), trois espaces identiques, rien de perdu', async () => {
    const s = await chain();
    const b = await s.joinAs('B', s.lou.id);
    await s.a.call('workcal.setTeam', { ...base, closed: [day('2026-09-01')] });
    await b.call('workcal.setTeam', { ...base, closed: [day('2026-10-01')] });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    await b.call('sync.syncNow');
    await s.a.call('sync.syncNow');
    await b.call('sync.syncNow');
    identical(s.p, s.a, b);
    const final = (await s.a.call('workcal.get')).team.closed.map((x) => x.from);
    expect(final.length).toBeGreaterThan(0);
    expect((await b.call('workcal.get')).team.closed.map((x) => x.from)).toEqual(final);
    expect(rowsOf(s.a).length).toBeGreaterThanOrEqual(2); // aucune ligne supprimée : les écartées sont marquées
  }, 300_000);

  it('poste sans `workcal.0001` : l’opération `workcal.*` reçue est refusée proprement, rien n’est perdu au point ni chez l’auteur', async () => {
    const s = await chain();
    const old = BACKEND_MODULES.filter((m) => m.id !== 'workcal');
    const b = await s.joinAs('B', s.lou.id, old);
    await s.a.call('workcal.setTeam', { ...base, closed: [day('2026-12-24')] });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const r = await b.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true });
    expect(r.receivedFailed).toBeGreaterThanOrEqual(1);
    for (const t of TABLES) expect(b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sqlite_master WHERE name = ?`, t)!.n).toBe(0);
    expect(rowsOf(s.p).map((x) => x.from_day)).toEqual(['2026-08-06', '2026-12-24']);
    expect(rowsOf(s.a).map((x) => x.from_day)).toEqual(['2026-08-06', '2026-12-24']);
  }, 300_000);
});
