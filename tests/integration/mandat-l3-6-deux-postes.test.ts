/**
 * Tranche l3-6 (D-293 Q28) : le choix « déplacer une carte change son statut » sur deux postes et un point réels, en processus (même
 * harnais que `t4-colonne-accueil-deux-postes`). Postes simulés dans un seul processus : jamais deux PC. Preuves : le choix est rejoué en
 * valeur absolue (deux réponses croisées convergent vers une seule ligne) ; un projet « Oui » sur A, avec un changement de statut et un
 * rangement (le geste du dépôt), converge sur N et au point ; un poste qui a archivé entre-temps la colonne-statut applique le choix reçu
 * sans refus. Essai écrit avant le code (rouge sur la base).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { L36_KEY, methodeL36 } from '../fixtures/mandat-l3-6/methode';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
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

const VIEW = 'tableau_taches';
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);

function app(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: BACKEND_MODULES,
  });
}

const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const refusedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string }>(`SELECT method FROM sync_ops WHERE state = 'refused'`);

async function world() {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: methodeL36() });
  const claire = (await a.call('access.enableTeam', { confirm: true, accountName: 'Claire' })).currentAccount!;
  const marie = await a.call('access.createAccount', { name: 'Marie Martin' });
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
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: claire.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: marie.id, bootstrapToken: BOOT })).token;
  const n = app('N');
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: marie.id });
  const projet = await a.call('projects.create', { name: 'Refonte du site', methodKey: L36_KEY });
  await a.call('access.shareProject', { projectId: projet.id, accountId: marie.id, level: 'write' });
  const t1 = await a.call('items.create', { projectId: projet.id, typeKey: 'tache', title: 'Maquette' });
  const w = { a, p, n, projet, t1 };
  await settle(w);
  return w;
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  return run;
};
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};
const CHOICE = (x: BackendApp) => x.requireSession().db.all<{ project_id: string; follows_status: number }>('SELECT project_id, follows_status FROM board_status_choice ORDER BY project_id');
const STATE = (x: BackendApp) => x.requireSession().db.all('SELECT id, state, rev, rank FROM items ORDER BY id');
const PLACED = (x: BackendApp) => x.requireSession().db.all('SELECT item_id, column_id FROM board_placements ORDER BY item_id');
const same = (w: { a: BackendApp; n: BackendApp; p: BackendApp }, read: (x: BackendApp) => unknown) => {
  const point = read(w.p);
  expect(read(w.a)).toEqual(point);
  expect(read(w.n)).toEqual(point);
  return point;
};
const clean = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
  for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
  for (const x of [w.a, w.n]) expect(refusedHere(x)).toEqual([]);
};

describe('l3-6 : le choix sur deux postes et un point', () => {
  it('le choix de A arrive sur N et au point ; deux réponses croisées convergent vers une seule ligne', async () => {
    const w = await world();
    await call(w.a, 'board.setStatusChoice', { projectId: w.projet.id, followsStatus: true });
    await settle(w);
    clean(w);
    expect(same(w, CHOICE)).toEqual([{ project_id: w.projet.id, follows_status: 1 }]);
    expect((await call(w.n, 'board.get', { projectId: w.projet.id, viewKey: VIEW })).statusChoice).toMatchObject({ followsStatus: true, setBy: 'Claire' });
    await call(w.a, 'board.setStatusChoice', { projectId: w.projet.id, followsStatus: false });
    await call(w.n, 'board.setStatusChoice', { projectId: w.projet.id, followsStatus: true });
    await settle(w);
    clean(w);
    expect(same(w, CHOICE)).toHaveLength(1);
  }, 300_000);

  it('projet « Oui » sur A : le statut changé par un dépôt (statut puis rangement) converge sur N et au point', async () => {
    const w = await world();
    await call(w.a, 'board.setStatusChoice', { projectId: w.projet.id, followsStatus: true });
    const board = await call(w.a, 'board.get', { projectId: w.projet.id, viewKey: VIEW });
    const enCours = board.statusColumns.find((c: { stateKey: string }) => c.stateKey === 'en_cours').columnId;
    const moved = await w.a.call('items.transition', { id: w.t1.id, rev: w.t1.rev, to: 'en_cours', rank: 'M' });
    await call(w.a, 'board.placeCard', { itemId: moved.id, viewKey: VIEW, columnId: enCours });
    await settle(w);
    clean(w);
    same(w, STATE);
    expect(same(w, PLACED)).toEqual([{ item_id: w.t1.id, column_id: enCours }]);
    expect((await w.n.call('items.get', { id: w.t1.id })).state).toBe('en_cours');
  }, 300_000);

  it('N a archivé la colonne-statut avant de recevoir le choix : appliqué sans refus', async () => {
    const w = await world();
    const board = await call(w.n, 'board.get', { projectId: w.projet.id, viewKey: VIEW });
    const bloquee = board.statusColumns.find((c: { stateKey: string }) => c.stateKey === 'bloquee').columnId;
    await call(w.n, 'board.archiveColumn', { projectId: w.projet.id, viewKey: VIEW, id: bloquee });
    await call(w.a, 'board.setStatusChoice', { projectId: w.projet.id, followsStatus: true });
    await settle(w);
    clean(w);
    expect(same(w, CHOICE)).toEqual([{ project_id: w.projet.id, follows_status: 1 }]);
  }, 300_000);
});
