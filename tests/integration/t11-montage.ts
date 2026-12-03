/**
 * Montage commun des essais à deux postes de T11a : un poste A (administrateur Camille), un point, un poste N (Nina, écriture et suppression sur le projet, sauf option),
 * en processus (jamais deux PC). Même harnais que `t6-tri-deux-postes`. Aucun jour courant : toutes les dates sont fixes.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, expect } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

export const VIEW = 'kanban';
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

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES, clock?: () => Date): BackendApp {
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => m.createHandlers!(ctx) } : m));
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: wrapped,
    ...(clock ? { clock } : {}),
  });
}

/** Lignes de la table de l'archive, **sans heures** de ligne. */
export const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
export const refusedHere = (x: BackendApp) => x.requireSession().db.all<{ id: string; method: string; reason: string | null }>(`SELECT id, method, reason FROM sync_ops WHERE state = 'refused'`);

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

export async function world(modulesN: readonly BackendModule[] = BACKEND_MODULES, clock?: () => Date) {
  env = testEnv();
  const root = env.root;
  // `clock` : horloge injectée des trois applications (T11c : la date du poste doit être proche de l'horloge) ; sans elle, l'horloge réelle.
  const a = app('A', BACKEND_MODULES, clock);
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await publishFree(a, 'essai.libre', true);
  await publishFree(a, 'essai.sansvue', false);
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point', BACKEND_MODULES, clock);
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
  const n = app('N', modulesN, clock);
  await n.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n, nina };
}
export type World = Awaited<ReturnType<typeof world>>;

export const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run.ok, JSON.stringify(run)).toBe(true);
  expect(run.realigned ?? false).toBe(false);
  return run;
};
export const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};
export const noConflict = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
};

export interface OpRow {
  id: string;
  method: string;
  params: string | null;
}
export const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, method, params FROM sync_ops WHERE method = ? ORDER BY rowid', method);
export const forge = (x: BackendApp, from: OpRow, id: string, params: unknown): void => {
  x.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    JSON.stringify(params),
    from.id,
  );
};




/**
 * Deux projets libres partagés avec Nina, des colonnes, des cartes ; échange complet fait. S3a-1b : depuis la bascule, une Modification ne met plus de
 * côté ni ne fait revenir ; Nina reçoit donc aussi « Partage : Suppression » sur chaque projet, pour que les essais gardent leur objet (la réplication
 * du geste). `suppression: false` : Modification seule (essais de refus, à part).
 */
export async function boards(w: World, options: { suppression?: boolean } = {}) {
  const mk = async (name: string) => {
    const p = await w.a.call('projects.create', { name, methodKey: 'essai.libre' });
    await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
    if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: p.id } });
    const [a, b] = (await w.a.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
    return { p, a: a!, b: b! };
  };
  const one = await mk('Libre');
  const two = await mk('Libre 2');
  const card = async (projectId: string, title: string) => (await w.a.call('items.create', { projectId, typeKey: 'action', title, fields: {} }))!;
  const cards = [await card(one.p.id, 'Charlie'), await card(one.p.id, 'Alice')];
  const foreign = await card(two.p.id, 'Carte d’un autre projet');
  await settle(w);
  return { one, two, cards, foreign };
}

export const cardSpec = (steps: Record<string, unknown>[] = [{ kind: 'done', done: true }]) => ({ target: { kind: 'card' }, steps });
export const rowsOf = (x: BackendApp, table: string): Record<string, unknown>[] => x.requireSession().db.all<Record<string, unknown>>(`SELECT * FROM ${table} ORDER BY 1`);
/** Lignes d'une table sans les colonnes d'heure ni de poste (comparaison entre postes). */
export const stripped = (rows: Record<string, unknown>[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !/_at$|^started_station$/.test(k))));
