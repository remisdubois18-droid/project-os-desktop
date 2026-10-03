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
        s().tx(() =>
          s().db.run(
            `INSERT INTO partages_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at) VALUES (?, ?, 'transcript', ?, ?, ?, 'active', ?)`,
            id,
            p.projectId,
            s().actor.id,
            p.contentSha256,
            p.sizeBytes,
            s().now(),
          ),
        );
        return { id };
      },
      'recordingShares.stop': (p: { shareId: string }) => (setState(p.shareId, 'stopped'), null),
      'recordingShares.flagConsentWithdrawn': (p: { shareId: string }) => (setState(p.shareId, 'consent_withdrawn'), null),
      'recordingShares.purge': (p: { shareId: string }) => (setState(p.shareId, 'purged'), null),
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
  return { a, p, alpha, camille, lou, tokens, req, stored, publish, act, pointDir };
}

const TEXT = new TextEncoder().encode('Contenu partagé de test');
const KEY = sha(TEXT);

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
    // Sans projet dit : même décision sur les projets lisibles.
    expect((await w.req(w.tokens.lou, 'GET', KEY, null)).status).toBe(410);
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
    // Dépôt d'un contenu arrêté (poste ancien) : gardé au magasin mais jamais servi (410), retiré au balayage suivant.
    expect((await w.req(w.tokens.camille, 'PUT', KEY, w.alpha, TEXT)).status).toBe(200);
    expect((await w.req(w.tokens.lou, 'GET', KEY)).status).toBe(410);
    expect(w.stored()).toHaveLength(2);
    authorities.push(new PointAuthority(w.p, w.pointDir));
    expect(w.stored()).toEqual([`${sha(other).slice(0, 6)}:alpha`]);
    expect((await w.req(w.tokens.lou, 'GET', sha(other))).status).toBe(200);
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
