/**
 * Accords propres au poste (EC-46, D3-1, point 5 de la mission 3 ; mission 4 du chantier N) avec un point de
 * synchronisation réel (K) : nœud lu par `sync.node` ; accord donné sur un poste inscrit lié à son nœud ; accord de
 * l'espace inerte sur un poste inscrit ; accords retirés d'un espace rejoint ; ligne d'un autre nœud inerte (copie
 * restaurée ailleurs) ; coffre indisponible : aucun accord, aucun repli.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation, aucun code exécuté).
 */
import { readdirSync, readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { extensionsModule } from '../../src/backend/modules/extensions';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { grantOnStation, stationProblem } from '../../src/backend/modules/extensions/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const ID = 'exemple.lecture';
let root = '';
let env: TestEnv | null = null;
const servers: Server[] = [];
/** Environnement de l'essai : toute application est créée par `env.makeApp` (fermée au nettoyage). */
const newEnv = () => {
  env = testEnv();
  root = env.root;
  return env;
};
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env?.cleanup();
  env = null;
});

function app(name: string, secrets = new MemorySecretStore()): { app: BackendApp; host: FakeHost } {
  const a = env!.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets });
  const host = new FakeHost();
  host.program = async (ctx) => ctx.call('projects.get', { projectId: (ctx.request.input as { projectId: string }).projectId });
  registerExtensionHost(a, host);
  return { app: a, host };
}

const WS = { kind: 'workspace' as const };
const readGrant = { permission: 'data.read', scope: WS };
const run = async (a: BackendApp, projectId: string) => ((await a.call('extensions.run', { id: ID, input: { projectId } })).result as { ok: boolean; error?: { code: string } });
const grantsOf = async (a: BackendApp) => (await a.call('extensions.get', { id: ID })).grants.filter((g) => g.revokedAt === null);

describe('règle des accords par poste (unitaire)', () => {
  it('individuel ou non inscrit : accords de l’espace ; inscrit : ce nœud seulement ; coffre illisible : rien', () => {
    expect(grantOnStation(null, { state: 'individual', node: null })).toBe(true);
    expect(grantOnStation('n1', { state: 'individual', node: null })).toBe(false);
    expect(grantOnStation(null, { state: 'not-registered', node: null })).toBe(true);
    expect(grantOnStation('n1', { state: 'registered', node: 'n1' })).toBe(true);
    expect(grantOnStation('n2', { state: 'registered', node: 'n1' })).toBe(false);
    expect(grantOnStation(null, { state: 'registered', node: 'n1' })).toBe(false);
    for (const state of ['unavailable', 'unreadable'] as const) {
      expect(grantOnStation(null, { state, node: null })).toBe(false);
      expect(stationProblem({ state, node: null })).toMatch(/aucun repli/);
    }
  });
});

describe('accords propres au poste avec un point réel (EC-46)', () => {
  it('poste inscrit : accord de l’espace inerte, accord lié au nœud ; poste qui rejoint : aucun accord ; ligne d’un autre nœud inerte', async () => {
    newEnv();
    const A = app('Camille');
    const a = A.app;
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    // Planification accordée au moment de l'état initial du point (E-N2, MC11-N-4) : son état est propre au poste lui aussi.
    const path = buildCodeExtension(join(root, 'lecture.posext'), 'return 1;', { permissions: ['data.read', 'schedule'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant, { permission: 'schedule', scope: WS, schedule: { everyMinutes: 60 } }] });
    expect(a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM extension_schedule_state')!.n).toBe(1);
    // Mode individuel : accord de l'espace, en vigueur.
    expect((await grantsOf(a)).filter((g) => g.permission === 'data.read').map((g) => [g.node, g.onThisStation])).toEqual([[null, true]]);
    expect(await run(a, projectId)).toMatchObject({ ok: true });

    const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const P = app('Point');
    await openPointWorkspace(P.app, join(root, 'point'), archive);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(P.app, join(root, 'point')) });
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token });
    // Poste configuré, non inscrit : accord de l'espace toujours en vigueur.
    expect((await a.call('sync.node')).state).toBe('not-registered');
    expect((await grantsOf(a)).find((g) => g.permission === 'data.read')).toMatchObject({ node: null, onThisStation: true });
    const nodeA = (await a.call('sync.register')).node.node!;

    // Poste inscrit : l'accord de l'espace est inerte ici (à redonner), la permission redevient à accorder.
    expect((await grantsOf(a)).find((g) => g.permission === 'data.read')).toMatchObject({ node: null, onThisStation: false });
    expect(await run(a, projectId)).toMatchObject({ ok: false, error: { code: 'permission' } });
    const detail = await a.call('extensions.grant', { id: ID, grant: readGrant });
    const here = detail.grants.filter((g) => g.revokedAt === null && g.onThisStation);
    expect(here.map((g) => g.node)).toEqual([nodeA]);
    expect(await run(a, projectId)).toMatchObject({ ok: true });
    const ev = a.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.permission_granted' ORDER BY rowid DESC")!;
    expect(JSON.parse(ev.data)).toMatchObject({ node: nodeA });
    // Aucune méthode extensions.* captée : gardées « locales » (motif « declared »), rien n'est envoyé au point.
    const ops = a.requireSession().db.all<{ state: string; reason: string | null }>("SELECT state, reason FROM sync_ops WHERE method LIKE 'extensions.%'");
    expect(ops.length).toBeGreaterThan(0);
    expect(ops.every((o) => o.state === 'local' && o.reason === 'declared')).toBe(true);

    // Poste B qui rejoint (état initial du point : copie de l'espace d'avant l'inscription) : l'extension installée est
    // là ; AUCUN accord n'est copié (tables propres au poste retirées, MC10-N-4), ni au point.
    const B = app('Poste-B');
    const b = B.app;
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: camilleId });
    const nodeB = (await b.call('sync.node')).node!;
    expect(nodeB).not.toBe(nodeA);
    expect((await b.call('extensions.get', { id: ID })).grants).toEqual([]);
    expect(b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM extension_grants')!.n).toBe(0);
    expect(P.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM extension_grants')!.n).toBe(0);
    // État des planifications retiré lui aussi (sans quoi le retrait générique échoue sur sa clé étrangère, E-N2).
    for (const x of [P.app, b]) expect(x.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM extension_schedule_state')!.n).toBe(0);
    // Exécutions et journal des appels propres au poste (R-48, LIV-20261006-1610-N) : gardés sur A, absents du point
    // et du poste qui rejoint (l'exécution d'avant le point en avait laissé).
    const count = (x: BackendApp, t: string) => x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n;
    expect(count(a, 'extension_runs')).toBeGreaterThan(0);
    expect(count(a, 'extension_calls')).toBeGreaterThan(0);
    for (const x of [P.app, b]) for (const t of ['extension_runs', 'extension_calls']) expect(count(x, t), t).toBe(0);
    expect(await run(b, projectId)).toMatchObject({ ok: false, error: { code: 'permission' } });
    // Limite écrite (MC11-N-3, demande N-12) : la TRACE des accords d'avant le point reste dans l'historique commun
    // (`events`, table du noyau copiée par l'état initial) ; elle n'ouvre aucun droit (aucun accord, exécution refusée).
    for (const x of [P.app, b]) {
      const traces = x.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.permission_granted'");
      expect(traces.map((t) => JSON.parse(t.data).permission).sort()).toEqual(['data.read', 'schedule']);
    }
    // Ligne d'accord du nœud A copiée sur B (sauvegarde de A restaurée ailleurs) : inerte sur B.
    const rowA = a.requireSession().db.get<Record<string, unknown>>('SELECT * FROM extension_grants WHERE node = ?', nodeA)!;
    const cols = Object.keys(rowA);
    b.requireSession().db.run(`INSERT INTO extension_grants (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => rowA[c] as never));
    expect((await grantsOf(b)).map((g) => [g.node, g.onThisStation])).toEqual([[nodeA, false]]);
    expect(await run(b, projectId)).toMatchObject({ ok: false, error: { code: 'permission' } });
    // Accord donné sur B : lié au nœud B, sans effet sur A.
    await b.call('extensions.grant', { id: ID, grant: readGrant });
    expect(await run(b, projectId)).toMatchObject({ ok: true });
    expect((await grantsOf(b)).filter((g) => g.onThisStation).map((g) => g.node)).toEqual([nodeB]);
    expect((await grantsOf(a)).map((g) => g.node)).not.toContain(nodeB);
  });

  it('coffre du poste indisponible en mode équipe : aucun accord en vigueur, aucun accord donné, aucun repli', async () => {
    newEnv();
    const A = app('Camille', new MemorySecretStore(false));
    const a = A.app;
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const path = buildCodeExtension(join(root, 'lecture.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant] });
    await a.call('access.enableTeam', { confirm: true });
    expect((await a.call('sync.node')).state).toBe('unavailable');
    expect((await grantsOf(a))[0]).toMatchObject({ node: null, onThisStation: false });
    expect(await run(a, projectId)).toMatchObject({ ok: false, error: { code: 'permission' } });
    await expect(a.call('extensions.grant', { id: ID, grant: readGrant })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('aucun repli') });
  });
});

/**
 * MC10-N-3 : garde de chaque usage d'un accord d'un autre poste. Le nœud de ce poste est simulé par la méthode
 * `sync.node` (remplacée dans le module `sync` de l'essai : « inscrit » sous `N-ICI`, ou en erreur).
 */
describe('accord d’un autre poste : sans effet ici (MC10-N-3)', () => {
  const OTHER = 'N-AUTRE';
  let nodeResult: (() => unknown) | null = null;
  const modules = async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    return BACKEND_MODULES.map((m) =>
      m.id === 'sync'
        ? {
            ...m,
            createHandlers: (ctx: Parameters<NonNullable<typeof m.createHandlers>>[0]) => ({
              ...m.createHandlers!(ctx),
              'sync.node': () => {
                if (!nodeResult) throw new Error('coffre du poste : lecture impossible (essai)');
                return nodeResult();
              },
            }),
          }
        : m,
    );
  };
  async function setupStation() {
    newEnv();
    const a = env!.makeApp({ settingsDir: join(root, 'reglages'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', modules: await modules() });
    const host = new FakeHost();
    registerExtensionHost(a, host);
    nodeResult = () => ({ state: 'registered', node: 'N-ICI', since: null });
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Poste' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const itemId = (await a.call('items.create', { projectId, typeKey: 'action', title: 'Action' })).id;
    return { a, host, projectId, itemId };
  }
  /** Copie d'un accord de ce poste, donnée sur un autre nœud (ligne restaurée d'ailleurs). */
  const cloneToOtherNode = (a: BackendApp, permission: string, extra: Record<string, unknown> = {}) => {
    const db = a.requireSession().db;
    const row = db.get<Record<string, unknown>>("SELECT * FROM extension_grants WHERE extension_id = ? AND permission = 'data.read' AND revoked_at IS NULL", ID)!;
    const values: Record<string, unknown> = { ...row, id: `autre-${permission}`, permission, node: OTHER, ...extra };
    const cols = Object.keys(values);
    db.run(`INSERT INTO extension_grants (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => values[c] as never));
    return values.id as string;
  };

  it('(a) data.apply donné sur un autre poste : aucune écriture appliquée sans confirmation ici ; donné ici : appliquée', async () => {
    const { a, host, projectId, itemId } = await setupStation();
    const path = buildCodeExtension(join(root, 'w.posext'), 'return 1;', { permissions: ['data.read', 'data.write', 'data.apply'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant, { permission: 'data.write', scope: WS }] });
    cloneToOtherNode(a, 'data.apply');
    let rev = 1;
    host.program = async (ctx) => {
      await ctx.call('items.get', { id: itemId });
      return ctx.call('proposals.create', { kind: 'update', itemId, baseRev: rev, title: `v${rev}` });
    };
    const first = await a.call('extensions.run', { id: ID, input: { projectId } });
    expect(first.result).toMatchObject({ ok: true, data: { status: 'pending' } });
    expect((first.result as { data: Record<string, unknown> }).data).not.toHaveProperty('pendingReason');
    expect(first.run.appliedWrites).toBeNull();
    expect((await a.call('items.get', { id: itemId })).title).toBe('Action');
    await a.call('extensions.grant', { id: ID, grant: { permission: 'data.apply', scope: WS } });
    const second = await a.call('extensions.run', { id: ID, input: { projectId } });
    expect(second.result).toMatchObject({ ok: true, data: { status: 'accepted' } });
  });

  it('(b) planification d’un autre poste : rien n’est lancé ici ; (c) panneau d’un autre poste : rien d’affiché ici', async () => {
    const { a, host } = await setupStation();
    const path = buildCodeExtension(join(root, 'p.posext'), 'return 1;', { permissions: ['data.read', 'schedule', 'ui.panel'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant] });
    const scheduleId = cloneToOtherNode(a, 'schedule', { schedule: JSON.stringify({ everyMinutes: 60 }), scope: JSON.stringify(WS) });
    a.requireSession().db.run('INSERT INTO extension_schedule_state (grant_id, next_due_at) VALUES (?, ?)', scheduleId, '2000-01-01T00:00:00.000Z');
    cloneToOtherNode(a, 'ui.panel', { scope: JSON.stringify(WS) });
    const { runScheduledTick } = await import('../../src/backend/modules/extensions/scheduler');
    expect(await runScheduledTick(a, new Date().toISOString())).toEqual({ started: [], skipped: [] });
    expect(host.requests).toEqual([]);
    expect(await a.call('extensions.panels', { placement: 'workspace', projectId: null })).toEqual([]);
    await expect(a.call('extensions.panelAction', { id: ID, placement: 'workspace', projectId: null })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('MC10-N-2 (réaligné CH-86) : rappel réseau d’une exécution passée gardé après l’inscription du poste', async () => {
    const { a, host, projectId, itemId } = await setupStation();
    nodeResult = () => ({ state: 'individual', node: null, since: null });
    // SEC-G-1 (CH-86) : un manifeste déclarant « data.apply » et l'accès au réseau est refusé (constat bloquant) —
    // l'extension déclare seulement les écritures ; l'accord réseau est posé en base PENDANT l'exécution, après
    // l'écriture appliquée (accord en vigueur d'une version installée avant la règle).
    const path = buildCodeExtension(join(root, 'n.posext'), 'return 1;', {
      permissions: ['data.read', 'data.write', 'data.apply'],
    });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', {
      path,
      checksum: i.checksum,
      acceptUnsigned: true,
      grants: [readGrant, { permission: 'data.write', scope: WS }, { permission: 'data.apply', scope: WS }],
    });
    host.program = async (ctx) => {
      await ctx.call('items.get', { id: itemId });
      const r = await ctx.call('proposals.create', { kind: 'update', itemId, baseRev: 1, title: 'Appliquée' });
      const row = a.requireSession().db.get<Record<string, unknown>>("SELECT * FROM extension_grants WHERE extension_id = ? AND permission = 'data.write' AND revoked_at IS NULL", ID)!;
      const values: Record<string, unknown> = { ...row, id: 'net-run', permission: 'network.hosts', granted_at: new Date().toISOString(), hosts: JSON.stringify([{ origin: 'https://api.exemple.org', local: false }]) };
      const cols = Object.keys(values);
      a.requireSession().db.run(`INSERT INTO extension_grants (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => values[c] as never));
      return r;
    };
    const done = await a.call('extensions.run', { id: ID, input: { projectId } });
    expect(done.run.appliedWrites).toMatchObject({ count: 1, networkOrigins: ['https://api.exemple.org'] });
    nodeResult = () => ({ state: 'registered', node: 'N-ICI', since: null });
    const runs = (await a.call('extensions.activity', { id: ID })).runs;
    expect(runs[0]!.appliedWrites).toMatchObject({ count: 1, networkOrigins: ['https://api.exemple.org'] });
  });

  it('E-N3 : inspection — un accord d’un autre poste n’est ni « accordé » ni compté parmi les accords existants', async () => {
    const { a } = await setupStation();
    const v1 = buildCodeExtension(join(root, 'i1.posext'), 'return 1;', { permissions: ['data.read', 'data.write'] });
    const i1 = await a.call('extensions.inspect', { path: v1 });
    await a.call('extensions.install', { path: v1, checksum: i1.checksum, acceptUnsigned: true, grants: [readGrant] });
    cloneToOtherNode(a, 'data.write');
    const v2 = buildCodeExtension(join(root, 'i2.posext'), 'return 2;', { version: '1.1.0', permissions: ['data.read', 'data.write'] });
    const i2 = await a.call('extensions.inspect', { path: v2 });
    // Paquet non signé : reconfirmation exigée ; l'accord d'un autre poste n'est jamais proposé à reconduire.
    expect(i2.permissionRequests.find((r) => r.permission === 'data.write')!.granted).toBe(false);
    expect(i2.existingGrants.map((g) => [g.permission, g.node])).toEqual([['data.read', 'N-ICI']]);
    // MC12-N-1 : sans reconfirmation (même paquet, identique), la règle « accordé » est seule en jeu : l'accord de ce
    // poste est dit accordé, celui de l'autre poste ne l'est pas.
    const same = await a.call('extensions.inspect', { path: v1 });
    expect(same.grantsNeedReconfirmation).toBe(false);
    expect(same.permissionRequests.map((r) => [r.permission, r.granted])).toEqual([
      ['data.read', true],
      ['data.write', false],
    ]);
  });

  it('E-N4 : exécution sur un poste inscrit : son nœud est enregistré', async () => {
    const { a, host, projectId } = await setupStation();
    const path = buildCodeExtension(join(root, 'e.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant] });
    host.program = async (ctx) => ctx.call('projects.get', { projectId });
    const r = await a.call('extensions.run', { id: ID, input: { projectId } });
    expect(r.result).toMatchObject({ ok: true });
    expect(a.requireSession().db.get<{ node: string | null }>('SELECT node FROM extension_runs WHERE id = ?', r.run.id)!.node).toBe('N-ICI');
  });

  it('R-48 : portées des tables d’extensions (L0 de K) : contrôle sans problème ; chaque table du module a une portée ou est propre au poste', async () => {
    newEnv();
    const a = app('Camille').app;
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const db = a.requireSession().db;
    const columnsOf = (t: string) => {
      const cols = db.all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name);
      return cols.length ? cols : null;
    };
    const report = checkTableScopes(a.modules, columnsOf);
    expect(report.problems.filter((p) => p.module === 'extensions')).toEqual([]);
    expect(report.unscoped.filter((u) => u.module === 'extensions')).toEqual([]);
    const station = new Set(extensionsModule.replication?.stationTables ?? []);
    const scoped = new Set(Object.keys(extensionsModule.tableScopes ?? {}));
    expect([...station].sort()).toEqual(['extension_calls', 'extension_grants', 'extension_runs', 'extension_schedule_state']);
    expect(Object.values(extensionsModule.tableScopes ?? {}).every((sc) => sc.kind === 'workspace')).toBe(true);
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND (name = 'extensions' OR name LIKE 'extension\\_%' ESCAPE '\\') ORDER BY name").map((r) => r.name);
    expect(tables.length).toBeGreaterThanOrEqual(8);
    for (const t of tables) expect(station.has(t) !== scoped.has(t), `${t} : une portée ou propre au poste, pas les deux ni aucune`).toBe(true);
    // Dans l'autre sens (MC88-N-5) : chaque table déclarée (portée ou propre au poste) existe dans la base.
    for (const t of [...station, ...scoped]) expect(tables, t).toContain(t);

    // Trace (MC88-N-1) : le journal des appels reste non modifiable dans la base (`extension_calls_no_update`).
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const path = buildCodeExtension(join(root, 'trace.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant] });
    expect(await run(a, projectId)).toMatchObject({ ok: true });
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM extension_calls')!.n).toBeGreaterThan(0);
    expect(() => db.run("UPDATE extension_calls SET message = 'modifié'")).toThrow(/IMMUTABLE: un appel tracé ne se modifie pas/);
  });

  it('MC88-N-1b (extensions.0008, K-L1a) : « aucune suppression » rétabli — DELETE direct refusé sur accords, exécutions et appels', async () => {
    newEnv();
    const a = app('Camille').app;
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const db = a.requireSession().db;
    // Lignes réelles : accord donné à l'installation, exécution et appel tracés par une vraie exécution.
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const path = buildCodeExtension(join(root, 'imm.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant] });
    expect(await run(a, projectId)).toMatchObject({ ok: true });
    for (const t of ['extension_grants', 'extension_runs', 'extension_calls']) expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n, t).toBeGreaterThan(0);
    const trig = (name: string) => db.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?`, name)?.sql ?? null;
    expect(trig('extension_grants_no_delete')).toMatch(/BEFORE DELETE/);
    expect(trig('extension_runs_no_delete')).toMatch(/BEFORE DELETE/);
    expect(trig('extension_calls_no_delete')).toMatch(/BEFORE DELETE/);
    expect(() => db.run('DELETE FROM extension_grants')).toThrow(/IMMUTABLE: un accord de permission ne se supprime pas/);
    expect(() => db.run('DELETE FROM extension_runs')).toThrow(/IMMUTABLE: une exécution tracée ne se supprime pas/);
    expect(() => db.run('DELETE FROM extension_calls')).toThrow(/IMMUTABLE: un appel tracé ne se supprime pas/);
    // L'état des planifications n'a jamais eu de déclencheur « aucune suppression » : inchangé.
    expect(trig('extension_schedule_state_no_delete')).toBeNull();
  });

  it('trace (MC88-N-1) : aucun code ne supprime une exécution, un appel, un accord ni un état de planification hors du retrait générique', () => {
    // Essai statique : aucune instruction de suppression nommant ces tables dans `src` ; le seul retrait est le retrait
    // générique des données propres au poste (`sync/station.ts`, `DELETE FROM ${t}` sur les tables déclarées).
    const stationTablesOfN = ['extension_runs', 'extension_calls', 'extension_grants', 'extension_schedule_state'];
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const f = join(dir, e.name);
        if (e.isDirectory()) walk(f);
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(f);
      }
    };
    walk(join(__dirname, '../../src'));
    expect(files.length).toBeGreaterThan(100);
    const offenders = files.filter((f) => {
      const text = readFileSync(f, 'utf8');
      return stationTablesOfN.some((t) => new RegExp(`DELETE\\s+FROM\\s+["'\`]?${t}\\b`, 'i').test(text));
    });
    expect(offenders).toEqual([]);
    // Les suppressions génériques par nom de table variable restent cantonnées au module de synchronisation de K.
    const generic = files.filter((f) => /DELETE\s+FROM\s+\$\{/.test(readFileSync(f, 'utf8'))).map((f) => f.replace(/\\/g, '/').replace(/^.*\/src\//, 'src/')).sort();
    // `reduced.ts` : retrait par portée sur la copie d'état initial servie (R-48, lot L1) — même geste encadré que
    // `station.ts` (transaction unique, déclencheurs levés/recréés, clés étrangères contrôlées, jamais sur l'espace du point).
    // `realign.ts` (lot L2-c) : dépendantes orphelines des tables propres retirées dans la copie préparée fermée
    // (même encadrement : transaction unique, déclencheurs levés puis recréés, rupture hors tables propres = refus).
    // `projectfile/update.ts` (F3, mise à jour d'un projet présent) : retrait des lignes du seul projet que l'état commun d'un
    // relais désigne comme retirées chez l'autre poste, dans la transaction unique de `planUpdate` / `writeUpdate`, jamais sur les
    // tables d'extensions ni sur les données propres au poste (essais `f3-mise-a-jour*`). Passage accordé par ORCH le 2026-10-30.
    expect(generic).toEqual(['src/backend/modules/projectfile/update.ts', 'src/backend/modules/sync/contents.ts', 'src/backend/modules/sync/realign.ts', 'src/backend/modules/sync/reduced.ts', 'src/backend/modules/sync/station.ts']);
  });

  it('(d) erreur de sync.node : jamais traitée comme le mode individuel — aucun accord en vigueur, aucun accord donné', async () => {
    const { a, host, projectId } = await setupStation();
    nodeResult = () => ({ state: 'individual', node: null, since: null });
    const path = buildCodeExtension(join(root, 'r.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant] });
    host.program = async (ctx) => ctx.call('projects.get', { projectId });
    expect((await a.call('extensions.run', { id: ID, input: { projectId } })).result).toMatchObject({ ok: true });
    nodeResult = null; // sync.node échoue désormais
    expect((await grantsOf(a))[0]).toMatchObject({ node: null, onThisStation: false });
    expect((await a.call('extensions.run', { id: ID, input: { projectId } })).result).toMatchObject({ ok: false, error: { code: 'permission' } });
    await expect(a.call('extensions.grant', { id: ID, grant: { permission: 'data.read', scope: { kind: 'project', projectId } } })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('aucun repli') });
  });
});
