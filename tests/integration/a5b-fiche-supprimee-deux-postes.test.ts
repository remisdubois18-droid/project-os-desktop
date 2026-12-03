/**
 * A5B, deux postes : la fiche d'un élément supprimé se lit et se restaure aussi chez un second poste (UC-42, non-régression ;
 * UC-37), sans méthode rejouée nouvelle : `items.restore`, déjà rejoué, reçoit des opérations forgées (leçon 2 de l'audit
 * croisé) en nommant le compte émetteur. Modèle : `a5-projet-corbeille-deux-postes.test.ts` (lu, non modifié). Postes
 * simulés dans un seul processus, point réel : jamais deux PC. Lignes comparées sans leurs colonnes d'heure de ligne.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

describe('A5B : fiche d’un élément supprimé, deux postes simulés et un point', () => {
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
    const contexts = new Map<string, ModuleContext>();
    const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
    return env.makeApp({
      settingsDir: join(env.root, `reglages-${name}`),
      defaultWorkspacesDir: join(env.root, 'espaces'),
      defaultUserName: name,
      secrets: new MemorySecretStore(),
      modules: wrapped,
    });
  }

  /** Projets, éléments et commentaires, **sans heures** de ligne (ni `deleted_at`, instant du rejeu) ; `trashed` dit s'il est posé. */
  const PROJECTS = (x: BackendApp) =>
    x.requireSession().db.all<{ id: string; name: string; status: string; rev: number; trashed: number }>(`SELECT id, name, status, rev, deleted_at IS NOT NULL AS trashed FROM projects ORDER BY id`);
  const ITEMS = (x: BackendApp) =>
    x.requireSession().db.all<{ id: string; project_id: string; title: string; rev: number; gone: number }>(`SELECT id, project_id, title, rev, deleted_at IS NOT NULL AS gone FROM items ORDER BY id`);
  const ALL = (x: BackendApp) => ({ projects: PROJECTS(x), items: ITEMS(x) });
  const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
  /** Opérations reçues non appliquées ici pour cause de conflit de révision (deux postes qui écrivent en même temps) : jamais autre chose. */
  const onlyRevConflicts = (x: BackendApp) => {
    for (const f of failedHere(x)) {
      expect(['projects.delete', 'projects.restore', 'projects.close', 'items.delete', 'items.restore']).toContain(f.method);
      expect(JSON.parse(f.error).code).toBe('CONFLICT');
    }
  };
  const opState = (x: BackendApp, id: string) => {
    const r = x.requireSession().db.get<{ state: string; error: string | null; reason: string | null }>('SELECT state, error, reason FROM sync_ops WHERE id = ?', id);
    return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string; message?: string }) : undefined, reason: r.reason } : undefined;
  };

  async function world(modulesN: readonly BackendModule[] = BACKEND_MODULES) {
    env = testEnv();
    const root = env.root;
    const a = app('A');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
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

  const sync = async (x: BackendApp) => {
    const run = await x.call('sync.syncNow');
    expect(run.ok, JSON.stringify(run)).toBe(true);
    return run;
  };
  const settle = async (w: { a: BackendApp; n: BackendApp }) => {
    await sync(w.n);
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
  };
  const same = (w: { a: BackendApp; n: BackendApp; p: BackendApp }) => {
    const point = ALL(w.p);
    expect(ALL(w.a)).toEqual(point);
    expect(ALL(w.n)).toEqual(point);
    return point;
  };


  const rev = async (x: BackendApp, id: string) => (await x.call('projects.get', { id })).project.rev;
  const itemRev = async (x: BackendApp, id: string) => (await x.call('items.get', { id })).rev;
  const targeted = (x: BackendApp, projectId: string, id: string) => x.call('items.list', { projectId, ids: [id], includeDeleted: true });

  /** Alpha (Nina y écrit ou y lit selon `level`) avec deux cartes ; Bêta (Nina y lit) avec une carte ; A-1 supprimée ; synchronisés. */
  async function projects(w: Awaited<ReturnType<typeof world>>, level: 'write' | 'read' = 'write', options: { suppression?: boolean } = {}) {
    const alpha = await w.a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: alpha.id, accountId: w.nina.id, level });
    // S3a-1b : la Modification ne supprime ni ne restaure plus ; Nina reçoit aussi « Partage : Suppression » sur Alpha, pour que les essais gardent leur objet.
    if (level === 'write' && options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: alpha.id } });
    const a1 = await w.a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Première' });
    const a2 = await w.a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Seconde' });
    const beta = await w.a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    const b1 = await w.a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Carte de Bêta' });
    await w.a.call('access.shareProject', { projectId: beta.id, accountId: w.nina.id, level: 'read' });
    await w.a.call('items.delete', { id: a1.id, rev: a1.rev });
    await w.a.call('items.delete', { id: b1.id, rev: b1.rev });
    await settle(w);
    return { alpha, beta, a1, a2, b1 };
  }
  interface OpRow {
    id: string;
    params: string | null;
  }
  const opsOf = (x: BackendApp, method: string) => x.requireSession().db.all<OpRow>('SELECT id, params FROM sync_ops WHERE method = ? ORDER BY rowid', method);
  const forge = (x: BackendApp, from: OpRow, id: string, params: unknown, method?: string): void => {
    x.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT ?, COALESCE(?, method), ?, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
      id,
      method ?? null,
      JSON.stringify(params),
      from.id,
    );
  };
  const goneAt = (x: BackendApp, id: string) => x.requireSession().db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM items WHERE id = ?', id)!.deleted_at;

  it('suppression chez A : au poste N la lecture ciblée rend l’élément supprimé ; N le restaure ; A et le point le reçoivent, avec N pour auteur', async () => {
    const w = await world();
    const { alpha, a1 } = await projects(w);
    const read = await targeted(w.n, alpha.id, a1.id);
    expect(read).toHaveLength(1);
    expect(read[0]).toMatchObject({ id: a1.id, ref: a1.ref, deletedAt: expect.any(String) });
    expect((await w.n.call('items.get', { id: a1.id })).deletedAt).toEqual(expect.any(String));
    const eventsBefore = (await w.n.call('history.list', { entityId: a1.id, limit: 100 })).length;
    // lire n'écrit rien
    expect((await w.n.call('history.list', { entityId: a1.id, limit: 100 })).length).toBe(eventsBefore);

    await w.n.call('items.restore', { id: a1.id, rev: await itemRev(w.n, a1.id) });
    await settle(w);
    same(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(goneAt(x, a1.id), 'restauré partout').toBeNull();
      expect(failedHere(x)).toEqual([]);
    }
    const restored = (await w.a.call('history.list', { entityId: a1.id, limit: 100 })).filter((e) => e.action === 'restored');
    expect(restored.map((e) => e.actorName)).toEqual(['Nina']);
    expect((await targeted(w.a, alpha.id, a1.id))[0]!.deletedAt).toBeNull();
  }, 300_000);

  describe('opérations forgées (leçon 2), émetteur nommé', () => {
    it('Nina écrit dans Alpha seulement : items.restore forgé sur l’élément supprimé de Bêta est refusé, rien d’écrit, la file continue', async () => {
      const w = await world();
      const { alpha, b1 } = await projects(w);
      const a1 = (await w.n.call('items.list', { projectId: alpha.id, includeDeleted: true })).find((i) => i.deletedAt)!;
      await w.n.call('items.restore', { id: a1.id, rev: await itemRev(w.n, a1.id) });
      await settle(w);
      const original = opsOf(w.n, 'items.restore').at(-1)!;
      forge(w.n, original, 'op-forgee-restaurer-beta', { id: b1.id, rev: await itemRev(w.p, b1.id) });
      await w.n.call('sync.syncNow');
      await w.n.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'La file continue' });
      await settle(w);
      expect(opState(w.n, 'op-forgee-restaurer-beta')).toMatchObject({ state: 'refused' });
      for (const x of [w.a, w.n, w.p]) expect(goneAt(x, b1.id), 'toujours supprimée').not.toBeNull();
      expect(ITEMS(w.p).some((i) => i.title === 'La file continue')).toBe(true);
    }, 300_000);

    it('Nina lit Alpha sans y écrire (équivalent d’un Observateur) : items.restore forgé sur l’élément supprimé d’Alpha est refusé, rien d’écrit', async () => {
      const w = await world();
      const { alpha, beta, a1 } = await projects(w, 'read');
      // une opération réelle de Nina pour donner la forme : elle écrit dans Alpha seulement après un partage en écriture, puis le partage repasse en lecture
      await w.a.call('access.shareProject', { projectId: alpha.id, accountId: w.nina.id, level: 'write' });
      await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: alpha.id } }); // S3a-1b : la Modification ne supprime plus ; le retour en Lecture ci-dessous retire aussi la Suppression (R1)
      await settle(w);
      const a2 = (await w.n.call('items.list', { projectId: alpha.id })).find((i) => i.title === 'Seconde')!;
      await w.n.call('items.delete', { id: a2.id, rev: a2.rev });
      await w.n.call('items.restore', { id: a2.id, rev: await itemRev(w.n, a2.id) });
      await settle(w);
      await w.a.call('access.shareProject', { projectId: alpha.id, accountId: w.nina.id, level: 'read' });
      await settle(w);
      const original = opsOf(w.n, 'items.restore').at(-1)!;
      forge(w.n, original, 'op-forgee-observateur', { id: a1.id, rev: await itemRev(w.p, a1.id) });
      await w.n.call('sync.syncNow');
      await settle(w);
      expect(opState(w.n, 'op-forgee-observateur')).toMatchObject({ state: 'refused' });
      for (const x of [w.a, w.n, w.p]) expect(goneAt(x, a1.id), 'toujours supprimée').not.toBeNull();
      void beta;
    }, 300_000);

    it.each(['../x', '..\\x', 'x'.repeat(64), 'a\u0000b'])('identifiant hostile %j : refusé, rien d’écrit, la file continue', async (hostile) => {
      const w = await world();
      const { alpha, a1 } = await projects(w);
      await w.n.call('items.restore', { id: a1.id, rev: await itemRev(w.n, a1.id) });
      const original = opsOf(w.n, 'items.restore').at(-1)!;
      forge(w.n, original, 'op-forgee-identifiant', { id: hostile, rev: 1 });
      await w.n.call('sync.syncNow');
      await w.n.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Après la forgerie' });
      await settle(w);
      const forged = opState(w.n, 'op-forgee-identifiant');
      if (forged === undefined) w.n.requireSession().db.run(`DELETE FROM sync_ops WHERE id = 'op-forgee-identifiant'`);
      else expect(forged.state).toBe('refused');
      expect(ITEMS(w.p).some((i) => i.title === 'Après la forgerie')).toBe(true);
    }, 300_000);

    it('formes hostiles des paramètres (objet, tableau, champ en trop) : refusées par validation, rien d’écrit', async () => {
      const w = await world();
      const { a1 } = await projects(w);
      await w.n.call('items.restore', { id: a1.id, rev: await itemRev(w.n, a1.id) });
      const original = opsOf(w.n, 'items.restore').at(-1)!;
      await w.a.call('items.delete', { id: a1.id, rev: await itemRev(w.a, a1.id) }).catch(() => undefined);
      const before = ITEMS(w.p);
      forge(w.n, original, 'op-objet', { id: { $ne: 'x' }, rev: 1 });
      forge(w.n, original, 'op-tableau', [a1.id]);
      forge(w.n, original, 'op-en-trop', { id: a1.id, rev: 1, deletedAt: '2020-01-01T00:00:00.000Z' });
      await w.n.call('sync.syncNow');
      await settle(w);
      for (const id of ['op-objet', 'op-tableau', 'op-en-trop']) expect(opState(w.n, id), id).toMatchObject({ state: 'refused' });
      expect(ITEMS(w.p).map((i) => [i.id, i.title])).toEqual(before.map((i) => [i.id, i.title]));
    }, 300_000);
  });

  it('items.restore rejoué au poste 2 sur un projet clôturé entre-temps : refusé au point, rien d’écrit, la file continue', async () => {
    const w = await world();
    const { alpha, a1 } = await projects(w);
    await w.a.call('projects.close', { id: alpha.id, rev: await rev(w.a, alpha.id), kind: 'approved', comment: 'Terminé' });
    await sync(w.a); // le point connaît la clôture, N non
    await w.n.call('items.restore', { id: a1.id, rev: await itemRev(w.n, a1.id) });
    const op = opsOf(w.n, 'items.restore').at(-1)!;
    await sync(w.n);
    await settle(w);
    expect(opState(w.n, op.id)?.state).toMatch(/refused|failed|rejected|conflict/);
    expect(goneAt(w.p, a1.id), 'toujours supprimée au point').not.toBeNull();
    expect(goneAt(w.a, a1.id)).not.toBeNull();
    await w.n.call('access.selectAccount', { accountId: w.nina.id });
    await sync(w.n);
    for (const x of [w.a, w.p]) expect(failedHere(x)).toEqual([]);
  }, 300_000);

  it('items.restore rejoué au poste 2 sur un projet supprimé entre-temps : refusé au point, rien d’écrit, la file continue', async () => {
    const w = await world();
    const { alpha, beta, a1 } = await projects(w);
    await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    await sync(w.a);
    await w.n.call('items.restore', { id: a1.id, rev: await itemRev(w.n, a1.id) });
    const op = opsOf(w.n, 'items.restore').at(-1)!;
    await sync(w.n);
    await w.a.call('access.shareProject', { projectId: beta.id, accountId: w.nina.id, level: 'write' });
    await settle(w);
    await w.n.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Après le refus, dans Bêta' });
    await settle(w);
    expect(opState(w.n, op.id)?.state).toMatch(/refused|failed|rejected|conflict/);
    expect(goneAt(w.p, a1.id), 'toujours supprimée au point').not.toBeNull();
    expect(ITEMS(w.p).some((i) => i.title === 'Après le refus, dans Bêta')).toBe(true);
    for (const x of [w.a, w.p]) expect(failedHere(x)).toEqual([]);
  }, 300_000);

  /**
   * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, Nina ne supprime ni ne restaure plus une fiche. Essai à part,
   * avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait les comparaisons entre postes des essais ci-dessus.
   */
  it('S3a-1b : Nina en Modification seule ne supprime ni ne restaure une fiche d’Alpha (FORBIDDEN, rien d’écrit) ; elle la modifie toujours', async () => {
    const w = await world();
    const { a1, a2 } = await projects(w, 'write', { suppression: false });
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    const before = ALL(w.n);
    await expect(w.n.call('items.delete', { id: a2.id, rev: await itemRev(w.n, a2.id) })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.n.call('items.restore', { id: a1.id, rev: await itemRev(w.p, a1.id) })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    expect(ALL(w.n)).toEqual(before);
    await settle(w);
    expect(same(w)).toEqual(before);
    await w.n.call('items.update', { id: a2.id, rev: await itemRev(w.n, a2.id), title: 'Seconde, modifiée par Nina' });
    await settle(w);
    same(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
  }, 300_000);
});
