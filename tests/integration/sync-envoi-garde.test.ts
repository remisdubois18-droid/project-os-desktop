/**
 * Relecture croisée du 2026-10-16, dimension synchronisation (poste, `modules/sync`) :
 *
 * - constat 1 (majeur) : « Quitter l'équipe » pendant un envoi repris après un délai dépassé. Le point détachait le
 *   nœud entre la requête abandonnée et son renvoi ; le renvoi était refusé pour toujours (« Nœud non attribué »,
 *   inscrit au journal du point), et la réponse écrasait l'état « gardée ici » posé par la sortie — écritures perdues
 *   pour l'équipe, bilan de sortie faux. Correctif : un seul changement du lien du poste au point (inscription,
 *   déménagement, sortie) et aucun cycle en même temps, dans les deux sens (cycle puis sortie ; sortie puis cycle) ;
 *   même garde au gestionnaire pendant la fenêtre où la session est remplacée (échange du réalignement) ;
 * - constat 2 (mineur) : l'échéance de la phase d'envoi (`SYNC_PUSH.phaseMs`) comptait les dépôts de contenus faits
 *   avant le premier envoi ; l'envoi pouvait ne jamais être tenté (« après 0 requêtes »). Correctif : échéance armée à
 *   la première requête d'envoi, dépôts d'une seconde passe hors échéance.
 *
 * Point réel (autorité et serveur HTTP) dans le même processus que le poste, comme `sync-envoi-cadence.test.ts` (aides
 * reprises) : disque lent du point imité par une attente **bloquante** à chaque validation. Délais du poste réduits dans
 * ces essais seulement (`SYNC_PUSH`, rétablis après chaque essai).
 */
import { join } from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { SqliteDb } from '../../src/backend/db/sqlite';
import { ManagedFiles } from '../../src/backend/modules/sync/contents';
import { SYNC_PUSH } from '../../src/backend/modules/sync/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const PUSH_DEFAULTS = { ...SYNC_PUSH };
let env: TestEnv | null = null;
const servers: Server[] = [];

afterEach(async () => {
  Object.assign(SYNC_PUSH, PUSH_DEFAULTS);
  vi.restoreAllMocks();
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env?.cleanup();
  env = null;
});

interface Setup {
  a: BackendApp;
  p: BackendApp;
  authority: PointAuthority;
  url: string;
  alphaId: string;
}

/** A (Camille) crée l'espace d'équipe ; archive ; point réel (autorité et serveur HTTP) ; A inscrit. */
async function setup(): Promise<Setup> {
  env = testEnv();
  const root = env.root;
  const a = env.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alphaId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = env.makeApp({ settingsDir: join(root, 'reglages-p'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point', secrets: new MemorySecretStore() });
  await openPointWorkspace(p, join(root, 'point'), archive);
  const authority = new PointAuthority(p, join(root, 'point'));
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const token = (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token });
  await a.call('sync.register');
  return { a, p, authority, url, alphaId };
}

/** Disque lent du point : chaque validation d'une transaction de son espace attend `ms` millisecondes, de façon bloquante. */
function slowCommits(p: BackendApp, ms: number): void {
  const db = p.requireSession().db as SqliteDb;
  const transaction = db.transaction.bind(db);
  const pause = new Int32Array(new SharedArrayBuffer(4));
  db.transaction = <T>(fn: () => T): T => {
    const outer = !db.inTransaction;
    const result = transaction(fn);
    if (outer) Atomics.wait(pause, 0, 0, ms);
    return result;
  };
}

/** Envois reçus par l'autorité (opérations demandées), relevés sans rien changer. */
function recordPushes(authority: PointAuthority): string[][] {
  const calls: string[][] = [];
  const push = authority.push.bind(authority);
  authority.push = (account, body, gone) => {
    calls.push(((body as { ops?: { id: string }[] }).ops ?? []).map((o) => o.id));
    return push(account, body, gone);
  };
  return calls;
}

const count = (x: BackendApp, sql: string, ...params: unknown[]) => x.requireSession().db.get<{ n: number }>(sql, ...params)!.n;
const opStates = (a: BackendApp) => a.requireSession().db.all<{ state: string; reason: string | null; n: number }>('SELECT state, reason, COUNT(*) AS n FROM sync_ops GROUP BY state, reason ORDER BY state, reason');
const pointLog = (s: Setup) => s.p.requireSession().db.all<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM sync_authority_log GROUP BY status ORDER BY status');
/** Issue d'un appel : résultat, ou code et message du refus. */
const settle = <T>(p: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; code: string; message: string }> =>
  p.then(
    (value) => ({ ok: true as const, value }),
    (e: unknown) => ({ ok: false as const, code: PosError.is(e) ? e.code : 'INTERNAL', message: e instanceof Error ? e.message : String(e) }),
  );
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('constat 1 : changement du lien du poste au point et cycle de synchronisation, jamais en même temps', () => {
  it('sortie, déménagement et réinscription demandés pendant un envoi repris après un délai dépassé : refusés ; tout est envoyé, rien n’est refusé au point ; la sortie ensuite dit un bilan exact', async () => {
    const s = await setup();
    for (let i = 0; i < 40; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Depart ${i}` });
    // Cas du constat : délai de 1 s par requête, 100 ms par opération au point (40 opérations = 4 s) ; la sortie est
    // demandée 300 ms après le début du cycle, pendant la requête qui va être abandonnée.
    SYNC_PUSH.timeoutMs = 1_000;
    slowCommits(s.p, 100);
    const calls = recordPushes(s.authority);
    const run = s.a.call('sync.syncNow');
    await sleep(300);
    const nodeBefore = (await s.a.call('sync.node')).node;
    const leave = await settle(s.a.call('sync.leave', { confirm: true }));
    const move = await settle(s.a.call('sync.movePoint', { url: s.url }));
    const register = await settle(s.a.call('sync.register', { confirm: true }));
    const result = await run;
    // Le cycle a bien connu un délai dépassé (lot renvoyé réduit) : c'est la fenêtre du constat.
    expect(calls.length).toBeGreaterThan(1);
    // Rien n'est refusé au point, rien n'est perdu (avant le correctif : 9 refus « Nœud non attribué » au journal du
    // point, mémorisés, et 9 opérations « refusées » ici malgré le bilan de sortie « gardées ici »).
    expect(pointLog(s)).toEqual([{ status: 'applied', n: 40 }]);
    expect(opStates(s.a)).toEqual([{ state: 'applied', reason: null, n: 40 }]);
    expect(result).toMatchObject({ ok: true, sent: 40, refused: 0 });
    for (const refused of [leave, move, register]) {
      expect(refused).toMatchObject({ ok: false, code: 'CONFLICT', message: expect.stringMatching(/^Synchronisation en cours pour cet espace : /) });
    }
    expect(leave).toMatchObject({ message: expect.stringContaining('avant de faire quitter l’équipe à ce poste') });
    expect(move).toMatchObject({ message: expect.stringContaining('avant de suivre le point à une nouvelle adresse') });
    expect(register).toMatchObject({ message: expect.stringContaining('avant d’inscrire ce poste') });
    // Le nœud n'a pas changé.
    expect((await s.a.call('sync.node')).node).toBe(nodeBefore);
    // Garde levée à la fin du cycle : la sortie passe, son bilan est exact (aucune opération non envoyée).
    const left = await s.a.call('sync.leave', { confirm: true });
    expect(left.message).toMatch(/^Ce poste a quitté l’équipe : nœud détaché au point ; 0 opération(?:s|\(s\))? non envoyée(?:s|\(s\))? gardée(?:s|\(s\))? ici/);
  }, 60_000);

  it('cycle demandé pendant la sortie (nœud déjà détaché au point, réponse pas encore reçue) : refusé ; les opérations restent gardées ici, aucune n’est refusée au point', async () => {
    const s = await setup();
    for (let i = 0; i < 5; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Sortie ${i}` });
    // Réponse de `POST /v1/leave` retenue après le détachement au point : fenêtre où le poste se croit encore inscrit.
    const leaveAtPoint = s.authority.leave.bind(s.authority);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let detached!: () => void;
    const atPoint = new Promise<void>((r) => (detached = r));
    s.authority.leave = async (account, body) => {
      const out = await leaveAtPoint(account, body);
      detached();
      await gate;
      return out;
    };
    const leaving = s.a.call('sync.leave', { confirm: true });
    await atPoint;
    const run = await s.a.call('sync.syncNow');
    // Réinscription et déménagement pendant la sortie : refusés de même (un seul changement du lien à la fois).
    const register = await settle(s.a.call('sync.register', { confirm: true }));
    const move = await settle(s.a.call('sync.movePoint', { url: s.url }));
    release();
    const left = await leaving;
    expect(run).toMatchObject({ ok: false, sent: 0, refused: 0, message: expect.stringMatching(/^Changement du lien de ce poste au point en cours/) });
    for (const refused of [register, move]) expect(refused).toMatchObject({ ok: false, code: 'CONFLICT', message: expect.stringMatching(/^Changement du lien de ce poste au point en cours/) });
    expect(left.message).toContain('nœud détaché au point ; 5 opérations non envoyées gardées ici');
    expect(opStates(s.a)).toEqual([{ state: 'local', reason: 'not-registered', n: 5 }]);
    expect(count(s.p, 'SELECT COUNT(*) AS n FROM sync_authority_log')).toBe(0);
  }, 60_000);

  it('fenêtre où la session est remplacée (échange du réalignement) : sortie, déménagement et inscription refusés comme pendant le cycle, jamais « aucun espace ouvert »', async () => {
    const s = await setup();
    // Réalignement demandé (opération mixte retenue, 9A) : le cycle ferme l'espace, restaure la copie préparée, rouvre.
    s.a.requireSession().db.run(`INSERT INTO sync_state (key, value) VALUES ('realign_requested', '1')`);
    const call = s.a.call.bind(s.a);
    const during: Awaited<ReturnType<typeof settle>>[] = [];
    let sessionDuring: unknown = 'non vu';
    s.a.call = (async (method: string, params?: unknown) => {
      if (method === 'backup.restore') {
        sessionDuring = s.a.currentSession;
        during.push(await settle(call('sync.leave' as never, { confirm: true } as never)));
        during.push(await settle(call('sync.movePoint' as never, { url: s.url } as never)));
        during.push(await settle(call('sync.register' as never, { confirm: true } as never)));
      }
      return call(method as never, params as never);
    }) as typeof s.a.call;
    const run = await s.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, realigned: true });
    expect(sessionDuring).toBeNull();
    expect(during).toHaveLength(3);
    for (const refused of during) expect(refused).toMatchObject({ ok: false, code: 'CONFLICT', message: expect.stringMatching(/^Synchronisation en cours pour cet espace : /) });
    // Lien du poste intact après le cycle.
    expect(await s.a.call('sync.node')).toMatchObject({ state: 'registered' });
  }, 60_000);
});

describe('constat 2 : échéance de la phase d’envoi armée à la première requête d’envoi', () => {
  it('dépôts de fichiers gérés plus longs que l’échéance : l’envoi est tenté et réussit ; l’échéance ne compte que les requêtes d’envoi', async () => {
    const s = await setup();
    for (let i = 0; i < 3; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Depot ${i}` });
    // Échelle réduite du constat : dépôts de 400 ms (HEAD et PUT des fichiers gérés), échéance d'envoi de 300 ms.
    SYNC_PUSH.phaseMs = 300;
    const deposit = ManagedFiles.prototype.deposit;
    vi.spyOn(ManagedFiles.prototype, 'deposit').mockImplementation(async function (this: ManagedFiles, ...args: Parameters<ManagedFiles['deposit']>) {
      await sleep(400);
      return deposit.apply(this, args);
    });
    const calls = recordPushes(s.authority);
    const run = await s.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 3, refused: 0 });
    expect(calls).toHaveLength(1);
    expect(count(s.p, `SELECT COUNT(*) AS n FROM sync_authority_log WHERE status = 'applied'`)).toBe(3);
  }, 60_000);

  it('échéance dépassée pendant l’envoi lui-même : interrompu après au moins une requête, message exact ; le reste reste « à envoyer »', async () => {
    const s = await setup();
    for (let i = 0; i < 6; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Borne ${i}` });
    // Lots de 2 (essais seulement), 500 ms de latence par requête au point, échéance de 900 ms : la deuxième requête
    // part (vers 500 ms, marge de 400 ms pour le rejeu), la troisième est arrêtée par l'échéance (après 1 000 ms).
    Object.assign(SYNC_PUSH, { maxOps: 2, phaseMs: 900 });
    const push = s.authority.push.bind(s.authority);
    s.authority.push = async (account, body, gone) => {
      await sleep(500);
      return push(account, body, gone);
    };
    const calls = recordPushes(s.authority);
    const run = await s.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: false, message: expect.stringMatching(/^Envoi interrompu après 2 requête(?:s|\(s\))? au point \(0 min dépassées\) : à reprendre/) });
    expect(calls.map((c) => c.length)).toEqual([2, 2]);
    expect(count(s.a, `SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'applied'`)).toBe(4);
    expect(count(s.a, `SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)).toBe(2);
  }, 60_000);
});
