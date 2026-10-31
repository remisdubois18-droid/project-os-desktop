/**
 * CORR-AUDIT-47, point 2 — rejeu de `board.removeColumn` : une opération forgée qui désigne des cartes d'un autre projet
 * ne déplace rien hors du projet de la colonne et n'écrit aucune ligne de placement au nom d'un autre projet. Deux postes
 * et un point réels, en processus (modèle de `d1b-colonnes-deux-postes.test.ts`) ; postes simulés, jamais deux PC.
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
async function board(w: Awaited<ReturnType<typeof world>>) {
  const project = await w.a.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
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


interface OpRow {
  id: string;
  method: string;
  params: string | null;
}
const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method, params FROM sync_ops WHERE method = ? ORDER BY rowid', method);
const forge = (a: BackendApp, from: OpRow, id: string, params: unknown): void => {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    JSON.stringify(params),
    from.id,
  );
};

describe('CORR-AUDIT-47 point 2 : board.removeColumn rejoué avec des cartes d’un autre projet', () => {
  it('une carte placée et une carte non placée du projet B, désignées par une opération du projet A : aucune ne bouge ni ne change de projet, sur les trois postes', async () => {
    const w = await world();
    const { project: a1, columns } = await board(w);
    const b = await w.a.call('projects.create', { name: 'Autre tableau', methodKey: 'essai.libre' });
    await w.a.call('access.shareProject', { projectId: b.id, accountId: w.nina.id, level: 'write' });
    const x = await w.a.call('items.create', { projectId: b.id, typeKey: 'action', title: 'Carte placée de B' });
    const y = await w.a.call('items.create', { projectId: b.id, typeKey: 'action', title: 'Carte libre de B' });
    const bCols = (await w.a.call('board.createColumns', { projectId: b.id, viewKey: VIEW, columns: [{ label: 'B1', rank: 'G' }, { label: 'B2', rank: 'P' }] })).columns;
    await w.a.call('board.placeCard', { itemId: x.id, viewKey: VIEW, columnId: bCols[0]!.id });
    await settle(w);
    const before = PLACEMENTS(w.p);
    expect(before).toHaveLength(1);

    // Un vrai retrait donne la forme de l'opération ; la copie forgée désigne les cartes de B.
    const [first, second, third] = [columns[0]!, columns[1]!, columns[2]!];
    await replayAsOldPost(w.a, 'board.removeColumn', { projectId: a1.id, viewKey: VIEW, id: third.id, destinationId: second.id, cardIds: [] });
    const original = opsOf(w.a, 'board.removeColumn').at(-1)!;
    forge(w.a, original, 'op-forgee-retrait', { ...JSON.parse(original.params!), id: first.id, destinationId: second.id, cardIds: [x.id, y.id] });
    await w.a.call('sync.syncNow');
    await settle(w);

    // A n'a pas exécuté l'opération injectée dans sa file : seuls N et le point la rejouent.
    for (const p of [w.n, w.p]) {
      expect(PLACEMENTS(p), 'aucune ligne ne bouge, aucune ligne nouvelle').toEqual(before.map((r) => ({ ...r })));
      expect(COLUMNS(p).some((c) => c.id === first.id), 'la colonne du projet A est bien retirée').toBe(false);
    }
    const state = await w.n.call('board.get', { projectId: b.id, viewKey: VIEW });
    expect(state.placements).toEqual([{ itemId: x.id, columnId: bCols[0]!.id }]);
    // Le Journal du projet B n'a rien à dire : « placée » n'y est écrit que pour une vraie pose.
    await w.n.call('board.placeCard', { itemId: y.id, viewKey: VIEW, columnId: bCols[1]!.id });
    await settle(w);
    expect(PLACEMENTS(w.p).find((r) => r.item_id === y.id)).toMatchObject({ project_id: b.id, column_id: bCols[1]!.id });
    expect(PLACEMENTS(w.n)).toEqual(PLACEMENTS(w.p));
  }, 300_000);
});
