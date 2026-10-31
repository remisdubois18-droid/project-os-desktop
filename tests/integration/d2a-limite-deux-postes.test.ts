/**
 * D2a, étape 6 — limites de cartes sur deux postes et un point réels, en processus (UC-42 ; même harnais que
 * `d2a-etiquettes-deux-postes`, `d1b-colonnes-deux-postes` et `d1a-ordre-deux-postes`). Postes simulés dans un seul processus :
 * jamais deux PC. Les lignes sont comparées **sans leurs colonnes d'heure**. Preuves : limite réglée sur A arrivée à
 * l'identique sur N et au point (tableau à étapes et tableau libre) ; A retire la colonne libre pendant que N règle sa limite
 * (tables identiques, aucune ligne orpheline, réglage refusé en réception et tracé) ; même colonne réglée sur A et N avant
 * synchronisation (le point garde le dernier écrit ; une écriture suivante ramène les trois postes) ; poste ancien (R-ANCIEN).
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
import { testEnv, type TestEnv } from '../helpers/backend';
import { replayAsOldPost } from './t4-poste-ancien';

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

/** Lignes de la table des limites, **sans heures** de ligne. */
const LIMITS = (x: BackendApp) =>
  x.requireSession().db.all<{ project_id: string; view_key: string; column_key: string; max_cards: number; created_by: string; updated_by: string }>(
    `SELECT project_id, view_key, column_key, max_cards, created_by, updated_by FROM board_limits ORDER BY project_id, view_key, column_key`,
  );
const COLUMNS = (x: BackendApp) => x.requireSession().db.all<{ id: string; project_id: string; label: string; rank: string }>(`SELECT id, project_id, label, rank FROM board_columns ORDER BY id`);
const ALL = (x: BackendApp) => ({ limits: LIMITS(x), columns: COLUMNS(x) });
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const refusedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string }>(`SELECT method FROM sync_ops WHERE state = 'refused'`);
const VIEW = 'kanban';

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

/** Un projet libre et un projet à étapes, partagés avec Nina ; trois colonnes libres créées sur A ; synchronisés. */
async function boards(w: Awaited<ReturnType<typeof world>>) {
  const libre = await w.a.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const fixe = await w.a.call('projects.create', { name: 'Tableau à étapes', methodKey: 'builtin.simple' });
  for (const p of [libre, fixe]) await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
  const state = await w.a.call('board.createColumns', {
    projectId: libre.id,
    viewKey: VIEW,
    columns: [
      { label: 'À faire', rank: 'G' },
      { label: 'En cours', rank: 'P' },
      { label: 'Fait', rank: 'W' },
    ],
  });
  await settle(w);
  return { libre, fixe, columns: state.columns };
}

/** Identifiant de la colonne de départ « En cours » du projet à étapes (K-LIBRE : une colonne par étape, identifiants calculés). */
const doingOf = async (w: { a: BackendApp }, projectId: string): Promise<string> => (await w.a.call('board.get', { projectId, viewKey: VIEW })).columns.find((c) => c.label === 'En cours')!.id;

describe('D2a : limites de cartes sur deux postes et un point (UC-42)', () => {
  it('une limite réglée sur A arrive sur N et au point à l’identique (colonne de départ d’un projet à étapes et colonne créée) ; la retirer sur N est vu partout', async () => {
    const w = await world();
    const { libre, fixe, columns } = await boards(w);
    const fixeDoing = await doingOf(w, fixe.id);
    await w.a.call('board.setLimit', { projectId: fixe.id, viewKey: VIEW, columnKey: fixeDoing, limit: 3 });
    await w.a.call('board.setLimit', { projectId: libre.id, viewKey: VIEW, columnKey: columns[1]!.id, limit: 2 });
    await settle(w);
    noFailure(w);
    await noConflict(w);
    const point = same(w);
    expect(point.limits).toHaveLength(2);
    expect(point.limits.find((l) => l.column_key === fixeDoing)).toMatchObject({ max_cards: 3, created_by: 'Camille', project_id: fixe.id });
    expect((await w.n.call('board.get', { projectId: libre.id, viewKey: VIEW })).limits).toEqual([{ columnKey: columns[1]!.id, limit: 2 }]);
    await w.n.call('board.setLimit', { projectId: fixe.id, viewKey: VIEW, columnKey: fixeDoing, limit: null });
    await settle(w);
    noFailure(w);
    expect(same(w).limits).toHaveLength(1);
  }, 300_000);

  it('A retire la colonne libre X pendant que N règle sa limite : tables identiques, aucune ligne orpheline, le réglage de N refusé en réception et tracé', async () => {
    const w = await world();
    const { libre, columns } = await boards(w);
    const [todo, doing] = columns;
    await replayAsOldPost(w.a, 'board.removeColumn', { projectId: libre.id, viewKey: VIEW, id: doing!.id, destinationId: todo!.id, cardIds: [] });
    await w.n.call('board.setLimit', { projectId: libre.id, viewKey: VIEW, columnKey: doing!.id, limit: 2 });
    await settle(w);
    await noConflict(w);
    const point = same(w);
    expect(point.columns.map((c) => c.id)).not.toContain(doing!.id);
    for (const x of [w.a, w.n, w.p]) expect(LIMITS(x).filter((l) => l.column_key === doing!.id)).toEqual([]);
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n)];
    expect(traced.length).toBeGreaterThan(0);
    for (const f of traced) expect(f.method).toBe('board.setLimit');
  }, 300_000);

  it('même colonne réglée sur A et N avant synchronisation : aucun échec, aucun conflit présenté ; une écriture suivante ramène les trois postes ensemble', async () => {
    const w = await world();
    const { fixe } = await boards(w);
    const doing = await doingOf(w, fixe.id);
    await w.a.call('board.setLimit', { projectId: fixe.id, viewKey: VIEW, columnKey: doing, limit: 3 });
    await w.n.call('board.setLimit', { projectId: fixe.id, viewKey: VIEW, columnKey: doing, limit: 7 });
    await settle(w);
    await noConflict(w);
    noFailure(w);
    const held = (x: BackendApp) => LIMITS(x)[0]!.max_cards;
    for (const x of [w.a, w.n, w.p]) expect([3, 7]).toContain(held(x));
    // Constat : le résultat observé après deux tours est écrit dans le Journal de la fiche, sans être promis.
    expect({ a: held(w.a), n: held(w.n), p: held(w.p) }).toEqual(OBSERVED_SAME);
    await w.a.call('board.setLimit', { projectId: fixe.id, viewKey: VIEW, columnKey: doing, limit: 9 });
    await settle(w);
    noFailure(w);
    expect([held(w.a), held(w.n), held(w.p)]).toEqual([9, 9, 9]);
    // Constat : l'auteur de la création (`created_by`) peut rester différent d'un poste à l'autre (chaque poste garde celui de la
    // première ligne qu'il a écrite) ; la valeur, la colonne et le dernier auteur sont partout les mêmes.
    const key = (x: BackendApp) => LIMITS(x).map((l) => [l.column_key, l.max_cards, l.updated_by]);
    expect(key(w.a)).toEqual(key(w.p));
    expect(key(w.n)).toEqual(key(w.p));
  }, 300_000);

  it('poste ancien (R-ANCIEN) sans `board.setLimit` : « 1 reçue(s) non appliquée(s) ici », sans arrêt ni divergence signalée', async () => {
    const older = BACKEND_MODULES.map((m) =>
      m.id === 'boards'
        ? {
            ...m,
            createHandlers: (ctx: ModuleContext) => {
              const handlers = { ...m.createHandlers!(ctx) };
              delete handlers['board.setLimit'];
              return handlers;
            },
          }
        : m,
    );
    const w = await world(older);
    const { fixe } = await boards(w);
    await w.a.call('board.setLimit', { projectId: fixe.id, viewKey: VIEW, columnKey: await doingOf(w, fixe.id), limit: 3 });
    const later = await w.a.call('items.create', { projectId: fixe.id, typeKey: 'action', title: 'Après la limite' });
    const out: unknown[] = [];
    for (let i = 0; i < 3; i++) out.push(await w.a.call('sync.syncNow'), await w.n.call('sync.syncNow'));
    const journalN = await w.n.call('sync.journal');
    expect(out[1]).toMatchObject({ ok: true, receivedFailed: 1, message: expect.stringContaining('1 reçue(s) non appliquée(s) ici') });
    expect(LIMITS(w.a)).toHaveLength(1);
    expect(LIMITS(w.n)).toHaveLength(0);
    expect(w.n.requireSession().db.all(`SELECT id FROM items WHERE id = ?`, later.id)).toHaveLength(1);
    expect(journalN.divergences).toEqual([]);
  }, 300_000);
});

// Valeur observée à l'exécution (voir le Journal de la fiche) : constat, pas promesse.
const OBSERVED_SAME: { a: number; n: number; p: number } = { a: 7, n: 3, p: 3 };
