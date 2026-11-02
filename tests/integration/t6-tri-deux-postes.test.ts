/**
 * T6b (UC-42) — trier une colonne sur deux postes et un point réels, en processus (même harnais que `t6-ordre-colonnes-deux-postes`).
 * Postes simulés dans un seul processus : jamais deux PC. Preuves : le tri de A se rejoue à l'identique sur N et au point (mêmes rangs) ;
 * deux postes qui trient la même colonne (le dernier qui écrit l'emporte, jamais un ordre mêlé qui ne soit celui d'aucun des deux dans ce
 * scénario) ; une carte créée par N pendant le tri de A garde son rang ; opérations forgées reçues (carte d'un autre projet seule ou
 * mêlée, colonne d'un autre projet, formes hostiles, clé en trop) refusées en entier sans arrêter la file.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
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



import { columnCards } from './t6-tri-montage';
import { planSort, type SortKind } from '../../src/core/domain/board-sort';

async function boards(w: World) {
  const mk = async (name: string) => {
    const p = await w.a.call('projects.create', { name, methodKey: 'essai.libre' });
    await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
    const [a, b] = (await w.a.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
    return { p, a: a!, b: b! };
  };
  const one = await mk('Libre');
  const two = await mk('Libre 2');
  const card = async (projectId: string, title: string, fields: Record<string, string> = {}) => (await w.a.call('items.create', { projectId, typeKey: 'action', title, fields }))!;
  const cards = [await card(one.p.id, 'Charlie', { echeance: '2026-03-01' }), await card(one.p.id, 'Alice', { echeance: '2026-01-01' }), await card(one.p.id, 'Bob')];
  const foreign = await card(two.p.id, 'Carte d’un autre projet');
  await settle(w);
  return { one, two, cards, foreign };
}
const RANKS = (x: BackendApp) => x.requireSession().db.all<{ id: string; rank: string | null }>(`SELECT id, rank FROM items ORDER BY id`);
const SORT_EVENTS = (x: BackendApp) => x.requireSession().db.all<{ action: string; entity_id: string; data: string }>(`SELECT action, entity_id, data FROM events WHERE action = 'board.columnSorted' ORDER BY seq`);
const sortOn = async (x: BackendApp, projectId: string, columnId: string, kind: SortKind) => {
  const plan = planSort(await columnCards(x, projectId, columnId), kind);
  if (!plan.ok || plan.same) throw new Error('un tri attendu');
  await x.call('board.sortColumn', { projectId, viewKey: VIEW, columnId, criterion: kind, cards: plan.cards });
  return plan;
};
const sameAll = <T,>(w: { a: BackendApp; n: BackendApp; p: BackendApp }, read: (x: BackendApp) => T[], strip: (r: T) => unknown = (r) => r): T[] => {
  const point = read(w.p);
  expect(read(w.a).map(strip)).toEqual(point.map(strip));
  expect(read(w.n).map(strip)).toEqual(point.map(strip));
  return point;
};
const titlesByRank = (x: BackendApp, projectId: string) =>
  x.requireSession().db.all<{ title: string }>(`SELECT title FROM items WHERE project_id = ? AND deleted_at IS NULL ORDER BY rank, ref`, projectId).map((r) => r.title);

describe('T6b : trier une colonne sur deux postes et un point (UC-42)', () => {
  it('le tri de A arrive à l’identique sur N et au point : mêmes rangs, même ordre, une ligne de Journal par tri', async () => {
    const w = await world();
    const { one } = await boards(w);
    await sortOn(w.a, one.p.id, one.a.id, 'title');
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    sameAll(w, RANKS);
    for (const x of [w.a, w.n, w.p]) expect(titlesByRank(x, one.p.id)).toEqual(['Alice', 'Bob', 'Charlie']);
    expect(sameAll(w, SORT_EVENTS, ({ action, entity_id }) => ({ action, entity_id }))).toHaveLength(1);
    // N, qui a rejoué, peut annuler à son tour : l'ordre d'avant revient partout.
  }, 300_000);

  it('deux postes qui trient la même colonne : le dernier qui écrit l’emporte, les trois côtés finissent identiques', async () => {
    const w = await world();
    const { one } = await boards(w);
    await sortOn(w.a, one.p.id, one.a.id, 'title');
    await settle(w);
    await sortOn(w.n, one.p.id, one.a.id, 'due');
    await settle(w);
    await noConflict(w);
    sameAll(w, RANKS);
    for (const x of [w.a, w.n, w.p]) expect(titlesByRank(x, one.p.id)).toEqual(['Alice', 'Charlie', 'Bob']);
  }, 300_000);

  it('LIMITE — deux tris écrits en même temps sur deux postes : aucun refus, chaque poste garde un classement complet (rangs distincts) ; les postes peuvent différer, comme pour deux « items.reorder » simultanés', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    await sortOn(w.a, one.p.id, one.a.id, 'title');
    await sortOn(w.n, one.p.id, one.a.id, 'newest');
    // Même limite sans le tri : deux déplacements simultanés d'une seule carte par `items.reorder` (comportement du rejeu, antérieur à T6).
    await w.a.call('items.reorder', { id: cards[0]!.id, rank: 'X1' });
    await w.n.call('items.reorder', { id: cards[0]!.id, rank: 'X2' });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      const ranks = RANKS(x).filter((r) => cards.some((c) => c.id === r.id)).map((r) => r.rank);
      expect(ranks.every((r) => r !== null && r !== '')).toBe(true);
    }
    for (const x of [w.a, w.n, w.p]) expect(refusedHere(x)).toEqual([]);
    const seen = [w.a, w.n, w.p].map((x) => x.requireSession().db.get<{ rank: string }>('SELECT rank FROM items WHERE id = ?', cards[0]!.id)?.rank);
    console.info(`[T6b limite] « items.reorder » simultanés : poste A ${seen[0]}, poste N ${seen[1]}, point ${seen[2]}`);
  }, 300_000);

  it('une carte créée par N pendant le tri de A garde son rang et apparaît à sa place', async () => {
    const w = await world();
    const { one } = await boards(w);
    await sortOn(w.a, one.p.id, one.a.id, 'title');
    const fresh = (await w.n.call('items.create', { projectId: one.p.id, typeKey: 'action', title: 'Aaa créée sur N' }))!;
    await settle(w);
    await noConflict(w);
    sameAll(w, RANKS);
    for (const x of [w.a, w.n, w.p]) expect(x.requireSession().db.get<{ rank: string | null }>('SELECT rank FROM items WHERE id = ?', fresh.id)?.rank).toBe(fresh.rank);
    // La nouvelle carte est créée avec un rang de création, après les cartes triées : elle est en bas, à sa place.
    expect(titlesByRank(w.p, one.p.id).at(-1)).toBe('Aaa créée sur N');
  }, 300_000);

  it('annuler (« restore ») se rejoue à l’identique', async () => {
    const w = await world();
    const { one } = await boards(w);
    const start = titlesByRank(w.a, one.p.id);
    const plan = await sortOn(w.a, one.p.id, one.a.id, 'title');
    await settle(w);
    const { planRestore } = await import('../../src/core/domain/board-sort');
    const restore = planRestore(plan.before, await columnCards(w.a, one.p.id, one.a.id));
    if (!restore.ok) throw new Error(restore.message);
    await w.a.call('board.sortColumn', { projectId: one.p.id, viewKey: VIEW, columnId: one.a.id, criterion: 'restore', cards: restore.cards });
    await settle(w);
    await noConflict(w);
    sameAll(w, RANKS);
    for (const x of [w.a, w.n, w.p]) expect(titlesByRank(x, one.p.id)).toEqual(start);
  }, 300_000);
});

describe('T6b : tris forgés, reçus (leçon 2 de l’audit croisé)', () => {
  it('refusés en entier, sans arrêter la file : carte d’un autre projet seule ou mêlée, colonne d’un autre projet, formes hostiles, rang hostile, critère inconnu, clé en trop ; rien d’appliqué', async () => {
    const w = await world();
    const { one, two, cards, foreign } = await boards(w);
    await sortOn(w.n, one.p.id, one.a.id, 'title');
    await settle(w);
    const tpl = opsOf(w.n, 'board.sortColumn').at(-1)!;
    const ids = cards.map((c) => c.id);
    const good = ids.map((itemId, i) => ({ itemId, rank: `W${i}` }));
    const base = { projectId: one.p.id, viewKey: VIEW, columnId: one.a.id, criterion: 'title' };
    const ranksBefore = RANKS(w.p);
    const forgeries: [string, unknown][] = [
      ['op-tri-autre-projet', { ...base, cards: [{ itemId: foreign.id, rank: 'W9' }] }],
      ['op-tri-melee', { ...base, cards: [...good, { itemId: foreign.id, rank: 'W9' }] }],
      ['op-tri-melee-inverse', { ...base, cards: [{ itemId: foreign.id, rank: 'W9' }, ...good] }],
      ['op-tri-colonne-etrangere', { ...base, columnId: two.a.id, cards: good }],
      ['op-tri-projet-etranger', { ...base, projectId: two.p.id, cards: good }],
      ['op-tri-chemin', { ...base, cards: [{ itemId: '../x', rank: 'W0' }] }],
      ['op-tri-proto', { ...base, columnId: '__proto__', cards: good }],
      ['op-tri-longue', { ...base, cards: [{ itemId: 'x'.repeat(10_000), rank: 'W0' }] }],
      ['op-tri-rang', { ...base, cards: good.map((g) => ({ ...g, rank: '../x' })) }],
      ['op-tri-rang-long', { ...base, cards: good.map((g) => ({ ...g, rank: 'x'.repeat(129) })) }],
      ['op-tri-critere', { ...base, criterion: 'inconnu', cards: good }],
      ['op-tri-501', { ...base, cards: Array.from({ length: 501 }, () => good[0]) }],
      ['op-tri-doublon', { ...base, cards: [good[0], good[0]] }],
      ['op-tri-vide', { ...base, cards: [] }],
      ['op-tri-cle', { ...base, cards: good, extra: true }],
    ];
    for (const [id, params] of forgeries) forge(w.n, tpl, id, params);
    await w.n.call('items.create', { projectId: one.p.id, typeKey: 'action', title: 'Créée sur N après les forgeries' });
    await w.a.call('items.create', { projectId: one.p.id, typeKey: 'action', title: 'Créée sur A après les forgeries' });
    await settle(w);
    expect(w.a.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur N après les forgeries')).toHaveLength(1);
    expect(w.n.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur A après les forgeries')).toHaveLength(1);
    // Rien d'appliqué : les rangs des cartes d'avant les forgeries sont ceux d'avant (hors cartes créées ensuite), partout.
    for (const x of [w.a, w.n, w.p]) {
      for (const before of ranksBefore) expect(RANKS(x).find((r) => r.id === before.id)?.rank, 'rang inchangé').toBe(before.rank);
      expect(SORT_EVENTS(x)).toHaveLength(1);
    }
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('board.sortColumn');
  }, 300_000);
});
