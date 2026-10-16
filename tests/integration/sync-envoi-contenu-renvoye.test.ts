/**
 * Relecture croisée du 2026-10-16, dimension synchronisation, constat 3 (mineur) : publication appliquée par le point
 * dans une requête d'envoi **abandonnée** par le poste (délai dépassé), puis rendue en doublon au renvoi réduit. Le
 * contrôle immédiat de son contenu après l'envoi (MC36-KP-7) n'était fait que pour une publication `applied` : il était
 * sauté. Cas qui le rend visible : hors ligne, arrêt du partage S1 d'un texte K, puis nouveau partage S2 du même K dans
 * le même projet ; au point, « arrêt S1 » retire K (S2 pas encore là), puis « publication S2 » est appliquée — sans
 * nouveau dépôt, un partage actif reste sans contenu au point (lecteurs : 404) pendant au moins une heure
 * (`PRESENCE_CHECK_MS`), et durablement si l'origine ne synchronise plus.
 *
 * Correctif (poste) : une publication envoyée dans une requête abandonnée de cette phase d'envoi et rendue en doublon
 * d'une issue « appliquée » a été acceptée par cet envoi : sa présence est contrôlée aussitôt (contrôle échu). Elle
 * n'est pas « en attente » : un `410` (partage retiré ailleurs) n'est jamais redéposé (MC37-KD-1, MC38-K37-2 tenus) ; un
 * doublon d'un accusé perdu hors de cette phase ne déclenche toujours aucun contrôle de plus (essai MC38-K37-2 de
 * `sync-contenus-point.test.ts`).
 *
 * Module de test `partages` (déclaration `sharedContent`) repris de `sync-contenus-point.test.ts`, réduit à la
 * publication et à l'arrêt. Point réel dans le même processus ; disque lent du point imité par une attente bloquante à
 * chaque validation, délai d'envoi du poste réduit pour l'essai seulement (`SYNC_PUSH`).
 */
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { SYNC_PUSH } from '../../src/backend/modules/sync/service';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const PUSH_DEFAULTS = { ...SYNC_PUSH };
let env: TestEnv;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  Object.assign(SYNC_PUSH, PUSH_DEFAULTS);
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env.cleanup();
});

const TEXT = new TextEncoder().encode('Contenu partagé, renvoi après délai dépassé');
const KEY = createHash('sha256').update(TEXT).digest('hex');

/** Module de test : partages (table répliquée aux colonnes imposées) et lignes `published` de l'origine. */
const partagesModule: BackendModule = {
  id: 'partages',
  migrations: [
    {
      id: 'partages.0001_tables',
      description: 'tables du module de test',
      up: (db) =>
        db.exec(`
          CREATE TABLE partages_shares (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, kind TEXT NOT NULL, author_account_id TEXT NOT NULL,
            sha256 TEXT NOT NULL, size INTEGER NOT NULL, state TEXT NOT NULL, state_at TEXT NOT NULL, state_by_account_id TEXT,
            retention_due_at TEXT, retention_auto INTEGER NOT NULL DEFAULT 0);
          CREATE TABLE partages_contents (share_id TEXT NOT NULL, direction TEXT NOT NULL, account_id TEXT NOT NULL, project_id TEXT NOT NULL,
            kind TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL, content BLOB, state TEXT NOT NULL, received_at TEXT, notice TEXT,
            PRIMARY KEY (share_id, direction, account_id));
          CREATE TABLE partages_outbox (id TEXT PRIMARY KEY, method TEXT NOT NULL, params TEXT NOT NULL, created_at TEXT NOT NULL,
            account_id TEXT NOT NULL, account_name TEXT NOT NULL);
        `),
    },
  ],
  createHandlers: (ctx: ModuleContext) => {
    const s = () => ctx.requireSession();
    return {
      'recordingShares.publish': (p: { projectId: string; contentSha256: string; sizeBytes: number }) => {
        const id = s().newEntityId();
        s().tx(() => {
          s().db.run(
            `INSERT INTO partages_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at) VALUES (?, ?, 'transcript', ?, ?, ?, 'active', ?)`,
            id,
            p.projectId,
            s().actor.id,
            p.contentSha256,
            p.sizeBytes,
            s().now(),
          );
          // Ligne `published` à l'origine seulement (§9.1 point 4).
          if (!s().callInfo().replayed) {
            s().db.run(
              `INSERT INTO partages_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice) VALUES (?, 'published', ?, ?, 'transcript', ?, ?, ?, 'held', NULL, NULL)`,
              id,
              s().actor.id,
              p.projectId,
              p.contentSha256,
              p.sizeBytes,
              TEXT,
            );
          }
        });
        return { id };
      },
      'recordingShares.stop': (p: { shareId: string }) => {
        s().tx(() => s().db.run('UPDATE partages_shares SET state = ?, state_at = ?, state_by_account_id = ? WHERE id = ?', 'stopped', s().now(), s().actor.id, p.shareId));
        return null;
      },
    };
  },
  replication: {
    replicatedTables: ['partages_shares'],
    stationTables: ['partages_contents', 'partages_outbox'],
    sharedContent: {
      sharesTable: 'partages_shares',
      methods: { publish: ['recordingShares.publish'], stop: ['recordingShares.stop'], purge: [] },
      contentTable: 'partages_contents',
      outboxTable: 'partages_outbox',
      outboxMethods: [],
    },
  },
};

/** Modules réels, sans les gestionnaires `recordingShares.*` ni la déclaration de partage de M ; module de test ajouté. */
const MODULES: BackendModule[] = [
  ...BACKEND_MODULES.map((m) =>
    m.id === 'recordings'
      ? {
          ...m,
          replication: { ...m.replication, sharedContent: undefined },
          createHandlers: (ctx: ModuleContext) => Object.fromEntries(Object.entries(m.createHandlers!(ctx)).filter(([k]) => !k.startsWith('recordingShares.'))),
        }
      : m,
  ),
  partagesModule,
];

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: MODULES });
}

/**
 * Disque lent du point : chaque validation d'une transaction de son espace attend `ms` millisecondes, de façon bloquante.
 * Rend une commande pour changer cette attente en cours d'essai.
 */
function slowCommits(p: BackendApp, ms: number): { ms: number } {
  const control = { ms };
  const db = p.requireSession().db as SqliteDb;
  const transaction = db.transaction.bind(db);
  const pause = new Int32Array(new SharedArrayBuffer(4));
  db.transaction = <T>(fn: () => T): T => {
    const outer = !db.inTransaction;
    const result = transaction(fn);
    if (outer && control.ms > 0) Atomics.wait(pause, 0, 0, control.ms);
    return result;
  };
  return control;
}

async function world() {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  // Journal des requêtes reçues par le point (méthode et chemin), dans l'ordre d'arrivée.
  const log: string[] = [];
  const original = server.listeners('request')[0] as (req: unknown, res: unknown) => void;
  server.removeAllListeners('request');
  server.on('request', (req, res) => {
    log.push(`${req.method} ${(req.url ?? '').split('?')[0]}`);
    original(req, res);
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokenOf = async (id: string) => (await a.call('sync.issueAccountToken', { accountId: id, bootstrapToken: BOOT })).token;
  const tokens = { camille: await tokenOf(camille.id), lou: await tokenOf(lou.id) };
  await a.call('sync.setToken', { token: tokens.camille });
  await a.call('sync.register');
  const publish = async () =>
    ((await a.call('recordingShares.publish', {
      recordingId: 'enregistrement-essai',
      projectId: alpha,
      kind: 'transcript',
      version: 1,
      sizeBytes: TEXT.length,
      contentSha256: KEY,
      coveringScope: 'future',
      authorizationRef: 'autorisation-essai',
      authorAccountId: camille.id,
      retention: { durationDays: null, justification: '', dueAt: null, automatic: false },
    })) as unknown as { id: string }).id;
  const read = (token: string) => fetch(`${url}/v1/contents/${KEY}?projectId=${alpha}`, { headers: { authorization: `Bearer ${token}` } });
  return { a, p, authority, alpha, tokens, publish, read, log };
}

describe('constat 3 : publication appliquée dans une requête abandonnée, rendue en doublon au renvoi — contenu contrôlé aussitôt', () => {
  it('arrêt puis nouveau partage du même texte hors ligne, lot qui dépasse le délai : contenu redéposé dans le cycle, servi au lecteur', async () => {
    const w = await world();
    const s1 = await w.publish();
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect((await w.read(w.tokens.lou)).status).toBe(200);
    // Hors ligne : arrêt de S1, nouveau partage S2 du même texte dans le même projet, puis 30 écritures ordinaires.
    await w.a.call('recordingShares.stop', { shareId: s1 });
    const s2 = await w.publish();
    for (let i = 0; i < 30; i++) await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: `Lot ${i}` });
    // Point lent : délai de 1 s par requête, 100 ms par opération au point (32 opérations) — la première requête est
    // abandonnée après l'arrêt et la publication, le renvoi réduit les rend en doublons.
    SYNC_PUSH.timeoutMs = 1_000;
    slowCommits(w.p, 100);
    const from = w.log.length;
    const run = await w.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 32, refused: 0 });
    const cycle = w.log.slice(from);
    const posts = cycle.filter((l) => l === 'POST /v1/ops').length;
    // Fenêtre du constat : au moins une requête renvoyée (délai dépassé).
    expect(posts).toBeGreaterThan(1);
    // S2 appliquée au point, par la requête abandonnée (doublon au renvoi).
    expect(w.p.requireSession().db.get<{ state: string }>('SELECT state FROM partages_shares WHERE id = ?', s2)).toEqual({ state: 'active' });
    // Partage actif servi au lecteur (avant le correctif : 404, contenu retiré par l'arrêt de S1 et jamais redéposé).
    expect((await w.read(w.tokens.lou)).status).toBe(200);
    // Contrôle immédiat après l'envoi : `HEAD` puis dépôt (`PUT`) du contenu retiré par l'arrêt de S1.
    const lastPost = cycle.lastIndexOf('POST /v1/ops');
    expect(cycle.slice(lastPost)).toEqual(expect.arrayContaining([`HEAD /v1/contents/${KEY}`, `PUT /v1/contents/${KEY}`]));
    expect(w.a.requireSession().db.get<{ state: string }>('SELECT state FROM sync_content_deposits WHERE share_id = ?', s2)).toEqual({ state: 'present' });
  }, 60_000);
  it('envoi en échec après le renvoi qui rend la publication en doublon : contrôle fait au cycle suivant, jamais reporté d’une heure', async () => {
    // Relecture du correctif (2026-10-16) : le contrôle n'était rendu échu qu'après la boucle d'envoi ; un échec plus loin
    // dans la phase le sautait et la présence notée avant l'envoi le reportait d'une heure (`PRESENCE_CHECK_MS`).
    const w = await world();
    const s1 = await w.publish();
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await w.a.call('recordingShares.stop', { shareId: s1 });
    const s2 = await w.publish();
    for (let i = 0; i < 3; i++) await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: `Lot ${i}` });
    // Lots de 2 : la première requête (arrêt S1, publication S2) dépasse le délai de 1 s (700 ms par validation) ; le
    // point redevient rapide ; renvois d'une opération (doublons) ; la 4e requête d'envoi échoue (erreur du point).
    SYNC_PUSH.timeoutMs = 1_000;
    SYNC_PUSH.maxOps = 2;
    const slow = slowCommits(w.p, 700);
    const push = w.authority.push.bind(w.authority);
    let calls = 0;
    w.authority.push = (async (...args: Parameters<typeof push>) => {
      calls += 1;
      if (calls > 1) slow.ms = 0;
      if (calls >= 4) throw new Error('panne simulée du point');
      return push(...args);
    }) as typeof push;
    const failed = await w.a.call('sync.syncNow');
    expect(failed).toMatchObject({ ok: false });
    // S2 appliquée au point et notée envoyée ici ; contenu retiré par l'arrêt de S1 : le lecteur reçoit 404.
    expect(w.p.requireSession().db.get<{ state: string }>('SELECT state FROM partages_shares WHERE id = ?', s2)).toEqual({ state: 'active' });
    expect(w.a.requireSession().db.get<{ state: string }>(`SELECT state FROM sync_ops WHERE method = 'recordingShares.publish' ORDER BY rowid DESC LIMIT 1`)).toEqual({ state: 'applied' });
    expect((await w.read(w.tokens.lou)).status).toBe(404);
    // Cycle suivant, point rétabli : contrôle de présence fait (HEAD) et contenu redéposé (PUT), servi au lecteur.
    w.authority.push = push;
    const from = w.log.length;
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(w.log.slice(from)).toEqual(expect.arrayContaining([`HEAD /v1/contents/${KEY}`, `PUT /v1/contents/${KEY}`]));
    expect((await w.read(w.tokens.lou)).status).toBe(200);
  }, 60_000);
});
