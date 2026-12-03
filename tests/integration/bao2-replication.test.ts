/**
 * BAO-2 (D-259) — parent d'un élément sur deux postes et un point réels, en processus (UC-16, UC-42 ; harnais de
 * `d1a-ordre-deux-postes`). Preuves : un parent posé puis changé sur A se lit pareil sur N et au point ; deux déplacements
 * croisés (X sous Y sur A, Y sous X sur N) ne laissent jamais de boucle : le second est refusé au rejeu et suit le chemin
 * habituel des écritures non retenues. Limite assumée : les postes sont simulés dans un seul processus.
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
import { WBS_MAX_DEPTH } from '../../src/core/domain/wbs-tree';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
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
function app(name: string): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  const x = env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules,
  });
  return { x, contexts };
}


interface Row {
  ref: string;
  parent: string | null;
  rev: number;
}
/** Parent lu par sa référence (la même partout). */
const ROWS = (x: BackendApp): Row[] =>
  x.requireSession().db.all<Row>(
    `SELECT i.ref AS ref, p.ref AS parent, i.rev AS rev FROM items i LEFT JOIN items p ON p.id = i.parent_id ORDER BY i.ref COLLATE BINARY`,
  );
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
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
  const n = app('N');
  await n.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n: n.x, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(run.realigned ?? false).toBe(false);
  expect(failedHere(x)).toEqual([]);
  return run;
};
/** Deux tours complets : tout ce qui a été écrit sur un poste est passé par le point et revenu sur l'autre. */
const settle = async (w: { a: BackendApp; n: BackendApp }) => {
  await sync(w.n);
  await sync(w.a);
  await sync(w.n);
  await sync(w.a);
};
const sameEverywhere = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
  const point = ROWS(w.p);
  expect(ROWS(w.a)).toEqual(point);
  expect(ROWS(w.n)).toEqual(point);
  return point;
};
/** Aucune boucle : chaque chaîne de parents se termine en moins de `WBS_MAX_DEPTH` pas. */
const noCycle = (x: BackendApp) => {
  const rows = x.requireSession().db.all<{ id: string; parent_id: string | null }>('SELECT id, parent_id FROM items');
  const parent = new Map(rows.map((r) => [r.id, r.parent_id]));
  for (const r of rows) {
    let cur: string | null | undefined = r.id;
    let steps = 0;
    while (cur && steps <= WBS_MAX_DEPTH) {
      cur = parent.get(cur) ?? null;
      steps += 1;
    }
    expect(steps, r.id).toBeLessThanOrEqual(WBS_MAX_DEPTH);
  }
};
const noConflict = async (w: { a: BackendApp; n: BackendApp }) => {
  for (const x of [w.a, w.n]) expect(await x.call('sync.conflicts', {})).toEqual([]);
};

const opState = (x: BackendApp, id: string) => {
  const r = x.requireSession().db.get<{ state: string; error: string | null }>('SELECT state, error FROM sync_ops WHERE id = ?', id);
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string; message?: string }) : undefined } : undefined;
};
const lastOp = (x: BackendApp, method: string) => x.requireSession().db.get<{ id: string }>('SELECT id FROM sync_ops WHERE method = ? ORDER BY rowid DESC LIMIT 1', method)!.id;

describe('BAO-2 : parent sur deux postes et un point (UC-16, UC-42)', () => {
  it('posé puis changé sur A : pareil sur N et au point ; rev inchangée partout', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    const [x, y, z] = [
      await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'X' }),
      await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Y' }),
      await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Z' }),
    ];
    const enfant = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Enfant', parentId: x.id });
    await settle(w);
    expect(sameEverywhere(w)).toEqual([
      { ref: 'A-1', parent: null, rev: 1 },
      { ref: 'A-2', parent: null, rev: 1 },
      { ref: 'A-3', parent: null, rev: 1 },
      { ref: 'A-4', parent: 'A-1', rev: 1 },
    ]);
    await w.a.call('items.setParent', { id: z.id, parentId: y.id });
    await w.a.call('items.setParent', { id: enfant.id, parentId: z.id });
    await settle(w);
    expect(sameEverywhere(w).map((r) => [r.ref, r.parent, r.rev])).toEqual([['A-1', null, 1], ['A-2', null, 1], ['A-3', 'A-2', 1], ['A-4', 'A-3', 1]]);
    // N le change à son tour : A le lit pareil.
    await w.n.call('items.setParent', { id: enfant.id, parentId: null });
    await settle(w);
    expect(sameEverywhere(w).find((r) => r.ref === 'A-4')!.parent).toBeNull();
    expect((await w.n.call('items.get', { id: enfant.id })).parentId).toBeUndefined();
    await noConflict(w);
  }, 300_000);

  it('relance 1 — N supprime P pendant que A crée C sous P : au rejeu, la création est acceptée partout (C sous P supprimé)', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    const pp = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'P' });
    await settle(w);
    await w.n.call('items.delete', { id: pp.id, rev: pp.rev });
    const c = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'C', parentId: pp.id });
    const opA = lastOp(w.a, 'items.create');
    await sync(w.n); // le point reçoit d'abord la suppression
    const runA = await w.a.call('sync.syncNow');
    expect(runA).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
    expect(opState(w.a, opA)!.state).not.toBe('refused');
    await settle(w);
    const view = sameEverywhere(w);
    expect(view.find((r) => r.ref === c.ref)).toMatchObject({ parent: pp.ref });
    for (const s of [w.a, w.n, w.p]) noCycle(s);
    // Hors rejeu, un parent supprimé reste refusé (inchangé).
    await expect(w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'D', parentId: pp.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    await noConflict(w);
  }, 300_000);

  it('déplacements croisés avant synchronisation : jamais de boucle ; le second est refusé au rejeu et tracé', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
    const x = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'X' });
    const y = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Y' });
    await settle(w);
    await w.n.call('items.setParent', { id: y.id, parentId: x.id }); // Y sous X sur N
    await w.a.call('items.setParent', { id: x.id, parentId: y.id }); // X sous Y sur A
    const opA = lastOp(w.a, 'items.setParent');
    await sync(w.n); // le point reçoit d'abord Y sous X
    const runA = await w.a.call('sync.syncNow');
    // Le point refuse X sous Y (boucle), A refuse Y sous X reçu du point (boucle) : chemin habituel des écritures non retenues.
    expect(runA).toMatchObject({ ok: true, refused: 1, receivedFailed: 1 });
    expect(opState(w.a, opA)).toEqual({ state: 'refused', error: { code: 'VALIDATION', message: 'Boucle : A-2 est déjà un sous-élément de A-1.' } });
    expect(failedHere(w.a)).toEqual([{ method: 'items.setParent', error: JSON.stringify({ code: 'VALIDATION', message: 'Boucle : A-1 est déjà un sous-élément de A-2.' }) }]);
    for (let i = 0; i < 2; i++) {
      await sync(w.n);
      await w.a.call('sync.syncNow');
    }
    for (const s of [w.a, w.n, w.p]) noCycle(s);
    const pointView = [{ ref: 'A-1', parent: null, rev: 1 }, { ref: 'A-2', parent: 'A-1', rev: 1 }];
    expect(ROWS(w.p)).toEqual(pointView);
    expect(ROWS(w.n)).toEqual(pointView);
    // LIMITE CONSTATÉE (écrite au journal et au guide) : A garde sa propre valeur (X sous Y) tant que la personne n'agit pas ;
    // son écriture refusée reste dite (état « refused », phrase « Boucle »). Deux gestes de A ramènent les trois postes ensemble.
    expect(ROWS(w.a)).toEqual([{ ref: 'A-1', parent: 'A-2', rev: 1 }, { ref: 'A-2', parent: null, rev: 1 }]);
    await w.a.call('items.setParent', { id: x.id, parentId: null });
    await w.a.call('items.setParent', { id: y.id, parentId: x.id });
    for (let i = 0; i < 2; i++) {
      await w.a.call('sync.syncNow');
      await sync(w.n);
    }
    expect(sameEverywhere(w)).toEqual(pointView);
    // La réception refusée reste tracée sur A (rien n'est effacé en silence).
    expect(failedHere(w.a).map((f) => f.method)).toEqual(['items.setParent']);
    for (const s of [w.a, w.n, w.p]) noCycle(s);
  }, 300_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * ne supprime plus une fiche (`items.delete`). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : BAO-2, second compte en Modification seule', () => {
  it('supprimer une fiche (items.delete) : FORBIDDEN, rien d’écrit', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    const pp = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'P' });
    await settle(w);
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    const before = ROWS(w.n);
    await expect(w.n.call('items.delete', { id: pp.id, rev: pp.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    expect(ROWS(w.n)).toEqual(before);
    await settle(w);
    expect(ROWS(w.p)).toEqual(before);
    expect((await w.a.call('items.get', { id: pp.id })).deletedAt ?? null).toBeNull();
  }, 300_000);
});
