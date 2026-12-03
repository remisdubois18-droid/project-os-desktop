/**
 * D1B, étape 3 — colonnes du tableau sur deux postes et un point réels, en processus (UC-42 ; harnais de
 * `checklists-deux-postes` et de `d1a-ordre-deux-postes`). Postes simulés dans un seul processus : jamais deux PC.
 *
 * Les lignes sont comparées **sans leurs colonnes d'heure** (`created_at`, `updated_at` : le rejeu ne les reproduit pas à
 * la milliseconde) ; l'ordre se compare par rang. Preuves : colonne créée sur A arrivée à l'identique (identifiant de forme
 * d'UUID, rang) sur N et au point ; deux colonnes créées en même temps, partout, même ordre, aucun conflit ; carte rangée
 * vue sur N ; cas croisés du retrait ; réglage d'affichage ; identifiant imposé forgé refusé sans arrêter la file ; poste
 * ancien qui saute l'opération (R-ANCIEN) ; même ligne écrite en valeur absolue sur deux postes avant synchronisation (écart
 * constaté, comme D1A : voir les limites de la fiche).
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
import { UUID_PATTERN } from '../../src/core/domain/ids';
import { rankBetween } from '../../src/core/domain/rank';
import { testEnv, type TestEnv } from '../helpers/backend';
import { replayAsOldPost } from './t4-poste-ancien';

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

/** Application réelle dont on garde les contextes de modules (rejeu d'une opération reçue, comme le fait `sync`). */
function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  const x = env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: wrapped,
  });
  return { x, contexts };
}

/** Lignes des trois tables et rang des cartes, **sans heures** de ligne. */
const COLUMNS = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; project_id: string; view_key: string; label: string; rank: string; created_by: string; updated_by: string }>(
    `SELECT id, project_id, view_key, label, rank, created_by, updated_by FROM board_columns ORDER BY id`,
  );
const PLACEMENTS = (x: BackendApp) =>
  x.requireSession().db.all<{ item_id: string; view_key: string; project_id: string; column_id: string; created_by: string; updated_by: string }>(
    `SELECT item_id, view_key, project_id, column_id, created_by, updated_by FROM board_placements ORDER BY item_id, view_key`,
  );
const DISPLAY = (x: BackendApp) =>
  x.requireSession().db.all<{ project_id: string; view_key: string; state_key: string; label: string | null; hidden: number; rank: string | null; merged_into: string | null; created_by: string; updated_by: string }>(
    `SELECT project_id, view_key, state_key, label, hidden, rank, merged_into, created_by, updated_by FROM board_display ORDER BY project_id, view_key, state_key`,
  );
const ITEM_RANKS = (x: BackendApp) => x.requireSession().db.all<{ id: string; rank: string; state: string | null; rev: number }>(`SELECT id, rank, state, rev FROM items ORDER BY id`);
const ALL = (x: BackendApp) => ({ columns: COLUMNS(x), placements: PLACEMENTS(x), display: DISPLAY(x), items: ITEM_RANKS(x) });
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function publishFree(a: BackendApp): Promise<void> {
  const draft = await a.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await a.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await a.call('methods.publish', { key: 'essai.libre', version: draft.version });
}

async function world(modulesN: readonly BackendModule[] = BACKEND_MODULES) {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await publishFree(a);
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const { x: p } = app('Point');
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
  await n.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n: n.x, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  expect(run.realigned ?? false).toBe(false);
  return run;
};
/** Deux tours complets : tout ce qui a été écrit sur un poste est passé par le point et revenu sur l'autre. */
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

/** Un projet libre partagé avec Nina, trois cartes, trois colonnes créées sur A et synchronisées. */
async function board(w: Awaited<ReturnType<typeof world>>, options: { suppression?: boolean } = {}) {
  const project = await w.a.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
  if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  const cards = [];
  for (const t of ['un', 'deux', 'trois']) cards.push(await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: t }));
  const state = await w.a.call('board.createColumns', {
    projectId: project.id,
    viewKey: VIEW,
    columns: [
      { label: 'À faire', rank: 'G' },
      { label: 'En cours', rank: 'P' },
      { label: 'Fait', rank: 'W' },
    ],
  });
  await settle(w);
  return { project, cards, columns: state.columns };
}

describe('D1B : colonnes du tableau sur deux postes et un point (UC-42)', () => {
  it('une colonne créée sur A arrive sur N et au point à l’identique ; deux colonnes créées en même temps sont partout, dans le même ordre, sans conflit', async () => {
    const w = await world();
    const { project, columns } = await board(w);
    expect(columns).toHaveLength(3);
    const point = same(w);
    expect(point.columns.map((c) => c.label).sort()).toEqual(['En cours', 'Fait', 'À faire']);
    for (const c of point.columns) expect(c.id).toMatch(UUID_PATTERN);
    expect(point.columns.find((c) => c.label === 'En cours')).toMatchObject({ rank: 'P', created_by: 'Camille' });

    // Deux colonnes créées en même temps, avant toute synchronisation, au même rang.
    await w.a.call('board.createColumn', { projectId: project.id, viewKey: VIEW, label: 'Idées de Camille', rank: 'K' });
    await w.n.call('board.createColumn', { projectId: project.id, viewKey: VIEW, label: 'Idées de Nina', rank: 'K' });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    const after = same(w);
    expect(after.columns).toHaveLength(5);
    const read = async (x: BackendApp) => (await x.call('board.get', { projectId: project.id, viewKey: VIEW })).columns.map((c) => c.label);
    const order = await read(w.p);
    expect(order).toHaveLength(5);
    expect(await read(w.a)).toEqual(order);
    expect(await read(w.n)).toEqual(order);
    // l'égalité de rang est tranchée par l'identifiant, partout pareil
    expect(order.indexOf('Idées de Camille')).toBeGreaterThan(order.indexOf('À faire'));
    expect(order.indexOf('Idées de Camille')).toBeLessThan(order.indexOf('En cours'));
  }, 300_000);

  it('une carte rangée sur A est vue sur N et au point, avec son rang ; une carte déplacée dans la colonne sur N est vue sur A', async () => {
    const w = await world();
    const { project, cards, columns } = await board(w);
    const [todo, doing] = columns;
    await w.a.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: doing!.id, rank: 'M' });
    await w.a.call('board.placeCard', { itemId: cards[1]!.id, viewKey: VIEW, columnId: doing!.id, rank: rankBetween('M', null) });
    await settle(w);
    noFailure(w);
    const point = same(w);
    expect(point.placements.map((x) => [x.item_id, x.column_id]).sort()).toEqual([[cards[0]!.id, doing!.id], [cards[1]!.id, doing!.id]].sort());
    expect(point.items.find((i) => i.id === cards[0]!.id)).toMatchObject({ rank: 'M', state: null, rev: 1 });
    // Nina remet la première carte dans « À faire », sans rang.
    await w.n.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: todo!.id });
    await settle(w);
    noFailure(w);
    expect(same(w).placements.find((x) => x.item_id === cards[0]!.id)!.column_id).toBe(todo!.id);
    expect((await w.a.call('board.get', { projectId: project.id, viewKey: VIEW })).placements).toHaveLength(2);
  }, 300_000);

  describe('cas croisés du retrait', () => {
    it('(i) A retire X (cartes vers Y) pendant que N y place une carte : trois postes identiques, aucune ligne ne vise X, aucune opération reçue en échec silencieux', async () => {
      const w = await world();
      const { project, cards, columns } = await board(w);
      const [todo, doing, done] = columns;
      await w.a.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: done!.id });
      await settle(w);
      // Hors synchronisation : A retire « Fait » (sa carte va dans « En cours »), N y place une autre carte.
      await replayAsOldPost(w.a, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: done!.id, destinationId: doing!.id, cardIds: [cards[0]!.id] });
      await w.n.call('board.placeCard', { itemId: cards[1]!.id, viewKey: VIEW, columnId: done!.id });
      await settle(w);
      await noConflict(w);
      const point = same(w);
      expect(point.columns.map((c) => c.id)).not.toContain(done!.id);
      expect(point.placements.every((x) => x.column_id !== done!.id)).toBe(true);
      expect(point.placements.find((x) => x.item_id === cards[0]!.id)?.column_id).toBe(doing!.id);
      // la carte de N se lit dans la première colonne : soit sans ligne, soit dans une colonne qui existe
      const second = point.placements.find((x) => x.item_id === cards[1]!.id);
      expect(second === undefined || point.columns.some((c) => c.id === second.column_id)).toBe(true);
      const view = await w.n.call('board.get', { projectId: project.id, viewKey: VIEW });
      expect(view.columns.map((c) => c.id)).toEqual([todo!.id, doing!.id]);
      // aucune opération reçue laissée en échec silencieux : tout échec est tracé et le refus de N est au dossier de récupération
      const failed = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p)];
      for (const f of failed) expect(f.method).toBe('board.placeCard');
    }, 300_000);

    it('(i bis) le rang posé avec un placement refusé quelque part reste différent là où il est refusé : écart écrit, jamais présenté comme un critère d’acceptation', async () => {
      const w = await world();
      const { project, cards, columns } = await board(w);
      const [, doing, done] = columns;
      await settle(w);
      const before = ITEM_RANKS(w.a).find((i) => i.id === cards[1]!.id)!.rank;
      await replayAsOldPost(w.a, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: done!.id, destinationId: doing!.id, cardIds: [] });
      await w.n.call('board.placeCard', { itemId: cards[1]!.id, viewKey: VIEW, columnId: done!.id, rank: 'M' });
      await settle(w);
      await noConflict(w);
      // Les trois tables `board_*` sont identiques et sans ligne orpheline.
      expect(COLUMNS(w.a)).toEqual(COLUMNS(w.p));
      expect(COLUMNS(w.n)).toEqual(COLUMNS(w.p));
      expect(PLACEMENTS(w.a)).toEqual(PLACEMENTS(w.p));
      expect(PLACEMENTS(w.n)).toEqual(PLACEMENTS(w.p));
      const rankOn = (x: BackendApp) => ITEM_RANKS(x).find((i) => i.id === cards[1]!.id)!.rank;
      // Constat : le placement refusé sur A (colonne retirée) n'y pose pas son rang ; le point et N l'ont accepté.
      expect(rankOn(w.p)).toBe('M');
      expect(rankOn(w.n)).toBe('M');
      expect(rankOn(w.a)).toBe(before);
      // Une écriture suivante du rang de la même carte ramène les trois postes ensemble.
      await w.a.call('items.reorder', { id: cards[1]!.id, rank: 'N' });
      await settle(w);
      for (const x of [w.a, w.n, w.p]) expect(rankOn(x)).toBe('N');
    }, 300_000);

    it('(ii) A retire Y pendant que N met Y en première position : le retrait s’applique partout, N ne le refuse pas', async () => {
      const w = await world();
      const { project, cards, columns } = await board(w);
      const [todo, doing] = columns;
      await w.a.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: doing!.id });
      await settle(w);
      await replayAsOldPost(w.a, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: doing!.id, destinationId: todo!.id, cardIds: [cards[0]!.id] });
      await w.n.call('board.updateColumn', { projectId: project.id, id: doing!.id, rank: rankBetween(null, 'G') });
      await settle(w);
      await noConflict(w);
      const point = same(w);
      expect(point.columns.map((c) => c.id)).not.toContain(doing!.id);
      expect(point.placements.every((x) => point.columns.some((c) => c.id === x.column_id))).toBe(true);
      // Le renommage ou le déplacement de N vise une colonne retirée : refusé là où elle n'existe plus, versé au dossier de récupération.
      for (const f of [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p)]) expect(f.method).toBe('board.updateColumn');
    }, 300_000);

    it('(iii) A retire X vers Y pendant que N retire Y : les trois postes ont les mêmes lignes ; le résultat est écrit', async () => {
      const w = await world();
      const { project, cards, columns } = await board(w);
      const [, doing, done] = columns;
      await w.a.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: done!.id });
      await settle(w);
      await replayAsOldPost(w.a, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: done!.id, destinationId: doing!.id, cardIds: [cards[0]!.id] });
      await replayAsOldPost(w.n, 'board.removeColumn', { projectId: project.id, viewKey: VIEW, id: doing!.id, destinationId: columns[0]!.id, cardIds: [] });
      await settle(w);
      await noConflict(w);
      const point = same(w);
      // Aucune ligne de placement ne vise une colonne qui n'existe plus, sur aucun poste.
      for (const x of [w.a, w.n, w.p]) {
        const state = ALL(x);
        expect(state.placements.every((pl) => state.columns.some((c) => c.id === pl.column_id))).toBe(true);
      }
      expect(point.columns.map((c) => c.label)).toEqual(['À faire']);
    }, 300_000);
  });

  it('réglage d’affichage (K-LIBRE : masquer et regrouper n’existent plus) : refusé à l’origine sur A, rien n’est écrit ni n’arrive sur N ou au point', async () => {
    const w = await world();
    const fixed = await w.a.call('projects.create', { name: 'Tableau à étapes', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: fixed.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: fixed.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    await settle(w);
    for (const patch of [{ stateKey: 'en_cours', label: 'Je m’en occupe' }, { stateKey: 'annulee', hidden: true }, { stateKey: 'bloquee', mergedInto: 'terminee' }]) {
      await expect(w.a.call('board.setDisplay', { projectId: fixed.id, viewKey: VIEW, ...patch })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await expect(w.n.call('board.resetDisplay', { projectId: fixed.id, viewKey: VIEW })).rejects.toMatchObject({ code: 'VALIDATION' });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    expect(same(w).display).toEqual([]);
    expect((await w.n.call('board.get', { projectId: fixed.id, viewKey: VIEW })).display).toEqual([]);
  }, 300_000);

  it('même ligne écrite en valeur absolue sur deux postes avant synchronisation : aucun échec, aucun conflit présenté ; une écriture suivante ramène les trois postes ensemble', async () => {
    const w = await world();
    const { project, columns } = await board(w);
    const col = columns[1]!;
    await w.a.call('board.updateColumn', { projectId: project.id, id: col.id, label: 'Écrit par A' });
    await w.n.call('board.updateColumn', { projectId: project.id, id: col.id, label: 'Écrit par N' });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    const held = (x: BackendApp) => COLUMNS(x).find((c) => c.id === col.id)!.label;
    // Constat (voir D1A, « Demandes » 9) : aucun échec ni conflit ; chaque poste a une valeur d'une des deux écritures.
    for (const x of [w.a, w.n, w.p]) expect(['Écrit par A', 'Écrit par N']).toContain(held(x));
    const seen = new Set([held(w.a), held(w.n), held(w.p)]);
    // Une écriture suivante de la même ligne ramène les trois postes ensemble.
    await w.a.call('board.updateColumn', { projectId: project.id, id: col.id, label: 'Écrit une dernière fois' });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    expect([held(w.a), held(w.n), held(w.p)]).toEqual(['Écrit une dernière fois', 'Écrit une dernière fois', 'Écrit une dernière fois']);
    same(w);
    void seen;
  }, 300_000);

  describe('identifiant imposé forgé', () => {
    interface OpRow {
      id: string;
      method: string;
      params: string | null;
      created_ids: string;
    }
    const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
    const forge = (a: BackendApp, from: OpRow, id: string, params: unknown, createdIds: string[]): void => {
      a.requireSession().db.run(
        `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
         SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
        id,
        JSON.stringify(params),
        JSON.stringify(createdIds),
        from.id,
      );
    };
    const stateOf = (a: BackendApp, id: string) => {
      const r = a.requireSession().db.get<{ state: string; error: string | null }>('SELECT state, error FROM sync_ops WHERE id = ?', id);
      return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
    };

    it.each(['../x', 'x'.repeat(64), '..\\x'])('identifiant %j pour board.createColumn : refusé, aucune colonne à ce nom, la file continue', async (hostile) => {
      const w = await world();
      const { project } = await board(w);
      const original = opsOf(w.a, 'board.createColumns').at(-1)!;
      forge(w.a, original, 'op-forgee-colonne', { ...JSON.parse(original.params!), columns: [{ label: 'Forgée', rank: 'Z' }] }, [hostile]);
      await w.a.call('sync.syncNow');
      await settle(w);
      expect(stateOf(w.a, 'op-forgee-colonne')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
      for (const x of [w.a, w.n, w.p]) expect(COLUMNS(x).filter((c) => c.label === 'Forgée' || c.id === hostile)).toEqual([]);
      // la file n'est pas arrêtée : une colonne créée ensuite voyage
      await w.a.call('board.createColumn', { projectId: project.id, viewKey: VIEW, label: 'Après', rank: 'Y' });
      await settle(w);
      expect(COLUMNS(w.n).map((c) => c.label)).toContain('Après');
    }, 300_000);

    it('identifiant vide : le point refuse la requête entière (« Requête invalide. »), aucune colonne nulle part ; retirée de la file de son auteur, les opérations suivantes passent', async () => {
      const w = await world();
      const { project } = await board(w);
      const original = opsOf(w.a, 'board.createColumns').at(-1)!;
      forge(w.a, original, 'op-forgee-vide', { ...JSON.parse(original.params!), columns: [{ label: 'Forgée', rank: 'Z' }] }, ['']);
      const run = await w.a.call('sync.syncNow');
      expect(run).toMatchObject({ ok: false, message: 'Requête invalide.', sent: 0 });
      for (const x of [w.a, w.n, w.p]) expect(COLUMNS(x).filter((c) => c.label === 'Forgée')).toEqual([]);
      // Limite écrite : seul l'auteur de l'opération forgée est bloqué par sa propre file ; aucun autre poste n'en reçoit rien.
      w.a.requireSession().db.run(`DELETE FROM sync_ops WHERE id = 'op-forgee-vide'`);
      await w.a.call('board.createColumn', { projectId: project.id, viewKey: VIEW, label: 'Après', rank: 'Y' });
      await settle(w);
      expect(COLUMNS(w.n).map((c) => c.label)).toContain('Après');
    }, 300_000);

    it('non-régression : une colonne créée par l’application (UUID v7) se réplique', async () => {
      const w = await world();
      await board(w);
      for (const c of COLUMNS(w.n)) expect(c.id).toMatch(UUID_PATTERN);
    }, 300_000);
  });

  it('poste ancien (R-ANCIEN) : il saute l’opération « 1 reçue non appliquée ici », sans arrêt ni divergence signalée', async () => {
    const older = BACKEND_MODULES.map((m) =>
      m.id === 'boards'
        ? {
            ...m,
            createHandlers: (ctx: ModuleContext) => {
              const handlers = { ...m.createHandlers!(ctx) };
              delete handlers['board.createColumn'];
              return handlers;
            },
          }
        : m,
    );
    const w = await world(older);
    const project = await w.a.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    await settle(w);
    await w.a.call('board.createColumn', { projectId: project.id, viewKey: VIEW, label: 'Reçue par un poste ancien', rank: 'G' });
    const later = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Après la colonne' });
    const out: unknown[] = [];
    for (let i = 0; i < 3; i++) out.push(await w.a.call('sync.syncNow'), await w.n.call('sync.syncNow'));
    const journalN = await w.n.call('sync.journal');
    expect(out[1]).toMatchObject({ ok: true, receivedFailed: 1, message: expect.stringContaining('1 reçue non appliquée ici') });
    expect(COLUMNS(w.a)).toHaveLength(1);
    expect(COLUMNS(w.n)).toHaveLength(0);
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE id = ?`, later.id)).toHaveLength(1);
    expect(journalN.divergences).toEqual([]);
  }, 300_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * ne retire plus une colonne (`board.removeColumn`, rejeu d'un poste ancien). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : D1B, second compte en Modification seule', () => {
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
