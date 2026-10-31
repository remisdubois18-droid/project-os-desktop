/**
 * T4b, étape 7 — la colonne qui reçoit les cartes nouvelles sur deux postes et un point réels, en processus (UC-42 ; même harnais que
 * `t4-toutes-deux-postes`). Postes simulés dans un seul processus : jamais deux PC. Preuves : le réglage et le rangement des cartes
 * sans rangement arrivent à l'identique ; **une carte créée sans rangement sur N avant de recevoir le réglage de A suit la nouvelle
 * colonne** (comportement décrit dans le guide, convergent : aucune valeur n'est calculée au rejeu) ; les opérations forgées (colonne
 * d'un autre projet ou tableau, archivée, inexistante, liste mêlée à une carte étrangère, formes hostiles) sont refusées **en
 * entier** chez le point et chez le second poste, sans arrêter la file.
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


const INTAKE = (x: BackendApp) => x.requireSession().db.all<{ project_id: string; view_key: string; column_id: string; set_by: string }>(`SELECT project_id, view_key, column_id, set_by FROM board_intake ORDER BY project_id`);
const PLACED = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; column_id: string }>(`SELECT item_id, column_id FROM board_placements ORDER BY item_id`);
const evs = (x: BackendApp) => x.requireSession().db.all<{ action: string; entity_id: string; data: string }>(`SELECT action, entity_id, data FROM events WHERE action = 'board.intakeSet' ORDER BY seq`);

async function boards(w: World) {
  const mk = async (name: string) => {
    const p = await w.a.call('projects.create', { name, methodKey: 'essai.libre' });
    await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
    return p;
  };
  const libre = await mk('Libre');
  const libre2 = await mk('Libre 2');
  const three = async (projectId: string) => (await w.a.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
  const [a, b, c] = await three(libre.id);
  const [oa] = await three(libre2.id);
  const card = async (projectId: string, title: string) => (await w.a.call('items.create', { projectId, typeKey: 'action', title }))!;
  const todo = [await card(libre.id, 'Carte 1'), await card(libre.id, 'Carte 2')];
  const foreign = await card(libre2.id, 'Carte d’un autre projet');
  await settle(w);
  return { libre, libre2, a: a!, b: b!, c: c!, oa: oa!, todo, foreign };
}
const setIntake = (x: BackendApp, projectId: string, columnId: string, previousId: string | null, cardIds: string[]) => x.call('board.setIntakeColumn', { projectId, viewKey: VIEW, columnId, previousId, cardIds });
const sameAll = <T,>(w: { a: BackendApp; n: BackendApp; p: BackendApp }, read: (x: BackendApp) => T[], strip: (r: T) => unknown = (r) => r): T[] => {
  const point = read(w.p);
  expect(read(w.a).map(strip)).toEqual(point.map(strip));
  expect(read(w.n).map(strip)).toEqual(point.map(strip));
  return point;
};

describe('T4b : la colonne des cartes nouvelles sur deux postes et un point (UC-42)', () => {
  it('le réglage de A arrive sur N et au point à l’identique : ligne, rangements des cartes sans rangement, événement ; les cartes n’ont pas changé', async () => {
    const w = await world();
    const { libre, a, b, todo } = await boards(w);
    const before = await w.n.call('items.get', { id: todo[0]!.id });
    await setIntake(w.a, libre.id, b.id, a.id, todo.map((x) => x.id));
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(sameAll(w, INTAKE)).toEqual([{ project_id: libre.id, view_key: VIEW, column_id: b.id, set_by: 'Camille' }]);
    const placed = sameAll(w, PLACED);
    for (const x of todo) expect(placed.find((r) => r.item_id === x.id)?.column_id).toBe(a.id);
    expect(await w.n.call('items.get', { id: todo[0]!.id })).toEqual(before);
    expect(evs(w.n)).toEqual(evs(w.a));
    expect(evs(w.p)).toEqual(evs(w.a));
    expect((await w.n.call('board.getArchive', { projectId: libre.id, viewKey: VIEW })).intakeColumnId).toBe(b.id);
  }, 300_000);

  it('une carte créée sans rangement sur N avant de recevoir le réglage suit la nouvelle colonne partout : décrit dans le guide, convergent', async () => {
    const w = await world();
    const { libre, a, b, todo } = await boards(w);
    const concurrent = (await w.n.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur N pendant ce temps' }))!;
    await setIntake(w.a, libre.id, b.id, a.id, todo.map((x) => x.id));
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      // Elle n'a aucun rangement : elle est dans la colonne choisie, sur les trois postes.
      expect(PLACED(x).find((r) => r.item_id === concurrent.id)).toBeUndefined();
    }
    sameAll(w, INTAKE);
    sameAll(w, PLACED);
  }, 300_000);

  it('le même réglage écrit sur A et sur N avant synchronisation : aucun échec, aucun conflit, une seule ligne', async () => {
    const w = await world();
    const { libre, a, b, todo } = await boards(w);
    await setIntake(w.a, libre.id, b.id, a.id, todo.map((x) => x.id));
    await setIntake(w.n, libre.id, b.id, a.id, todo.map((x) => x.id));
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(sameAll(w, INTAKE, ({ column_id, project_id }) => ({ column_id, project_id }))).toHaveLength(1);
  }, 300_000);
});

describe('T4b : réglage de la colonne d’accueil forgé, reçu (leçon 2 de l’audit croisé)', () => {
  it('refusé en entier, sans arrêter la file : colonne d’un autre projet, d’un autre tableau, ancienne colonne étrangère, carte étrangère mêlée, formes hostiles ; rien d’appliqué', async () => {
    const w = await world();
    const { libre, libre2, a, b, c, oa, todo, foreign } = await boards(w);
    await setIntake(w.n, libre.id, b.id, a.id, todo.map((x) => x.id));
    await settle(w);
    const template = opsOf(w.n, 'board.setIntakeColumn').at(-1)!;
    const intakeBefore = INTAKE(w.p);
    const placedBefore = PLACED(w.p);
    const ids = todo.map((x) => x.id);
    const forgeries: [string, unknown][] = [
      ['op-accueil-colonne-etrangere', { projectId: libre.id, viewKey: VIEW, columnId: oa.id, previousId: a.id, cardIds: ids }],
      ['op-accueil-projet-etranger', { projectId: libre2.id, viewKey: VIEW, columnId: b.id, previousId: a.id, cardIds: ids }],
      ['op-accueil-ancienne-etrangere', { projectId: libre.id, viewKey: VIEW, columnId: c.id, previousId: oa.id, cardIds: ids }],
      ['op-accueil-carte-etrangere', { projectId: libre.id, viewKey: VIEW, columnId: c.id, previousId: b.id, cardIds: [...ids, foreign.id] }],
      ['op-accueil-autre-tableau', { projectId: libre.id, viewKey: 'liste', columnId: c.id, previousId: b.id, cardIds: ids }],
      ['op-accueil-chemin', { projectId: libre.id, viewKey: VIEW, columnId: '../x', previousId: b.id, cardIds: ids }],
      ['op-accueil-proto', { projectId: libre.id, viewKey: VIEW, columnId: c.id, previousId: '__proto__', cardIds: ids }],
      ['op-accueil-longue', { projectId: libre.id, viewKey: VIEW, columnId: c.id, previousId: b.id, cardIds: ['x'.repeat(10_000)] }],
      ['op-accueil-501', { projectId: libre.id, viewKey: VIEW, columnId: c.id, previousId: b.id, cardIds: Array.from({ length: 501 }, () => ids[0]) }],
      ['op-accueil-cle', { projectId: libre.id, viewKey: VIEW, columnId: c.id, previousId: b.id, cardIds: ids, extra: true }],
    ];
    for (const [id, params] of forgeries) forge(w.n, template, id, params);
    await w.n.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur N après les forgeries' });
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur A après les forgeries' });
    await settle(w);
    expect(w.a.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur N après les forgeries')).toHaveLength(1);
    expect(w.n.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur A après les forgeries')).toHaveLength(1);
    for (const x of [w.a, w.n, w.p]) {
      expect(INTAKE(x), 'colonne d’accueil').toEqual(intakeBefore);
      expect(PLACED(x).filter((r) => r.item_id === foreign.id)).toEqual([]);
    }
    expect(PLACED(w.p)).toEqual(placedBefore);
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('board.setIntakeColumn');
  }, 300_000);
});
