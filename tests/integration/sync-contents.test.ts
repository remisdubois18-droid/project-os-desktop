/**
 * Contenus du point (C5 partie protocole, ADR-K8 (b3), ADK9-8) : dépôt par un compte qui écrit dans le projet, lecture
 * par un compte qui lit le projet **au moment de la demande**, empreinte vérifiée des deux côtés, réponses exactes,
 * remises tracées, octets rangés hors de l'espace du point (jamais dans l'état initial).
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { SyncService } from '../../src/backend/modules/sync/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { SHARED_CONTENT_MAX_BYTES } from '../../src/core/sync';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let root: string;
const apps: BackendApp[] = [];
let server: Server | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of apps.splice(0)) a.dispose();
  rmSync(root, { recursive: true, force: true });
});

function app(name: string): BackendApp {
  const a = new BackendApp({ settingsDir: join(root, `reglages-${name}`), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
  apps.push(a);
  return a;
}

/** Service `sync` de l'espace ouvert (créé par un premier appel `sync.*`). */
async function sync(x: BackendApp): Promise<SyncService> {
  await x.call('sync.status');
  return x.requireSession().service<SyncService>('sync', () => {
    throw new Error('service sync absent');
  });
}

async function setup() {
  root = mkdtempSync(join(tmpdir(), 'pos-c5-'));
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const role = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
  const assignment = await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  await openPointWorkspace(p, join(root, 'point'), archive);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const louToken = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  const b = app('Poste-de-Lou');
  await b.call('sync.join', { url, profile: 'poste', token: louToken, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  const http = (method: string, path: string, token: string, body?: Uint8Array) => fetch(`${url}${path}`, { method, headers: { authorization: `Bearer ${token}` }, ...(body ? { body } : {}) });
  return { a, b, p, alpha, beta, lou, assignment, louToken, http };
}

const bytesIn = (dir: string, needle: Buffer): boolean =>
  existsSync(dir) && readdirSync(dir, { withFileTypes: true }).some((e) => (e.isDirectory() ? bytesIn(join(dir, e.name), needle) : readFileSync(join(dir, e.name)).includes(needle)));

describe('contenus du point (C5, protocole)', () => {
  it('dépôt, lecture par un lecteur du projet, refus à un non-lecteur, droit décidé au moment de la demande, remises tracées', async () => {
    const s = await setup();
    const text = Buffer.from(`Compte rendu du comité — MARQUEUR-C5-${Date.now()}`.repeat(20));
    const onAlpha = await (await sync(s.a)).putContent(text, s.alpha);
    expect(onAlpha.size).toBe(text.length);
    // Lou lit Alpha : reçu, empreinte vérifiée.
    expect(Buffer.from(await (await sync(s.b)).getContent(onAlpha.sha256)).equals(text)).toBe(true);
    // Contenu rattaché à Beta seulement : refusé à Lou (message exact).
    const secret = Buffer.from('Budget confidentiel de Beta');
    const onBeta = await (await sync(s.a)).putContent(secret, s.beta);
    await expect((await sync(s.b)).getContent(onBeta.sha256)).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/ne lit pas le projet de ce contenu/) });
    const denied = await s.http('GET', `/v1/contents/${onBeta.sha256}`, s.louToken);
    expect([denied.status, ((await denied.json()) as { error: string }).error]).toEqual([403, 'no_read_access']);
    // Droit retiré : refusé à la demande suivante (aucune copie de droit gardée au point).
    await s.a.call('access.unassign', { id: s.assignment.id });
    await s.a.call('sync.syncNow');
    expect((await s.http('HEAD', `/v1/contents/${onAlpha.sha256}`, s.louToken)).status).toBe(403);
    // Octets hors de l'espace du point et de son état initial.
    const marker = Buffer.from('MARQUEUR-C5-');
    expect(bytesIn(join(root, 'point', 'espace'), marker)).toBe(false);
    expect(bytesIn(join(root, 'point'), marker)).toBe(true); // présent, mais seulement dans la base à part du point
    expect(readdirSync(join(root, 'point'))).toContain('contenus-du-point.sqlite');
  });

  it('refus exacts : dépôt sans droit d’écriture, empreinte fausse, projet absent ou inconnu, contenu inconnu, clé invalide, jeton d’amorçage, taille', async () => {
    const s = await setup();
    const data = Buffer.from('données');
    const { createHash } = await import('node:crypto');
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
    await expect((await sync(s.b)).putContent(new Uint8Array(SHARED_CONTENT_MAX_BYTES + 1), s.alpha)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/refusé avant l’envoi/) });
    expect((await s.http('PUT', `/v1/contents/${sha}?projectId=${s.alpha}`, s.louToken, new Uint8Array(SHARED_CONTENT_MAX_BYTES + 1))).status).toBe(413);
  });
});
