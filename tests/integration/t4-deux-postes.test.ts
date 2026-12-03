/**
 * T4a, étape 1 — l'archive d'une carte sur deux postes et un point réels, en processus (UC-42 ; même harnais que
 * `d3-terminee-deux-postes`). Postes simulés dans un seul processus : jamais deux PC. Les lignes sont comparées **sans leurs colonnes
 * d'heure**. Preuves : archiver et restaurer arrivent à l'identique ; le même archivage sur A et N est idempotent ; opérations
 * forgées (leçon 2 de l'audit croisé) refusées **en entier** chez le point et chez le second poste sans arrêter la file.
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
const ARCH = (x: BackendApp) => x.requireSession().db.all<{ item_id: string; project_id: string; archived_by: string }>(`SELECT item_id, project_id, archived_by FROM board_archived_cards ORDER BY item_id`);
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
const same = (w: { a: BackendApp; n: BackendApp; p: BackendApp }, withAuthor = true): { item_id: string; project_id: string; archived_by?: string }[] => {
  const view = (x: BackendApp) => ARCH(x).map(({ archived_by, ...r }) => (withAuthor ? { ...r, archived_by } : r));
  const point = view(w.p);
  expect(view(w.a)).toEqual(point);
  expect(view(w.n)).toEqual(point);
  return point;
};

/** Projets partagés avec Nina : libre (cartes), un second libre, à étapes ; un projet réservé à Camille ; un projet sans vue Kanban. */
async function boards(w: World, options: { suppression?: boolean } = {}) {
  const mk = async (name: string, methodKey: string, share = true) => {
    const p = await w.a.call('projects.create', { name, methodKey });
    if (share) {
      await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
      if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: p.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    }
    return p;
  };
  const libre = await mk('Libre', 'essai.libre');
  const libre2 = await mk('Libre 2', 'essai.libre');
  const fixe = await mk('À étapes', 'builtin.simple');
  const sansvue = await mk('Sans tableau', 'essai.sansvue');
  const secret = await mk('Réservé', 'essai.libre', false);
  const card = async (projectId: string, title: string, typeKey = 'action') => (await w.a.call('items.create', { projectId, typeKey, title }))!;
  const c1 = await card(libre.id, 'Carte 1');
  const c2 = await card(libre.id, 'Carte 2');
  const cards = {
    c1, c2,
    closed: await card(libre2.id, 'Carte du projet clôturé'),
    deleted: await card(libre.id, 'Carte supprimée'),
    steps: await card(fixe.id, 'Carte à étapes'),
    noview: await card(sansvue.id, 'Carte sans tableau'),
    secret: await card(secret.id, 'Carte réservée'),
    note: await card(libre.id, 'Une note', 'note'),
  };
  await settle(w);
  return { libre, libre2, fixe, sansvue, secret, cards };
}


const archive = (x: BackendApp, projectId: string, itemIds: string[]) => x.call('board.archiveCards', { projectId, viewKey: VIEW, itemIds });
const restore = (x: BackendApp, projectId: string, itemIds: string[]) => x.call('board.restoreCards', { projectId, viewKey: VIEW, cards: itemIds.map((itemId) => ({ itemId, columnId: null })) });
const eventsOf = (x: BackendApp) => x.requireSession().db.all<{ action: string; entity_id: string; data: string }>(`SELECT action, entity_id, data FROM events WHERE action IN ('board.cardArchived','board.cardRestored') ORDER BY seq`);

describe('T4a : l’archive d’une carte sur deux postes et un point (UC-42)', () => {
  it('archiver sur A arrive sur N et au point à l’identique, restaurer sur N est vu partout ; la carte n’a pas changé ; un événement par carte', async () => {
    const w = await world();
    const { libre, cards } = await boards(w);
    const before = await w.n.call('items.get', { id: cards.c1.id });
    await archive(w.a, libre.id, [cards.c1.id, cards.c2.id]);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const point = same(w);
    expect(point.map((r) => r.item_id).sort()).toEqual([cards.c1.id, cards.c2.id].sort());
    expect(point.every((r) => r.archived_by === 'Camille' && r.project_id === libre.id)).toBe(true);
    expect((await w.n.call('board.getArchive', { projectId: libre.id, viewKey: VIEW })).cards).toHaveLength(2);
    expect(await w.n.call('items.get', { id: cards.c1.id })).toEqual(before);
    // Les événements arrivent à l'identique (octet pour octet) sur les trois postes.
    expect(eventsOf(w.n)).toEqual(eventsOf(w.a));
    expect(eventsOf(w.p)).toEqual(eventsOf(w.a));
    expect(eventsOf(w.a)).toHaveLength(2);
    await restore(w.n, libre.id, [cards.c1.id]);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(same(w).map((r) => r.item_id)).toEqual([cards.c2.id]);
    expect(eventsOf(w.a)).toHaveLength(3);
  }, 300_000);

  it('le même archivage écrit sur A et sur N avant synchronisation : idempotent, aucun échec ni conflit, une seule ligne', async () => {
    const w = await world();
    const { libre, cards } = await boards(w);
    await archive(w.a, libre.id, [cards.c1.id]);
    await archive(w.n, libre.id, [cards.c1.id]);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(same(w, false)).toHaveLength(1);
  }, 300_000);

  it('un compte sans droit d’écrire sur la carte ne l’archive pas : refus chez l’envoyeur, rien chez les autres', async () => {
    const w = await world();
    const { libre, secret, cards } = await boards(w);
    await expect(archive(w.n, secret.id, [cards.secret.id])).rejects.toBeTruthy();
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(ARCH(x)).toEqual([]);
    expect(libre.id).toBeTruthy();
  }, 300_000);
});

/* ------------------------------------------------------------------------------------ Opérations forgées */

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

describe('T4a : opérations forgées reçues (leçon 2 de l’audit croisé)', () => {
  it('refusées en entier, sans arrêter la file : carte d’un autre projet (même mêlée à une carte valable), projet réservé, formes hostiles, 501 cartes, clé en trop, carte d’un type hors de la vue', async () => {
    const w = await world();
    const { libre, libre2, secret, cards } = await boards(w);
    await archive(w.n, libre.id, [cards.c2.id]);
    await settle(w);
    const template = opsOf(w.n, 'board.archiveCards').at(-1)!;
    const before = ARCH(w.p);
    const many = Array.from({ length: 501 }, () => cards.c1.id);
    const forgeries: [string, unknown][] = [
      ['op-forgee-autre-projet', { projectId: libre.id, viewKey: VIEW, itemIds: [cards.closed.id] }],
      ['op-forgee-melee', { projectId: libre.id, viewKey: VIEW, itemIds: [cards.c1.id, cards.closed.id] }],
      ['op-forgee-melee-inverse', { projectId: libre2.id, viewKey: VIEW, itemIds: [cards.closed.id, cards.c1.id] }],
      ['op-forgee-reservee', { projectId: secret.id, viewKey: VIEW, itemIds: [cards.secret.id] }],
      ['op-forgee-reservee-melee', { projectId: libre.id, viewKey: VIEW, itemIds: [cards.c1.id, cards.secret.id] }],
      ['op-forgee-chemin', { projectId: libre.id, viewKey: VIEW, itemIds: ['../x'] }],
      ['op-forgee-chemin-windows', { projectId: libre.id, viewKey: VIEW, itemIds: ['..\\x'] }],
      ['op-forgee-proto', { projectId: libre.id, viewKey: VIEW, itemIds: ['__proto__'] }],
      ['op-forgee-longue', { projectId: libre.id, viewKey: VIEW, itemIds: ['x'.repeat(10_000)] }],
      ['op-forgee-nulle', { projectId: libre.id, viewKey: VIEW, itemIds: ['a\u0000b'] }],
      ['op-forgee-inconnue', { projectId: libre.id, viewKey: VIEW, itemIds: [cards.c1.id, '00000000-0000-4000-8000-000000000000'] }],
      ['op-forgee-501', { projectId: libre.id, viewKey: VIEW, itemIds: many }],
      ['op-forgee-objet', { projectId: libre.id, viewKey: VIEW, itemIds: cards.c1.id }],
      ['op-forgee-cle', { projectId: libre.id, viewKey: VIEW, itemIds: [cards.c1.id], extra: true }],
      ['op-forgee-type', { projectId: libre.id, viewKey: VIEW, itemIds: [cards.c1.id, cards.note.id] }],
      ['op-forgee-vue', { projectId: libre.id, viewKey: 'liste', itemIds: [cards.c1.id] }],
    ];
    for (const [id, params] of forgeries) forge(w.n, template, id, params);
    const after = await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les opérations forgées' });
    await w.n.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur N après les forgeries' });
    await settle(w);
    // La file n'est pas arrêtée.
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE id = ?`, after.id)).toHaveLength(1);
    expect(w.a.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur N après les forgeries')).toHaveLength(1);
    // Rien n'est écrit, nulle part : ni la carte valable des listes mêlées, ni la carte de l'autre projet ou du projet réservé.
    for (const x of [w.a, w.n, w.p]) expect(ARCH(x).map((r) => r.item_id), 'archive').toEqual(before.map((r) => r.item_id));
    // Chacune est tracée (refusée chez l'envoyeur ou échouée à la réception) et ne concerne que `board.archiveCards`.
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('board.archiveCards');
    for (const x of [w.a, w.n, w.p]) expect(eventsOf(x).map((e) => e.entity_id)).toEqual([cards.c2.id]);
  }, 300_000);

  it('restauration forgée : carte d’un autre projet mêlée, colonne d’un autre projet — refusée en entier, la carte valable reste archivée', async () => {
    const w = await world();
    const { libre, libre2, cards } = await boards(w);
    await archive(w.a, libre.id, [cards.c1.id]);
    await archive(w.a, libre2.id, [cards.closed.id]);
    await settle(w);
    await archive(w.n, libre.id, [cards.c2.id]);
    await restore(w.n, libre.id, [cards.c2.id]);
    await settle(w);
    const template = opsOf(w.n, 'board.restoreCards').at(-1)!;
    const [foreign] = (await w.a.call('board.createColumns', { projectId: libre2.id, viewKey: VIEW, columns: [{ label: 'Ailleurs', rank: '00000001V' }] })).columns;
    await settle(w);
    const before = ARCH(w.p);
    forge(w.n, template, 'op-forgee-restaure-melee', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: cards.c1.id, columnId: null }, { itemId: cards.closed.id, columnId: null }] });
    forge(w.n, template, 'op-forgee-restaure-colonne', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: cards.c1.id, columnId: foreign!.id }] });
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après les restaurations forgées' });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(ARCH(x).map((r) => r.item_id)).toEqual(before.map((r) => r.item_id));
    expect(w.a.requireSession().db.all(`SELECT item_id FROM board_placements WHERE item_id = ?`, cards.c1.id)).toEqual([]);
    expect(w.n.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Après les restaurations forgées')).toHaveLength(1);
  }, 300_000);

  it('appliquées au rejeu et constatées (règle d’origine seulement) : carte supprimée — la ligne naît sous sa carte, la carte est inchangée, la file continue', async () => {
    const w = await world();
    const { libre, cards } = await boards(w);
    await archive(w.a, libre.id, [cards.c1.id]);
    await settle(w);
    const template = opsOf(w.a, 'board.archiveCards').at(-1)!;
    const del = await w.a.call('items.get', { id: cards.deleted.id });
    await w.a.call('items.delete', { id: cards.deleted.id, rev: del.rev });
    await settle(w);
    const snap = await w.n.call('items.get', { id: cards.deleted.id });
    forge(w.a, template, 'op-forgee-supprimee', { projectId: libre.id, viewKey: VIEW, itemIds: [cards.deleted.id] });
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Après l’opération appliquée' });
    await settle(w);
    for (const x of [w.n, w.p]) expect(failedHere(x), 'la file ne s’arrête pas').toEqual([]);
    for (const x of [w.n, w.p]) expect(ARCH(x).find((r) => r.item_id === cards.deleted.id)).toMatchObject({ project_id: libre.id });
    expect(await w.n.call('items.get', { id: cards.deleted.id })).toEqual(snap);
    // Constat : la ligne d'une carte supprimée n'est jamais rendue (la lecture joint `items` et écarte les supprimées).
    expect((await w.n.call('board.getArchive', { projectId: libre.id, viewKey: VIEW })).cards.map((c) => c.itemId)).toEqual([cards.c1.id]);
  }, 300_000);
});

describe('T4a : compte à lecture partielle et réplication d’équipe (P7, relevé)', () => {
  it('relevé de ce que reçoit un compte qui ne lit qu’une partie du projet (règle « seulement mes éléments ») : ses lignes d’archive, ses cartes, l’archive par l’API', async () => {
    const w = await world();
    // Nina lit seulement ses éléments (portée `partial`) sur un projet que Camille archive.
    const role = await w.a.call('access.createRole', {
      name: 'Mes objets',
      permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
    });
    const projet = await w.a.call('projects.create', { name: 'Lecture partielle', methodKey: 'builtin.board' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: role.id, scope: { kind: 'project', projectId: projet.id } });
    const secret = await w.a.call('items.create', { projectId: projet.id, typeKey: 'carte', title: 'TITRE-QUE-NINA-NE-LIT-PAS' });
    await settle(w);
    await w.a.call('board.archiveCards', { projectId: projet.id, viewKey: VIEW, itemIds: [secret.id] });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const received = ARCH(w.n);
    const events = eventsOf(w.n);
    const titles = w.n.requireSession().db.all<{ title: string }>(`SELECT title FROM items WHERE title LIKE 'TITRE-QUE%'`);
    // Constat consigné au Journal de la fiche : ce que le poste de Nina reçoit.
    console.info(`[t4] constat partiel : lignes d'archive reçues ${received.length}, événements ${events.length}, titres ${titles.length}`);
    // Exigence : jamais le titre de la carte, ni dans les lignes d'archive ni dans les événements reçus.
    expect(received, "aucune ligne d’archive ne parvient à ce poste").toEqual([]);
    expect(events, "aucun événement d’archive ne parvient à ce poste").toEqual([]);
    expect(JSON.stringify([received, events])).not.toContain('TITRE-QUE-NINA-NE-LIT-PAS');
    expect(titles).toEqual([]);
    // Par l'API, l'archive n'est pas lue par ce compte (refus, aucun nombre, aucun titre).
    await expect(w.n.call('board.getArchive', { projectId: projet.id, viewKey: VIEW })).rejects.toBeTruthy();
  }, 300_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * n'archive plus une carte et ne la fait plus revenir (`board.archiveCards`, `board.restoreCards`). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : T4a, second compte en Modification seule', () => {
  it('archiver une carte, la faire revenir : FORBIDDEN, rien d’écrit', async () => {
    const w = await world();
    const { libre, cards } = await boards(w, { suppression: false });
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    let opsBefore = ops();
    await expect(archive(w.n, libre.id, [cards.c1.id])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(same(w)).toEqual([]);
    // Archivée par Camille et reçue : le retour est refusé de la même façon.
    await archive(w.a, libre.id, [cards.c1.id]);
    await settle(w);
    const archived = same(w);
    expect(archived.map((r) => r.item_id)).toEqual([cards.c1.id]);
    opsBefore = ops();
    await expect(restore(w.n, libre.id, [cards.c1.id])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(same(w)).toEqual(archived);
    expect(refusedHere(w.n)).toEqual([]);
  }, 300_000);
});
