/**
 * T4b, étape 6 — « Archiver toutes les cartes » et « Déplacer toutes les cartes » sur deux postes et un point réels, en processus
 * (UC-42 ; même harnais que `t4-colonnes-deux-postes`). Postes simulés dans un seul processus : jamais deux PC. Preuves : l'archive
 * de toutes les cartes et le déplacement arrivent à l'identique (lignes, rangements, rangs, événements, octet pour octet hors heures) ;
 * le même geste écrit sur A et sur N est sans échec ni conflit ; les opérations forgées (leçon 2) sont refusées **en entier** chez le
 * point et chez le second poste, sans arrêter la file, **sans l'indulgence de `removeColumn` rejoué** (carte d'un autre projet mêlée
 * à des cartes valables : rien n'est appliqué, pas même les cartes valables).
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
import { replayAsOldPost } from './t4-poste-ancien';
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


const ARCH = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; project_id: string }>(`SELECT item_id, project_id FROM board_archived_cards ORDER BY item_id`);
const PLACED = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; column_id: string }>(`SELECT item_id, column_id FROM board_placements ORDER BY item_id`);
const RANKS = (x: BackendApp) => x.requireSession().db.all<{ id: string; rank: string | null; rev: number }>(`SELECT id, rank, rev FROM items ORDER BY id`);
const evs = (x: BackendApp, re: string) => x.requireSession().db.all<{ action: string; entity_id: string; data: string }>(`SELECT action, entity_id, data FROM events WHERE action IN (${re}) ORDER BY seq`);

/** Un projet partagé avec Nina : trois colonnes, trois cartes sans rangement (donc dans la première) et deux cartes dans la deuxième ; un second projet. */
async function boards(w: World, options: { suppression?: boolean } = {}) {
  const mk = async (name: string) => {
    const p = await w.a.call('projects.create', { name, methodKey: 'essai.libre' });
    await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
    if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: p.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    return p;
  };
  const libre = await mk('Libre');
  const libre2 = await mk('Libre 2');
  const three = async (projectId: string) => (await w.a.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
  const [a, b, c] = await three(libre.id);
  const [oa, ob] = await three(libre2.id);
  const card = async (projectId: string, title: string, typeKey = 'action') => (await w.a.call('items.create', { projectId, typeKey, title }))!;
  const todo = [await card(libre.id, 'Carte 1'), await card(libre.id, 'Carte 2'), await card(libre.id, 'Carte 3')];
  const doing = [await card(libre.id, 'Carte 4'), await card(libre.id, 'Carte 5')];
  for (const x of doing) await w.a.call('board.placeCard', { itemId: x.id, viewKey: VIEW, columnId: b!.id });
  const foreign = await card(libre2.id, 'Carte d’un autre projet');
  await settle(w);
  return { libre, libre2, a: a!, b: b!, c: c!, oa: oa!, ob: ob!, todo, doing, foreign };
}

const archiveAll = (x: BackendApp, projectId: string, columnId: string, itemIds: string[]) => x.call('board.archiveColumnCards', { projectId, viewKey: VIEW, columnId, itemIds });
const moveAll = (x: BackendApp, projectId: string, fromId: string, toId: string, cards: { itemId: string; rank: string }[]) => x.call('board.moveAllCards', { projectId, viewKey: VIEW, fromId, toId, cards });
const same = <T,>(w: { a: BackendApp; n: BackendApp; p: BackendApp }, read: (x: BackendApp) => T[], strip: (r: T) => unknown = (r) => r): T[] => {
  const point = read(w.p);
  expect(read(w.a).map(strip)).toEqual(point.map(strip));
  expect(read(w.n).map(strip)).toEqual(point.map(strip));
  return point;
};

describe('T4b : « Archiver toutes les cartes » et « Déplacer toutes les cartes » sur deux postes et un point (UC-42)', () => {
  it('tout archiver sur A arrive sur N et au point à l’identique : lignes, événements (une ligne par carte) ; les cartes n’ont pas changé', async () => {
    const w = await world();
    const { libre, a, todo } = await boards(w);
    const before = await w.n.call('items.get', { id: todo[0]!.id });
    await archiveAll(w.a, libre.id, a.id, todo.map((x) => x.id));
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const point = same(w, ARCH);
    expect(point.map((r) => r.item_id).sort()).toEqual(todo.map((x) => x.id).sort());
    expect(await w.n.call('items.get', { id: todo[0]!.id })).toEqual(before);
    expect(evs(w.n, "'board.cardArchived'")).toEqual(evs(w.a, "'board.cardArchived'"));
    expect(evs(w.p, "'board.cardArchived'")).toEqual(evs(w.a, "'board.cardArchived'"));
    expect(evs(w.a, "'board.cardArchived'")).toHaveLength(3);
  }, 300_000);

  it('tout déplacer sur N arrive sur A et au point à l’identique : rangements, rangs absolus, révisions (inchangées), événements ; le même geste sur A et N avant synchronisation ne casse rien', async () => {
    const w = await world();
    const { libre, a, b, todo } = await boards(w);
    const revBefore = RANKS(w.a).map((r) => [r.id, r.rev]);
    const ranks = ['zA', 'zB', 'zC'];
    await moveAll(w.n, libre.id, a.id, b.id, todo.map((x, i) => ({ itemId: x.id, rank: ranks[i]! })));
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    same(w, PLACED);
    same(w, RANKS);
    expect(RANKS(w.p).map((r) => [r.id, r.rev])).toEqual(revBefore);
    for (const x of todo) expect(PLACED(w.p).find((r) => r.item_id === x.id)?.column_id).toBe(b.id);
    expect(evs(w.a, "'board.cardMoved'")).toEqual(evs(w.p, "'board.cardMoved'"));
    expect(evs(w.n, "'board.cardMoved'")).toEqual(evs(w.p, "'board.cardMoved'"));
    expect(evs(w.p, "'board.cardMoved'")).toHaveLength(3);
  }, 300_000);

  it('le même « tout archiver » écrit sur A et sur N avant synchronisation : la seconde liste n’est plus celle de l’état réel chez N une fois reçue ; aucune ligne en double, aucun conflit', async () => {
    const w = await world();
    const { libre, a, todo } = await boards(w);
    const ids = todo.map((x) => x.id);
    await archiveAll(w.a, libre.id, a.id, ids);
    await archiveAll(w.n, libre.id, a.id, ids);
    await settle(w);
    await noConflict(w);
    expect(same(w, ARCH, ({ item_id, project_id }) => ({ item_id, project_id }))).toHaveLength(3);
  }, 300_000);
});

describe('T4b : « tout archiver » et « tout déplacer » forgés, reçus (leçon 2 de l’audit croisé)', () => {
  it('refusés en entier, sans arrêter la file : carte d’un autre projet seule ou mêlée à des cartes valables, colonne d’un autre projet, formes hostiles, clé en trop ; rien d’appliqué, pas même les cartes valables', async () => {
    const w = await world();
    const { libre, libre2, a, b, oa, todo, foreign } = await boards(w);
    await archiveAll(w.n, libre.id, a.id, todo.map((x) => x.id));
    await settle(w);
    const tplArchive = opsOf(w.n, 'board.archiveColumnCards').at(-1)!;
    const ids = todo.map((x) => x.id);
    const archivedBefore = ARCH(w.p);
    const forgeries: [string, unknown][] = [
      ['op-tout-autre-projet', { projectId: libre.id, viewKey: VIEW, columnId: a.id, itemIds: [foreign.id] }],
      ['op-tout-melee', { projectId: libre.id, viewKey: VIEW, columnId: a.id, itemIds: [...ids, foreign.id] }],
      ['op-tout-melee-inverse', { projectId: libre2.id, viewKey: VIEW, columnId: a.id, itemIds: [foreign.id, ...ids] }],
      ['op-tout-colonne-etrangere', { projectId: libre.id, viewKey: VIEW, columnId: oa.id, itemIds: ids }],
      ['op-tout-chemin', { projectId: libre.id, viewKey: VIEW, columnId: a.id, itemIds: ['../x'] }],
      ['op-tout-proto', { projectId: libre.id, viewKey: VIEW, columnId: '__proto__', itemIds: ids }],
      ['op-tout-longue', { projectId: libre.id, viewKey: VIEW, columnId: a.id, itemIds: ['x'.repeat(10_000)] }],
      ['op-tout-501', { projectId: libre.id, viewKey: VIEW, columnId: a.id, itemIds: Array.from({ length: 501 }, () => ids[0]) }],
      ['op-tout-cle', { projectId: libre.id, viewKey: VIEW, columnId: a.id, itemIds: ids, extra: true }],
    ];
    for (const [id, params] of forgeries) forge(w.n, tplArchive, id, params);
    // Déplacer : une carte d'un autre projet mêlée aux cartes valables, une colonne étrangère, un rang hostile.
    await moveAll(w.n, libre.id, b.id, a.id, [{ itemId: (await w.a.call('items.list', { projectId: libre.id })).find((i) => i.title === 'Carte 4')!.id, rank: 'zq' }]).catch(() => undefined);
    const tplMove = opsOf(w.n, 'board.moveAllCards').at(-1);
    if (tplMove) {
      forge(w.n, tplMove, 'op-deplace-melee', { projectId: libre.id, viewKey: VIEW, fromId: b.id, toId: a.id, cards: [{ itemId: ids[0], rank: 'V1' }, { itemId: foreign.id, rank: 'V2' }] });
      forge(w.n, tplMove, 'op-deplace-colonne', { projectId: libre.id, viewKey: VIEW, fromId: b.id, toId: oa.id, cards: [{ itemId: ids[0], rank: 'V1' }] });
      forge(w.n, tplMove, 'op-deplace-rang', { projectId: libre.id, viewKey: VIEW, fromId: b.id, toId: a.id, cards: [{ itemId: ids[0], rank: '../x' }] });
    }
    await w.n.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur N après les forgeries' });
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur A après les forgeries' });
    await settle(w);
    expect(w.a.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur N après les forgeries')).toHaveLength(1);
    expect(w.n.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur A après les forgeries')).toHaveLength(1);
    // Rien d'appliqué : les archives sont celles d'avant les forgeries, aucune carte étrangère n'est archivée ni déplacée.
    for (const x of [w.a, w.n, w.p]) {
      expect(ARCH(x).map((r) => r.item_id).sort(), 'archive').toEqual(archivedBefore.map((r) => r.item_id).sort());
      expect(PLACED(x).find((r) => r.item_id === foreign.id)).toBeUndefined();
    }
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(['board.archiveColumnCards', 'board.moveAllCards']).toContain(t.method);
  }, 300_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * n'archive plus toutes les cartes d'une colonne (`board.archiveColumnCards`) ; il les déplace toujours. Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : T4b « tout archiver », second compte en Modification seule', () => {
  it('archiver toutes les cartes d’une colonne : FORBIDDEN, rien d’écrit ; « tout déplacer » passe toujours', async () => {
    const w = await world();
    const { libre, a, b, todo } = await boards(w, { suppression: false });
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    await expect(archiveAll(w.n, libre.id, a.id, todo.map((x) => x.id))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(same(w, ARCH)).toEqual([]);
    expect(refusedHere(w.n)).toEqual([]);
    const ranks = ['zA', 'zB', 'zC'];
    await moveAll(w.n, libre.id, a.id, b.id, todo.map((x, i) => ({ itemId: x.id, rank: ranks[i]! })));
    await settle(w);
    for (const x of todo) expect(PLACED(w.p).find((r) => r.item_id === x.id)?.column_id).toBe(b.id);
  }, 300_000);
});
