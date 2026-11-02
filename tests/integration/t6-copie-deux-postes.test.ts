/**
 * T6c (UC-42) — copier une colonne sur deux postes et un point réels, en processus (même harnais que `t6-ordre-colonnes-deux-postes`).
 * Postes simulés dans un seul processus : jamais deux PC. Preuves : la colonne copiée (et ses cartes copiées, « avec ses cartes ») a **les mêmes
 * identifiants** (forme UUID), le même nom, le même rang et la même limite sur A, sur N et au point ; deux copies de la même colonne sur deux
 * postes donnent deux colonnes, identiques partout, sans conflit ; copies forgées reçues (source d'un autre projet, nom, rang et clé hostiles)
 * refusées en entier sans arrêter la file. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { rowScopesOf, scopedLookup } from '../../src/backend/modules/sync/scopes';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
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

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): BackendApp {
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => m.createHandlers!(ctx) } : m));
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: wrapped,
  });
}

/** Lignes de la table de l'archive, **sans heures** de ligne. */
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const refusedHere = (x: BackendApp) => x.requireSession().db.all<{ id: string; method: string; reason: string | null }>(`SELECT id, method, reason FROM sync_ops WHERE state = 'refused'`);
const VIEW = 'kanban';

async function publishFree(a: BackendApp, key: string, withKanban: boolean): Promise<void> {
  const draft = await a.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (!withKanban) def.views = def.views.filter((v) => v.kind !== 'kanban');
  if (!def.objectTypes.some((t) => t.key === 'note')) def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
  await a.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await a.call('methods.publish', { key, version: draft.version });
}

async function world(modulesN: readonly BackendModule[] = BACKEND_MODULES) {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await publishFree(a, 'essai.libre', true);
  await publishFree(a, 'essai.sansvue', false);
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
  const n = app('N', modulesN);
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n, nina };
}
type World = Awaited<ReturnType<typeof world>>;

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  expect(run.realigned ?? false).toBe(false);
  return run;
};
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};
const noConflict = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
};

interface OpRow {
  id: string;
  method: string;
  params: string | null;
}
const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method, params FROM sync_ops WHERE method = ? ORDER BY rowid', method);
const forge = (x: BackendApp, from: OpRow, id: string, params: unknown): void => {
  x.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    JSON.stringify(params),
    from.id,
  );
};





import { columnCards, copyLikeTheScreen } from './t6-tri-montage';

async function boards(w: World) {
  const mk = async (name: string) => {
    const p = await w.a.call('projects.create', { name, methodKey: 'essai.libre' });
    await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
    const [a, b] = (await w.a.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
    return { p, a: a!, b: b! };
  };
  const one = await mk('Libre');
  const two = await mk('Libre 2');
  const card = async (projectId: string, title: string) => (await w.a.call('items.create', { projectId, typeKey: 'action', title }))!;
  const cards = [await card(one.p.id, 'Charlie'), await card(one.p.id, 'Alice'), await card(one.p.id, 'Bob')];
  await w.a.call('board.setLimit', { projectId: one.p.id, viewKey: VIEW, columnKey: one.a.id, limit: 5 });
  await settle(w);
  return { one, two, cards };
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COLUMNS = (x: BackendApp) => x.requireSession().db.all<{ id: string; project_id: string; label: string; rank: string }>(`SELECT id, project_id, label, rank FROM board_columns ORDER BY id`);
const LIMITS = (x: BackendApp) => x.requireSession().db.all<{ project_id: string; column_key: string; max_cards: number }>(`SELECT project_id, column_key, max_cards FROM board_limits ORDER BY project_id, column_key`);
const ITEMS = (x: BackendApp) => x.requireSession().db.all<{ id: string; title: string; rank: string | null }>(`SELECT id, title, rank FROM items ORDER BY id`);
const PLACED = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; column_id: string }>(`SELECT item_id, column_id FROM board_placements ORDER BY item_id`);
const COPY_EVENTS = (x: BackendApp) => x.requireSession().db.all<{ action: string; entity_id: string }>(`SELECT action, entity_id FROM events WHERE action = 'board.columnCopied' ORDER BY seq`);
const sameAll = <T,>(w: { a: BackendApp; n: BackendApp; p: BackendApp }, read: (x: BackendApp) => T[], strip: (r: T) => unknown = (r) => r): T[] => {
  const point = read(w.p);
  expect(read(w.a).map(strip)).toEqual(point.map(strip));
  expect(read(w.n).map(strip)).toEqual(point.map(strip));
  return point;
};

describe('T6c : copier une colonne sur deux postes et un point (UC-42)', () => {
  it('la colonne copiée arrive à l’identique : même identifiant (UUID), même nom, même rang, même limite ; une ligne de Journal', async () => {
    const w = await world();
    const { one } = await boards(w);
    const { id } = await copyLikeTheScreen(w.a, one.p.id, one.a.id, false);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const rows = sameAll(w, COLUMNS);
    expect(rows.find((r) => r.id === id)).toMatchObject({ label: 'Copie de À faire', project_id: one.p.id });
    expect(UUID.test(id)).toBe(true);
    expect(sameAll(w, LIMITS).filter((l) => l.column_key === id)).toEqual([{ project_id: one.p.id, column_key: id, max_cards: 5 }]);
    expect(sameAll(w, COPY_EVENTS)).toHaveLength(1);
  }, 300_000);

  it('« avec ses cartes » : la colonne et les cartes copiées ont les mêmes identifiants des deux côtés, le même rang et le même rangement', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const { id, results } = await copyLikeTheScreen(w.a, one.p.id, one.a.id, true);
    expect(results.every((r) => r.item && r.failures.length === 0)).toBe(true);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    sameAll(w, COLUMNS);
    sameAll(w, ITEMS);
    sameAll(w, PLACED);
    const copied = (await columnCards(w.n, one.p.id, id)).map((c) => c.title).sort();
    expect(copied).toEqual(['Alice', 'Bob', 'Charlie']);
    for (const r of results) expect(UUID.test(r.item!.id)).toBe(true);
    expect(ITEMS(w.p)).toHaveLength(cards.length * 2);
  }, 300_000);

  it('deux copies de la même colonne, une par poste : deux colonnes, identiques partout, sans conflit', async () => {
    const w = await world();
    const { one } = await boards(w);
    const a = await copyLikeTheScreen(w.a, one.p.id, one.a.id, false, undefined, 'Copie de A');
    const n = await copyLikeTheScreen(w.n, one.p.id, one.a.id, false, undefined, 'Copie de N');
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    sameAll(w, COLUMNS);
    expect(a.id).not.toBe(n.id);
    expect(COLUMNS(w.p).filter((c) => c.project_id === one.p.id)).toHaveLength(4);
  }, 300_000);
});

describe('T6c : copies forgées, reçues (leçon 2 de l’audit croisé)', () => {
  it('refusées en entier, sans arrêter la file : source d’un autre projet, forme hostile, nom hostile, rang hostile, clé en trop ; rien d’appliqué', async () => {
    const w = await world();
    const { one, two } = await boards(w);
    await copyLikeTheScreen(w.n, one.p.id, one.a.id, false);
    await settle(w);
    const tpl = opsOf(w.n, 'board.copyColumn').at(-1)!;
    const columnsBefore = COLUMNS(w.p);
    const good = { projectId: one.p.id, viewKey: VIEW, sourceId: one.a.id, label: 'Forgée', rank: '00000009V' };
    const forgeries: [string, unknown][] = [
      ['op-copie-autre-projet', { ...good, sourceId: two.a.id }],
      ['op-copie-projet-etranger', { ...good, projectId: two.p.id }],
      ['op-copie-chemin', { ...good, sourceId: '../x' }],
      ['op-copie-proto', { ...good, sourceId: '__proto__' }],
      ['op-copie-longue', { ...good, sourceId: 'x'.repeat(10_000) }],
      ['op-copie-nom-vide', { ...good, label: '' }],
      ['op-copie-nom-saut', { ...good, label: 'Deux\nlignes' }],
      ['op-copie-nom-long', { ...good, label: 'x'.repeat(61) }],
      ['op-copie-rang', { ...good, rank: '../x' }],
      ['op-copie-rang-long', { ...good, rank: 'x'.repeat(129) }],
      ['op-copie-cle', { ...good, extra: true }],
    ];
    for (const [id, params] of forgeries) forge(w.n, tpl, id, params);
    await w.n.call('items.create', { projectId: one.p.id, typeKey: 'action', title: 'Créée sur N après les forgeries' });
    await w.a.call('items.create', { projectId: one.p.id, typeKey: 'action', title: 'Créée sur A après les forgeries' });
    await settle(w);
    expect(w.a.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur N après les forgeries')).toHaveLength(1);
    expect(w.n.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur A après les forgeries')).toHaveLength(1);
    for (const x of [w.a, w.n, w.p]) {
      expect(COLUMNS(x).filter((c) => c.label === 'Forgée')).toEqual([]);
      for (const before of columnsBefore) expect(COLUMNS(x).find((c) => c.id === before.id)).toEqual(before);
      expect(COPY_EVENTS(x)).toHaveLength(1);
    }
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('board.copyColumn');
  }, 300_000);
});
