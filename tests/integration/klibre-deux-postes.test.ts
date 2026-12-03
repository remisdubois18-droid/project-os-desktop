/**
 * K-LIBRE, étape 2 (UC-42) — colonnes libres sur deux postes et un point réels, en processus (harnais de
 * `d1b-colonnes-deux-postes` et `d2a-limite-deux-postes`). Postes simulés dans un seul processus : jamais deux PC.
 *
 * Les lignes sont comparées **sans leurs colonnes d'heure** (le rejeu ne les reproduit pas à la milliseconde), sauf celles de
 * la migration `boards.0004_free_columns`, comparées **heures comprises**. Preuves : deux copies de la même base migrées
 * séparément ont les mêmes lignes ; une opération de colonne faite sur A après sa migration arrive sur N à l'identique ;
 * projet neuf créé sur A, colonnes de départ arrivées avec les mêmes identifiants ; A change l'étape d'une carte pendant que N
 * la déplace (deux tables distinctes, aucun conflit) ; cas croisés du retrait sur un tableau à étapes ; R-ANCIEN ;
 * opérations forgées ; **versions mixtes** (création de projet) et **bases désynchronisées** : constatés, jamais promis.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { boardsMigrations } from '../../src/backend/modules/boards/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { UUID_PATTERN } from '../../src/core/domain/ids';
import { rankBetween } from '../../src/core/domain/rank';
import { testEnv, type TestEnv } from '../helpers/backend';
import { replayAsOldPost } from './t4-poste-ancien';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const VIEW = 'kanban';
const SIMPLE_STATES = ['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée'];
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const stores = new Map<string, MemorySecretStore>();
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  stores.clear();
  env?.cleanup();
});

/** Le module `boards` d'avant K-LIBRE : à `boards.0003`, sans le crochet des colonnes de départ. */
const OLD_BOARDS: BackendModule = { ...BACKEND_MODULES.find((m) => m.id === 'boards')!, migrations: boardsMigrations.filter((m) => m.id !== 'boards.0004_free_columns'), afterProjectCreate: undefined };
const OLD_MODULES = BACKEND_MODULES.map((m) => (m.id === 'boards' ? OLD_BOARDS : m));

/** Application réelle ; le coffre de jetons est gardé par nom pour qu'un redémarrage retrouve ses jetons. */
function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  if (!stores.has(name)) stores.set(name, new MemorySecretStore());
  const x = env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: stores.get(name)!,
    modules: wrapped,
  });
  return { x, contexts };
}

const COLUMNS = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; project_id: string; view_key: string; label: string; rank: string; created_by: string; updated_by: string }>(
    `SELECT id, project_id, view_key, label, rank, created_by, updated_by FROM board_columns ORDER BY id`,
  );
const PLACEMENTS = (x: BackendApp) =>
  x.requireSession().db.all<{ item_id: string; view_key: string; project_id: string; column_id: string; created_by: string; updated_by: string }>(
    `SELECT item_id, view_key, project_id, column_id, created_by, updated_by FROM board_placements ORDER BY item_id, view_key`,
  );
const LIMITS = (x: BackendApp) => x.requireSession().db.all<{ project_id: string; view_key: string; column_key: string; max_cards: number }>(`SELECT project_id, view_key, column_key, max_cards FROM board_limits ORDER BY project_id, view_key, column_key`);
const ITEMS = (x: BackendApp) => x.requireSession().db.all<{ id: string; rank: string; state: string | null; rev: number }>(`SELECT id, rank, state, rev FROM items ORDER BY id`);
const ALL = (x: BackendApp) => ({ columns: COLUMNS(x), placements: PLACEMENTS(x), limits: LIMITS(x), items: ITEMS(x) });
/** Lignes de la migration (auteur « système »), heures et auteurs compris : les lignes rejouées d'avant, elles, n'ont pas la même milliseconde. */
const RAW = (x: BackendApp) => ({
  columns: x.requireSession().db.all(`SELECT * FROM board_columns ORDER BY id`),
  placements: x.requireSession().db.all(`SELECT * FROM board_placements ORDER BY item_id, view_key`),
  limits: x.requireSession().db.all(`SELECT * FROM board_limits WHERE created_by = 'système' ORDER BY project_id, view_key, column_key`),
});
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

interface World {
  a: BackendApp;
  p: BackendApp;
  n: BackendApp;
  nina: { id: string };
  camille: { id: string };
  url: string;
  port: number;
}

/** Trois postes (A, point, N) ; `modules` choisit la version de chacun (défaut : tous à jour). */
async function world(modules: { a?: readonly BackendModule[]; p?: readonly BackendModule[]; n?: readonly BackendModule[] } = {}): Promise<World> {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A', modules.a);
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const { x: p } = app('Point', modules.p);
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const port = (server!.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const n = app('N', modules.n);
  await n.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n: n.x, nina, camille, url, port };
}

/**
 * Redémarre des postes avec la version à jour (la migration `boards.0004` se joue alors, séparément sur chacun). Un poste
 * non cité reste tel quel (ancienne version).
 */
async function upgrade(w: World, which: ('a' | 'p' | 'n')[], modules: readonly BackendModule[] = BACKEND_MODULES): Promise<void> {
  const root = env.root;
  if (which.includes('p')) {
    server!.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
    authority?.close();
    w.p.dispose();
    const { x: p } = app('Point', modules);
    await openPointWorkspace(p, join(root, 'point'), undefined);
    authority = new PointAuthority(p, join(root, 'point'));
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(w.port, '127.0.0.1', () => r()));
    w.p = p;
  }
  if (which.includes('a')) {
    w.a.dispose();
    const { x } = app('A', modules);
    await x.call('workspace.open', { directory: join(root, 'espaces', 'A') });
    await x.call('access.selectAccount', { accountId: w.camille.id });
    w.a = x;
  }
  if (which.includes('n')) {
    w.n.dispose();
    const { x } = app('N', modules);
    await x.call('workspace.open', { directory: join(root, 'espaces', 'N') });
    await x.call('access.selectAccount', { accountId: w.nina.id });
    w.n = x;
  }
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
const noConflict = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
};
const same = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
  const point = ALL(w.p);
  expect(ALL(w.a)).toEqual(point);
  expect(ALL(w.n)).toEqual(point);
  return point;
};
const noFailure = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
  for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
};

/** Un projet à étapes partagé avec Nina, trois cartes, ses colonnes de départ synchronisées (tout le monde à jour). */
async function board(w: World, options: { suppression?: boolean } = {}) {
  const project = await w.a.call('projects.create', { name: 'Projet à étapes', methodKey: 'builtin.simple' });
  await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
  if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  const cards = [];
  for (const t of ['un', 'deux', 'trois']) cards.push(await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: t }));
  await settle(w);
  const columns = (await w.a.call('board.get', { projectId: project.id, viewKey: VIEW })).columns;
  return { project, cards, columns };
}

describe('K-LIBRE : projet neuf et opérations de colonne sur deux postes à jour (UC-42)', () => {
  it('(b) projet neuf créé sur A : les colonnes de départ arrivent sur N et au point avec les mêmes identifiants ; une colonne ajoutée sur N revient sur A', async () => {
    const w = await world();
    const { project, columns } = await board(w);
    expect(columns.map((c) => c.label)).toEqual(SIMPLE_STATES);
    const point = same(w);
    expect(point.columns).toHaveLength(5);
    for (const c of point.columns) expect(c.id).toMatch(UUID_PATTERN);
    expect((await w.n.call('board.get', { projectId: project.id, viewKey: VIEW })).columns.map((c) => c.id)).toEqual(columns.map((c) => c.id));
    await w.n.call('board.createColumn', { projectId: project.id, viewKey: VIEW, label: 'Revue de Nina', rank: 'zz' });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    expect(same(w).columns).toHaveLength(6);
    expect((await w.a.call('board.get', { projectId: project.id, viewKey: VIEW })).columns.map((c) => c.label)).toEqual([...SIMPLE_STATES, 'Revue de Nina']);
  }, 300_000);

  it('(c) A change l’étape d’une carte (par la fiche) pendant que N la déplace dans une autre colonne : l’étape vient de A, la colonne de N, aucun conflit', async () => {
    const w = await world();
    const { project, cards, columns } = await board(w);
    const done = columns.find((c) => c.label === 'Terminée')!;
    const item = await w.a.call('items.get', { id: cards[0]!.id });
    await w.a.call('items.transition', { id: item.id, rev: item.rev, to: 'en_cours' });
    await w.n.call('board.placeCard', { itemId: item.id, viewKey: VIEW, columnId: done.id });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    const point = same(w);
    expect(point.items.find((i) => i.id === item.id)).toMatchObject({ state: 'en_cours' });
    expect(point.placements).toEqual([expect.objectContaining({ item_id: item.id, column_id: done.id })]);
    for (const x of [w.a, w.n, w.p]) {
      const events = (await x.call('history.list', { projectId: project.id, limit: 200 })).filter((e) => e.entityId === item.id);
      expect(events.filter((e) => e.action === 'transitioned')).toHaveLength(1);
    }
  }, 300_000);

  it('(d) deux colonnes créées en même temps : partout, même ordre ; même colonne renommée sur A et N avant synchronisation : constaté, une écriture suivante ramène les postes ensemble', async () => {
    const w = await world();
    const { project, columns } = await board(w);
    await w.a.call('board.createColumn', { projectId: project.id, viewKey: VIEW, label: 'Idées de Camille', rank: 'K' });
    await w.n.call('board.createColumn', { projectId: project.id, viewKey: VIEW, label: 'Idées de Nina', rank: 'K' });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    expect(same(w).columns).toHaveLength(7);
    const read = async (x: BackendApp) => (await x.call('board.get', { projectId: project.id, viewKey: VIEW })).columns.map((c) => c.label);
    const order = await read(w.p);
    expect(await read(w.a)).toEqual(order);
    expect(await read(w.n)).toEqual(order);
    const col = columns[1]!;
    await w.a.call('board.updateColumn', { projectId: project.id, id: col.id, label: 'Écrit par A' });
    await w.n.call('board.updateColumn', { projectId: project.id, id: col.id, label: 'Écrit par N' });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    const held = (x: BackendApp) => COLUMNS(x).find((c) => c.id === col.id)!.label;
    for (const x of [w.a, w.n, w.p]) expect(['Écrit par A', 'Écrit par N']).toContain(held(x));
    await w.a.call('board.updateColumn', { projectId: project.id, id: col.id, label: 'Écrit une dernière fois' });
    await settle(w);
    expect([held(w.a), held(w.n), held(w.p)]).toEqual(Array(3).fill('Écrit une dernière fois'));
    same(w);
  }, 300_000);

  describe('(e) cas croisés du retrait, sur un tableau à étapes', () => {
    it('A retire « Terminée » (cartes vers « En cours ») pendant que N y place une carte : trois postes identiques, aucune ligne ne vise la colonne retirée', async () => {
      const w = await world();
      const { project, cards, columns } = await board(w);
      const doing = columns.find((c) => c.label === 'En cours')!;
      const done = columns.find((c) => c.label === 'Terminée')!;
      await w.a.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: done.id });
      await settle(w);
      await replayAsOldPost(w.a, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: done.id, destinationId: doing.id, cardIds: [cards[0]!.id] });
      await w.n.call('board.placeCard', { itemId: cards[1]!.id, viewKey: VIEW, columnId: done.id });
      await settle(w);
      await noConflict(w);
      const point = same(w);
      expect(point.columns.map((c) => c.id)).not.toContain(done.id);
      expect(point.placements.every((x) => point.columns.some((c) => c.id === x.column_id))).toBe(true);
      expect(point.placements.find((x) => x.item_id === cards[0]!.id)?.column_id).toBe(doing.id);
      for (const f of [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p)]) expect(f.method).toBe('board.placeCard');
      // aucune carte n'a changé d'étape
      expect(point.items.every((i) => i.state === 'a_faire')).toBe(true);
    }, 300_000);

    it('A retire « Annulée » pendant que N y règle une limite : aucune limite orpheline nulle part, le retrait s’applique', async () => {
      const w = await world();
      const { project, columns } = await board(w);
      const cancelled = columns.find((c) => c.label === 'Annulée')!;
      await replayAsOldPost(w.a, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: cancelled.id, destinationId: columns[0]!.id, cardIds: [] });
      await w.n.call('board.setLimit', { projectId: project.id, viewKey: VIEW, columnKey: cancelled.id, limit: 4 });
      await settle(w);
      await noConflict(w);
      same(w);
      for (const x of [w.a, w.n, w.p]) {
        expect(COLUMNS(x).map((c) => c.id)).not.toContain(cancelled.id);
        expect(LIMITS(x).filter((l) => l.column_key === cancelled.id)).toEqual([]);
      }
      for (const f of [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p)]) expect(f.method).toBe('board.setLimit');
    }, 300_000);

    it('A retire X vers Y pendant que N retire Y : mêmes lignes partout, aucune ligne orpheline', async () => {
      const w = await world();
      const { project, cards, columns } = await board(w);
      const doing = columns.find((c) => c.label === 'En cours')!;
      const done = columns.find((c) => c.label === 'Terminée')!;
      await w.a.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: done.id });
      await settle(w);
      await replayAsOldPost(w.a, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: done.id, destinationId: doing.id, cardIds: [cards[0]!.id] });
      await replayAsOldPost(w.n, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: doing.id, destinationId: columns[0]!.id, cardIds: [] });
      await settle(w);
      await noConflict(w);
      same(w);
      for (const x of [w.a, w.n, w.p]) {
        const state = ALL(x);
        expect(state.placements.every((pl) => state.columns.some((c) => c.id === pl.column_id))).toBe(true);
      }
    }, 300_000);

    it('A retire « En cours » pendant que N la met en première position : le retrait s’applique partout', async () => {
      const w = await world();
      const { project, columns } = await board(w);
      const doing = columns.find((c) => c.label === 'En cours')!;
      await replayAsOldPost(w.a, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: doing.id, destinationId: columns[0]!.id, cardIds: [] });
      await w.n.call('board.updateColumn', { projectId: project.id, id: doing.id, rank: rankBetween(null, columns[0]!.rank) });
      await settle(w);
      await noConflict(w);
      expect(same(w).columns.map((c) => c.id)).not.toContain(doing.id);
      for (const f of [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p)]) expect(f.method).toBe('board.updateColumn');
    }, 300_000);
  });
});

describe('K-LIBRE : migration jouée séparément sur chaque poste (UC-42)', () => {
  /** Espace d'avant : trois postes à l'ancienne version, un projet à étapes déjà rangé, partagé et synchronisé. */
  async function oldWorld() {
    const w = await world({ a: OLD_MODULES, p: OLD_MODULES, n: OLD_MODULES });
    const project = await w.a.call('projects.create', { name: 'Projet à étapes', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    const cards = [];
    for (const t of ['un', 'deux', 'trois']) cards.push(await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: t }));
    for (const [i, to] of [[1, 'en_cours'], [2, 'terminee']] as const) {
      const item = await w.a.call('items.get', { id: cards[i]!.id });
      await w.a.call('items.transition', { id: item.id, rev: item.rev, to });
    }
    await settle(w);
    // Réglages de l'ancien écran (nom, masquage, limite sur une étape) : l'API d'aujourd'hui les refuse (étape 3), ils sont posés tels
    // qu'un poste ancien les aurait écrits, identiques sur les trois postes.
    for (const x of [w.a, w.n, w.p]) {
      const db = x.requireSession().db;
      const row = `'${project.id}', '${VIEW}'`;
      const stamp = `'2026-10-28T10:00:00.000Z', 'Camille', '2026-10-28T10:00:00.000Z', 'Camille'`;
      db.run(`INSERT INTO board_display (project_id, view_key, state_key, label, hidden, rank, merged_into, created_at, created_by, updated_at, updated_by) VALUES (${row}, 'en_cours', 'Je m’en occupe', 0, NULL, NULL, ${stamp})`);
      db.run(`INSERT INTO board_display (project_id, view_key, state_key, label, hidden, rank, merged_into, created_at, created_by, updated_at, updated_by) VALUES (${row}, 'annulee', NULL, 1, NULL, NULL, ${stamp})`);
      db.run(`INSERT INTO board_limits (project_id, view_key, column_key, max_cards, created_at, created_by, updated_at, updated_by) VALUES (${row}, 'en_cours', 3, ${stamp})`);
    }
    for (const x of [w.a, w.n, w.p]) expect(COLUMNS(x)).toEqual([]);
    return { w, project, cards };
  }

  it('(a) deux copies de la même base migrées séparément ont des lignes identiques, heures comprises ; une opération de colonne faite ensuite sur A arrive sur N à l’identique', async () => {
    const { w, project, cards } = await oldWorld();
    await upgrade(w, ['a', 'p', 'n']);
    const migrated = RAW(w.a);
    expect(migrated.columns).toHaveLength(5);
    expect(RAW(w.n)).toEqual(migrated);
    expect(RAW(w.p)).toEqual(migrated);
    expect(migrated.placements).toHaveLength(3);
    expect(migrated.limits).toHaveLength(1); // la limite recopiée sous la clé de la colonne de départ (celle d'origine, rejouée, est comparée plus bas)
    expect(ALL(w.n).limits).toEqual(ALL(w.a).limits);
    expect(ALL(w.n).limits).toHaveLength(2);
    expect((migrated.columns as { label: string }[]).map((c) => c.label).sort()).toEqual([...SIMPLE_STATES.filter((s) => s !== 'En cours'), 'Je m’en occupe'].sort());
    // aucune carte n'a changé d'étape
    expect(ITEMS(w.a).map((i) => i.state)).toEqual(expect.arrayContaining(['a_faire', 'en_cours', 'terminee']));
    // Une opération de colonne sur A, après sa migration : renommer, déplacer, ranger une carte à étapes.
    const state = await w.a.call('board.get', { projectId: project.id, viewKey: VIEW });
    const doing = state.columns.find((c) => c.label === 'Je m’en occupe')!;
    const blocked = state.columns.find((c) => c.label === 'Bloquée')!;
    await w.a.call('board.updateColumn', { projectId: project.id, id: doing.id, label: 'Chez nous' });
    await w.a.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: blocked.id });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    const point = same(w);
    expect(point.columns.find((c) => c.id === doing.id)!.label).toBe('Chez nous');
    expect(point.placements.find((x) => x.item_id === cards[0]!.id)!.column_id).toBe(blocked.id);
    expect(point.items.find((i) => i.id === cards[0]!.id)!.state).toBe('a_faire');
  }, 600_000);

  it('(f) R-ANCIEN : une opération de colonne rejouée sur un poste avant sa migration est reçue non appliquée ici ; migré ensuite, il a les colonnes de départ sans la modification (écrit aux limites)', async () => {
    const { w, project } = await oldWorld();
    await upgrade(w, ['a', 'p']);
    const state = await w.a.call('board.get', { projectId: project.id, viewKey: VIEW });
    const doing = state.columns.find((c) => c.label === 'Je m’en occupe')!;
    await w.a.call('board.updateColumn', { projectId: project.id, id: doing.id, label: 'Chez nous' });
    await sync(w.a);
    const run = await sync(w.n); // N est encore à l'ancienne version : aucune colonne
    expect(run.receivedFailed ?? 0).toBeGreaterThanOrEqual(1);
    expect(COLUMNS(w.n)).toEqual([]);
    await upgrade(w, ['n']);
    await settle(w);
    const label = (x: BackendApp) => COLUMNS(x).find((c) => c.id === doing.id)?.label;
    // Constat : l'opération n'est pas rejouée après la migration de N ; A et le point ont « Chez nous », N a le nom d'avant.
    expect(label(w.a)).toBe('Chez nous');
    expect(label(w.p)).toBe('Chez nous');
    expect(label(w.n)).toBe('Je m’en occupe');
    // Une écriture suivante de la même colonne ramène les trois postes ensemble.
    await w.a.call('board.updateColumn', { projectId: project.id, id: doing.id, label: 'Chez nous, encore' });
    await settle(w);
    expect([label(w.a), label(w.n), label(w.p)]).toEqual(Array(3).fill('Chez nous, encore'));
  }, 600_000);

  it('(i) bases désynchronisées : une carte transitionnée sur A avant sa migration, rejouée sur N après la sienne, n’a pas de placement sur N : constaté, dit aux limites', async () => {
    const w = await world({ a: OLD_MODULES, p: OLD_MODULES, n: OLD_MODULES });
    const project = await w.a.call('projects.create', { name: 'Projet à étapes', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    await settle(w);
    // Avant sa migration, A crée une carte et la fait passer à « En cours » ; rien n'est encore synchronisé.
    const card = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Nouvelle' });
    const item = await w.a.call('items.get', { id: card.id });
    await w.a.call('items.transition', { id: item.id, rev: item.rev, to: 'en_cours' });
    await upgrade(w, ['a', 'p', 'n']);
    await settle(w);
    noFailure(w);
    const placementA = PLACEMENTS(w.a).find((x) => x.item_id === card.id);
    const placementN = PLACEMENTS(w.n).find((x) => x.item_id === card.id);
    const columnsA = await w.a.call('board.get', { projectId: project.id, viewKey: VIEW });
    const columnsN = await w.n.call('board.get', { projectId: project.id, viewKey: VIEW });
    // Constat : l'étape est la même partout ; la colonne affichée peut différer (placement migré sur A seulement).
    for (const x of [w.a, w.n, w.p]) expect(ITEMS(x).find((i) => i.id === card.id)!.state).toBe('en_cours');
    expect(placementA?.column_id).toBe(columnsA.columns.find((c) => c.label === 'En cours')!.id);
    expect(placementN).toBeUndefined();
    const shownN = columnsN.placements.find((x) => x.itemId === card.id)?.columnId ?? columnsN.columns[0]!.id;
    expect(shownN).toBe(columnsN.columns[0]!.id); // « À faire » : la première colonne, sans ligne
    // Un rangement de la carte (ici sur A, vers « Bloquée ») ramène les postes ensemble.
    const blocked = columnsA.columns.find((c) => c.label === 'Bloquée')!;
    await w.a.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: blocked.id });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(PLACEMENTS(x).find((y) => y.item_id === card.id)?.column_id).toBe(blocked.id);
  }, 600_000);
});

describe('K-LIBRE (g) : opérations forgées au point et chez le second poste (leçons 2 et 3)', () => {
  interface OpRow {
    id: string;
    method: string;
    params: string | null;
    created_ids: string;
  }
  const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
  /** Copie d'une opération réelle de `from`, avec d'autres paramètres : file en attente de l'auteur, comme si le poste était trafiqué. */
  const forge = (x: BackendApp, from: OpRow, id: string, params: unknown, createdIds: string[] = []): void => {
    x.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
      id,
      JSON.stringify(params),
      JSON.stringify(createdIds),
      from.id,
    );
  };
  const stateOf = (x: BackendApp, id: string) => {
    const r = x.requireSession().db.get<{ state: string; error: string | null }>('SELECT state, error FROM sync_ops WHERE id = ?', id);
    return r ? { state: r.state, code: r.error ? (JSON.parse(r.error) as { code: string }).code : undefined } : undefined;
  };

  /** Deux projets à étapes : « Partagé » (Nina écrit) et « Privé » (Nina n'y a aucun droit) ; une carte rangée par Nina dans le premier. */
  async function twoProjects(w: World) {
    const shared = await w.a.call('projects.create', { name: 'Partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: shared.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: shared.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    const priv = await w.a.call('projects.create', { name: 'Privé', methodKey: 'builtin.simple' });
    const sharedCard = await w.a.call('items.create', { projectId: shared.id, typeKey: 'action', title: 'Carte partagée' });
    const privCard = await w.a.call('items.create', { projectId: priv.id, typeKey: 'action', title: 'Carte privée' });
    await settle(w);
    const sharedCols = (await w.n.call('board.get', { projectId: shared.id, viewKey: VIEW })).columns;
    const privCols = (await w.a.call('board.get', { projectId: priv.id, viewKey: VIEW })).columns;
    await w.n.call('board.placeCard', { itemId: sharedCard.id, viewKey: VIEW, columnId: sharedCols[1]!.id });
    await settle(w);
    return { shared, priv, sharedCard, privCard, sharedCols, privCols };
  }

  it('carte d’un projet où le compte ne peut pas écrire, colonne d’un autre projet, formes hostiles : refusées partout, rien d’écrit, la file continue', async () => {
    const w = await world();
    const x = await twoProjects(w);
    const template = opsOf(w.n, 'board.placeCard').at(-1)!;
    const before = [ALL(w.a), ALL(w.n), ALL(w.p)];
    const cases: Record<string, Record<string, unknown>> = {
      'carte privée, colonne privée': { itemId: x.privCard.id, viewKey: VIEW, columnId: x.privCols[2]!.id },
      'carte partagée, colonne privée': { itemId: x.sharedCard.id, viewKey: VIEW, columnId: x.privCols[2]!.id },
      'carte privée, colonne partagée': { itemId: x.privCard.id, viewKey: VIEW, columnId: x.sharedCols[2]!.id },
      'vue hostile': { itemId: x.sharedCard.id, viewKey: '../x', columnId: x.sharedCols[2]!.id },
      'colonne hostile': { itemId: x.sharedCard.id, viewKey: VIEW, columnId: '..\\x' },
      'carte hostile': { itemId: '../x', viewKey: VIEW, columnId: x.sharedCols[2]!.id },
    };
    let i = 0;
    for (const [name, params] of Object.entries(cases)) {
      forge(w.n, template, `op-forgee-${++i}`, params);
      void name;
    }
    await w.n.call('sync.syncNow');
    await settle(w);
    for (let k = 1; k <= i; k++) expect(stateOf(w.n, `op-forgee-${k}`), Object.keys(cases)[k - 1]).toMatchObject({ state: 'refused' });
    expect([ALL(w.a), ALL(w.n), ALL(w.p)]).toEqual(before);
    // la file continue : un rangement légitime ensuite voyage
    await w.n.call('board.placeCard', { itemId: x.sharedCard.id, viewKey: VIEW, columnId: x.sharedCols[3]!.id });
    await settle(w);
    expect(PLACEMENTS(w.a).find((p) => p.item_id === x.sharedCard.id)?.column_id).toBe(x.sharedCols[3]!.id);
  }, 600_000);

  it('retrait avec une liste de cartes d’un autre projet : refusé, rien de déplacé', async () => {
    const w = await world();
    const x = await twoProjects(w);
    await w.n.call('board.createColumn', { projectId: x.shared.id, viewKey: VIEW, label: 'Pour le retrait', rank: 'zz' });
    await settle(w);
    const added = (await w.n.call('board.get', { projectId: x.shared.id, viewKey: VIEW })).columns.find((c) => c.label === 'Pour le retrait')!;
    await replayAsOldPost(w.n, 'board.removeColumn', { projectId: x.shared.id, viewKey: VIEW, id: added.id, cardIds: [] });
    await settle(w);
    const template = opsOf(w.n, 'board.removeColumn').at(-1)!;
    await w.n.call('board.createColumn', { projectId: x.shared.id, viewKey: VIEW, label: 'Autre pour le retrait', rank: 'zy' });
    await settle(w);
    const second = (await w.n.call('board.get', { projectId: x.shared.id, viewKey: VIEW })).columns.find((c) => c.label === 'Autre pour le retrait')!;
    const before = [ALL(w.a), ALL(w.n), ALL(w.p)].map((s) => ({ ...s, columns: s.columns.filter((c) => c.id !== second.id) }));
    forge(w.n, template, 'op-forgee-retrait', { projectId: x.shared.id, viewKey: VIEW, id: second.id, destinationId: x.sharedCols[0]!.id, cardIds: [x.privCard.id] });
    await w.n.call('sync.syncNow');
    await settle(w);
    // L'opération est appliquée ou refusée selon la garde du rejeu ; dans tous les cas la carte privée n'est ni placée ni déplacée.
    for (const y of [w.a, w.n, w.p]) expect(PLACEMENTS(y).find((pl) => pl.item_id === x.privCard.id), 'placement de la carte privée').toBeUndefined();
    // Nina ne lit pas le projet privé : sa copie ne contient pas la carte ; les autres la gardent inchangée.
    for (const y of [w.a, w.p]) expect(ITEMS(y).find((i) => i.id === x.privCard.id)).toMatchObject({ state: 'a_faire', rev: 1 });
    expect(ITEMS(w.n).find((i) => i.id === x.privCard.id)).toBeUndefined();
    void before;
  }, 600_000);

  it('leçon 3 : nom de colonne hors bornes (61 signes, vide, blanc) refusé comme à l’origine ; un saut de ligne ou un caractère de contrôle est refusé comme à l’origine (« Demandes » 12, règle adoptée par ORCH)', async () => {
    const w = await world();
    const x = await twoProjects(w);
    await w.n.call('board.createColumn', { projectId: x.shared.id, viewKey: VIEW, label: 'Modèle', rank: 'zz' });
    await settle(w);
    const template = opsOf(w.n, 'board.createColumn').at(-1)!;
    const columnsBefore = COLUMNS(w.p).length;
    const labels: Record<string, string> = { long: 'x'.repeat(61), vide: '', blanc: '    ', 'saut de ligne': 'Deux\nlignes', nul: 'a\u0000b' };
    let i = 0;
    for (const label of Object.values(labels)) forge(w.n, template, `op-forgee-nom-${++i}`, { projectId: x.shared.id, viewKey: VIEW, label, rank: 'zx' }, ['01900000-0000-7000-8000-0000000000aa']);
    await w.n.call('sync.syncNow');
    await settle(w);
    for (let k = 1; k <= i; k++) expect(stateOf(w.n, `op-forgee-nom-${k}`), Object.keys(labels)[k - 1]).toMatchObject({ state: 'refused', code: 'VALIDATION' });
    expect(COLUMNS(w.p)).toHaveLength(columnsBefore);
    // Même refus à l'origine : le nom avec saut de ligne n'a pas été créé, nulle part.
    await expect(w.n.call('board.createColumn', { projectId: x.shared.id, viewKey: VIEW, label: 'Deux\nlignes', rank: 'zw' })).rejects.toBeInstanceOf(Error);
    await settle(w);
    expect(COLUMNS(w.p).some((c) => c.label.includes('\n'))).toBe(false);
    const sharedColumns = (y: BackendApp) => COLUMNS(y).filter((c) => c.project_id === x.shared.id);
    expect(sharedColumns(w.a)).toEqual(sharedColumns(w.p));
    expect(sharedColumns(w.n)).toEqual(sharedColumns(w.p));
  }, 600_000);
});

describe('K-LIBRE (j) : un poste ancien qui règle l’affichage (étape 3)', () => {
  it('board.setDisplay et board.resetDisplay rejoués : stockés sans effet, aucune ligne au Journal, colonnes inchangées partout', async () => {
    const w = await world();
    const shared = await w.a.call('projects.create', { name: 'Partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: shared.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: shared.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    await settle(w);
    await w.n.call('board.createColumn', { projectId: shared.id, viewKey: VIEW, label: 'Modèle', rank: 'zz' });
    await settle(w);
    const db = (x: BackendApp) => x.requireSession().db;
    const stateOf = (x: BackendApp, id: string) => {
      const r = db(x).get<{ state: string }>('SELECT state FROM sync_ops WHERE id = ?', id);
      return r ? { state: r.state } : undefined;
    };
    const template = db(w.n).get<{ id: string }>(`SELECT id FROM sync_ops WHERE method = 'board.createColumn' ORDER BY rowid DESC LIMIT 1`)!;
    const forgeAs = (id: string, method: string, params: unknown) => {
      db(w.n).run(
        `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
         SELECT ?, ?, ?, '[]', base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
        id, method, JSON.stringify(params), template.id,
      );
    };
    const eventsOf = (x: BackendApp) => db(x).all<{ action: string }>(`SELECT action FROM events WHERE project_id = ? AND action LIKE 'board.display%'`, shared.id);
    const columnsBefore = COLUMNS(w.p);
    forgeAs('op-ancien-affichage', 'board.setDisplay', { projectId: shared.id, viewKey: VIEW, stateKey: 'en_cours', label: 'Nom d’un poste ancien', hidden: true });
    await w.n.call('sync.syncNow');
    await settle(w);
    expect(stateOf(w.n, 'op-ancien-affichage')).toMatchObject({ state: 'applied' });
    // L'opération forgée n'a jamais été jouée sur N (qui la file) : A et le point la rejouent, N reste au nom d'avant.
    for (const x of [w.a, w.p]) {
      expect(db(x).all(`SELECT state_key, label, hidden FROM board_display WHERE project_id = ?`, shared.id)).toEqual([{ state_key: 'en_cours', label: 'Nom d’un poste ancien', hidden: 1 }]);
    }
    for (const x of [w.a, w.n, w.p]) {
      expect(eventsOf(x)).toEqual([]);
      expect(COLUMNS(x)).toEqual(columnsBefore);
    }
    forgeAs('op-ancien-remise', 'board.resetDisplay', { projectId: shared.id, viewKey: VIEW });
    await w.n.call('sync.syncNow');
    await settle(w);
    for (const x of [w.a, w.p]) expect(db(x).all(`SELECT state_key FROM board_display WHERE project_id = ?`, shared.id)).toEqual([]);
    for (const x of [w.a, w.n, w.p]) expect(eventsOf(x)).toEqual([]);
    expect((await w.n.call('board.get', { projectId: shared.id, viewKey: VIEW })).display).toEqual([]);
  }, 600_000);
});

describe('K-LIBRE : versions mixtes (h) — création de projet entre un poste migré et un poste pas encore à jour', () => {
  /** Trois postes à l'ancienne version, un projet partagé et synchronisé ; le caller en met à jour une partie. */
  async function mixed(upgraded: ('a' | 'p' | 'n')[]) {
    const w = await world({ a: OLD_MODULES, p: OLD_MODULES, n: OLD_MODULES });
    await settle(w);
    await upgrade(w, upgraded);
    return w;
  }
  const loops = async (w: World) => {
    for (let i = 0; i < 3; i++) {
      await w.a.call('sync.syncNow');
      await w.n.call('sync.syncNow');
    }
  };

  it('(h) poste à jour qui crée (A et le point), poste ancien qui rejoue (N) : projet appliqué sans colonnes ; migré ensuite, N a les MÊMES colonnes de départ (identifiants calculés, décision A d’ORCH)', async () => {
    const w = await mixed(['a', 'p']);
    const project = await w.a.call('projects.create', { name: 'Créé sur un poste à jour', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    await loops(w);
    expect((await w.n.call('projects.list', {})).some((p) => p.id === project.id)).toBe(true);
    expect((await w.n.call('sync.journal')).divergences).toEqual([]);
    expect(failedHere(w.n)).toEqual([]);
    expect(COLUMNS(w.n).filter((c) => c.project_id === project.id)).toEqual([]);
    const of = (x: BackendApp) => COLUMNS(x).filter((c) => c.project_id === project.id);
    expect(of(w.a)).toHaveLength(5);
    expect(of(w.p)).toHaveLength(5);
    // Les identifiants du crochet sont calculés comme ceux de la migration : N, migré à son tour, retrouve les mêmes cinq.
    await upgrade(w, ['n']);
    await settle(w);
    const rows = (x: BackendApp) => of(x).map((c) => ({ id: c.id, label: c.label, rank: c.rank, view_key: c.view_key }));
    expect(rows(w.n)).toHaveLength(5);
    expect(rows(w.n)).toEqual(rows(w.a));
    expect(rows(w.p)).toEqual(rows(w.a));
    for (const c of of(w.a)) expect(c.id).toMatch(UUID_PATTERN);
  }, 600_000);

  it('(h) poste ancien qui crée (A), poste à jour qui rejoue (le point) : la création est appliquée avec cinq colonnes ; A, migré ensuite, retrouve les MÊMES identifiants', async () => {
    const w = await mixed(['p', 'n']);
    const project = await w.a.call('projects.create', { name: 'Créé sur un poste ancien', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    await loops(w);
    expect((await w.a.call('projects.list', {})).some((p) => p.id === project.id)).toBe(true);
    expect((await w.p.call('projects.list', {})).some((p) => p.id === project.id)).toBe(true);
    const ops = w.a.requireSession().db.all<{ state: string; error: string | null }>(`SELECT state, error FROM sync_ops WHERE method = 'projects.create'`);
    expect(ops.map((o) => `${o.state}:${o.error ? (JSON.parse(o.error) as { code: string }).code : ''}`)).toEqual(['applied:']);
    const of = (x: BackendApp) => COLUMNS(x).filter((c) => c.project_id === project.id);
    expect(of(w.a)).toEqual([]);
    expect(of(w.p)).toHaveLength(5);
    await upgrade(w, ['a']);
    await settle(w);
    const rows = (x: BackendApp) => of(x).map((c) => ({ id: c.id, label: c.label, rank: c.rank, view_key: c.view_key }));
    expect(rows(w.a)).toEqual(rows(w.p));
    expect(rows(w.n)).toEqual(rows(w.p));
  }, 600_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * ne retire plus une colonne (`board.removeColumn`, rejeu d'un poste ancien). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : K-LIBRE, second compte en Modification seule', () => {
  it('retirer une colonne (board.removeColumn) : FORBIDDEN, rien d’écrit', async () => {
    const w = await world();
    const { project, columns } = await board(w, { suppression: false });
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    const before = JSON.stringify((await w.n.call('board.get', { projectId: project.id, viewKey: VIEW })).columns);
    await expect(replayAsOldPost(w.n, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: columns[1]!.id, destinationId: columns[0]!.id, cardIds: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    expect(JSON.stringify((await w.n.call('board.get', { projectId: project.id, viewKey: VIEW })).columns)).toBe(before);
    await settle(w);
    for (const x of [w.a, w.n]) expect(JSON.stringify((await x.call('board.get', { projectId: project.id, viewKey: VIEW })).columns)).toBe(before);
  }, 300_000);
});
