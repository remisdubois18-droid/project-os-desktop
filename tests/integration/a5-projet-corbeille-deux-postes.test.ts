/**
 * A5, étape 3 — supprimer et restaurer un projet sur deux postes et un point réels, en processus (UC-42 ; leçon 2 de
 * l'audit croisé : opérations forgées). Modèles : `corr-audit-47-tableau-rejeu`, `d1b-colonnes-deux-postes`,
 * `d2a-etiquettes-deux-postes`. Postes simulés dans un seul processus : jamais deux PC.
 *
 * Lignes comparées **sans leurs colonnes d'heure de ligne** ; `deleted_at` ne se compare pas à l'identique : c'est l'instant
 * du rejeu chez chaque poste et au point (comme `items.deleted_at`), l'essai constate seulement qu'il est posé partout.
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
import { PROJECT_TRASHED_PHRASE } from '../../src/core/domain/project-trash';
import { testEnv, type TestEnv } from '../helpers/backend';
import { HOSTILE_CANARY, forge as forgeFile, hostileKit, setCell, table, type Kit, type TestEnv as KitEnv } from './f1a-montage';
import { depositKit, type DepositKit } from './f2-montage';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const TRASHED = PROJECT_TRASHED_PHRASE;

describe('A5 : deux postes et un point', () => {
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
  const ITEMS = (x: BackendApp) => x.requireSession().db.all<{ id: string; project_id: string; title: string; rev: number }>(`SELECT id, project_id, title, rev FROM items ORDER BY id`);
  const ALL = (x: BackendApp) => ({ projects: PROJECTS(x), items: ITEMS(x) });
  const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
  /** Opérations reçues non appliquées ici pour cause de conflit de révision (deux postes qui écrivent en même temps) : jamais autre chose. */
  const onlyRevConflicts = (x: BackendApp) => {
    for (const f of failedHere(x)) {
      expect(['projects.delete', 'projects.restore', 'projects.close']).toContain(f.method);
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

  /** Alpha (dont Nina est propriétaire depuis S3a-1b) avec deux cartes, Bêta (partagé en lecture) avec une carte, synchronisés. */
  async function projects(w: Awaited<ReturnType<typeof world>>) {
    const alpha = await w.a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    // S3a-1b : les gestes sur le projet entier (clôturer, rouvrir, supprimer, restaurer) ne sont plus à la Modification ni à la Suppression : Nina devient
    // propriétaire d'Alpha, pour que les essais gardent leur objet (la concurrence entre deux postes) ; Camille, administratrice, garde ces gestes sur A.
    await w.a.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: w.nina.id, formerAccess: 'none', motif: 'Montage de l’essai' });
    const a1 = await w.a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Première' });
    const a2 = await w.a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Seconde' });
    const beta = await w.a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    const b1 = await w.a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Carte de Bêta' });
    // Nina lit Bêta (les trois postes ont les mêmes lignes) mais n'y écrit pas.
    await w.a.call('access.shareProject', { projectId: beta.id, accountId: w.nina.id, level: 'read' });
    await settle(w);
    return { alpha, beta, a1, a2, b1 };
  }
  const rev = async (x: BackendApp, id: string) => (await x.call('projects.get', { id })).project.rev;

  it('suppression chez A : le projet arrive supprimé chez N et au point, hors des listes de N ; restauration chez A : tout revient', async () => {
    const w = await world();
    const { alpha, beta } = await projects(w);
    await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    await settle(w);
    const point = same(w);
    expect(point.projects.find((p) => p.id === alpha.id)).toMatchObject({ trashed: 1, status: 'active' });
    expect(point.projects.find((p) => p.id === beta.id)).toMatchObject({ trashed: 0 });
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    // Nina ne lit plus la liste : ni « Mon travail », ni les rappels, ni les formulaires (même appel)
    expect((await w.n.call('projects.list', { status: ['active'] })).map((p) => p.id)).not.toContain(alpha.id);
    expect((await w.n.call('projects.get', { id: alpha.id })).project.deletedAt).toEqual(expect.any(String));
    await expect(w.n.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Refusée' })).rejects.toMatchObject({ message: expect.stringContaining(TRASHED) });

    await w.a.call('projects.restore', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    await settle(w);
    const back = same(w);
    expect(back.projects.find((p) => p.id === alpha.id)).toMatchObject({ trashed: 0, status: 'active' });
    expect((await w.n.call('projects.list', { status: ['active'] })).map((p) => p.id)).toContain(alpha.id);
    expect(failedHere(w.n)).toEqual([]);
  }, 300_000);

  it('écriture concurrente : N écrit dans le projet que A supprime ; son opération est refusée au rejeu avec la phrase « supprimé », tracée, sans arrêter la file ; la saisie reste dite', async () => {
    const w = await world();
    const { alpha, beta } = await projects(w);
    await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    await sync(w.a); // le point connaît la suppression ; N ne l'a pas encore reçue
    const typed = await w.n.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Saisie de Nina pendant la suppression' });
    const typedOp = w.n.requireSession().db.get<{ id: string }>(`SELECT id FROM sync_ops WHERE method = 'items.create' ORDER BY rowid DESC LIMIT 1`)!.id;
    // une autre écriture de N, dans un autre projet, doit passer malgré le refus
    const other = await w.a.call('access.shareProject', { projectId: beta.id, accountId: w.nina.id, level: 'write' });
    void other;
    await sync(w.a);
    await sync(w.n);
    await w.n.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Après le refus, dans Bêta' });
    await settle(w);
    const refused = opState(w.n, typedOp);
    // Constat : l'opération refusée est tracée (état + phrase) et la file continue.
    expect(refused?.state, JSON.stringify(refused)).toMatch(/refused|failed|rejected|conflict/);
    expect(JSON.stringify(refused)).toContain('supprim');
    expect(ITEMS(w.p).some((i) => i.title === 'Après le refus, dans Bêta')).toBe(true);
    expect(ITEMS(w.p).some((i) => i.id === typed.id)).toBe(false);
    for (const x of [w.a, w.p]) expect(failedHere(x)).toEqual([]);
    // Où se retrouve la saisie de Nina : dans sa propre file (opération refusée, paramètres gardés), jamais perdue en silence.
    const kept = w.n.requireSession().db.get<{ params: string | null }>('SELECT params FROM sync_ops WHERE id = ?', typedOp)!;
    expect(kept.params).toContain('Saisie de Nina pendant la suppression');
  }, 300_000);

  it('A supprime pendant que N clôture : constat, le point garde le dernier écrit (celui de A) ; N reste « clôturé » même après la restauration ; une écriture de N (rouvrir) ramène les trois postes ensemble', async () => {
    const w = await world();
    const { alpha } = await projects(w);
    await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    await w.n.call('projects.close', { id: alpha.id, rev: await rev(w.n, alpha.id), kind: 'approved', comment: 'Terminé' });
    for (let i = 0; i < 3; i++) {
      await w.a.call('sync.syncNow');
      await w.n.call('sync.syncNow');
    }
    for (const x of [w.a, w.n, w.p]) onlyRevConflicts(x);
    const one = (x: BackendApp) => PROJECTS(x).find((p) => p.id === alpha.id)!;
    // Constat : aucun conflit présenté ; A et le point ont le projet supprimé et actif, N l'a clôturé (son écriture est refusée au point).
    expect([one(w.a), one(w.p)].map((p) => [p.status, p.trashed])).toEqual([['active', 1], ['active', 1]]);
    expect([one(w.n).status, one(w.n).trashed]).toEqual(['closed', 0]);
    expect(await w.n.call('sync.conflicts', {})).toEqual([]);
    // A restaure : N ne rejoint pas A (sa révision a divergé), c'est l'écart constaté, dit en Limites.
    await w.a.call('projects.restore', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    await settle(w);
    await settle(w);
    expect([one(w.a).status, one(w.p).status, one(w.n).status]).toEqual(['active', 'active', 'closed']);
    // Une écriture suivante de N (rouvrir le projet) ramène les trois postes ensemble.
    await w.n.call('projects.reopen', { id: alpha.id, rev: await rev(w.n, alpha.id), reason: 'Retour' });
    await settle(w);
    await settle(w);
    same(w);
    expect([one(w.a), one(w.n), one(w.p)].map((p) => [p.status, p.trashed])).toEqual([['active', 0], ['active', 0], ['active', 0]]);
  }, 300_000);

  it('double suppression et suppression suivie d’une restauration croisée avant synchronisation : sans échec de tirage', async () => {
    const w = await world();
    const { alpha } = await projects(w);
    await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    await w.n.call('projects.delete', { id: alpha.id, rev: await rev(w.n, alpha.id) });
    await settle(w);
    // Constat : la seconde suppression, rejouée avec une révision périmée, est « reçue non appliquée ici » (CONFLICT), comme
    // `items.delete` ; l'état final est le même partout et aucun tirage n'échoue.
    for (const x of [w.a, w.n, w.p]) onlyRevConflicts(x);
    expect(PROJECTS(w.p).find((p) => p.id === alpha.id)!.trashed).toBe(1);
    await w.a.call('projects.restore', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    await w.n.call('projects.restore', { id: alpha.id, rev: await rev(w.n, alpha.id) }).catch(() => undefined);
    await settle(w);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) onlyRevConflicts(x);
    same(w);
  }, 300_000);

  describe('opérations forgées (leçon 2)', () => {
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

    it('auteur sans droit sur le projet visé : refusé, rien d’écrit, la file continue', async () => {
      const w = await world();
      const { alpha, beta } = await projects(w);
      // Nina écrit réellement dans Alpha (supprimer puis restaurer) : elle donne la forme de l'opération
      await w.n.call('projects.delete', { id: alpha.id, rev: await rev(w.n, alpha.id) });
      await w.n.call('projects.restore', { id: alpha.id, rev: await rev(w.n, alpha.id) });
      await settle(w);
      const original = opsOf(w.n, 'projects.delete').at(-1)!;
      forge(w.n, original, 'op-forgee-autre-projet', { id: beta.id, rev: await rev(w.p, beta.id) });
      await w.n.call('sync.syncNow');
      await settle(w);
      expect(opState(w.n, 'op-forgee-autre-projet')).toMatchObject({ state: 'refused' });
      for (const x of [w.a, w.n, w.p]) expect(PROJECTS(x).find((p) => p.id === beta.id)!.trashed).toBe(0);
      await w.n.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'La file continue' });
      await settle(w);
      expect(ITEMS(w.p).some((i) => i.title === 'La file continue')).toBe(true);
    }, 300_000);

    it.each(['../x', '..\\x', 'x'.repeat(64), '', 'a\u0000b'])('identifiant hostile %j : refusé, rien d’écrit, la file continue', async (hostile) => {
      const w = await world();
      const { alpha } = await projects(w);
      await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
      const original = opsOf(w.a, 'projects.delete').at(-1)!;
      await w.a.call('projects.restore', { id: alpha.id, rev: await rev(w.a, alpha.id) });
      forge(w.a, original, 'op-forgee-identifiant', { id: hostile, rev: 1 });
      await w.a.call('sync.syncNow');
      await w.a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Après la forgerie' });
      await settle(w);
      const forged = opState(w.a, 'op-forgee-identifiant');
      // L'identifiant vide fait refuser la requête entière (comme D2A) ; les autres sont refusés un par un.
      if (hostile === '' || forged === undefined) {
        w.a.requireSession().db.run(`DELETE FROM sync_ops WHERE id = 'op-forgee-identifiant'`);
        await settle(w);
      } else {
        expect(forged.state).toBe('refused');
      }
      expect(ITEMS(w.p).some((i) => i.title === 'Après la forgerie')).toBe(true);
      for (const x of [w.a, w.n, w.p]) expect(PROJECTS(x).filter((p) => p.trashed === 1)).toEqual([]);
    }, 300_000);

    it('rev forgée : conflit ou sans effet, jamais d’écrasement', async () => {
      const w = await world();
      const { alpha } = await projects(w);
      await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
      await w.a.call('projects.restore', { id: alpha.id, rev: await rev(w.a, alpha.id) });
      await settle(w);
      const original = opsOf(w.a, 'projects.delete').at(-1)!;
      const before = ALL(w.p);
      forge(w.a, original, 'op-forgee-rev', { id: alpha.id, rev: 1 });
      await w.a.call('sync.syncNow');
      await settle(w);
      expect(PROJECTS(w.p).find((p) => p.id === alpha.id)!.trashed).toBe(0);
      expect(ALL(w.p).items).toEqual(before.items);
    }, 300_000);

    it('carte d’un autre projet et carte d’un projet supprimé : items.delete / items.restore refusés, rien d’écrit', async () => {
      const w = await world();
      const { alpha, beta, a1, b1 } = await projects(w);
      await w.n.call('items.delete', { id: a1.id, rev: (await w.n.call('items.get', { id: a1.id })).rev });
      await settle(w);
      const original = opsOf(w.n, 'items.delete').at(-1)!;
      // carte d'un projet où Nina n'écrit pas
      forge(w.n, original, 'op-forgee-carte-autre', { id: b1.id, rev: 1 });
      forge(w.n, original, 'op-forgee-restaurer-autre', { id: b1.id, rev: 1 }, 'items.restore');
      await w.n.call('sync.syncNow');
      await settle(w);
      for (const id of ['op-forgee-carte-autre', 'op-forgee-restaurer-autre']) expect(opState(w.n, id), id).toMatchObject({ state: 'refused' });
      expect(w.p.requireSession().db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM items WHERE id = ?', b1.id)!.deleted_at).toBeNull();
      // carte d'un projet supprimé : restaurer la carte est refusé
      await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
      await settle(w);
      forge(w.n, original, 'op-forgee-restaurer-supprime', { id: a1.id, rev: (await w.p.call('items.get', { id: a1.id })).rev }, 'items.restore');
      await w.n.call('sync.syncNow');
      await settle(w);
      expect(opState(w.n, 'op-forgee-restaurer-supprime')?.state).not.toBe('applied');
      expect(w.p.requireSession().db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM items WHERE id = ?', a1.id)!.deleted_at).not.toBeNull();
      void beta;
    }, 300_000);

    it('restaurer un projet non supprimé : sans effet ; aucune date reçue : deletedAt et at refusés par strictObject', async () => {
      const w = await world();
      const { alpha } = await projects(w);
      await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
      await w.a.call('projects.restore', { id: alpha.id, rev: await rev(w.a, alpha.id) });
      await settle(w);
      const original = opsOf(w.a, 'projects.delete').at(-1)!;
      const before = ALL(w.p);
      forge(w.a, original, 'op-restaurer-vivant', { id: alpha.id, rev: await rev(w.a, alpha.id) }, 'projects.restore');
      forge(w.a, original, 'op-date-forgee', { id: alpha.id, rev: await rev(w.a, alpha.id), deletedAt: '2020-01-01T00:00:00.000Z' });
      forge(w.a, original, 'op-instant-forge', { id: alpha.id, rev: await rev(w.a, alpha.id), at: '2020-01-01T00:00:00.000Z' }, 'projects.restore');
      await w.a.call('sync.syncNow');
      await settle(w);
      expect(ALL(w.p).projects.find((p) => p.id === alpha.id)).toEqual(before.projects.find((p) => p.id === alpha.id));
      expect(opState(w.a, 'op-date-forgee')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
      expect(opState(w.a, 'op-instant-forge')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    }, 300_000);
  });

  it('poste ancien sans la méthode : l’opération reçue est sautée (« reçue non appliquée ici »), sans arrêt ni divergence signalée', async () => {
    const older = BACKEND_MODULES.map((m) =>
      m.id === 'core'
        ? {
            ...m,
            createHandlers: (ctx: ModuleContext) => {
              const handlers = { ...m.createHandlers!(ctx) };
              delete handlers['projects.delete'];
              delete handlers['projects.restore'];
              return handlers;
            },
          }
        : m,
    );
    const w = await world(older);
    const { alpha } = await projects(w);
    await w.a.call('projects.delete', { id: alpha.id, rev: await rev(w.a, alpha.id) });
    const beta = await w.a.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: beta.id, accountId: w.nina.id, level: 'read' });
    await sync(w.a);
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 1, message: expect.stringContaining('1 reçue non appliquée ici') });
    await settle(w);
    expect((await w.n.call('sync.journal')).divergences).toEqual([]);
    expect(PROJECTS(w.n).find((p) => p.id === alpha.id)!.trashed).toBe(0); // constat : un poste ancien ne la connaît pas
    expect(PROJECTS(w.n).some((p) => p.id === beta.id)).toBe(true); // la file continue
    expect(PROJECTS(w.p).find((p) => p.id === alpha.id)!.trashed).toBe(1);
  }, 300_000);

  /**
   * S3a-1b, relance 2 (perte décidée par la bascule) : les gestes sur le projet entier ne sont ni à la Modification ni à la Suppression. Essai à part,
   * avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait les comparaisons entre postes des essais ci-dessus.
   */
  it('S3a-1b : Nina en Modification et Suppression sur un projet ne le supprime ni ne le clôture (FORBIDDEN, rien d’écrit) ; elle y supprime toujours une carte', async () => {
    const w = await world();
    const gamma = await w.a.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: gamma.id, accountId: w.nina.id, level: 'write' });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: gamma.id } });
    const card = await w.a.call('items.create', { projectId: gamma.id, typeKey: 'action', title: 'Carte de Gamma' });
    await settle(w);
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    const before = ALL(w.n);
    await expect(w.n.call('projects.delete', { id: gamma.id, rev: await rev(w.n, gamma.id) })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.n.call('projects.close', { id: gamma.id, rev: await rev(w.n, gamma.id), kind: 'approved', comment: 'Terminé' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    expect(ALL(w.n)).toEqual(before);
    await settle(w);
    expect(same(w)).toEqual(before);
    expect(PROJECTS(w.p).find((p) => p.id === gamma.id)).toMatchObject({ trashed: 0, status: 'active' });
    // Ce qu'elle garde : supprimer une carte du projet.
    await w.n.call('items.delete', { id: card.id, rev: card.rev });
    await settle(w);
    same(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
  }, 300_000);
});

describe('A5 : fichier du projet (F1A, F2) — un projet supprimé ne se donne pas, un fichier ne porte pas de date de suppression', () => {
  let kit: Kit;
  let env: KitEnv;
  let good: Buffer;
  beforeAll(async () => {
    kit = await hostileKit();
    ({ env, good } = kit);
  }, 180_000);
  afterAll(() => env?.cleanup());

  it('un fichier bien formé qui porte deleted_at sur le projet est refusé (hostile) : rien d’écrit chez le receveur', async () => {
    const forged = forgeFile(good, (body) => setCell(table(body, 'projects'), 0, 'deleted_at', '2026-10-01T10:00:00.000Z'));
    await kit.refused(kit.put(forged), 'hostile');
    void HOSTILE_CANARY;
  });

  it('le fichier intact reste accepté (contrôle positif)', async () => {
    const r = await kit.inspectOk(kit.goodPath);
    expect(r.canApply).toBe(true);
  });
});

describe('A5 : dépôt dans le dossier partagé (F2)', () => {
  let kit: DepositKit;
  afterEach(() => kit?.env.cleanup());

  it('un projet supprimé ne se dépose pas ni ne se fabrique : phrase claire, rien d’écrit ; restauré, il se dépose', async () => {
    kit = await depositKit();
    const call = (m: string, p?: unknown): Promise<any> => (kit.paul.app.call as (m: string, p?: unknown) => Promise<any>).call(kit.paul.app, m, p);
    const id = kit.seed.projectId;
    const state = (await call('projects.get', { id })).project;
    const del = await call('projects.delete', { id, rev: state.rev });
    const before = kit.state();
    await expect(kit.deposit()).rejects.toMatchObject({ message: expect.stringContaining('Ce projet est supprimé') });
    await expect(call('projectfile.build', { projectId: id, filePath: join(kit.env.root, 'refuse.posprojet'), plain: true })).rejects.toMatchObject({ message: expect.stringContaining('Ce projet est supprimé') });
    expect(kit.state()).toBe(before);
    await call('projects.restore', { id, rev: del.rev });
    const ok = await kit.deposit();
    expect(ok.unchanged).toBe(false);
  });
});
