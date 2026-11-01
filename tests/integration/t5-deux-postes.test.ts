/**
 * T5a, étape 1 — `board.moveCards`, `label.setOnCards` et la suite de copie d'une carte sur deux postes et un point réels, en processus
 * (UC-42 ; même harnais que `t4-deux-postes`). Postes simulés dans un seul processus : jamais deux PC. Preuves : les opérations
 * arrivent à l'identique (octet pour octet, événements compris) ; la suite de copie (`items.create`, rangement, `label.attach`,
 * `checklist.add`) se rejoue identique ; une opération forgée reçue est refusée **en entier**, sans arrêter la file ; une concurrence
 * légitime (colonne d'arrivée archivée, carte supprimée entre l'origine et le rejeu) s'applique sans refus, état identique.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { planCopyRanks } from '../../src/core/domain/card-copy';
import { runCardCopy } from '../../src/renderer/features/projects/views/card-copy-run';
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
/** Copie d'une opération réelle (forme, auteur) dont on remplace les paramètres. */
const forge = (x: BackendApp, from: OpRow, id: string, params: unknown): void => {
  x.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    JSON.stringify(params),
    from.id,
  );
};


const PLACE = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; column_id: string; project_id: string }>(`SELECT item_id, column_id, project_id FROM board_placements ORDER BY item_id, view_key`);
const RANKS = (x: BackendApp) => x.requireSession().db.all<{ id: string; rank: string | null; rev: number; title: string }>(`SELECT id, rank, rev, title FROM items WHERE title <> 'Carte réservée' ORDER BY id`);
const POSES = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; label_id: string; project_id: string }>(`SELECT item_id, label_id, project_id FROM label_assignments ORDER BY item_id, label_id`);
const ENTRIES = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; text: string; position: number }>(`SELECT item_id, text, position FROM checklist_items ORDER BY item_id, position`);
const EVENTS = (x: BackendApp, ...actions: string[]) =>
  x.requireSession().db.all<{ action: string; entity_id: string; data: string }>(`SELECT action, entity_id, data FROM events WHERE action IN (${actions.map(() => '?').join(',')}) ORDER BY seq`, ...actions);
const MOVES = ['board.cardMoved', 'label.attached', 'label.detached'];
const snapshot = (x: BackendApp) => ({ place: PLACE(x), ranks: RANKS(x), poses: POSES(x), entries: ENTRIES(x).map(({ item_id, ...e }) => e), events: EVENTS(x, ...MOVES).map((e) => e.data) });
const equalAll = (w: { a: BackendApp; n: BackendApp; p: BackendApp }, strip: (s: ReturnType<typeof snapshot>) => unknown = (s) => s) => {
  const point = strip(snapshot(w.p));
  expect(strip(snapshot(w.a))).toEqual(point);
  expect(strip(snapshot(w.n))).toEqual(point);
  return point;
};

async function board(w: World) {
  const libre = await w.a.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const libre2 = await w.a.call('projects.create', { name: 'Libre 2', methodKey: 'essai.libre' });
  const secret = await w.a.call('projects.create', { name: 'Réservé', methodKey: 'essai.libre' });
  for (const p of [libre, libre2]) await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
  const col = async (projectId: string, label: string, rank: string) => (await w.a.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label, rank }] })).columns.find((c) => c.label === label)!;
  const todo = await col(libre.id, 'À faire', '00000001V');
  const doing = await col(libre.id, 'En cours', '00000002V');
  const foreign = await col(libre2.id, 'Étrangère', '00000001V');
  const card = async (projectId: string, title: string, typeKey = 'action') => (await w.a.call('items.create', { projectId, typeKey, title }))!;
  const c1 = await card(libre.id, 'Carte 1');
  const c2 = await card(libre.id, 'Carte 2');
  const c3 = await card(libre.id, 'Carte 3');
  await w.a.call('board.placeCard', { itemId: c1.id, viewKey: VIEW, columnId: todo.id, rank: 'a1' });
  await w.a.call('board.placeCard', { itemId: c2.id, viewKey: VIEW, columnId: todo.id, rank: 'a2' });
  await w.a.call('board.placeCard', { itemId: c3.id, viewKey: VIEW, columnId: doing.id, rank: 'b1' });
  const label = (await w.a.call('label.create', { projectId: libre.id, name: 'Urgent', color: 'rouge' })).labels[0]!;
  const foreignLabel = (await w.a.call('label.create', { projectId: libre2.id, name: 'Étrangère', color: 'rouge' })).labels[0]!;
  const cards = { c1, c2, c3, foreign: await card(libre2.id, 'Carte étrangère'), secret: await card(secret.id, 'Carte réservée'), note: await card(libre.id, 'Une note', 'note') };
  await settle(w);
  return { libre, libre2, secret, todo, doing, foreign, label, foreignLabel, cards };
}

const moveCards = (x: BackendApp, projectId: string, cards: { itemId: string; columnId: string; rank: string }[]) => x.call('board.moveCards', { projectId, viewKey: VIEW, cards });

describe('T5a : déplacer et étiqueter des cartes sur deux postes et un point (UC-42)', () => {
  it('moveCards sur A arrive sur N et au point à l’identique (placements, rangs, événements octet pour octet) ; « Annuler » sur N aussi ; la fiche n’a pas changé', async () => {
    const w = await world();
    const { libre, doing, todo, cards } = await board(w);
    const before = await w.n.call('items.get', { id: cards.c1.id });
    await moveCards(w.a, libre.id, [{ itemId: cards.c1.id, columnId: doing.id, rank: 'c1' }, { itemId: cards.c2.id, columnId: doing.id, rank: 'c2' }]);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const point = equalAll(w) as ReturnType<typeof snapshot>;
    expect(point.place.filter((r) => r.column_id === doing.id).map((r) => r.item_id).sort()).toEqual([cards.c1.id, cards.c2.id, cards.c3.id].sort());
    expect(point.events).toHaveLength(2);
    expect({ ...(await w.n.call('items.get', { id: cards.c1.id })), rank: undefined }).toEqual({ ...before, rank: undefined });
    await moveCards(w.n, libre.id, [{ itemId: cards.c1.id, columnId: todo.id, rank: 'a1' }, { itemId: cards.c2.id, columnId: todo.id, rank: 'a2' }]);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    equalAll(w);
    expect(RANKS(w.a).find((r) => r.id === cards.c1.id)!.rank).toBe('a1');
  }, 300_000);

  it('setOnCards (poser, enlever) arrive à l’identique ; le même geste écrit sur A et sur N avant synchronisation est idempotent', async () => {
    const w = await world();
    const { libre, label, cards } = await board(w);
    await w.a.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [cards.c1.id, cards.c2.id], attached: true });
    await w.n.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [cards.c1.id], attached: true });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const point = equalAll(w, (s) => ({ poses: s.poses })) as { poses: unknown[] };
    expect(point.poses).toHaveLength(2);
    await w.n.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [cards.c1.id, cards.c2.id], attached: false });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(POSES(x)).toEqual([]);
  }, 300_000);

  it('la suite de copie d’une carte (création, rangement, étiquette, cases) se rejoue à l’identique sur N et au point', async () => {
    const w = await world();
    const { libre, label, cards, todo } = await board(w);
    await w.a.call('label.attach', { itemId: cards.c1.id, labelId: label.id });
    for (const text of ['Premier', 'Second']) await w.a.call('checklist.add', { itemId: cards.c1.id, text });
    await settle(w);
    const def = (await w.a.call('methods.get', { key: 'essai.libre', version: (await w.a.call('projects.get', { id: libre.id })).project.methodVersion })).definition as MethodDefinition;
    const type = def.objectTypes.find((t) => t.key === 'action')!;
    const item = await w.a.call('items.get', { id: cards.c1.id });
    const plan = planCopyRanks([{ id: cards.c1.id, rank: 'a1' }, { id: cards.c2.id, rank: 'a2' }], [cards.c1.id]).get(cards.c1.id)!;
    const result = await runCardCopy((m, p) => (w.a.call as (m: string, p: unknown) => Promise<unknown>)(m, p), item, type, { viewKey: VIEW, columnId: todo.id, rank: plan }, { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, placeCard: true, reorder: true });
    expect(result.failures).toEqual([]);
    expect(result).toMatchObject({ placed: true, labelsDone: 1, entriesDone: 2 });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const copyId = result.item!.id;
    equalAll(w);
    expect(POSES(w.n).filter((p) => p.item_id === copyId)).toHaveLength(1);
    expect(ENTRIES(w.p).filter((e) => e.item_id === copyId).map((e) => e.text)).toEqual(['Premier', 'Second']);
    expect(PLACE(w.n).find((p) => p.item_id === copyId)!.column_id).toBe(todo.id);
    const ranks = RANKS(w.n);
    const rankById = (id: string): string => ranks.find((r) => r.id === id)?.rank ?? '';
    expect(rankById(cards.c1.id) < rankById(copyId) && rankById(copyId) < rankById(cards.c2.id)).toBe(true);
  }, 300_000);
});

/* ------------------------------------------------------------------------------------ Opérations forgées */

describe('T5a : opérations forgées reçues (leçon 2 de l’audit croisé)', () => {
  it('moveCards forgée : refusée en entier chez le point et chez le second poste, sans arrêter la file', async () => {
    const w = await world();
    const { libre, libre2, doing, foreign, cards } = await board(w);
    await moveCards(w.n, libre.id, [{ itemId: cards.c2.id, columnId: doing.id, rank: 'm1' }]);
    await settle(w);
    const template = opsOf(w.n, 'board.moveCards').at(-1)!;
    const before = snapshot(w.p);
    const good = { itemId: cards.c1.id, columnId: doing.id, rank: 'm2' };
    const many = Array.from({ length: 501 }, () => good);
    const forgeries: [string, unknown][] = [
      ['op-forgee-autre-projet', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: cards.foreign.id, columnId: doing.id, rank: 'm3' }] }],
      ['op-forgee-melee', { projectId: libre.id, viewKey: VIEW, cards: [good, { itemId: cards.foreign.id, columnId: doing.id, rank: 'm3' }] }],
      ['op-forgee-reservee', { projectId: libre.id, viewKey: VIEW, cards: [good, { itemId: cards.secret.id, columnId: doing.id, rank: 'm3' }] }],
      ['op-forgee-colonne-etrangere', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: cards.c1.id, columnId: foreign.id, rank: 'm3' }] }],
      ['op-forgee-colonne-etrangere-melee', { projectId: libre.id, viewKey: VIEW, cards: [good, { itemId: cards.c3.id, columnId: foreign.id, rank: 'm3' }] }],
      ['op-forgee-projet-etranger', { projectId: libre2.id, viewKey: VIEW, cards: [good] }],
      ['op-forgee-vue', { projectId: libre.id, viewKey: 'liste', cards: [good] }],
      ['op-forgee-type', { projectId: libre.id, viewKey: VIEW, cards: [good, { itemId: cards.note.id, columnId: doing.id, rank: 'm3' }] }],
      ['op-forgee-proto', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: '__proto__', columnId: doing.id, rank: 'm3' }] }],
      ['op-forgee-longue', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: 'x'.repeat(10_000), columnId: doing.id, rank: 'm3' }] }],
      ['op-forgee-rang', { projectId: libre.id, viewKey: VIEW, cards: [{ ...good, rank: 'é!' }] }],
      ['op-forgee-501', { projectId: libre.id, viewKey: VIEW, cards: many }],
      ['op-forgee-objet', { projectId: libre.id, viewKey: VIEW, cards: good }],
      ['op-forgee-cle', { projectId: libre.id, viewKey: VIEW, cards: [{ ...good, extra: true }] }],
    ];
    for (const [id, params] of forgeries) forge(w.n, template, id, params);
    const after = await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les opérations forgées' });
    await settle(w);
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE id = ?`, after.id)).toHaveLength(1);
    for (const x of [w.a, w.n, w.p]) {
      expect(PLACE(x)).toEqual(before.place);
      expect(RANKS(x).filter((r) => r.title !== 'Après les opérations forgées')).toEqual(before.ranks);
    }
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('board.moveCards');
  }, 300_000);

  it('setOnCards forgée et suite de copie forgée : étiquette ou carte d’un autre projet glissée dans la suite, refusée en entier', async () => {
    const w = await world();
    const { libre, label, foreignLabel, cards } = await board(w);
    await w.n.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [cards.c3.id], attached: true });
    await w.n.call('label.attach', { itemId: cards.c1.id, labelId: label.id });
    await w.n.call('checklist.add', { itemId: cards.c3.id, text: 'Une case' });
    await settle(w);
    const set = opsOf(w.n, 'label.setOnCards').at(-1)!;
    const attach = opsOf(w.n, 'label.attach').at(-1)!;
    const add = opsOf(w.n, 'checklist.add').at(-1)!;
    const before = snapshot(w.p);
    forge(w.n, set, 'op-forgee-pose-etrangere', { projectId: libre.id, labelId: foreignLabel.id, itemIds: [cards.c1.id], attached: true });
    forge(w.n, set, 'op-forgee-pose-melee', { projectId: libre.id, labelId: label.id, itemIds: [cards.c1.id, cards.foreign.id], attached: true });
    forge(w.n, set, 'op-forgee-pose-reservee', { projectId: libre.id, labelId: label.id, itemIds: [cards.c1.id, cards.secret.id], attached: true });
    forge(w.n, set, 'op-forgee-pose-501', { projectId: libre.id, labelId: label.id, itemIds: Array.from({ length: 501 }, () => cards.c1.id), attached: true });
    forge(w.n, set, 'op-forgee-pose-proto', { projectId: libre.id, labelId: label.id, itemIds: ['__proto__'], attached: true });
    forge(w.n, attach, 'op-forgee-suite-etiquette', { itemId: cards.c1.id, labelId: foreignLabel.id });
    forge(w.n, attach, 'op-forgee-suite-carte', { itemId: cards.foreign.id, labelId: label.id });
    forge(w.n, add, 'op-forgee-suite-case', { itemId: '__proto__', text: 'x' });
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les poses forgées' });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(POSES(x)).toEqual(before.poses);
      expect(ENTRIES(x).map(({ item_id, ...e }) => e)).toEqual(before.entries);
    }
    expect(w.n.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Après les poses forgées')).toHaveLength(1);
  }, 300_000);
});

/* ------------------------------------------------------------------------------------ Concurrence légitime */

describe('T5a : concurrence légitime (choix de forme 6)', () => {
  it('la colonne d’arrivée est archivée sur A pendant que N déplace des cartes vers elle : le rejeu s’applique sans refus, état identique', async () => {
    const w = await world();
    const { libre, cards } = await board(w);
    const [x] = (await w.a.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'Bientôt archivée', rank: '00000003V' }] })).columns.filter((c) => c.label === 'Bientôt archivée');
    await settle(w);
    await w.a.call('board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id: x!.id });
    await moveCards(w.n, libre.id, [{ itemId: cards.c1.id, columnId: x!.id, rank: 'n1' }]);
    await settle(w);
    await noConflict(w);
    for (const y of [w.a, w.n, w.p]) expect(failedHere(y)).toEqual([]);
    for (const y of [w.a, w.n, w.p]) expect(refusedHere(y)).toEqual([]);
    equalAll(w);
  }, 300_000);

  it('une carte supprimée sur A pendant que N la déplace : le rejeu ne refuse rien, aucun poste n’échoue', async () => {
    const w = await world();
    const { libre, doing, cards } = await board(w);
    const g = await w.a.call('items.get', { id: cards.c2.id });
    await w.a.call('items.delete', { id: cards.c2.id, rev: g.rev });
    await sync(w.a); // le point connaît la suppression avant l'opération de N : N la rejouera sur une carte supprimée
    await moveCards(w.n, libre.id, [{ itemId: cards.c2.id, columnId: doing.id, rank: 'n2' }, { itemId: cards.c1.id, columnId: doing.id, rank: 'n1' }]);
    await settle(w);
    for (const y of [w.a, w.n, w.p]) {
      expect(failedHere(y)).toEqual([]);
      expect(refusedHere(y)).toEqual([]);
    }
    for (const y of [w.a, w.n, w.p]) expect(PLACE(y).find((r) => r.item_id === cards.c1.id)!.column_id).toBe(doing.id);
    // Convergence : la carte supprimée n'a, sur aucun poste, de placement ni de rang nés de ce déplacement.
    equalAll(w);
  }, 300_000);

  it('une carte supprimée sur A pendant que N lui pose une étiquette : le rejeu ne refuse rien, les trois postes convergent', async () => {
    const w = await world();
    const { libre, label, cards } = await board(w);
    const g = await w.a.call('items.get', { id: cards.c2.id });
    await w.a.call('items.delete', { id: cards.c2.id, rev: g.rev });
    await sync(w.a);
    await w.n.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [cards.c2.id, cards.c1.id], attached: true });
    await settle(w);
    for (const y of [w.a, w.n, w.p]) {
      expect(failedHere(y)).toEqual([]);
      expect(refusedHere(y)).toEqual([]);
    }
    equalAll(w);
    expect(POSES(w.p).map((r) => r.item_id).sort()).toEqual([cards.c1.id, cards.c2.id].sort());
  }, 300_000);
});
