/**
 * D3, étape 2 — la case « Terminé » sur deux postes et un point réels, en processus (UC-42 ; même harnais que
 * `d2a-limite-deux-postes`, `corr-audit-47-tableau-rejeu`). Postes simulés dans un seul processus : jamais deux PC. Les lignes
 * sont comparées **sans leurs colonnes d'heure**. Preuves : cocher et décocher arrivent à l'identique ; la même coche sur A et N
 * est idempotente ; coche sur A et décoche sur N (constat, une écriture suivante ramène les trois postes ensemble) ;
 * opérations forgées (leçon 2 de l'audit croisé) : refusées sans arrêter la file quand une garde d'existence ou de droit les
 * arrête, **appliquées et constatées** quand la règle ne vaut qu'à l'origine (table des gardes de la fiche) ; poste ancien.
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

/** Lignes de la table de la case, **sans heures** de ligne. */
const DONE = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; project_id: string; created_by: string }>(`SELECT item_id, project_id, created_by FROM board_done ORDER BY item_id`);
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const refusedHere = (x: BackendApp) => x.requireSession().db.all<{ id: string; method: string; reason: string | null }>(`SELECT id, method, reason FROM sync_ops WHERE state = 'refused'`);
const VIEW = 'kanban';

async function publishFree(a: BackendApp, key: string, withKanban: boolean): Promise<void> {
  const draft = await a.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (!withKanban) def.views = def.views.filter((v) => v.kind !== 'kanban');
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
const same = (w: { a: BackendApp; n: BackendApp; p: BackendApp }, withAuthor = true) => {
  const view = (x: BackendApp) => DONE(x).map(({ created_by, ...r }) => (withAuthor ? { ...r, created_by } : r));
  const point = view(w.p);
  expect(view(w.a)).toEqual(point);
  expect(view(w.n)).toEqual(point);
  return point;
};

/** Projets partagés avec Nina : libre (cartes), un second libre, à étapes ; un projet réservé à Camille ; un projet sans vue Kanban. */
async function boards(w: World) {
  const mk = async (name: string, methodKey: string, share = true) => {
    const p = await w.a.call('projects.create', { name, methodKey });
    if (share) await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
    return p;
  };
  const libre = await mk('Libre', 'essai.libre');
  const libre2 = await mk('Libre 2', 'essai.libre');
  const fixe = await mk('À étapes', 'builtin.simple');
  const sansvue = await mk('Sans tableau', 'essai.sansvue');
  const secret = await mk('Réservé', 'essai.libre', false);
  const card = async (projectId: string, title: string) => (await w.a.call('items.create', { projectId, typeKey: 'action', title }))!;
  const c1 = await card(libre.id, 'Carte 1');
  const c2 = await card(libre.id, 'Carte 2');
  const cards = {
    c1, c2,
    closed: await card(libre2.id, 'Carte du projet clôturé'),
    deleted: await card(libre.id, 'Carte supprimée'),
    steps: await card(fixe.id, 'Carte à étapes'),
    noview: await card(sansvue.id, 'Carte sans tableau'),
    secret: await card(secret.id, 'Carte réservée'),
  };
  await settle(w);
  return { libre, libre2, fixe, sansvue, secret, cards };
}

const setDone = (x: BackendApp, itemId: string, done: boolean) => x.call('board.setDone', { itemId, done });

describe('D3 : la case « Terminé » sur deux postes et un point (UC-42)', () => {
  it('cocher sur A arrive sur N et au point à l’identique ; décocher sur N est vu partout ; la carte n’a pas changé', async () => {
    const w = await world();
    const { libre, cards } = await boards(w);
    const before = await w.n.call('items.get', { id: cards.c1.id });
    await setDone(w.a, cards.c1.id, true);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const point = same(w);
    expect(point).toEqual([{ item_id: cards.c1.id, project_id: libre.id, created_by: 'Camille' }]);
    expect((await w.n.call('board.getDone', { projectId: libre.id })).done.map((d) => d.itemId)).toEqual([cards.c1.id]);
    expect(await w.n.call('items.get', { id: cards.c1.id })).toEqual(before);
    await setDone(w.n, cards.c1.id, false);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(same(w)).toEqual([]);
  }, 300_000);

  it('la même coche écrite sur A et sur N avant synchronisation : idempotente, aucun échec ni conflit, une seule ligne', async () => {
    const w = await world();
    const { cards } = await boards(w);
    await setDone(w.a, cards.c1.id, true);
    await setDone(w.n, cards.c1.id, true);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    // Constat : la personne qui a posé la ligne peut différer d'un poste à l'autre (chaque poste garde la première ligne qu'il a
    // écrite) ; la carte, le projet et l'état sont partout les mêmes.
    expect(same(w, false)).toHaveLength(1);
    console.info(`[d3] constat même coche : auteurs A ${DONE(w.a)[0]!.created_by}, N ${DONE(w.n)[0]!.created_by}, point ${DONE(w.p)[0]!.created_by}`);
  }, 300_000);

  it('coche sur A et décoche sur N avant synchronisation : constat ; une écriture suivante ramène les trois postes ensemble', async () => {
    const w = await world();
    const { cards } = await boards(w);
    await setDone(w.a, cards.c1.id, true);
    await settle(w);
    same(w);
    // A décoche puis recoche ; N décoche, sans s'être synchronisés entre-temps.
    await setDone(w.a, cards.c1.id, false);
    await setDone(w.a, cards.c1.id, true);
    await setDone(w.n, cards.c1.id, false);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    // Constat : aucune convergence n'est promise ; l'état observé est consigné au Journal de la fiche.
    const observed = { a: DONE(w.a).length, n: DONE(w.n).length, p: DONE(w.p).length };
    for (const v of Object.values(observed)) expect([0, 1]).toContain(v);
    console.info(`[d3] constat coche/décoche : ${JSON.stringify(observed)}`);
    // Une écriture suivante (valeur absolue) ramène les trois postes ensemble.
    await setDone(w.a, cards.c1.id, DONE(w.a).length === 0);
    await settle(w);
    const after = same(w);
    await setDone(w.n, cards.c1.id, after.length === 0);
    await settle(w);
    expect(same(w).length).toBe(after.length === 0 ? 1 : 0);
  }, 300_000);

  it('projet clôturé sur A pendant que N coche : constat — l’opération reçue est appliquée (règle à l’origine seulement), sans échec', async () => {
    const w = await world();
    const { libre2, cards } = await boards(w);
    const p = (await w.a.call('projects.get', { id: libre2.id })).project;
    await w.a.call('projects.close', { id: libre2.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await setDone(w.n, cards.closed.id, true);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    console.info(`[d3] constat projet clôturé : lignes sur A ${DONE(w.a).length}, N ${DONE(w.n).length}, point ${DONE(w.p).length}`);
    expect(DONE(w.n).map((r) => r.item_id)).toEqual([cards.closed.id]);
    expect(DONE(w.a)).toEqual(DONE(w.p));
  }, 300_000);

  it('poste ancien (R-ANCIEN) sans `board.setDone` : « 1 reçue(s) non appliquée(s) ici », sans arrêt ni divergence signalée', async () => {
    const older = BACKEND_MODULES.map((m) =>
      m.id === 'boards'
        ? {
            ...m,
            createHandlers: (ctx: ModuleContext) => {
              const handlers = { ...m.createHandlers!(ctx) };
              delete handlers['board.setDone'];
              return handlers;
            },
          }
        : m,
    );
    const w = await world(older);
    const { cards, libre } = await boards(w);
    await setDone(w.a, cards.c1.id, true);
    const later = await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après la coche' });
    const out: unknown[] = [];
    for (let i = 0; i < 3; i++) out.push(await w.a.call('sync.syncNow'), await w.n.call('sync.syncNow'));
    const journalN = await w.n.call('sync.journal');
    expect(out[1]).toMatchObject({ ok: true, receivedFailed: 1, message: expect.stringContaining('1 reçue(s) non appliquée(s) ici') });
    expect(DONE(w.a)).toHaveLength(1);
    expect(DONE(w.n)).toHaveLength(0);
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE id = ?`, later.id)).toHaveLength(1);
    expect(journalN.divergences).toEqual([]);
  }, 300_000);

  it('garde d’envoi et réalignement : la table est retrouvée par la carte (clé simple), sa portée est le projet de la carte', async () => {
    const w = await world();
    const { libre, cards } = await boards(w);
    await setDone(w.a, cards.c1.id, true);
    const db = w.a.requireSession().db;
    const lookup = scopedLookup(db, BACKEND_MODULES);
    expect(lookup.get('board_done')).toMatchObject({ key: 'item_id', scope: { kind: 'project' } });
    const entry = lookup.get('board_done')!;
    const row = db.get<Record<string, unknown>>('SELECT * FROM board_done WHERE item_id = ?', cards.c1.id)!;
    expect(rowScopesOf(db, entry.scope, row)).toEqual([{ kind: 'project', projectId: libre.id }]);
    // Une ligne qui porte le projet d'un autre projet reste rangée sous ce projet-là, sans rien lire de la carte.
    expect(rowScopesOf(db, entry.scope, { ...row, project_id: 'autre' })).toEqual([{ kind: 'project', projectId: 'autre' }]);
  }, 300_000);
});

/* ------------------------------------------------------------------------------------ Opérations forgées */

interface OpRow {
  id: string;
  method: string;
  params: string | null;
}
const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method, params FROM sync_ops WHERE method = ? ORDER BY rowid', method);
/** Copie d'une opération réelle (forme, auteur) dont on remplace les paramètres, et au besoin l'instant `at`. */
const forge = (x: BackendApp, from: OpRow, id: string, params: unknown, at?: string): void => {
  const db = x.requireSession().db;
  db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    JSON.stringify(params),
    from.id,
  );
  if (at !== undefined) db.run('UPDATE sync_ops SET at = ? WHERE id = ?', at, id);
};

describe('D3 : opérations forgées (leçon 2 de l’audit croisé)', () => {
  it('refusées sans arrêter la file : carte d’un projet réservé (auteur sans droit), formes hostiles, carte inconnue, `done` non booléen', async () => {
    const w = await world();
    const { libre, cards } = await boards(w);
    // Opération réelle de Nina (N) pour prendre sa forme et son auteur.
    await setDone(w.n, cards.c2.id, true);
    await settle(w);
    const template = opsOf(w.n, 'board.setDone').at(-1)!;
    const before = DONE(w.p);
    const forgeries: [string, unknown][] = [
      ['op-forgee-reservee', { itemId: cards.secret.id, done: true }],
      ['op-forgee-chemin', { itemId: '../x', done: true }],
      ['op-forgee-chemin-windows', { itemId: '..\\x', done: true }],
      ['op-forgee-longue', { itemId: 'x'.repeat(64), done: true }],
      ['op-forgee-nulle', { itemId: 'a\u0000b', done: true }],
      ['op-forgee-inconnue', { itemId: 'carte-inconnue', done: true }],
      ['op-forgee-chaine', { itemId: cards.c1.id, done: 'false' }],
      ['op-forgee-zero', { itemId: cards.c1.id, done: 0 }],
      ['op-forgee-nul', { itemId: cards.c1.id, done: null }],
      ['op-forgee-champ', { itemId: cards.c1.id, done: true, projectId: libre.id }],
    ];
    for (const [id, params] of forgeries) forge(w.n, template, id, params);
    const after = await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les opérations forgées' });
    await w.n.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur N après les forgeries' });
    await settle(w);
    // La file n'est pas arrêtée : la création de A arrive sur N, celle de N arrive sur A.
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE id = ?`, after.id)).toHaveLength(1);
    expect(w.a.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur N après les forgeries')).toHaveLength(1);
    // Rien n'est écrit : ni sur la carte réservée, ni sur la carte visée par un `done` non booléen.
    for (const x of [w.a, w.n, w.p]) {
      expect(DONE(x).map((r) => r.item_id)).toEqual(before.map((r) => r.item_id));
      expect(DONE(x).some((r) => r.item_id === cards.secret.id)).toBe(false);
    }
    // Chacune est tracée (refusée chez l'envoyeur ou échouée à la réception) et ne concerne que `board.setDone`.
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('board.setDone');
    expect(await w.a.call('items.get', { id: cards.secret.id })).toMatchObject({ id: cards.secret.id });
  }, 300_000);

  it('appliquées au rejeu et constatées (règles à l’origine seulement) : carte d’un projet clôturé, supprimée, à étapes, sans tableau ; la ligne ne naît que sous la carte visée, la carte est inchangée', async () => {
    const w = await world();
    const { libre, libre2, fixe, sansvue, cards } = await boards(w);
    await setDone(w.a, cards.c1.id, true);
    await settle(w);
    const template = opsOf(w.a, 'board.setDone').at(-1)!;
    const p2 = (await w.a.call('projects.get', { id: libre2.id })).project;
    await w.a.call('projects.close', { id: libre2.id, rev: p2.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    const del = await w.a.call('items.get', { id: cards.deleted.id });
    await w.a.call('items.delete', { id: cards.deleted.id, rev: del.rev });
    await settle(w);
    const snapshots = new Map<string, unknown>();
    for (const c of [cards.closed, cards.deleted, cards.steps, cards.noview]) snapshots.set(c.id, await w.n.call('items.get', { id: c.id }));
    const targets: [string, string, string][] = [
      ['op-forgee-cloturee', cards.closed.id, libre2.id],
      ['op-forgee-supprimee', cards.deleted.id, libre.id],
      ['op-forgee-etapes', cards.steps.id, fixe.id],
      ['op-forgee-sansvue', cards.noview.id, sansvue.id],
    ];
    for (const [id, itemId] of targets) forge(w.a, template, id, { itemId, done: true });
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les opérations appliquées' });
    await settle(w);
    await noConflict(w);
    for (const x of [w.n, w.p]) expect(failedHere(x), 'la file ne s’arrête pas').toEqual([]);
    // Constat : appliquées chez N et au point, chacune sous le projet de sa carte (jamais un autre).
    for (const x of [w.n, w.p]) {
      const rows = DONE(x);
      for (const [, itemId, projectId] of targets) expect(rows.find((r) => r.item_id === itemId), `ligne de ${itemId}`).toMatchObject({ project_id: projectId });
    }
    // Les cartes visées sont inchangées (ni rev, ni étape, ni date).
    for (const c of [cards.closed, cards.deleted, cards.steps, cards.noview]) expect(await w.n.call('items.get', { id: c.id }), c.title).toEqual(snapshots.get(c.id));
  }, 300_000);

  it('instant forgé (`at`) : illisible, blanc, de 40 signes, très ancien, dans le futur, formes que Date.parse accepte — la file ne s’arrête pas, les fiches sont inchangées, getDone se lit', async () => {
    const w = await world();
    const { libre, cards } = await boards(w);
    await setDone(w.a, cards.c1.id, true);
    await settle(w);
    const template = opsOf(w.a, 'board.setDone').at(-1)!;
    const instants = ['illisible', ' ', 'x'.repeat(40), '1970-01-01T00:00:00.000Z', '2999-12-31T23:59:59.999Z', 'Jan 1 2000', '12'];
    const targets: { id: string; title: string }[] = [];
    for (const [i] of instants.entries()) targets.push((await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: `Carte instant ${i}` }))!);
    await settle(w);
    const before = new Map<string, unknown>();
    for (const c of targets) before.set(c.id, await w.n.call('items.get', { id: c.id }));
    for (const [i, at] of instants.entries()) forge(w.a, template, `op-forgee-instant-${i}`, { itemId: targets[i]!.id, done: true }, at);
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les instants forgés' });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x).filter((f) => f.method !== 'board.setDone')).toEqual([]);
    const rowAt = (x: BackendApp, id: string) => x.requireSession().db.get<{ created_at: string }>('SELECT created_at FROM board_done WHERE item_id = ?', id)?.created_at ?? null;
    // Constat : l'instant forgé accepté ou refusé par le point est consigné au Journal de la fiche, sans être promis.
    console.info(`[d3] constat instants forgés (point, N) : ${JSON.stringify(instants.map((at, i) => [at.slice(0, 12), rowAt(w.p, targets[i]!.id), rowAt(w.n, targets[i]!.id)]))}`);
    // Quoi qu'il arrive à ces opérations, rien n'en dépend : les fiches sont inchangées, la lecture ne plante pas, la file continue.
    for (const c of targets) expect(await w.n.call('items.get', { id: c.id }), c.title).toEqual(before.get(c.id));
    for (const x of [w.a, w.n, w.p]) {
      const done = await x.call('board.getDone', { projectId: libre.id });
      for (const d of done.done) expect(typeof d.doneAt).toBe('string');
    }
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE title = ?`, 'Après les instants forgés')).toHaveLength(1);
  }, 300_000);
});
