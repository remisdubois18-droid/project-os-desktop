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
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const TABLES = ['workcal_team', 'workcal_team_days', 'workcal_team_rhythms', 'workcal_people', 'workcal_person_days', 'workcal_person_rhythms'];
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
    // CAL-i : la copie des jours portée par un prêt est de portée projet directe ; elle n'est pas dans la liste des six tables d'espace.
    expect(mod.tableScopes).toEqual({
      ...Object.fromEntries(TABLES.map((t) => [t, { kind: 'workspace' }])),
      workcal_project_copies: { kind: 'project', project: { column: 'project_id' } },
    });
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const mig of m.migrations) mig.up(db);
      for (const t of TABLES) {
        const pk = db.all<{ name: string; pk: number }>(`PRAGMA table_info(${t})`).filter((c) => c.pk > 0);
        expect(pk.map((c) => c.name), t).toEqual(['id']);
      }
      const { classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      for (const t of TABLES) expect(classes.get(t)?.kind, t).toBe('workspace');
    } finally {
      db.close();
    }
  });

  it('CAL-i : la table de copie des jours portés est de portée projet, reprise par le fichier du projet, jamais répliquée ni propre au poste', () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'workcal')!;
    expect(mod.tableScopes?.workcal_project_copies).toEqual({ kind: 'project', project: { column: 'project_id' } });
    expect(mod.replication?.replicatedTables).not.toContain('workcal_project_copies');
    expect(mod.replication?.stationTables ?? []).not.toContain('workcal_project_copies');
    expect(mod.replication?.reproducedTables ?? []).not.toContain('workcal_project_copies');
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const mig of m.migrations) mig.up(db);
      const { classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      expect(classes.get('workcal_project_copies')).toMatchObject({ kind: 'carried', scope: { kind: 'project' }, module: 'workcal' });
    } finally {
      db.close();
    }
  });
});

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

  it('deux postes écrivent en même temps : conflit « même champ » présenté, valeur du point gardée ; la ressaisie de B est acceptée et les trois espaces redeviennent identiques (rien de perdu : la saisie refusée reste restaurable)', async () => {
    const s = await chain();
    const b = await s.joinAs('B', s.lou.id);
    await s.a.call('workcal.setTeam', { ...base, closed: [day('2026-09-01')] });
    await b.call('workcal.setTeam', { ...base, closed: [day('2026-10-01')] });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, received: 1, receivedFailed: 0 });
    // Valeur du point appliquée sur B ; la saisie refusée de B reste gardée « retirée » (D-64), restaurable.
    const active = (x: BackendApp) => x.requireSession().db.all<{ from_day: string }>('SELECT from_day FROM workcal_team_days WHERE removed_at IS NULL ORDER BY from_day').map((r) => r.from_day);
    expect([active(s.a), active(b), active(s.p)]).toEqual([['2026-09-01'], ['2026-09-01'], ['2026-09-01']]);
    expect(await b.call('sync.conflicts')).toEqual([expect.objectContaining({ kind: 'same-field', entityKind: 'workcal_team', state: 'open' })]);
    expect((await b.call('workcal.get')).withdrawn.map((w) => w.from)).toContain('2026-10-01');
    // Ressaisie (arbitrage) : acceptée, partout la même chose.
    await b.call('workcal.setTeam', { ...base, closed: [day('2026-09-01'), day('2026-10-01')] });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    // Limite écrite : la ligne retirée par la saisie refusée de B garde, chez B seul, « retiré par Lou » au lieu de « Camille » (le point garde
    // la première) ; aucune date active ne diffère. Seule cette table peut différer.
    for (const x of [s.a, b]) expect(differingTables(fp(x), fp(s.p)).filter((t) => t !== 'workcal_team_days')).toEqual([]);
    expect((await b.call('workcal.get')).team).toEqual((await s.a.call('workcal.get')).team);
    clock.at += 1000;
    expect([active(s.a), active(b), active(s.p)]).toEqual([['2026-09-01', '2026-10-01'], ['2026-09-01', '2026-10-01'], ['2026-09-01', '2026-10-01']]);
  }, 300_000);

  it('point et poste sans `workcal.0001` : l’opération `workcal.*` est refusée proprement, rien n’est perdu chez l’auteur ni au point', async () => {
    const old = BACKEND_MODULES.filter((m) => m.id !== 'workcal');
    env = testEnv();
    clock.at = Date.now() - 3_600_000;
    const a0 = app('Camille', old);
    const dir = join(env.root, 'espaces', 'A');
    await a0.call('workspace.create', { directory: dir, name: 'Équipe' });
    const camille = (await a0.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const archive = join(env.root, 'etat-initial.zip');
    await a0.call('backup.create', { destination: archive });
    const p = app('Point', old);
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a0.call('sync.configure', { url, profile: 'poste' });
    await a0.call('sync.setToken', { token: (await a0.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a0.call('sync.register');
    // Poste d'origine mis à jour (il applique `workcal.0001_init`), le point reste d'une version sans le module.
    a0.dispose();
    const a = app('Camille-maj');
    await a.call('workspace.open', { directory: dir });
    await a.call('access.selectAccount', { accountId: camille.id });
    const token = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
    expect(a.requireSession().db.get<{ id: string }>(`SELECT id FROM _migrations WHERE id = 'workcal.0001_init'`)).toBeDefined();
    expect(p.requireSession().db.get<{ id: string }>(`SELECT id FROM _migrations WHERE id = 'workcal.0001_init'`)).toBeUndefined();
    await a.call('sync.setToken', { token });
    await a.call('sync.register');
    await a.call('workcal.setTeam', { ...base, closed: [day('2026-12-24')] });
    const r = await a.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true, sent: 0 });
    expect(r.refused).toBeGreaterThanOrEqual(1);
    expect(rowsOf(a).map((x) => x.from_day)).toEqual(['2026-12-24']);
    expect(p.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'workcal_%'")!.n).toBe(0);
  }, 300_000);
});
