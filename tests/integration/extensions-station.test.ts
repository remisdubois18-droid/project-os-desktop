/**
 * Accords propres au poste (EC-46, D3-1, point 5 de la mission 3 ; mission 4 du chantier N) avec un point de
 * synchronisation réel (K) : nœud lu par `sync.node` ; accord donné sur un poste inscrit lié à son nœud ; accord de
 * l'espace inerte sur un poste inscrit ; accords retirés d'un espace rejoint ; ligne d'un autre nœud inerte (copie
 * restaurée ailleurs) ; coffre indisponible : aucun accord, aucun repli.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation, aucun code exécuté).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { grantOnStation, stationProblem } from '../../src/backend/modules/extensions/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const ID = 'exemple.lecture';
let root = '';
const apps: BackendApp[] = [];
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  for (const a of apps.splice(0)) a.dispose();
  if (root) rmSync(root, { recursive: true, force: true });
});

function app(name: string, secrets = new MemorySecretStore()): { app: BackendApp; host: FakeHost } {
  const a = new BackendApp({
    settingsDir: join(root, `reglages-${name}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'espaces'),
    defaultUserName: name,
    secrets,
  });
  apps.push(a);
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
    root = mkdtempSync(join(tmpdir(), 'pos-ext-station-'));
    const A = app('Camille');
    const a = A.app;
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const path = buildCodeExtension(join(root, 'lecture.posext'), 'return 1;', { permissions: ['data.read'] });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [readGrant] });
    // Mode individuel : accord de l'espace, en vigueur.
    expect((await grantsOf(a)).map((g) => [g.node, g.onThisStation])).toEqual([[null, true]]);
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
    expect((await grantsOf(a))[0]).toMatchObject({ node: null, onThisStation: true });
    const nodeA = (await a.call('sync.register')).node.node!;

    // Poste inscrit : l'accord de l'espace est inerte ici (à redonner), la permission redevient à accorder.
    expect((await grantsOf(a))[0]).toMatchObject({ node: null, onThisStation: false });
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
    // là ; l'accord de l'espace copié y est inerte (B est inscrit sous son propre nœud).
    const B = app('Poste-B');
    const b = B.app;
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: camilleId });
    const nodeB = (await b.call('sync.node')).node!;
    expect(nodeB).not.toBe(nodeA);
    expect((await grantsOf(b)).map((g) => [g.node, g.onThisStation])).toEqual([[null, false]]);
    expect(await run(b, projectId)).toMatchObject({ ok: false, error: { code: 'permission' } });
    // Ligne d'accord du nœud A copiée sur B (sauvegarde de A restaurée ailleurs) : inerte sur B.
    const rowA = a.requireSession().db.get<Record<string, unknown>>('SELECT * FROM extension_grants WHERE node = ?', nodeA)!;
    const cols = Object.keys(rowA);
    b.requireSession().db.run(`INSERT INTO extension_grants (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => rowA[c] as never));
    expect((await grantsOf(b)).map((g) => [g.node, g.onThisStation])).toEqual([[null, false], [nodeA, false]]);
    expect(await run(b, projectId)).toMatchObject({ ok: false, error: { code: 'permission' } });
    // Accord donné sur B : lié au nœud B, sans effet sur A.
    await b.call('extensions.grant', { id: ID, grant: readGrant });
    expect(await run(b, projectId)).toMatchObject({ ok: true });
    expect((await grantsOf(b)).filter((g) => g.onThisStation).map((g) => g.node)).toEqual([nodeB]);
    expect((await grantsOf(a)).map((g) => g.node)).not.toContain(nodeB);
  });

  it('coffre du poste indisponible en mode équipe : aucun accord en vigueur, aucun accord donné, aucun repli', async () => {
    root = mkdtempSync(join(tmpdir(), 'pos-ext-station-'));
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
