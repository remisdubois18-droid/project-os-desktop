/**
 * Contenus du point (C5 partie protocole, ADR-K8 (b3), ADK9-8) : dépôt par un compte qui écrit dans le projet, lecture
 * par un compte qui lit le projet **au moment de la demande**, empreinte vérifiée des deux côtés, réponses exactes,
 * remises tracées, octets rangés hors de l'espace du point (jamais dans l'état initial).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { SyncService } from '../../src/backend/modules/sync/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { CONTENT_MAX_BYTES, SHARED_CONTENT_MAX_BYTES } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
let server: Server | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  env.cleanup();
});

/** Application de test (revue MC11-K-9 : toujours par `env.makeApp`). */
function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

/** Remises tracées au point (base à part du point, lue en lecture seule). */
function deliveries(sha256: string, accountId?: string): number {
  const db = new DatabaseSync(join(root, 'point', 'contenus-du-point.sqlite'), { readOnly: true });
  try {
    const r = accountId
      ? db.prepare('SELECT COUNT(*) AS n FROM deliveries WHERE sha256 = ? AND account_id = ?').get(sha256, accountId)
      : db.prepare('SELECT COUNT(*) AS n FROM deliveries WHERE sha256 = ?').get(sha256);
    return Number((r as { n: number }).n);
  } finally {
    db.close();
  }
}

/** Service `sync` de l'espace ouvert (créé par un premier appel `sync.*`). */
async function sync(x: BackendApp): Promise<SyncService> {
  await x.call('sync.status');
  return x.requireSession().service<SyncService>('sync', () => {
    throw new Error('service sync absent');
  });
}

async function setup() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const role = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
  const assignment = await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
  // Zoé : lectrice d'Alpha seulement (revue MC11-K-3 : dépôt refusé à un lecteur).
  const zoe = await a.call('access.createAccount', { name: 'Zoé' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: zoe.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  await openPointWorkspace(p, join(root, 'point'), archive);
  const authority = new PointAuthority(p, join(root, 'point'));
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const louToken = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  const zoeToken = (await a.call('sync.issueAccountToken', { accountId: zoe.id, bootstrapToken: BOOT })).token;
  const b = app('Poste-de-Lou');
  await b.call('sync.join', { url, profile: 'poste', token: louToken, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  const http = (method: string, path: string, token: string, body?: Uint8Array) => fetch(`${url}${path}`, { method, headers: { authorization: `Bearer ${token}` }, ...(body ? { body } : {}) });
  return { a, b, p, authority, alpha, beta, lou, zoe, assignment, louToken, zoeToken, http };
}

const bytesIn = (dir: string, needle: Buffer): boolean =>
  existsSync(dir) && readdirSync(dir, { withFileTypes: true }).some((e) => (e.isDirectory() ? bytesIn(join(dir, e.name), needle) : readFileSync(join(dir, e.name)).includes(needle)));

describe('contenus du point (C5, protocole)', () => {
  it('dépôt, lecture par un lecteur du projet, contenu d’un projet non lu indiscernable d’un inconnu, droit décidé au moment de la demande, remises tracées', async () => {
    const s = await setup();
    const text = Buffer.from(`Compte rendu du comité — MARQUEUR-C5-${Date.now()}`.repeat(20));
    const onAlpha = await (await sync(s.a)).putContent(text, s.alpha);
    expect(onAlpha.size).toBe(text.length);
    // Lou lit Alpha : reçu, empreinte vérifiée ; une remise tracée pour Lou (compte, heure), aucune pour un état (HEAD).
    expect(deliveries(onAlpha.sha256)).toBe(0);
    expect(Buffer.from(await (await sync(s.b)).getContent(onAlpha.sha256)).equals(text)).toBe(true);
    expect((await s.http('HEAD', `/v1/contents/${onAlpha.sha256}`, s.louToken)).status).toBe(200);
    expect([deliveries(onAlpha.sha256), deliveries(onAlpha.sha256, s.lou.id)]).toEqual([1, 1]);
    // Contenu rattaché à Beta seulement : pour Lou, même réponse qu'une empreinte inconnue (existence non révélée,
    // revue MC11-K-6), et aucune remise tracée.
    const secret = Buffer.from('Budget confidentiel de Beta');
    const onBeta = await (await sync(s.a)).putContent(secret, s.beta);
    await expect((await sync(s.b)).getContent(onBeta.sha256)).rejects.toMatchObject({ message: expect.stringMatching(/Contenu inconnu du point/) });
    const denied = await s.http('GET', `/v1/contents/${onBeta.sha256}`, s.louToken);
    const unknown = await s.http('GET', `/v1/contents/${'2'.repeat(64)}`, s.louToken);
    expect([denied.status, await denied.json()]).toEqual([unknown.status, await unknown.json()]);
    expect(denied.status).toBe(404);
    expect((await s.http('HEAD', `/v1/contents/${onBeta.sha256}`, s.louToken)).status).toBe(404);
    expect(deliveries(onBeta.sha256)).toBe(0);
    // Droit retiré : refusé à la demande suivante (aucune copie de droit gardée au point).
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    expect((await s.http('HEAD', `/v1/contents/${onAlpha.sha256}`, s.louToken)).status).toBe(404);
    expect((await s.http('GET', `/v1/contents/${onAlpha.sha256}`, s.louToken)).status).toBe(404);
    expect(deliveries(onAlpha.sha256, s.lou.id)).toBe(1);
    // Octets hors de l'espace du point et de son état initial.
    const marker = Buffer.from('MARQUEUR-C5-');
    expect(bytesIn(join(root, 'point', 'espace'), marker)).toBe(false);
    expect(bytesIn(join(root, 'point'), marker)).toBe(true); // présent, mais seulement dans la base à part du point
    expect(readdirSync(join(root, 'point'))).toContain('contenus-du-point.sqlite');
  });

  it('lecteur du projet : lecture permise, dépôt refusé (MC11-K-3)', async () => {
    const s = await setup();
    const data = Buffer.from('Relevé de décisions d’Alpha');
    const sha = createHash('sha256').update(data).digest('hex');
    const put = await s.http('PUT', `/v1/contents/${sha}?projectId=${s.alpha}`, s.zoeToken, data);
    expect([put.status, ((await put.json()) as { error: string; message: string }).error]).toEqual([403, 'no_write_access']);
    expect((await s.http('HEAD', `/v1/contents/${sha}`, s.zoeToken)).status).toBe(404); // rien n'a été déposé
    await (await sync(s.a)).putContent(data, s.alpha);
    const got = await s.http('GET', `/v1/contents/${sha}`, s.zoeToken);
    expect(got.status).toBe(200);
    expect(Buffer.from(await got.arrayBuffer()).equals(data)).toBe(true);
    expect(deliveries(sha, s.zoe.id)).toBe(1);
  });

  it('contenu altéré entre le point et le poste : écarté au poste (empreinte vérifiée ici, MC11-K-3)', async () => {
    const s = await setup();
    const data = Buffer.from('Contenu d’origine, jamais modifié');
    const { sha256 } = await (await sync(s.a)).putContent(data, s.alpha);
    // Altération des octets servis (relais, disque du point) : même empreinte annoncée, autres octets —
    // magasin v2 (lot transport-flux) : les octets sont le fichier `contenus-du-point/<empreinte>`.
    writeFileSync(join(root, 'point', 'contenus-du-point', sha256), Buffer.from('Contenu remplacé en chemin, même taille!!'));
    await expect((await sync(s.b)).getContent(sha256)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Contenu reçu altéré (empreinte différente) : écarté.' });
  });

  it('refus exacts : dépôt sans droit d’écriture, empreinte fausse, projet absent ou inconnu, contenu inconnu, clé invalide, jeton d’amorçage, taille', async () => {
    const s = await setup();
    const data = Buffer.from('données');
    const sha = createHash('sha256').update(data).digest('hex');
    const code = async (r: Response) => [r.status, ((await r.json()) as { error: string }).error];
    expect(await code(await s.http('PUT', `/v1/contents/${sha}?projectId=${s.beta}`, s.louToken, data))).toEqual([403, 'no_write_access']);
    expect(await code(await s.http('PUT', `/v1/contents/${'0'.repeat(64)}?projectId=${s.alpha}`, s.louToken, data))).toEqual([400, 'sha_mismatch']);
    expect(await code(await s.http('PUT', `/v1/contents/${sha}`, s.louToken, data))).toEqual([400, 'project_required']);
    expect(await code(await s.http('PUT', `/v1/contents/${sha}?projectId=inconnu`, s.louToken, data))).toEqual([404, 'unknown_project']);
    expect(await code(await s.http('GET', `/v1/contents/${'1'.repeat(64)}`, s.louToken))).toEqual([404, 'unknown_content']);
    expect(await code(await s.http('GET', '/v1/contents/pas-une-empreinte', s.louToken))).toEqual([400, 'invalid_key']);
    expect((await s.http('GET', `/v1/contents/${sha}`, BOOT)).status).toBe(403);
    expect((await s.http('PUT', `/v1/contents/${sha}?projectId=${s.alpha}`, s.louToken, data)).status).toBe(200);
    // Borne producteur = borne de transport (la borne propre à chaque partage est imposée par son module en amont).
    await expect((await sync(s.b)).putContent(new Uint8Array(CONTENT_MAX_BYTES + 1), s.alpha)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/refusé avant l’envoi/) });
    // Borne serveur commune (L4.7, CONTENT_MAX_BYTES : pièces jointes jusqu'à 100 Mio) — au-delà : 413.
    expect((await s.http('PUT', `/v1/contents/${sha}?projectId=${s.alpha}`, s.louToken, new Uint8Array(CONTENT_MAX_BYTES + 1))).status).toBe(413);
  });

  it('arrêt du point : magasin des contenus fermé (fichier retirable aussitôt, MC11-K-11)', async () => {
    const s = await setup();
    await (await sync(s.a)).putContent(Buffer.from('x'), s.alpha);
    const srv = server!;
    server = null;
    srv.closeAllConnections?.();
    await new Promise<void>((r) => srv.close(() => r()));
    // Magasin fermé par l'arrêt du serveur (sinon fichier gardé ouvert : non retirable sous Windows, EBUSY).
    const store = (s.authority as unknown as { contents: { projectsOf(sha: string): string[] } }).contents;
    expect(() => store.projectsOf('0'.repeat(64))).toThrow();
    s.authority.close(); // sans effet s'il est refait
  });
});
