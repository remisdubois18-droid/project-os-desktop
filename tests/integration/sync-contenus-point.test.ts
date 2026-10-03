/**
 * Code générique K-14, côté point (`docs/CONTRACTS.md` §9.1 points 3 et 6, §9.3 point 2), avec un **module de test**
 * (`partages`) qui déclare `sharedContent` et `managedFiles`, comme la relance LK3 :
 * - `410` d'après la ligne de partage, après la décision de lecture (non-lecteur : `404`), seulement si aucune ligne
 *   `active` ni aucun fichier géré ne désigne le couple (empreinte, projet) ; code d'après l'état ;
 * - retrait au rejeu de `stop` et `purge` par compte des références ; balayage limité au démarrage (contenu non déclaré
 *   jamais touché) ;
 * - `PRAGMA user_version` du magasin ; magasin plus récent refusé sans rien modifier ;
 * - en-têtes `x-pos-error` (toute erreur des contenus, `HEAD` compris), `x-pos-reason` et `reason` (refus d'un jeton),
 *   `x-pos-deliveries` (déposant ou administrateur seulement).
 */
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { ContentStore, CONTENT_STORE_VERSION } from '../../src/backend/sync-server/contents';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { SyncService } from '../../src/backend/modules/sync/service';
import { NOTICES } from '../../src/backend/modules/sync/contents';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env.cleanup();
});

/** Contenus connus du module de test (empreinte → octets), pour la ligne `published` de l'origine. */
export const CONTENTS = new Map<string, Uint8Array>();

/** Module de test : partages (table répliquée aux colonnes imposées) et fichiers gérés ; aucune donnée de texte. */
export const partagesModule: BackendModule = {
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
          CREATE TABLE partages_files (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);
        `),
    },
  ],
  createHandlers: (ctx: ModuleContext) => {
    const s = () => ctx.requireSession();
    const setState = (shareId: string, state: string) =>
      s().tx(() => {
        const r = s().db.run('UPDATE partages_shares SET state = ?, state_at = ?, state_by_account_id = ? WHERE id = ?', state, s().now(), s().actor.id, shareId);
        if (!r.changes) throw Object.assign(new Error('Partage inconnu.'), { code: 'NOT_FOUND' });
      });
    // Noms des méthodes du contrat (`recordingShares.*`), gestionnaires de test : le dispatcher n'admet que des méthodes
    // du contrat ; ceux de M sont retirés de cette application d'essai (`MODULES`).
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
          // Ligne `published` à l'origine seulement (comme M, §9.1 point 4), contenu connu du test.
          if (!s().callInfo().replayed) {
            s().db.run(
              `INSERT INTO partages_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice) VALUES (?, 'published', ?, ?, 'transcript', ?, ?, ?, 'held', NULL, NULL)`,
              id,
              s().actor.id,
              p.projectId,
              p.contentSha256,
              p.sizeBytes,
              CONTENTS.get(p.contentSha256) ?? null,
            );
          }
        });
        return { id };
      },
      'recordingShares.stop': (p: { shareId: string }) => (setState(p.shareId, 'stopped'), null),
      'recordingShares.flagConsentWithdrawn': (p: { shareId: string }) => (setState(p.shareId, 'consent_withdrawn'), null),
      'recordingShares.purge': (p: { shareId: string }) => {
        // Élément de file correspondant retiré dans la transaction de l'appel (contrat, comme M ; MC37-KF-7).
        s().tx(() => {
          setState(p.shareId, 'purged');
          if (!s().callInfo().replayed) s().db.run("DELETE FROM partages_outbox WHERE method = 'recordingShares.purge' AND params = ? AND account_id = ?", JSON.stringify({ shareId: p.shareId }), s().actor.id);
        });
        return null;
      },
    };
  },
  replication: {
    replicatedTables: ['partages_shares', 'partages_files'],
    stationTables: ['partages_contents', 'partages_outbox'],
    sharedContent: {
      sharesTable: 'partages_shares',
      methods: { publish: ['recordingShares.publish'], stop: ['recordingShares.stop', 'recordingShares.flagConsentWithdrawn'], purge: ['recordingShares.purge'] },
      contentTable: 'partages_contents',
      outboxTable: 'partages_outbox',
      outboxMethods: ['recordingShares.purge'],
    },
    managedFiles: [{ table: 'partages_files', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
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

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

async function world() {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const zoe = await a.call('access.createAccount', { name: 'Zoé' });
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
  // Journal des requêtes reçues et pannes simulées (réponse donnée à la place du point pour une requête choisie).
  const log: string[] = [];
  const faults: ((method: string, path: string) => number | null)[] = [];
  const original = server.listeners('request')[0] as (req: unknown, res: unknown) => void;
  server.removeAllListeners('request');
  server.on('request', (req, res) => {
    const line = `${req.method} ${(req.url ?? '').split('?')[0]}`;
    log.push(line);
    for (const f of faults) {
      const status = f(req.method ?? '', (req.url ?? '').split('?')[0]!);
      if (status) {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'panne', message: 'Panne simulée.' }));
        return;
      }
    }
    original(req, res);
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokenOf = async (id: string) => (await a.call('sync.issueAccountToken', { accountId: id, bootstrapToken: BOOT })).token;
  const tokens = { camille: await tokenOf(camille.id), lou: await tokenOf(lou.id), zoe: await tokenOf(zoe.id) };
  await a.call('sync.setToken', { token: tokens.camille });
  await a.call('sync.register');
  const req = (token: string, method: string, key: string, projectId: string | null = alpha, body?: Uint8Array) =>
    fetch(`${url}/v1/contents/${key}${projectId ? `?projectId=${projectId}` : ''}`, { method, headers: { authorization: `Bearer ${token}` }, body });
  const stored = () => {
    const db = new DatabaseSync(join(pointDir, 'contenus-du-point.sqlite'), { readOnly: true });
    try {
      return (db.prepare('SELECT sha256, project_id FROM contents ORDER BY sha256, project_id').all() as { sha256: string; project_id: string }[]).map((r) => `${r.sha256.slice(0, 6)}:${r.project_id === alpha ? 'alpha' : r.project_id}`);
    } finally {
      db.close();
    }
  };
  const publish = async (key: string, size: number) => {
    const { id } = (await a.call('recordingShares.publish', {
      recordingId: 'enregistrement-essai',
      projectId: alpha,
      kind: 'transcript',
      version: 1,
      sizeBytes: size,
      contentSha256: key,
      coveringScope: 'future',
      authorizationRef: 'autorisation-essai',
      authorAccountId: camille.id,
      retention: { durationDays: null, justification: '', dueAt: null, automatic: false },
    })) as unknown as { id: string };
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    return id;
  };
  const act = async (method: string, params: Record<string, unknown>) => {
    await a.call(method as never, params as never);
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
  };
  return { a, p, alpha, camille, lou, zoe, tokens, req, stored, publish, act, pointDir, url, log, faults };
}

const TEXT = new TextEncoder().encode('Contenu partagé de test');
const KEY = sha(TEXT);
CONTENTS.set(KEY, TEXT);

describe('K-14, point : 410 d’après la ligne de partage et retrait par compte des références', () => {
  it('servi tant qu’un partage est actif ; deux partages de la même empreinte : retiré au second arrêt seulement ; 410 et 404', async () => {
    const w = await world();
    expect((await w.req(w.tokens.camille, 'PUT', KEY, w.alpha, TEXT)).status).toBe(200);
    const s1 = await w.publish(KEY, TEXT.length);
    const s2 = await w.publish(KEY, TEXT.length);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(200);

    // Un partage arrêté, l'autre actif : servi, gardé au magasin.
    await w.act('recordingShares.stop', { shareId: s1 });
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(200);

    // Second arrêt : plus aucune ligne active → retiré du magasin ; lecteur : 410 `share_stopped` ; non-lecteur : 404.
    await w.act('recordingShares.flagConsentWithdrawn', { shareId: s2 });
    expect(w.stored()).toEqual([]);
    const gone = await w.req(w.tokens.lou, 'GET', KEY);
    expect([gone.status, gone.headers.get('x-pos-error')]).toEqual([410, 'share_stopped']);
    expect(await gone.json()).toMatchObject({ error: 'share_stopped' });
    const head = await w.req(w.tokens.lou, 'HEAD', KEY);
    expect([head.status, head.headers.get('x-pos-error')]).toEqual([410, 'share_stopped']);
    // Sans projet dit : refus, la clé d'un contenu partagé est le couple (MC36-KP-6).
    const noProject = await w.req(w.tokens.lou, 'GET', KEY, null);
    expect([noProject.status, noProject.headers.get('x-pos-error')]).toEqual([400, 'project_required']);
    const zoe = await w.req(w.tokens.zoe, 'GET', KEY);
    expect([zoe.status, zoe.headers.get('x-pos-error')]).toEqual([404, 'unknown_content']);

    // Purge ensuite : code d'après le changement d'état le plus récent.
    await w.act('recordingShares.purge', { shareId: s1 });
    expect((await w.req(w.tokens.lou, 'HEAD', KEY)).headers.get('x-pos-error')).toBe('share_purged');

    // Nouveau partage du même texte : redéposé et servi de nouveau (une ligne active désigne le couple).
    await w.publish(KEY, TEXT.length);
    expect((await w.req(w.tokens.camille, 'PUT', KEY, w.alpha, TEXT)).status).toBe(200);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(200);
  });

  it('fichier géré de même empreinte : jamais retiré à l’arrêt du partage ; retiré au balayage quand le fichier part', async () => {
    const w = await world();
    await w.req(w.tokens.camille, 'PUT', KEY, w.alpha, TEXT);
    const s1 = await w.publish(KEY, TEXT.length);
    // Ligne de fichier géré (table répliquée) écrite directement dans l'espace du point : seul le point est essayé ici.
    w.p.requireSession().db.run('INSERT INTO partages_files (id, project_id, path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'fichier-1', w.alpha, 'files/docs/note.txt', KEY, TEXT.length);
    await w.act('recordingShares.purge', { shareId: s1 });
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(200);

    // Le fichier part (hors `stop`/`purge` : pas de retrait au rejeu) ; le balayage du démarrage le retire.
    w.p.requireSession().db.run('DELETE FROM partages_files WHERE id = ?', 'fichier-1');
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(410);
    const restarted = new PointAuthority(w.p, w.pointDir);
    authorities.push(restarted);
    expect(w.stored()).toEqual([]);
  });

  it('balayage limité : un contenu que rien ne déclare n’est jamais retiré ; un contenu d’un partage retiré déposé de nouveau l’est', async () => {
    const w = await world();
    const other = new TextEncoder().encode('Contenu non déclaré');
    await w.req(w.tokens.camille, 'PUT', sha(other), w.alpha, other);
    const s1 = await w.publish(KEY, TEXT.length);
    await w.act('recordingShares.stop', { shareId: s1 });
    // Dépôt d'un contenu arrêté (poste ancien) : accepté puis retiré aussitôt (MC36-KP-7), jamais servi (410).
    expect((await w.req(w.tokens.camille, 'PUT', KEY, w.alpha, TEXT)).status).toBe(200);
    expect(w.stored()).toEqual([`${sha(other).slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(410);
    // Reste d'un magasin plus ancien (ligne écrite directement) : balayé au démarrage ; le contenu non déclaré reste.
    const db = new DatabaseSync(join(w.pointDir, 'contenus-du-point.sqlite'));
    db.prepare('INSERT INTO contents (sha256, project_id, size, account_id, uploaded_at, data) VALUES (?, ?, ?, ?, ?, ?)').run(KEY, w.alpha, TEXT.length, w.camille.id, new Date().toISOString(), TEXT);
    db.close();
    authorities.push(new PointAuthority(w.p, w.pointDir));
    expect(w.stored()).toEqual([`${sha(other).slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', sha(other))).status).toBe(200);
  });

  it('MC36-KP-1 : couple avec une ligne arrêtée et une ligne active : gardé au balayage et servi', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    await w.publish(KEY, TEXT.length);
    await w.act('recordingShares.stop', { shareId: s1 });
    authorities.push(new PointAuthority(w.p, w.pointDir));
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(200);
  });

  it('MC36-KP-1 : même empreinte dans deux projets : l’arrêt dans l’un ne garde ni ne sert le contenu par l’autre', async () => {
    const w = await world();
    const beta = (await w.a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
    const readerBeta = await w.a.call('access.createRole', { name: 'Lecture Beta', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await w.a.call('access.assign', { accountId: w.lou.id, roleId: readerBeta.id, scope: { kind: 'project', projectId: beta } });
    await w.a.call('sync.syncNow');
    const sAlpha = await w.publish(KEY, TEXT.length);
    const { id: sBeta } = (await w.a.call('recordingShares.publish', {
      recordingId: 'enregistrement-essai',
      projectId: beta,
      kind: 'transcript',
      version: 1,
      sizeBytes: TEXT.length,
      contentSha256: KEY,
      coveringScope: 'future',
      authorizationRef: 'autorisation-essai',
      authorAccountId: w.camille.id,
      retention: { durationDays: null, justification: '', dueAt: null, automatic: false },
    })) as unknown as { id: string };
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(w.stored().sort()).toEqual([`${KEY.slice(0, 6)}:${beta}`, `${KEY.slice(0, 6)}:alpha`].sort());
    await w.act('recordingShares.stop', { shareId: sAlpha });
    // Alpha retiré (sa seule ligne est arrêtée) malgré la ligne active de Beta ; Beta toujours servi.
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:${beta}`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY, w.alpha)).headers.get('x-pos-error')).toBe('share_stopped');
    expect((await w.req(w.tokens.lou, 'GET', KEY, beta)).status).toBe(200);
    expect(sBeta).toBeTruthy();
  });

  it('MC36-KP-1 : ligne d’un état inconnu (ajout futur) : lue comme une purge, jamais servie', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    w.p.requireSession().db.run("UPDATE partages_shares SET state = 'etat_futur', state_at = ? WHERE id = ?", new Date().toISOString(), s1);
    const r = await w.req(w.tokens.lou, 'GET', KEY);
    expect([r.status, r.headers.get('x-pos-error')]).toEqual([410, 'share_purged']);
  });

  it('MC36-KP-1 : noms SQL d’une déclaration contrôlés (nom piégé refusé avant toute requête)', async () => {
    const { contentReferenced } = await import('../../src/backend/sync-server/shared-contents');
    const piege = { ...partagesModule, replication: { ...partagesModule.replication, sharedContent: { ...partagesModule.replication!.sharedContent!, sharesTable: 'partages_shares; DROP TABLE x' } } };
    const calls: string[] = [];
    const db = { get: (sql: string) => (calls.push(sql), undefined), all: () => [] } as never;
    expect(() => contentReferenced(db, [piege], { sha256: KEY, projectId: 'p' })).toThrow(/Nom SQL de déclaration refusé/);
    expect(calls).toEqual([]);
  });
});

describe('K-14, point : en-têtes et version du magasin', () => {
  it('`x-pos-deliveries` pour le déposant et un administrateur seulement ; `x-pos-error` sur toute erreur ; motif d’un jeton refusé', async () => {
    const w = await world();
    await w.req(w.tokens.camille, 'PUT', KEY, w.alpha, TEXT);
    await w.publish(KEY, TEXT.length);
    await w.req(w.tokens.lou, 'GET', KEY);
    await w.req(w.tokens.lou, 'GET', KEY);
    expect((await w.req(w.tokens.camille, 'HEAD', KEY)).headers.get('x-pos-deliveries')).toBe('2');
    const louHead = await w.req(w.tokens.lou, 'HEAD', KEY);
    expect([louHead.status, louHead.headers.get('x-pos-deliveries')]).toEqual([200, null]);
    // Le poste lit le nombre de remises par `sync.contentDeliveries`.
    expect(await w.a.call('sync.contentDeliveries', { sha256: KEY, projectId: w.alpha })).toEqual({ deliveries: 2, present: true });
    // Administrateur non déposant (MC36-KP-1) : contenu déposé par Ana (écriture seule), nombre vu par Camille.
    const ana = await w.a.call('access.createAccount', { name: 'Ana' });
    const writerRole = await w.a.call('access.createRole', { name: 'Écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    await w.a.call('access.assign', { accountId: ana.id, roleId: writerRole.id, scope: { kind: 'project', projectId: w.alpha } });
    await w.a.call('sync.syncNow');
    const anaToken = (await w.a.call('sync.issueAccountToken', { accountId: ana.id, bootstrapToken: BOOT })).token;
    const other = new TextEncoder().encode('Déposé par Ana');
    expect((await w.req(anaToken, 'PUT', sha(other), w.alpha, other)).status).toBe(200);
    expect((await w.req(w.tokens.camille, 'HEAD', sha(other))).headers.get('x-pos-deliveries')).toBe('0');
    expect((await w.req(anaToken, 'HEAD', sha(other))).headers.get('x-pos-deliveries')).toBe('0');
    expect((await w.req(w.tokens.lou, 'HEAD', sha(other))).headers.get('x-pos-deliveries')).toBeNull();

    const bad = await w.req('jeton-inconnu-0123456789', 'HEAD', KEY);
    expect([bad.status, bad.headers.get('x-pos-error'), bad.headers.get('x-pos-reason')]).toEqual([403, 'forbidden', 'token_refused']);
    expect(await (await w.req('jeton-inconnu-0123456789', 'GET', KEY)).json()).toMatchObject({ error: 'forbidden', reason: 'token_refused' });
    const invalid = await w.req(w.tokens.lou, 'HEAD', 'pas-une-empreinte');
    expect([invalid.status, invalid.headers.get('x-pos-error')]).toEqual([400, 'invalid_key']);
    const writer = await w.req(w.tokens.lou, 'PUT', KEY, w.alpha, TEXT);
    expect([writer.status, writer.headers.get('x-pos-error')]).toEqual([403, 'no_write_access']);
    // Compte désactivé : motif `account_disabled`.
    const louAcc = (await w.a.call('access.accounts')).find((x) => x.id === w.lou.id)!;
    await w.a.call('access.updateAccount', { id: w.lou.id, rev: louAcc.rev, active: false });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const disabled = await w.req(w.tokens.lou, 'HEAD', KEY);
    expect([disabled.status, disabled.headers.get('x-pos-reason'), disabled.headers.get('x-pos-error')]).toEqual([403, 'account_disabled', 'forbidden']);
    // Motifs lus par le poste (MC36-KP-10) : un message par motif.
    await w.a.call('sync.setToken', { token: w.tokens.lou });
    await expect(w.a.call('sync.contentDeliveries', { sha256: KEY, projectId: w.alpha })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/\(compte désactivé au point\)/) });
    await w.a.call('sync.setToken', { token: 'jeton-inconnu-du-point-0123456789' });
    await expect(w.a.call('sync.contentDeliveries', { sha256: KEY, projectId: w.alpha })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/\(jeton révoqué ou jeton d’un autre point\)/) });
  });

  it('`PRAGMA user_version` posé ; magasin d’une version plus récente refusé sans rien modifier', async () => {
    const w = await world();
    const file = join(w.pointDir, 'contenus-du-point.sqlite');
    const read = () => {
      const db = new DatabaseSync(file, { readOnly: true });
      try {
        return (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
      } finally {
        db.close();
      }
    };
    expect(read()).toBe(CONTENT_STORE_VERSION);
    for (const a of authorities.splice(0)) a.close();
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA user_version = ${CONTENT_STORE_VERSION + 1}`);
    db.close();
    expect(() => new ContentStore(w.pointDir)).toThrow(/version plus récente/);
    expect(read()).toBe(CONTENT_STORE_VERSION + 1);
  });
});

/* ------------------------------------------------------------------ Côté poste (tranche C) */

const svcOf = (x: BackendApp) =>
  x.requireSession().service<SyncService>('sync', () => {
    throw new Error('service sync absent');
  });

/** Second poste rejoint sous un compte (jeton de ce compte). */
async function joinAs(w: Awaited<ReturnType<typeof world>>, name: string, token: string, accountId: string): Promise<BackendApp> {
  const b = app(name);
  await b.call('sync.join', { url: w.url, profile: 'poste', token, directory: join(env.root, 'espaces', name) });
  await b.call('access.selectAccount', { accountId });
  return b;
}

const copies = (x: BackendApp) =>
  x.requireSession().db.all<{ share_id: string; account_id: string; state: string; notice: string | null; content: Uint8Array | null }>(
    "SELECT share_id, account_id, state, notice, content FROM partages_contents WHERE direction = 'received' ORDER BY share_id",
  );

describe('K-14, poste : dépôt des contenus publiés (partage actif seulement, avant l’envoi)', () => {
  it('dépôt avant l’envoi de la publication ; partage arrêté : jamais redéposé, même si la ligne `published` reste (MC35-KR-5)', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    // Déposé par la synchronisation (aucun dépôt manuel) et publication acceptée.
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);
    expect(w.a.requireSession().db.get<{ state: string }>("SELECT state FROM sync_ops WHERE method = 'recordingShares.publish'")).toEqual({ state: 'applied' });
    await w.act('recordingShares.stop', { shareId: s1 });
    expect(w.stored()).toEqual([]);
    // La ligne `published` est encore là (le module la retire hors rejeu, plus tard) : le cycle suivant ne redépose rien.
    expect(w.a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM partages_contents WHERE direction = 'published'")).toEqual({ n: 1 });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(w.stored()).toEqual([]);
  });

  it('MC37-KD-2 : contenu local absent (refus définitif) : présenté, la publication et les suivantes partent ; projet créé hors ligne : déposé après l’envoi de sa création', async () => {
    const w = await world();
    const other = new TextEncoder().encode('Contenu absent du poste');
    const params = (projectId: string, key: string, size: number) => ({
      recordingId: 'enregistrement-essai',
      projectId,
      kind: 'transcript' as const,
      version: 1,
      sizeBytes: size,
      contentSha256: key,
      coveringScope: 'future' as const,
      authorizationRef: 'autorisation-essai',
      authorAccountId: w.camille.id,
      retention: { durationDays: null, justification: '', dueAt: null, automatic: false },
    });
    await w.a.call('recordingShares.publish', params(w.alpha, sha(other), other.length));
    await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Après la publication' });
    const run = await w.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 2 });
    expect(run.message).toMatch(/1 dépôt\(s\) de contenu partagé refusé\(s\) : motif au journal/);
    expect(w.a.requireSession().db.get<{ state: string; error: string }>('SELECT state, error FROM sync_content_deposits')).toEqual({ state: 'refused', error: expect.stringMatching(/absent ou altéré/) });

    // Projet créé hors ligne puis publication dans ce projet : un seul cycle, création envoyée puis dépôt et publication.
    const gamma = (await w.a.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' })).id;
    CONTENTS.set(sha(other), other);
    await w.a.call('recordingShares.publish', params(gamma, sha(other), other.length));
    const second = await w.a.call('sync.syncNow');
    expect(second).toMatchObject({ ok: true, refused: 0 });
    expect(second.message).not.toMatch(/en attente du dépôt/);
    expect(w.stored()).toContain(`${sha(other).slice(0, 6)}:${gamma}`);
    expect(w.a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'")).toEqual({ n: 0 });
    CONTENTS.delete(sha(other));
  });

  it('MC33-K-3 : envois triés par le titulaire du coffre, jamais par `token_account` (archive restaurée)', async () => {
    const w = await world();
    w.a.requireSession().db.run("UPDATE sync_state SET value = ? WHERE key = 'token_account'", JSON.stringify({ id: w.lou.id, name: 'Lou' }));
    await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Écrite par Camille' });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
  });
});

describe('K-14, poste : réception et état des copies (`receiveContents`)', () => {
  it('lecteur : copie reçue, vérifiée ; non-lecteur : aucune ; arrêt : gardée et signalée ; purge : supprimée', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    const c = await joinAs(w, 'C', w.tokens.zoe, (await w.a.call('access.accounts')).find((x) => x.name === 'Zoé')!.id);
    const s1 = await w.publish(KEY, TEXT.length);
    for (const x of [b, c]) await x.call('sync.syncNow');
    expect(await svcOf(b).receiveContents()).toMatchObject({ received: 1, tokenRefused: false });
    expect(copies(b)).toEqual([{ share_id: s1, account_id: w.lou.id, state: 'held', notice: null, content: expect.anything() }]);
    expect(Buffer.from(copies(b)[0]!.content!).toString()).toBe('Contenu partagé de test');
    const denials = () => c.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
    const before = denials();
    expect(await svcOf(c).receiveContents()).toMatchObject({ received: 0 });
    expect(copies(c)).toEqual([]);
    // Lecture décidée sans refus tracé (projets listés d'abord).
    expect(denials()).toBe(before);
    // Arrêt : la ligne répliquée décide d'abord ; copie gardée (contenu compris) et signalée.
    await w.act('recordingShares.stop', { shareId: s1 });
    await b.call('sync.syncNow');
    await svcOf(b).receiveContents();
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'stopped', notice: NOTICES.stopped, content: expect.anything() })]);
    // Purge : copie supprimée.
    await w.act('recordingShares.purge', { shareId: s1 });
    await b.call('sync.syncNow');
    expect(await svcOf(b).receiveContents()).toMatchObject({ removed: 1 });
    expect(copies(b)).toEqual([]);
  });

  it('contenu absent du point : copie détenue gardée et signalée ; copie en attente annoncée après le délai ; jeton refusé : copie masquée', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    const s1 = await w.publish(KEY, TEXT.length);
    await b.call('sync.syncNow');
    await svcOf(b).receiveContents();
    // Point recréé sans le magasin (chemin (2)) : `404` alors que la ligne est active et que Lou lit le projet.
    const db = new DatabaseSync(join(w.pointDir, 'contenus-du-point.sqlite'));
    db.prepare('DELETE FROM contents').run();
    db.close();
    await svcOf(b).receiveContents();
    expect(copies(b)).toEqual([expect.objectContaining({ share_id: s1, state: 'held', notice: NOTICES.absent, content: expect.anything() })]);
    // L'origine contrôle sa ligne publiée au plus une fois par heure (MC37-KF-10) : pas encore ici.
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(w.stored()).toEqual([]);
    // Contrôle échu : l'origine dépose de nouveau (chemin (4)) ; la copie redevient normale.
    w.a.requireSession().db.run("UPDATE sync_content_deposits SET tried_at = '2020-01-01T00:00:00.000Z'");
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    await svcOf(b).receiveContents();
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'held', notice: null })]);

    // Copie jamais reçue : nouvel essai sans annonce, puis annoncée après le délai.
    const other = new TextEncoder().encode('Jamais déposé');
    const s2 = (await w.a.call('recordingShares.publish', {
      recordingId: 'enregistrement-essai',
      projectId: w.alpha,
      kind: 'transcript',
      version: 1,
      sizeBytes: other.length,
      contentSha256: sha(other),
      coveringScope: 'future',
      authorizationRef: 'autorisation-essai',
      authorAccountId: w.camille.id,
      retention: { durationDays: null, justification: '', dueAt: null, automatic: false },
    })) as unknown as { id: string };
    // Publication envoyée sans son contenu (poste ancien, simulé : ligne publiée retirée avant l'envoi).
    w.a.requireSession().db.run("DELETE FROM partages_contents WHERE share_id = ? AND direction = 'published'", s2.id);
    await w.a.call('sync.syncNow');
    await b.call('sync.syncNow');
    await svcOf(b).receiveContents();
    expect(copies(b).find((x) => x.share_id === s2.id)).toMatchObject({ state: 'pending', notice: null });
    b.requireSession().db.run('UPDATE sync_content_copies SET first_seen_at = ? WHERE share_id = ?', '2020-01-01T00:00:00.000Z', s2.id);
    await svcOf(b).receiveContents();
    expect(copies(b).find((x) => x.share_id === s2.id)).toMatchObject({ state: 'pending', notice: NOTICES.pending });

    // Jeton de Lou révoqué : copie détenue masquée (contenu gardé), arrêt des contrôles du cycle.
    await w.a.call('sync.revokeAccountToken', { accountId: w.lou.id, bootstrapToken: BOOT });
    expect(await svcOf(b).receiveContents()).toMatchObject({ tokenRefused: true });
    expect(copies(b).find((x) => x.share_id === s1)).toMatchObject({ state: 'masked', notice: NOTICES.masked, content: expect.anything() });
  });

  it('contenu servi altéré (empreinte ou taille différente) : jamais gardé, copie toujours en attente', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    await w.publish(KEY, TEXT.length);
    const db = new DatabaseSync(join(w.pointDir, 'contenus-du-point.sqlite'));
    db.prepare('UPDATE contents SET data = ? WHERE sha256 = ?').run(new TextEncoder().encode('Contenu partagé de tesT'), KEY);
    db.close();
    await b.call('sync.syncNow');
    expect(await svcOf(b).receiveContents()).toMatchObject({ received: 0 });
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'pending', content: null })]);
  });

  it('sortie de l’équipe (chemin (3)) : copies reçues retirées, dit dans le message', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    await w.publish(KEY, TEXT.length);
    await b.call('sync.syncNow');
    await svcOf(b).receiveContents();
    expect(copies(b)).toHaveLength(1);
    // Sortie décidée par un compte qui en a le droit (administratrice choisie sur ce poste).
    await b.call('access.selectAccount', { accountId: w.camille.id });
    const r = await b.call('sync.leave', { confirm: true });
    expect(r.message).toMatch(/1 copie\(s\) de contenus partagés reçue\(s\) retirée\(s\) de ce poste/);
    expect(copies(b)).toEqual([]);
    expect(JSON.stringify(b.requireSession().db.all('SELECT * FROM partages_contents'))).not.toContain('Contenu partagé');
  });
});

describe('K-14, poste : exécuteur de la file des modules', () => {
  it('élément du compte choisi et titulaire : exécuté en appel de premier niveau, capté et envoyé ; autre compte, méthode non admise : gardés', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    const db = w.a.requireSession().db;
    const add = (id: string, method: string, accountId: string) =>
      db.run('INSERT INTO partages_outbox (id, method, params, created_at, account_id, account_name) VALUES (?, ?, ?, ?, ?, ?)', id, method, JSON.stringify({ shareId: s1 }), new Date().toISOString(), accountId, 'x');
    add('e1', 'recordingShares.stop', w.camille.id); // hors `outboxMethods`
    add('e2', 'recordingShares.purge', w.lou.id); // autre compte
    add('e3', 'recordingShares.purge', w.camille.id);
    const run = await w.a.call('sync.syncNow');
    expect(run.message).toMatch(/1 élément\(s\) de file exécuté\(s\)/);
    const attempts = Object.fromEntries(db.all<{ element_id: string; outcome: string; error: string | null }>('SELECT element_id, outcome, error FROM sync_outbox_attempts').map((r) => [r.element_id, [r.outcome, r.error]]));
    expect(attempts.e1).toEqual(['kept', expect.stringMatching(/non admise/)]);
    expect(attempts.e2).toEqual(['kept', expect.stringMatching(/autre compte/)]);
    expect(attempts.e3).toEqual(['done', null]);
    // Appel capté (opération du poste) puis envoyé : le partage est purgé au point.
    expect(db.get<{ state: string }>("SELECT state FROM sync_ops WHERE method = 'recordingShares.purge'")).toBeTruthy();
    await w.a.call('sync.syncNow');
    expect(w.p.requireSession().db.get<{ state: string }>('SELECT state FROM partages_shares WHERE id = ?', s1)).toEqual({ state: 'purged' });
  });

  it('titulaire non confirmé (nouveau jeton d’un autre compte) : rien n’est exécuté, élément gardé', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    w.a.requireSession().db.run('INSERT INTO partages_outbox (id, method, params, created_at, account_id, account_name) VALUES (?, ?, ?, ?, ?, ?)', 'e1', 'recordingShares.purge', JSON.stringify({ shareId: s1 }), new Date().toISOString(), w.camille.id, 'Camille');
    await w.a.call('sync.setToken', { token: w.tokens.lou });
    await w.a.call('sync.syncNow');
    expect(w.a.requireSession().db.get<{ outcome: string; error: string }>("SELECT outcome, error FROM sync_outbox_attempts WHERE element_id = 'e1'")).toEqual({ outcome: 'kept', error: expect.stringMatching(/non confirmé/) });
    expect(w.p.requireSession().db.get<{ state: string }>('SELECT state FROM partages_shares WHERE id = ?', s1)).toEqual({ state: 'active' });
  });
});
