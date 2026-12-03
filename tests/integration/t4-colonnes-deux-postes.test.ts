/**
 * T4b, étape 5 — l'archive d'une colonne sur deux postes et un point réels, en processus (UC-42 ; même harnais que `t4-deux-postes`).
 * Postes simulés dans un seul processus : jamais deux PC. Preuves : archiver et restaurer une colonne arrivent à l'identique ;
 * le même archivage sur A et N est idempotent ; **le retrait rejoué d'un poste ancien** (D-87) emporte la ligne d'archive de la
 * colonne, y compris une colonne archivée, partout ; le fichier que le projet fabrique ensuite est accepté ; les opérations forgées
 * (leçon 2) sont refusées **en entier** chez le point et chez le second poste sans arrêter la file.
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

const COLS = (x: BackendApp) => x.requireSession().db.all<{ column_id: string; project_id: string; view_key: string; archived_by: string }>(`SELECT column_id, project_id, view_key, archived_by FROM board_archived_columns ORDER BY column_id`);
const colEvents = (x: BackendApp) => x.requireSession().db.all<{ action: string; entity_id: string; data: string }>(`SELECT action, entity_id, data FROM events WHERE action IN ('board.columnArchived','board.columnRestored') ORDER BY seq`);

/** Projets partagés avec Nina : deux tableaux libres de trois colonnes chacun, une carte rangée dans la dernière colonne du premier. */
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
  const [oa, ob, oc] = await three(libre2.id);
  const card = await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Carte rangée' });
  await w.a.call('board.placeCard', { itemId: card!.id, viewKey: VIEW, columnId: c!.id });
  await settle(w);
  return { libre, libre2, a: a!, b: b!, c: c!, oa: oa!, ob: ob!, oc: oc!, card: card! };
}

const archiveColumn = (x: BackendApp, projectId: string, id: string) => x.call('board.archiveColumn', { projectId, viewKey: VIEW, id });
const restoreColumn = (x: BackendApp, projectId: string, id: string) => x.call('board.restoreColumn', { projectId, viewKey: VIEW, id });
const sameCols = (w: { a: BackendApp; n: BackendApp; p: BackendApp }, withAuthor = true) => {
  const view = (x: BackendApp) => COLS(x).map(({ archived_by, ...r }) => (withAuthor ? { ...r, archived_by } : r));
  const point = view(w.p);
  expect(view(w.a)).toEqual(point);
  expect(view(w.n)).toEqual(point);
  return point;
};

describe('T4b : l’archive d’une colonne sur deux postes et un point (UC-42)', () => {
  it('archiver sur A arrive sur N et au point à l’identique, restaurer sur N est vu partout ; le nom, la place et les rangements de la colonne n’ont pas changé', async () => {
    const w = await world();
    const { libre, c, card } = await boards(w);
    const boardBefore = await w.n.call('board.get', { projectId: libre.id, viewKey: VIEW });
    await archiveColumn(w.a, libre.id, c.id);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const point = sameCols(w);
    expect(point).toEqual([{ column_id: c.id, project_id: libre.id, view_key: VIEW, archived_by: 'Camille' }]);
    expect((await w.n.call('board.getArchive', { projectId: libre.id, viewKey: VIEW })).columns).toEqual([expect.objectContaining({ columnId: c.id, cardIds: [card.id] })]);
    expect(await w.n.call('board.get', { projectId: libre.id, viewKey: VIEW })).toEqual(boardBefore);
    expect(colEvents(w.n)).toEqual(colEvents(w.a));
    expect(colEvents(w.p)).toEqual(colEvents(w.a));
    await restoreColumn(w.n, libre.id, c.id);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(sameCols(w)).toEqual([]);
    expect(colEvents(w.a)).toHaveLength(2);
  }, 300_000);

  it('le même archivage écrit sur A et sur N avant synchronisation : idempotent, aucun échec ni conflit, une seule ligne', async () => {
    const w = await world();
    const { libre, b } = await boards(w);
    await archiveColumn(w.a, libre.id, b.id);
    await archiveColumn(w.n, libre.id, b.id);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(sameCols(w, false)).toHaveLength(1);
  }, 300_000);

  it('un retrait rejoué d’un poste ancien sur une colonne archivée : la colonne, sa ligne d’archive et sa limite partent partout, aucune ligne ne pend', async () => {
    const w = await world();
    const { libre, b, c } = await boards(w);
    await w.a.call('board.setLimit', { projectId: libre.id, viewKey: VIEW, columnKey: b.id, limit: 3 });
    await archiveColumn(w.a, libre.id, b.id);
    await settle(w);
    await replayAsOldPost(w.n, 'board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: b.id, destinationId: c.id, cardIds: [] });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(COLS(x), 'archive de colonne').toEqual([]);
      expect(x.requireSession().db.all(`SELECT id FROM board_columns WHERE id = ?`, b.id)).toEqual([]);
      expect(x.requireSession().db.all(`SELECT column_key FROM board_limits WHERE column_key = ?`, b.id)).toEqual([]);
    }
  }, 300_000);
});

describe('T4b : opérations de colonne forgées reçues (leçon 2 de l’audit croisé)', () => {
  it('refusées en entier, sans arrêter la file : colonne d’un autre projet, d’un autre tableau, formes hostiles, clé en trop ; rien n’est écrit', async () => {
    const w = await world();
    const { libre, oa, b } = await boards(w);
    await archiveColumn(w.n, libre.id, b.id);
    await settle(w);
    const template = opsOf(w.n, 'board.archiveColumn').at(-1)!;
    const forgeries: [string, unknown][] = [
      ['op-col-autre-projet', { projectId: libre.id, viewKey: VIEW, id: oa.id }],
      ['op-col-autre-projet-annonce', { projectId: libre.id, viewKey: VIEW, id: oa.id }],
      ['op-col-autre-tableau', { projectId: libre.id, viewKey: 'liste', id: oa.id }],
      ['op-col-chemin', { projectId: libre.id, viewKey: VIEW, id: '../x' }],
      ['op-col-proto', { projectId: libre.id, viewKey: VIEW, id: '__proto__' }],
      ['op-col-longue', { projectId: libre.id, viewKey: VIEW, id: 'x'.repeat(10_000) }],
      ['op-col-nulle', { projectId: libre.id, viewKey: VIEW, id: 'a\u0000b' }],
      ['op-col-objet', { projectId: libre.id, viewKey: VIEW, id: [oa.id] }],
      ['op-col-cle', { projectId: libre.id, viewKey: VIEW, id: oa.id, extra: true }],
    ];
    for (const [id, params] of forgeries) forge(w.n, template, id, params);
    const restoreTemplate = (await restoreColumn(w.n, libre.id, b.id), opsOf(w.n, 'board.restoreColumn').at(-1)!);
    forge(w.n, restoreTemplate, 'op-col-restaure-autre', { projectId: libre.id, viewKey: VIEW, id: oa.id });
    await w.n.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur N après les forgeries' });
    await w.a.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Créée sur A après les forgeries' });
    await settle(w);
    expect(w.a.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur N après les forgeries')).toHaveLength(1);
    expect(w.n.requireSession().db.all(`SELECT title FROM items WHERE title = ?`, 'Créée sur A après les forgeries')).toHaveLength(1);
    for (const x of [w.a, w.n, w.p]) expect(COLS(x), 'archive de colonne').toEqual([]);
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(['board.archiveColumn', 'board.restoreColumn']).toContain(t.method);
  }, 300_000);
});

describe('T4b : compte à lecture partielle et réplication d’équipe (P7, relevé des colonnes)', () => {
  it('relevé de ce que reçoit un compte qui ne lit qu’une partie du projet : lignes d’archive de colonne et de réglage, événements, noms de colonnes, archive par l’API', async () => {
    const w = await world();
    const role = await w.a.call('access.createRole', {
      name: 'Mes objets',
      permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
    });
    const projet = await w.a.call('projects.create', { name: 'Lecture partielle', methodKey: 'builtin.board' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: role.id, scope: { kind: 'project', projectId: projet.id } });
    const cols = (await w.a.call('board.createColumns', { projectId: projet.id, viewKey: VIEW, columns: [{ label: 'Première', rank: '00000001V' }, { label: 'COLONNE-SECRETE-DE-CAMILLE', rank: '00000002V' }, { label: 'Troisième', rank: '00000003V' }] })).columns;
    const secret = cols.find((c) => c.label === 'COLONNE-SECRETE-DE-CAMILLE')!;
    const first = cols.find((c) => c.label === 'Première')!;
    const third = cols.find((c) => c.label === 'Troisième')!;
    await settle(w);
    await w.a.call('board.archiveColumn', { projectId: projet.id, viewKey: VIEW, id: secret.id });
    await w.a.call('board.setIntakeColumn', { projectId: projet.id, viewKey: VIEW, columnId: third.id, previousId: first.id, cardIds: [] });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const db = w.n.requireSession().db;
    const archived = COLS(w.n);
    const intake = db.all(`SELECT * FROM board_intake`);
    const events = colEvents(w.n);
    const named = db.all<{ label: string }>(`SELECT label FROM board_columns WHERE label LIKE 'COLONNE-SECRETE%'`);
    // Constat consigné au Journal de la fiche : ce que le poste de Nina reçoit.
    console.info(`[t4b] constat partiel : archives de colonne reçues ${archived.length}, réglages ${intake.length}, événements ${events.length}, noms de colonne ${named.length}`);
    expect(archived, 'aucune ligne d’archive de colonne ne parvient à ce poste').toEqual([]);
    expect(intake, 'aucun réglage de la colonne d’accueil ne parvient à ce poste').toEqual([]);
    expect(events, 'aucun événement d’archive de colonne ne parvient à ce poste').toEqual([]);
    expect(JSON.stringify([archived, intake, events])).not.toContain('COLONNE-SECRETE-DE-CAMILLE');
    expect(named, 'le nom de la colonne ne parvient pas à ce poste').toEqual([]);
    await expect(w.n.call('board.getArchive', { projectId: projet.id, viewKey: VIEW })).rejects.toBeTruthy();
    await expect(w.n.call('board.archiveColumn', { projectId: projet.id, viewKey: VIEW, id: first.id })).rejects.toBeTruthy();
  }, 300_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * n'archive plus une colonne, ne la fait plus revenir et ne la retire plus (`board.archiveColumn`, `board.restoreColumn`, `board.removeColumn`). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : T4b, second compte en Modification seule', () => {
  it('archiver, faire revenir, retirer une colonne : FORBIDDEN, rien d’écrit', async () => {
    const w = await world();
    const { libre, a, b, c } = await boards(w, { suppression: false });
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    let opsBefore = ops();
    await expect(archiveColumn(w.n, libre.id, c.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(replayAsOldPost(w.n, 'board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: b.id, destinationId: a.id, cardIds: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(sameCols(w)).toEqual([]);
    // Archivée par Camille et reçue : le retour est refusé de la même façon.
    await archiveColumn(w.a, libre.id, c.id);
    await settle(w);
    const archived = sameCols(w);
    expect(archived).toHaveLength(1);
    opsBefore = ops();
    await expect(restoreColumn(w.n, libre.id, c.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(sameCols(w)).toEqual(archived);
    expect(refusedHere(w.n)).toEqual([]);
  }, 300_000);
});
