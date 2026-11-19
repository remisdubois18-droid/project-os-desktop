/**
 * BAO-5, relance 1 — « ni capté ni rejoué », prouvé sur deux postes et un point réels, en processus (forme de
 * `checklists-deux-postes`). Sur le poste A : un taux, une affectation à deux personnes, et un élément créé (lui, répliqué). Après
 * synchronisation :
 *   - les écritures `resources.*` restent « local / declared » au journal de A (`sync_ops` : jamais en attente d'envoi, aucun numéro
 *     du point) ; aucune n'est reçue au point ni sur le poste N (`sync_received`) ;
 *   - les trois tables du module restent vides au point et sur N ; aucun événement `resource_*` n'y arrive ;
 *   - l'élément, lui, est arrivé sur N : la synchronisation a bien eu lieu ;
 *   - N ne lit ni part ni taux pour cet élément, et sa charge est celle du champ « personne » (limite écrite au guide) ;
 *   - rien n'est en échec ni réaligné, et les données de A sont intactes.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const METHOD = pilotageSimpleMethod();
const TABLES = ['resources_rates', 'resources_assignments', 'resources_known_people'];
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

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}
const db = (x: BackendApp) => x.requireSession().db;
const rowsOf = (x: BackendApp, table: string) => db(x).get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n;
const localOps = (x: BackendApp) => db(x).all<{ method: string; state: string; reason: string | null; point_seq: number | null }>("SELECT method, state, reason, point_seq FROM sync_ops WHERE method LIKE 'resources.%' ORDER BY local_seq");
const LOCAL = ['resources.setRate', 'resources.setRate', 'resources.assign'].map((method) => ({ method, state: 'local', reason: 'declared', point_seq: null }));
const resourceReceived = (x: BackendApp) => db(x).all<{ method: string }>("SELECT method FROM sync_received WHERE method LIKE 'resources.%'");
const resourceEvents = (x: BackendApp) => db(x).get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind LIKE 'resource\\_%' ESCAPE '\\'")!.n;
const failed = (x: BackendApp) => db(x).all<{ method: string; error: string }>("SELECT method, error FROM sync_received WHERE outcome = 'failed'");
const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(run.realigned ?? false).toBe(false);
  expect(failed(x)).toEqual([]);
};

describe('BAO-5 relance 1 — taux et affectations sur deux postes et un point', () => {
  it('ni captés ni rejoués : rien ne quitte le poste A, rien n’arrive au point ni sur le poste N ; l’élément, lui, est répliqué', async () => {
    env = testEnv();
    const root = env.root;
    const a = app('A');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: METHOD });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const nina = await a.call('access.createAccount', { name: 'Nina' });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
    const n = app('N');
    await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
    await n.call('access.selectAccount', { accountId: nina.id });

    // Sur A : un projet partagé, un élément, deux personnes, deux taux, une affectation à deux.
    const project = await a.call('projects.create', { name: 'Projet partagé', methodKey: METHOD.key, fields: {} });
    await a.call('access.shareProject', { projectId: project.id, accountId: nina.id, level: 'write' });
    const item = await a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Marie Durand', charge: 10, echeance: '2026-10-07' } });
    const person = async (name: string) => (await a.call('people.add', { name })).people.find((x) => x.name === name)!.id;
    const marie = await person('Marie Durand');
    const paul = await person('Paul Petit');
    await a.call('resources.setRate', { personId: marie, amount: 457, currency: '€', unit: 'j' });
    await a.call('resources.setRate', { personId: paul, amount: 311, currency: '€', unit: 'j' });
    await a.call('resources.assign', { projectId: project.id, itemId: item.id, parts: [{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }] });
    expect(TABLES.map((t) => rowsOf(a, t))).toEqual([2, 2, 2]);
    expect(resourceEvents(a)).toBe(3);
    // Rien n'est capté pour l'envoi : le journal local de A note les trois écritures « local / declared » (jamais « pending »,
    // aucun numéro du point), alors que l'élément, lui, part.
    expect(localOps(a)).toEqual(LOCAL);
    expect(db(a).all<{ method: string }>("SELECT method FROM sync_ops WHERE method = 'items.create'")).toHaveLength(1);

    for (const x of [a, n, a, n]) await sync(x);

    // L'élément est arrivé sur N et au point : la synchronisation a bien eu lieu.
    expect((await n.call('items.get', { id: item.id })).title).toBe('Serveurs');
    expect(db(p).get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE id = ?', item.id)!.n).toBe(1);
    // Rien n'est rejoué : ni opération reçue, ni ligne, ni événement du module, au point comme sur N.
    for (const x of [p, n]) {
      expect(resourceReceived(x)).toEqual([]);
      expect(localOps(x)).toEqual([]);
      expect(TABLES.map((t) => rowsOf(x, t))).toEqual([0, 0, 0]);
      expect(resourceEvents(x)).toBe(0);
      const everything = JSON.stringify(db(x).all("SELECT changes, data FROM events WHERE entity_kind NOT IN ('method')"));
      for (const text of ['Marie Durand 60 %', 'Taux de Marie']) expect(everything, text).not.toContain(text);
    }
    expect(localOps(a)).toEqual(LOCAL);
    expect(db(a).get<{ n: number }>("SELECT COUNT(*) AS n FROM sync_ops WHERE state IN ('pending', 'open')")!.n).toBe(0);
    // Sur N : ni part ni taux ; la charge est celle du champ « personne » (limite écrite au guide).
    const seen = await n.call('resources.project', { projectId: project.id });
    expect(seen.items.map((i) => [i.title, i.parts, i.rest])).toEqual([['Serveurs', [], 100]]);
    expect(seen.loads.map((l) => [l.name, l.load])).toEqual([['Marie Durand', 10]]);
    expect((await n.call('finance.workload', { projectId: project.id })).resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 10]]);
    // Sur A : rien n'a bougé.
    expect(TABLES.map((t) => rowsOf(a, t))).toEqual([2, 2, 2]);
    expect((await a.call('finance.workload', { projectId: project.id })).resources.map((r) => [r.resource, r.total])).toEqual([['Marie Durand', 6], ['Paul Petit', 4]]);
  }, 120_000);
});
