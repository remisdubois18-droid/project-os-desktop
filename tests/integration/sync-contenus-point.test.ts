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
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { ContentStore, CONTENT_STORE_VERSION } from '../../src/backend/sync-server/contents';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { PosError } from '../../src/core/contracts/errors';
import type { SyncService } from '../../src/backend/modules/sync/service';
import { NOTICES } from '../../src/backend/modules/sync/contents';
import { certificateSha256 } from '../../src/backend/point-admin/certificate';
import { PIN_MISMATCH_MESSAGE } from '../../src/backend/modules/sync/service';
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
      'recordingShares.publish': (p: { projectId: string; contentSha256: string; sizeBytes: number; version: number }) => {
        // Refus témoin au point (version 99) : publication refusée au rejeu du point, après le dépôt (essai X5b).
        if (p.version === 99 && s().callInfo().replaySource === 'point') throw new PosError('FORBIDDEN', 'Publication refusée au point (témoin).');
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
    // MC38-K36-1 : non-lectrice sans projet : même réponse qu'une empreinte jamais vue (statut, en-têtes, corps).
    const unknown = 'e'.repeat(64);
    for (const method of ['GET', 'HEAD']) {
      const a1 = await w.req(w.tokens.zoe, method, KEY, null);
      const a2 = await w.req(w.tokens.zoe, method, unknown, null);
      const view = async (r: Response) => [r.status, r.headers.get('x-pos-error'), r.headers.get('content-type'), r.headers.get('content-length'), await r.text()];
      expect(await view(a1), method).toEqual(await view(a2));
    }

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
    // Reste d'un magasin plus ancien (ligne écrite directement, octets dans le fichier de l'empreinte —
    // magasin v2, lot transport-flux) : balayé au démarrage ; le contenu non déclaré reste.
    const db = new DatabaseSync(join(w.pointDir, 'contenus-du-point.sqlite'));
    db.prepare('INSERT INTO contents (sha256, project_id, size, account_id, uploaded_at) VALUES (?, ?, ?, ?, ?)').run(KEY, w.alpha, TEXT.length, w.camille.id, new Date().toISOString());
    db.close();
    writeFileSync(join(w.pointDir, 'contenus-du-point', KEY), TEXT);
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
    expect(run.message).toMatch(/1 dépôt(?:s|\(s\))? de contenu partagé refusé(?:s|\(s\))? : motif au journal/);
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
    // Réception dans le cycle (K-20, option (a)) : la copie du lecteur arrive avec la synchronisation.
    expect((await b.call('sync.syncNow')).message).toMatch(/1 contenu(?:s|\(s\))? partagé(?:s|\(s\))? reçu(?:s|\(s\))?/);
    await c.call('sync.syncNow');
    expect(await svcOf(b).receiveContents()).toMatchObject({ received: 0, tokenRefused: false });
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
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'stopped', notice: NOTICES.stopped, content: expect.anything() })]);
    // Purge : copie supprimée dans le cycle.
    await w.act('recordingShares.purge', { shareId: s1 });
    expect((await b.call('sync.syncNow')).message).toMatch(/1 copie(?:s|\(s\))? retirée(?:s|\(s\))?/);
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
    // Octets servis altérés sur le disque du point (magasin v2 : fichier `contenus-du-point/<empreinte>`).
    writeFileSync(join(w.pointDir, 'contenus-du-point', KEY), new TextEncoder().encode('Contenu partagé de tesT'));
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
    expect(r.message).toMatch(/1 copie(?:s|\(s\))? de contenus partagés reçue(?:s|\(s\))? retirée(?:s|\(s\))? de ce poste/);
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
    expect(run.message).toMatch(/1 élément(?:s|\(s\))? de file exécuté(?:s|\(s\))?/);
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

/* ------------------------------------------------------------------ Suites MC37 (dépôt, file, état des copies) */

const shareParams = (w: Awaited<ReturnType<typeof world>>, projectId: string, key: string, size: number, author = w.camille.id) => ({
  recordingId: 'enregistrement-essai',
  projectId,
  kind: 'transcript' as const,
  version: 1,
  sizeBytes: size,
  contentSha256: key,
  coveringScope: 'future' as const,
  authorizationRef: 'autorisation-essai',
  authorAccountId: author,
  retention: { durationDays: null, justification: '', dueAt: null, automatic: false },
});
const puts = (w: Awaited<ReturnType<typeof world>>) => w.log.filter((l) => l.startsWith('PUT /v1/contents/')).length;

describe('MC37 : dépôt', () => {
  it('KD-1 (E1) : contenu purgé sur un autre poste : jamais redéposé par l’origine', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    const b = await joinAs(w, 'B', w.tokens.camille, w.camille.id);
    await b.call('recordingShares.purge', { shareId: s1 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(w.stored()).toEqual([]);
    // L'origine a encore la ligne `active` (purge pas encore reçue) ; contrôle échu : `HEAD` 410, aucun `PUT`.
    w.a.requireSession().db.run("UPDATE sync_content_deposits SET tried_at = '2020-01-01T00:00:00.000Z'");
    const before = puts(w);
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(puts(w)).toBe(before);
    expect(w.stored()).toEqual([]);
  });

  it('KD-1 (E1b) : nouveau partage d’un texte déjà retiré : déposé (publication pas encore acceptée), puis servi', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    await w.act('recordingShares.stop', { shareId: s1 });
    expect(w.stored()).toEqual([]);
    await w.a.call('recordingShares.publish', shareParams(w, w.alpha, KEY, TEXT.length));
    const from = w.log.length;
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, sent: 1 });
    // Dépôt **avant** l'envoi de la publication (le contenu est au point avant que l'opération y soit acceptée).
    const cycleLog = w.log.slice(from);
    expect(cycleLog.indexOf('PUT /v1/contents/' + KEY)).toBeGreaterThan(-1);
    expect(cycleLog.indexOf('PUT /v1/contents/' + KEY)).toBeLessThan(cycleLog.indexOf('POST /v1/ops'));
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(200);
  });

  it('KD-3 (E2) : jeton d’un autre compte (titulaire non confirmé) : aucun dépôt', async () => {
    const w = await world();
    await w.a.call('recordingShares.publish', shareParams(w, w.alpha, KEY, TEXT.length));
    await w.a.call('sync.setToken', { token: w.tokens.lou });
    const before = puts(w);
    await w.a.call('sync.syncNow');
    expect(puts(w)).toBe(before);
    expect(w.stored()).toEqual([]);
  });

  it('MC38 (D3) : titulaire non confirmé : suivi des dépôts gardé (rien n’est décidé sans titulaire)', async () => {
    const w = await world();
    await w.a.call('recordingShares.publish', shareParams(w, w.alpha, KEY, TEXT.length));
    await w.a.call('sync.syncNow');
    const tracked = w.a.requireSession().db.all('SELECT share_id, state FROM sync_content_deposits');
    expect(tracked).toEqual([expect.objectContaining({ state: 'present' })]);
    await w.a.call('sync.setToken', { token: w.tokens.lou });
    await w.a.call('sync.syncNow');
    expect(w.a.requireSession().db.all('SELECT share_id, state FROM sync_content_deposits')).toEqual(tracked);
  });

  it('MC38-K37-1 (X5b) : publication refusée au point après le dépôt : contenu retiré, jamais servi, jamais redéposé', async () => {
    const w = await world();
    await w.a.call('recordingShares.publish', { ...shareParams(w, w.alpha, KEY, TEXT.length), version: 99 });
    const run = await w.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, refused: 1 });
    expect(w.p.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM partages_shares')).toEqual({ n: 0 });
    expect(w.stored()).toEqual([]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(404);
    const before = w.log.filter((l) => l.includes('/v1/contents/')).length;
    await w.a.call('sync.syncNow');
    expect(w.log.filter((l) => l.includes('/v1/contents/')).length).toBe(before);
  });

  it('MC40-K-1 (Y3) : réponse du refus perdue, publication renvoyée : contenu redéposé puis retiré au doublon refusé', async () => {
    const w = await world();
    await w.a.call('recordingShares.publish', { ...shareParams(w, w.alpha, KEY, TEXT.length), version: 99 });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    expect(w.stored()).toEqual([]);
    // Réponse perdue (simulée) : l'opération redevient « à envoyer » sur l'origine.
    w.a.requireSession().db.run("UPDATE sync_ops SET state = 'pending', error = NULL WHERE method = 'recordingShares.publish'");
    const from = w.log.length;
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    expect(w.log.slice(from)).toContain('PUT /v1/contents/' + KEY);
    expect(w.stored()).toEqual([]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(404);
  });

  it('MC41-K-1 (Z2b) : partage actif du même couple, réponse du refus perdue puis renvoi : contenu gardé et servi', async () => {
    const w = await world();
    await w.publish(KEY, TEXT.length);
    await w.a.call('recordingShares.publish', { ...shareParams(w, w.alpha, KEY, TEXT.length), version: 99 });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    w.a.requireSession().db.run("UPDATE sync_ops SET state = 'pending', error = NULL WHERE method = 'recordingShares.publish' AND state = 'refused'");
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(200);
  });

  it('MC44-M-4 (a) (C2) : publication refusée, ligne `published` retirée : le poste auteur n’en reçoit aucune copie', async () => {
    const w = await world();
    await w.publish(KEY, TEXT.length);
    const { id: refused } = (await w.a.call('recordingShares.publish', { ...shareParams(w, w.alpha, KEY, TEXT.length), version: 99 })) as unknown as { id: string };
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    // Retrait de la ligne `published` de la publication refusée (comme M), le partage reste `active` sur ce poste.
    w.a.requireSession().db.run("DELETE FROM partages_contents WHERE share_id = ? AND direction = 'published'", refused);
    await w.a.call('sync.syncNow');
    await w.a.call('sync.syncNow');
    expect(copies(w.a).filter((c) => c.share_id === refused)).toEqual([]);
  });

  it('MC45-K-1, K-2 : exclusion non corrélée (plan de la requête), filtre de méthode tenu', async () => {
    const w = await world();
    const legit = await w.publish(KEY, TEXT.length);
    const db = w.a.requireSession().db;
    // MC45-K-2 : opération refusée d'une **autre** méthode qui porte l'identifiant d'un partage légitime : copie attendue.
    db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, account_id, account_name, at, state, updated_at) VALUES ('op-autre', 'items.create', '{}', ?, ?, 'Camille', '2026-10-04T00:00:00Z', 'refused', '2026-10-04T00:00:00Z')`,
      JSON.stringify([legit]),
      w.camille.id,
    );
    // MC46-K-2 : publication refusée dont `created_ids` porte `null` : sans `IS NOT NULL`, `NOT IN` ne rendrait aucune ligne.
    db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, account_id, account_name, at, state, updated_at) VALUES ('op-nulle', 'recordingShares.publish', '{}', '[null]', ?, 'Camille', '2026-10-04T00:00:00Z', 'refused', '2026-10-04T00:00:00Z')`,
      w.camille.id,
    );
    db.run("DELETE FROM partages_contents WHERE share_id = ? AND direction = 'published'", legit);
    // MC45-K-1 : requête de l'étape 2 relevée pendant le cycle, plan relu : aucune sous-requête corrélée.
    const seen: { sql: string; args: unknown[] }[] = [];
    const raw = db as unknown as { all: (sql: string, ...a: unknown[]) => unknown };
    const all = raw.all;
    raw.all = function (this: unknown, sql: string, ...a: unknown[]) {
      if (/NOT IN \(\s*SELECT j\.value FROM sync_ops/.test(sql)) seen.push({ sql, args: a });
      return all.call(this, sql, ...a);
    };
    try {
      await w.a.call('sync.syncNow');
    } finally {
      raw.all = all;
    }
    expect(copies(w.a).filter((c) => c.share_id === legit)).toEqual([expect.objectContaining({ state: 'held' })]);
    expect(seen.length).toBeGreaterThan(0);
    const plan = db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${seen[0]!.sql}`, ...(seen[0]!.args as never[]));
    // Le parcours de `sync_ops` est une sous-requête de liste évaluée une fois, jamais une sous-requête corrélée (les deux
    // autres, sur `partages_contents`, sont corrélées et indexées : une recherche par partage).
    const detail = plan.map((p) => p.detail).join(' | ');
    // MC46-K-1 : expression positive ancrée (jamais `CORRELATED LIST SUBQUERY`), négative pour toute sorte corrélée.
    expect(detail).toMatch(/(^| \| )LIST SUBQUERY \d+ \| SEARCH o\b/);
    expect(detail).not.toMatch(/CORRELATED \w+ SUBQUERY \d+ \| SEARCH o\b/);
  });

  it('MC38-K37-1 : publication refusée d’un texte déjà partagé (ligne active) : contenu gardé et servi', async () => {
    const w = await world();
    await w.publish(KEY, TEXT.length);
    await w.a.call('recordingShares.publish', { ...shareParams(w, w.alpha, KEY, TEXT.length), version: 99 });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(200);
  });

  it('MC38-K37-2 : publication renvoyée (accusé perdu, doublon) : aucun contrôle immédiat de plus', async () => {
    const w = await world();
    await w.publish(KEY, TEXT.length);
    // Accusé perdu : l'opération redevient « à envoyer » ; le point répond par un doublon de l'opération appliquée.
    w.a.requireSession().db.run("UPDATE sync_ops SET state = 'pending', point_seq = NULL WHERE method = 'recordingShares.publish'");
    const from = w.log.length;
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    // Un seul `HEAD` (contrôle d'une publication en attente, avant l'envoi) ; le doublon n'en déclenche pas un second.
    expect(w.log.slice(from).filter((l) => l === 'HEAD /v1/contents/' + KEY)).toHaveLength(1);
  });

  it('KD-3 : ligne publiée d’un autre compte que le titulaire confirmé : jamais déposée', async () => {
    const w = await world();
    await w.a.call('recordingShares.publish', shareParams(w, w.alpha, KEY, TEXT.length));
    // Le poste est réinscrit sous Lou (titulaire confirmé : Lou) ; la ligne publiée de Camille reste.
    await w.a.call('sync.setToken', { token: w.tokens.lou });
    await w.a.call('access.selectAccount', { accountId: w.lou.id });
    await w.a.call('sync.register', { confirm: true });
    expect((await w.a.call('sync.node')).tokenAccountId).toBe(w.lou.id);
    const before = puts(w);
    await w.a.call('sync.syncNow');
    expect(puts(w)).toBe(before);
    expect(w.stored()).toEqual([]);
  });

  it('KD-2 (E3) : dépôt refusé (droit d’écriture perdu) : refus présenté, la publication part et le point la refuse ; les écritures suivantes partent', async () => {
    const w = await world();
    const beta = (await w.a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
    const ana = await w.a.call('access.createAccount', { name: 'Ana' });
    const writer = await w.a.call('access.createRole', { name: 'Écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    const onAlpha = await w.a.call('access.assign', { accountId: ana.id, roleId: writer.id, scope: { kind: 'project', projectId: w.alpha } });
    await w.a.call('access.assign', { accountId: ana.id, roleId: writer.id, scope: { kind: 'project', projectId: beta } });
    await w.a.call('sync.syncNow');
    const anaToken = (await w.a.call('sync.issueAccountToken', { accountId: ana.id, bootstrapToken: BOOT })).token;
    const c = await joinAs(w, 'C', anaToken, ana.id);
    // Hors ligne : Ana publie dans Alpha et écrit dans Beta ; entre-temps son droit d'écriture sur Alpha est retiré.
    await c.call('recordingShares.publish', shareParams(w, w.alpha, KEY, TEXT.length, ana.id));
    await c.call('items.create', { projectId: beta, typeKey: 'action', title: 'Écrite par Ana dans Beta' });
    await w.a.call('access.unassign', { id: onAlpha.id });
    await w.a.call('sync.syncNow');
    const run = await c.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 1, refused: 1 });
    expect(run.message).toMatch(/1 dépôt(?:s|\(s\))? de contenu partagé refusé(?:s|\(s\))?/);
    const journal = await c.call('sync.journal');
    expect(journal.contents!.deposits).toEqual([expect.objectContaining({ state: 'refused', error: expect.stringMatching(/n’écrit pas dans ce projet/) })]);
    expect(w.stored()).toEqual([]);
    // Cycle suivant : rien n'attend, plus aucun dépôt tenté (publication refusée par le point, MC38-K37-3).
    const before = puts(w);
    expect(await c.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0 });
    expect(puts(w)).toBe(before);
  });

  it('KD-6 : point injoignable au dépôt (5xx) : publication et suites gardées, puis envoyées ; jeton refusé au `HEAD` du dépôt : aucun `PUT`', async () => {
    const w = await world();
    w.faults.push((method, path) => (path.startsWith('/v1/contents/') ? 503 : null));
    await w.a.call('recordingShares.publish', shareParams(w, w.alpha, KEY, TEXT.length));
    await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Après la publication' });
    const run = await w.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0 });
    expect(run.message).toMatch(/2 en attente du dépôt du contenu partagé/);
    expect(run.message).not.toMatch(/autre compte ou ancien nœud/);
    expect(w.a.requireSession().db.get<{ state: string }>('SELECT state FROM sync_content_deposits')).toEqual({ state: 'retry' });
    w.faults.length = 0;
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    expect(w.stored()).toEqual([`${KEY.slice(0, 6)}:alpha`]);

    // Jeton révoqué : `HEAD` refusé, aucun `PUT` ensuite.
    const other = new TextEncoder().encode('Second texte');
    CONTENTS.set(sha(other), other);
    await w.a.call('recordingShares.publish', shareParams(w, w.alpha, sha(other), other.length));
    const third = new TextEncoder().encode('Troisième texte');
    CONTENTS.set(sha(third), third);
    await w.a.call('recordingShares.publish', shareParams(w, w.alpha, sha(third), third.length));
    await w.a.call('sync.revokeAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT });
    const before = puts(w);
    const requests = w.log.filter((l) => l.includes('/v1/contents/')).length;
    await w.a.call('sync.syncNow');
    expect(puts(w)).toBe(before);
    // Jeton refusé dès la santé lue en tête de cycle (protocole 2, L2-a) : aucune requête de contenu — les dépôts
    // ne sont jamais tentés (la garantie « aucun PUT après refus » tient, plus tôt encore qu'au premier HEAD).
    expect(w.log.filter((l) => l.includes('/v1/contents/')).length - requests).toBe(0);
    CONTENTS.delete(sha(other));
    CONTENTS.delete(sha(third));
  });
});

describe('MC37 : état des copies', () => {
  it('KD-4 (E4) : compte choisi ≠ titulaire : aucune copie créée, copie détenue jamais retirée', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    await w.publish(KEY, TEXT.length);
    // Camille choisie sur le poste de Lou : rien n'est reçu.
    await b.call('access.selectAccount', { accountId: w.camille.id });
    await b.call('sync.syncNow');
    expect(await svcOf(b).receiveContents()).toMatchObject({ received: 0 });
    expect(copies(b)).toEqual([]);
    // Lou choisie : copie reçue ; puis Camille choisie et magasin vidé : copie gardée.
    await b.call('access.selectAccount', { accountId: w.lou.id });
    await b.call('sync.syncNow');
    expect(copies(b)).toHaveLength(1);
    await b.call('access.selectAccount', { accountId: w.camille.id });
    const db = new DatabaseSync(join(w.pointDir, 'contenus-du-point.sqlite'));
    db.prepare('DELETE FROM contents').run();
    db.close();
    expect(await svcOf(b).receiveContents()).toMatchObject({ removed: 0 });
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'held', content: expect.anything() })]);
  });

  it('KD-5 (E10) : purge reçue : copie supprimée même sans titulaire confirmé', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    const s1 = await w.publish(KEY, TEXT.length);
    await b.call('sync.syncNow');
    await svcOf(b).receiveContents();
    expect(copies(b)).toHaveLength(1);
    await b.call('sync.setToken', { token: w.tokens.zoe });
    await w.act('recordingShares.purge', { shareId: s1 });
    expect((await b.call('sync.syncNow')).message).toMatch(/1 copie(?:s|\(s\))? retirée(?:s|\(s\))?/);
    expect(await b.call('sync.node')).toMatchObject({ tokenAccountId: null });
    expect(copies(b)).toEqual([]);
  });

  it('KD-8 : copie jamais reçue d’un partage arrêté : retirée (aucun avis sans contenu)', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    w.faults.push((method, path) => (method === 'GET' && path.startsWith('/v1/contents/') ? 503 : null));
    const s1 = await w.publish(KEY, TEXT.length);
    await b.call('sync.syncNow');
    await svcOf(b).receiveContents();
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'pending' })]);
    await w.act('recordingShares.stop', { shareId: s1 });
    await b.call('sync.syncNow');
    await svcOf(b).receiveContents();
    expect(copies(b)).toEqual([]);
  });

  it('KD-6 : jeton refusé : une seule requête de contenu, les autres copies masquées sans requête', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    await w.publish(KEY, TEXT.length);
    const other = new TextEncoder().encode('Second partage');
    CONTENTS.set(sha(other), other);
    await w.a.call('recordingShares.publish', shareParams(w, w.alpha, sha(other), other.length));
    await w.a.call('sync.syncNow');
    await b.call('sync.syncNow');
    await svcOf(b).receiveContents();
    expect(copies(b).map((c) => c.state)).toEqual(['held', 'held']);
    await w.a.call('sync.revokeAccountToken', { accountId: w.lou.id, bootstrapToken: BOOT });
    const before = w.log.filter((l) => l.includes('/v1/contents/')).length;
    expect(await svcOf(b).receiveContents()).toMatchObject({ tokenRefused: true });
    expect(w.log.filter((l) => l.includes('/v1/contents/')).length - before).toBe(1);
    expect(copies(b).map((c) => c.state)).toEqual(['masked', 'masked']);
    CONTENTS.delete(sha(other));
  });
});

describe('MC38-K37-5 : jeton refusé dans le cycle réel', () => {
  it('`sync.syncNow` sous un jeton révoqué : copies masquées (contenu gardé) ; jeton valable : copies de nouveau lisibles', async () => {
    const w = await world();
    const b = await joinAs(w, 'B', w.tokens.lou, w.lou.id);
    await w.publish(KEY, TEXT.length);
    await b.call('sync.syncNow');
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'held' })]);
    // Échec du cycle qui n'est pas un refus du jeton (point indisponible, `503`) : copies jamais masquées (MC40-K-2).
    const outage = (method: string, path: string) => (method === 'GET' && path === '/v1/ops' ? 503 : null);
    w.faults.push(outage);
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: false });
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'held', notice: null })]);
    w.faults.splice(w.faults.indexOf(outage), 1);
    await w.a.call('sync.revokeAccountToken', { accountId: w.lou.id, bootstrapToken: BOOT });
    const run = await b.call('sync.syncNow');
    expect(run).toMatchObject({ ok: false, message: expect.stringMatching(/1 copie(?:s|\(s\))? de contenus partagés masquée(?:s|\(s\))?/) });
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'masked', notice: NOTICES.masked, content: expect.anything() })]);
    const fresh = (await w.a.call('sync.issueAccountToken', { accountId: w.lou.id, bootstrapToken: BOOT })).token;
    await b.call('sync.setToken', { token: fresh });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copies(b)).toEqual([expect.objectContaining({ state: 'held', notice: null })]);
  });
});

const hasOpenssl = (() => {
  if (process.platform === 'win32') return false;
  try {
    execFileSync('openssl', ['version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe('MC41-K-2 : empreinte différente dans le cycle réel', () => {
  it.skipIf(!hasOpenssl)('certificat du point changé (empreinte épinglée différente) : cycle refusé, copies jamais masquées', async () => {
    const w = await world();
    const cert = (name: string) => {
      const dir = join(env.root, `certificat-${name}`);
      execFileSync('sh', [resolve('deploy/point/generer-certificat.sh'), '127.0.0.1', dir], { stdio: 'ignore' });
      const c = readFileSync(join(dir, 'point.crt'), 'utf8');
      return { cert: c, key: readFileSync(join(dir, 'point.key'), 'utf8'), sha: certificateSha256(c) };
    };
    const c1 = cert('un');
    const c2 = cert('deux');
    // Second accès HTTPS au même point (même autorité), épinglé par le poste B.
    const secure = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: authorities[0]!, tls: { cert: c1.cert, key: c1.key } }) as unknown as import('node:https').Server;
    await new Promise<void>((r) => secure.listen(0, '127.0.0.1', () => r()));
    try {
      const url = `https://127.0.0.1:${(secure.address() as AddressInfo).port}`;
      const b = app('B');
      await b.call('sync.join', { url, profile: 'serveur-local', token: w.tokens.lou, directory: join(env.root, 'espaces', 'B'), certificateSha256: c1.sha });
      await b.call('access.selectAccount', { accountId: w.lou.id });
      await w.publish(KEY, TEXT.length);
      expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
      expect(copies(b)).toEqual([expect.objectContaining({ state: 'held' })]);
      // Certificat remplacé au point (autre empreinte) : refus `FORBIDDEN` du cycle, copies gardées lisibles.
      secure.setSecureContext({ cert: c2.cert, key: c2.key });
      secure.closeAllConnections?.();
      expect(await b.call('sync.syncNow')).toMatchObject({ ok: false, message: PIN_MISMATCH_MESSAGE });
      expect(copies(b)).toEqual([expect.objectContaining({ state: 'held', notice: null })]);
    } finally {
      secure.closeAllConnections?.();
      await new Promise<void>((r) => secure.close(() => r()));
    }
  });
});

describe('MC37 : file et envois', () => {
  it('KF-4 : compte choisi ≠ titulaire : éléments de chacun gardés', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    const db = w.a.requireSession().db;
    for (const [id, account] of [['e1', w.camille.id], ['e2', w.lou.id]] as const) {
      db.run('INSERT INTO partages_outbox (id, method, params, created_at, account_id, account_name) VALUES (?, ?, ?, ?, ?, ?)', id, 'recordingShares.purge', JSON.stringify({ shareId: s1 }), new Date().toISOString(), account, 'x');
    }
    await w.a.call('access.selectAccount', { accountId: w.lou.id });
    await w.a.call('sync.syncNow');
    const kept = db.all<{ element_id: string; outcome: string; error: string }>('SELECT element_id, outcome, error FROM sync_outbox_attempts ORDER BY element_id');
    expect(kept).toEqual([
      { element_id: 'e1', outcome: 'kept', error: expect.stringMatching(/autre compte/) },
      { element_id: 'e2', outcome: 'kept', error: expect.stringMatching(/autre compte/) },
    ]);
    expect(w.p.requireSession().db.get<{ state: string }>('SELECT state FROM partages_shares WHERE id = ?', s1)).toEqual({ state: 'active' });
  });

  it('KF-4 : titulaire inconnu : rien n’est envoyé ; rotation : envoyée dans le même cycle', async () => {
    const w = await world();
    await w.a.call('sync.setToken', { token: w.tokens.lou });
    await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Écrite par Camille' });
    const posts = () => w.log.filter((l) => l === 'POST /v1/ops').length;
    const before = posts();
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 0 });
    expect(posts()).toBe(before);
    const rotated = (await w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).token;
    await w.a.call('sync.setToken', { token: rotated });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
  });

  it('KF-4, KF-7, KF-8 : refus noté « gardé » avec le dernier refus ; élément exécuté encore présent : jamais refait', async () => {
    const w = await world();
    const s1 = await w.publish(KEY, TEXT.length);
    const db = w.a.requireSession().db;
    db.run('INSERT INTO partages_outbox (id, method, params, created_at, account_id, account_name) VALUES (?, ?, ?, ?, ?, ?)', 'e1', 'recordingShares.purge', JSON.stringify({ shareId: 'partage-inconnu' }), new Date().toISOString(), w.camille.id, 'x');
    db.run('INSERT INTO partages_outbox (id, method, params, created_at, account_id, account_name) VALUES (?, ?, ?, ?, ?, ?)', 'e2', 'recordingShares.purge', JSON.stringify({ shareId: s1 }), new Date().toISOString(), w.camille.id, 'x');
    db.run("INSERT INTO sync_outbox_attempts (element_id, method, tried_at, outcome, error) VALUES ('e2', 'recordingShares.purge', ?, 'done', NULL)", new Date().toISOString());
    await w.a.call('sync.syncNow');
    expect(db.get('SELECT outcome, error, refusal FROM sync_outbox_attempts WHERE element_id = ?', 'e1')).toEqual({ outcome: 'kept', error: expect.any(String), refusal: expect.any(String) });
    expect(db.get<{ error: string }>('SELECT error FROM sync_outbox_attempts WHERE element_id = ?', 'e2')!.error).toMatch(/toujours dans la file/);
    expect(w.p.requireSession().db.get<{ state: string }>('SELECT state FROM partages_shares WHERE id = ?', s1)).toEqual({ state: 'active' });
    const journal = await w.a.call('sync.journal');
    expect(journal.contents!.outbox.map((o) => o.elementId).sort()).toEqual(['e1', 'e2']);
    // Essai suivant sous un autre compte choisi : motif changé, dernier refus gardé à part (KF-8).
    const firstRefusal = db.get<{ refusal: string }>("SELECT refusal FROM sync_outbox_attempts WHERE element_id = 'e1'")!.refusal;
    await w.a.call('access.selectAccount', { accountId: w.lou.id });
    await w.a.call('sync.syncNow');
    expect(db.get("SELECT error, refusal FROM sync_outbox_attempts WHERE element_id = 'e1'")).toEqual({ error: expect.stringMatching(/autre compte/), refusal: firstRefusal });
    await w.a.call('access.selectAccount', { accountId: w.camille.id });
    // Élément retiré par le module : suivi retiré aussi.
    db.run("DELETE FROM partages_outbox WHERE id = 'e1'");
    await w.a.call('sync.syncNow');
    expect(db.get("SELECT 1 AS x FROM sync_outbox_attempts WHERE element_id = 'e1'")).toBeUndefined();
  });
});
