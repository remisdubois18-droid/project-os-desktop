/**
 * Partage simple d'un projet, deux postes et un point réels, en processus (fiche P1a ; forme de
 * `acces-rattachement-deux-postes.test.ts`). Preuves : la création d'un projet par un compte sans rôle (Nina, poste N),
 * son rôle Propriétaire (crochet `afterProjectCreate`, identifiant d'attribution imposé au rejeu), un partage par la
 * propriétaire non administrateur et un transfert par l'administratrice (poste A) sont acceptés au point, rejoués sur
 * les autres postes sans « Rejeu divergent » ni opération reçue en échec, et les tables `access_roles` /
 * `access_assignments` sont identiques partout (rôles système à identifiants fixes posés par la migration).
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
import { SHARING_ROLE_IDS } from '../../src/core/access';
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


const PROJECT_ROWS = (x: BackendApp) => x.requireSession().db.all<{ id: string; account_id: string; role_id: string; project_id: string }>(`SELECT id, account_id, role_id, project_id FROM access_assignments ORDER BY id`);
const ROLE_ROWS = (x: BackendApp) => x.requireSession().db.all<{ id: string; name: string; permissions: string; rev: number }>(`SELECT id, name, permissions, rev FROM access_roles ORDER BY id`);

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const max = await a.call('access.createAccount', { name: 'Max' });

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

  const station = async (name: string, accountId: string) => {
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const s = app(name);
    await s.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await s.x.call('access.selectAccount', { accountId });
    return s;
  };
  const n = await station('N', nina.id);
  const m = await station('M', max.id);
  return { a, p, n, m, camille, nina, max };
}

/** Opérations reçues non appliquées au journal du poste. */
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

describe('P1a : partage simple d’un projet sur deux postes et un point', () => {
  it('création sans rôle, partage par la propriétaire, transfert par l’administratrice : rejoués partout, sans rejeu divergent', async () => {
    const w = await world();
    // Nina (aucun rôle) crée son projet sur son poste : acceptée au point, Propriétaire posé par le crochet.
    const created = await w.n.x.call('projects.create', { name: 'Projet de Nina', methodKey: 'builtin.simple' });
    expect(await w.n.x.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, receivedFailed: 0 });
    const atPoint = w.p.requireSession().db;
    expect(atPoint.get('SELECT 1 AS x FROM projects WHERE id = ?', created.id)).toBeDefined();
    expect(PROJECT_ROWS(w.p).filter((r) => r.project_id === created.id)).toEqual([expect.objectContaining({ account_id: w.nina.id, role_id: SHARING_ROLE_IDS.owner })]);
    expect(PROJECT_ROWS(w.n.x)).toEqual(PROJECT_ROWS(w.p));

    // Nina partage seule avec Max (Modification) depuis son poste.
    await w.n.x.call('access.shareProject', { projectId: created.id, accountId: w.max.id, level: 'write' });
    expect(await w.n.x.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, receivedFailed: 0 });
    expect(PROJECT_ROWS(w.p).filter((r) => r.project_id === created.id).map((r) => [r.account_id, r.role_id]).sort()).toEqual(
      [[w.nina.id, SHARING_ROLE_IDS.owner], [w.max.id, SHARING_ROLE_IDS.write]].sort(),
    );

    // L'administratrice (poste A) reçoit, puis transfère la propriété à Max, Nina gardant la Lecture.
    const received = await w.a.call('sync.syncNow');
    expect(received).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await w.a.call('access.projectShares', { projectId: created.id })).ownerId).toBe(w.nina.id);
    await w.a.call('access.transferProjectOwner', { projectId: created.id, newOwnerId: w.max.id, formerAccess: 'read', motif: 'Reprise du projet par Max' });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, receivedFailed: 0 });

    // Les autres postes rejouent sans divergence, et les tables d'accès sont identiques partout.
    for (const s of [w.n.x, w.m.x]) {
      const run = await s.call('sync.syncNow');
      expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
      expect(run.realigned ?? false).toBe(false);
      expect(failedHere(s)).toEqual([]);
    }
    expect(failedHere(w.a)).toEqual([]);
    const finalAtPoint = PROJECT_ROWS(w.p);
    expect(finalAtPoint.filter((r) => r.project_id === created.id).map((r) => [r.account_id, r.role_id]).sort()).toEqual(
      [[w.max.id, SHARING_ROLE_IDS.owner], [w.nina.id, SHARING_ROLE_IDS.read]].sort(),
    );
    for (const s of [w.a, w.n.x, w.m.x]) {
      expect(PROJECT_ROWS(s)).toEqual(finalAtPoint);
      expect(ROLE_ROWS(s)).toEqual(ROLE_ROWS(w.p));
    }
    expect(ROLE_ROWS(w.p).filter((r) => r.id.startsWith('systeme-')).map((r) => r.rev)).toEqual([1, 1, 1, 1]); // S3a-1b : « Partage : Suppression », quatrième rôle système
    // Max, nouveau propriétaire, gère maintenant la liste depuis son poste.
    expect((await w.m.x.call('access.projectShares', { projectId: created.id })).ownerId).toBe(w.max.id);
  }, 180_000);

  it('P1b : le N+1 reçoit et lit le projet de son équipe sur son poste, sans pouvoir y écrire ; retiré du N+1, il le perd partout', async () => {
    const w = await world();
    const ACCOUNTS = (x: BackendApp) => x.requireSession().db.all<{ id: string; manager_id: string | null }>('SELECT id, manager_id FROM access_accounts ORDER BY id');
    const refusedHere = async (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // L'administratrice (poste A) fait de Max le N+1 de Nina ; le lien est une opération répliquée comme les autres.
    await w.a.call('access.updateAccount', { id: w.nina.id, rev: w.nina.rev, managerId: w.max.id });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    // Nina crée son projet et y met une tâche ; Max (poste M) le reçoit parce que Nina est dans son équipe.
    const created = await w.n.x.call('projects.create', { name: 'Projet de Nina', methodKey: 'builtin.simple' });
    const task = await w.n.x.call('items.create', { projectId: created.id, typeKey: 'action', title: 'Tâche de Nina' });
    expect(await w.n.x.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    for (const s of [w.n.x, w.m.x]) {
      const run = await s.call('sync.syncNow');
      expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
      expect(run.realigned ?? false).toBe(false);
      expect(failedHere(s)).toEqual([]);
    }
    expect(ACCOUNTS(w.m.x)).toEqual(ACCOUNTS(w.p));
    expect(ACCOUNTS(w.n.x)).toEqual(ACCOUNTS(w.p));
    expect(ACCOUNTS(w.p).find((r) => r.id === w.nina.id)?.manager_id).toBe(w.max.id);
    // Poste de Max : le projet est là, il le lit, il n'écrit rien (et aucune attribution n'a été créée pour lui).
    expect((await w.m.x.call('projects.list')).map((p) => p.name)).toEqual(['Projet de Nina']);
    expect((await w.m.x.call('items.list', { projectId: created.id })).map((i) => i.title)).toEqual(['Tâche de Nina']);
    await refusedHere(w.m.x.call('items.create', { projectId: created.id, typeKey: 'action', title: 'Intrus' }));
    await refusedHere(w.m.x.call('items.update', { id: task.id, rev: task.rev, title: 'Réécrit' }));
    await refusedHere(w.m.x.call('access.shareProject', { projectId: created.id, accountId: w.max.id, level: 'write' }));
    expect(PROJECT_ROWS(w.m.x).filter((r) => r.account_id === w.max.id)).toEqual([]);
    expect(PROJECT_ROWS(w.m.x)).toEqual(PROJECT_ROWS(w.p));
    // Rien écrit côté Max : le point n'a reçu aucune opération de son poste.
    expect(await w.m.x.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, receivedFailed: 0 });

    // Retiré du N+1 sur le poste A : Max perd la lecture sur son poste après synchronisation, sans divergence.
    const nina = (await w.a.call('access.accounts')).find((a) => a.id === w.nina.id)!;
    await w.a.call('access.updateAccount', { id: nina.id, rev: nina.rev, managerId: null });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    const after = await w.m.x.call('sync.syncNow');
    expect(after).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(failedHere(w.m.x)).toEqual([]);
    expect(ACCOUNTS(w.m.x)).toEqual(ACCOUNTS(w.p));
    expect(await w.m.x.call('projects.list')).toEqual([]);
    await refusedHere(w.m.x.call('projects.get', { id: created.id }));
    await refusedHere(w.m.x.call('items.list', { projectId: created.id }));
  }, 180_000);
});
