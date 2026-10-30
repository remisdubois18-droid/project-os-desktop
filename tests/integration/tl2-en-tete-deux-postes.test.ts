/**
 * TL2 — « Ajouter une carte en haut » sur deux postes et un point réels, en processus (UC-16, UC-42 ; harnais de
 * `d1a-ordre-deux-postes`). L'ajout en tête n'écrit rien de neuf : `items.create`, puis `items.reorder` (première colonne) ou
 * `board.placeCard` avec un rang (autres colonnes). Preuves : les deux écritures, rejouées chez un second poste et au point,
 * donnent le même ordre, le même rang et le même rangement ; des opérations **forgées** (carte d'un projet où le compte ne peut pas
 * écrire, colonne d'un autre projet, rang hostile) sont refusées **en entier** au point et chez le second poste, rien n'est rangé,
 * la file continue. Limite assumée : les postes sont simulés dans un seul processus.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { compareItemsByRank, rankBetween } from '../../src/core/domain/rank';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const VIEW = 'kanban';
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

const app = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

interface Row {
  id: string;
  ref: string;
  rank: string;
  state: string;
  rev: number;
}
const ITEMS = (x: BackendApp): Row[] => x.requireSession().db.all<Row>('SELECT id, ref, rank, state, rev FROM items ORDER BY ref COLLATE BINARY');
const PLACEMENTS = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements ORDER BY item_id');
const ALL = (x: BackendApp) => ({ items: ITEMS(x), placements: PLACEMENTS(x) });
const order = (x: BackendApp): string[] => ITEMS(x).map((r) => ({ id: r.id, ref: r.ref, typeKey: 'action', rank: r.rank })).sort(compareItemsByRank).map((r) => r.ref);
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>("SELECT method, error FROM sync_received WHERE outcome = 'failed'");

async function world() {
  env = testEnv();
  const a = app('A');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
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
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n, nina };
}
type World = Awaited<ReturnType<typeof world>>;

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(failedHere(x)).toEqual([]);
};
const settle = async (w: World) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};

describe('TL2 : ajouter une carte en haut, sur deux postes et un point', () => {
  it('création puis mise en tête (première colonne et autre colonne) : même ordre, même rang, même rangement partout', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    for (const t of ['un', 'deux']) await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: t });
    await settle(w);
    const items = (x: BackendApp) => x.call('items.list', { projectId: project.id });
    const cols = (await w.a.call('board.get', { projectId: project.id, viewKey: VIEW })).columns;

    // Première colonne, sur A : créer, puis `items.reorder` avant la première carte de la colonne entière.
    const first = (await items(w.a)).sort(compareItemsByRank)[0]!;
    const made = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'en tête' });
    await w.a.call('items.reorder', { id: made.id, rank: rankBetween(null, first.rank!) });
    await settle(w); // deux postes qui créent en même temps hors ligne se partagent des références : les deux temps sont séparés
    // Autre colonne, sur N : créer, puis `board.placeCard` avec un rang (deux fois : la seconde passe devant la première).
    const m1 = await w.n.call('items.create', { projectId: project.id, typeKey: 'action', title: 'ailleurs' });
    await w.n.call('board.placeCard', { itemId: m1.id, viewKey: VIEW, columnId: cols[1]!.id });
    const m2 = await w.n.call('items.create', { projectId: project.id, typeKey: 'action', title: 'encore' });
    const rank1 = (await items(w.n)).find((i) => i.id === m1.id)!.rank!;
    await w.n.call('board.placeCard', { itemId: m2.id, viewKey: VIEW, columnId: cols[1]!.id, rank: rankBetween(null, rank1) });
    await settle(w);

    for (const x of [w.a, w.n]) expect(ALL(x)).toEqual(ALL(w.p));
    expect(order(w.p)[0]).toBe(made.ref);
    const inColumn = (x: BackendApp, col: string) => order(x).filter((ref) => PLACEMENTS(x).some((p) => p.column_id === col && p.item_id === ITEMS(x).find((r) => r.ref === ref)!.id));
    expect(inColumn(w.p, cols[1]!.id)).toEqual([m2.ref, m1.ref]);
    expect(inColumn(w.n, cols[1]!.id)).toEqual([m2.ref, m1.ref]);
    // Ni l'étape ni la révision d'une carte n'ont changé : le tableau ne fait que ranger (D-66).
    expect(ITEMS(w.p).find((r) => r.ref === made.ref)).toMatchObject({ state: 'a_faire', rev: 1 });
    for (const x of [w.a, w.n, w.p]) expect(await x.call('sync.conflicts', {})).toEqual([]);
  }, 300_000);

  interface OpRow {
    id: string;
    method: string;
  }
  const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method FROM sync_ops WHERE method = ? ORDER BY rowid', method);
  const forge = (x: BackendApp, from: OpRow, id: string, params: unknown): void => {
    x.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT ?, method, ?, '[]', base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
      id,
      JSON.stringify(params),
      from.id,
    );
  };
  const stateOf = (x: BackendApp, id: string) => x.requireSession().db.get<{ state: string }>('SELECT state FROM sync_ops WHERE id = ?', id)?.state;

  it('opérations forgées : carte d’un projet fermé au compte, colonne d’un autre projet, rang hostile : refusées en entier partout, rien de rangé', async () => {
    const w = await world();
    const shared = await w.a.call('projects.create', { name: 'Partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: shared.id, accountId: w.nina.id, level: 'write' });
    const priv = await w.a.call('projects.create', { name: 'Privé', methodKey: 'builtin.simple' });
    const sharedCard = await w.a.call('items.create', { projectId: shared.id, typeKey: 'action', title: 'partagée' });
    const privCard = await w.a.call('items.create', { projectId: priv.id, typeKey: 'action', title: 'privée' });
    await settle(w);
    const sharedCols = (await w.n.call('board.get', { projectId: shared.id, viewKey: VIEW })).columns;
    const privCols = (await w.a.call('board.get', { projectId: priv.id, viewKey: VIEW })).columns;
    // Opérations légitimes de N, qui servent de modèle aux opérations forgées.
    await w.n.call('items.reorder', { id: sharedCard.id, rank: rankBetween(null, (await w.n.call('items.list', { projectId: shared.id }))[0]!.rank!) });
    await w.n.call('board.placeCard', { itemId: sharedCard.id, viewKey: VIEW, columnId: sharedCols[1]!.id, rank: 'm' });
    await settle(w);
    const reorderTemplate = opsOf(w.n, 'items.reorder').at(-1)!;
    const placeTemplate = opsOf(w.n, 'board.placeCard').at(-1)!;
    const before = [ALL(w.a), ALL(w.n), ALL(w.p)];
    const cases: [OpRow, string, Record<string, unknown>][] = [
      [reorderTemplate, 'mise en tête d’une carte d’un projet fermé au compte', { id: privCard.id, rank: 'a' }],
      [reorderTemplate, 'rang hostile', { id: sharedCard.id, rank: "a'; DROP TABLE items;--" }],
      [reorderTemplate, 'carte hostile', { id: '../x', rank: 'a' }],
      [placeTemplate, 'colonne d’un autre projet, avec un rang', { itemId: sharedCard.id, viewKey: VIEW, columnId: privCols[2]!.id, rank: 'a' }],
      [placeTemplate, 'carte d’un projet fermé, colonne partagée, avec un rang', { itemId: privCard.id, viewKey: VIEW, columnId: sharedCols[2]!.id, rank: 'a' }],
      [placeTemplate, 'rang hostile', { itemId: sharedCard.id, viewKey: VIEW, columnId: sharedCols[2]!.id, rank: '../../x' }],
    ];
    let i = 0;
    for (const [tpl, , params] of cases) forge(w.n, tpl, `op-forgee-${++i}`, params);
    await w.n.call('sync.syncNow');
    await settle(w);
    for (let k = 1; k <= i; k++) expect(stateOf(w.n, `op-forgee-${k}`), cases[k - 1]![1]).toBe('refused');
    expect([ALL(w.a), ALL(w.n), ALL(w.p)]).toEqual(before);
    // la file continue : une mise en tête légitime ensuite voyage
    await w.n.call('items.reorder', { id: sharedCard.id, rank: rankBetween(null, (await w.n.call('items.list', { projectId: shared.id }))[0]!.rank!) });
    await settle(w);
    expect(ITEMS(w.a)).toEqual(ITEMS(w.p));
  }, 600_000);
});
