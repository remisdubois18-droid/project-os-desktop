/**
 * AUD-7, constat 3 d'ORCH : la carte « Fichiers » ne montre jamais un cycle d'un point que ce poste a quitté
 * (`sync.leave`) ni d'un autre dossier (copie d'un espace inscrit ailleurs) : `last_files` est effacé avec le reste.
 */
import { cpSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let root: string;
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env.cleanup();
});
const app = (name: string): BackendApp => env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

async function setup() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  await openPointWorkspace(p, join(root, 'point'), archive);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  await a.call('sync.syncNow');
  return { a, camille, alpha };
}

describe('AUD-7 constat 3 : « Fichiers » d’un point quitté', () => {
  it('un cycle fait : la carte a des chiffres ; le poste quitte le point : plus rien', async () => {
    const { a } = await setup();
    expect((await a.call('sync.status')).files).not.toBeNull();
    await a.call('sync.leave', { confirm: true });
    expect((await a.call('sync.status')).files ?? null).toBeNull();
  }, 120_000);

  it('copie du dossier ailleurs : la copie ne montre pas le dernier cycle de l’original', async () => {
    const { a, camille } = await setup();
    expect((await a.call('sync.status')).files).not.toBeNull();
    await a.call('workspace.close');
    const dirC = join(root, 'espaces', 'C');
    cpSync(join(root, 'espaces', 'A'), dirC, { recursive: true });
    const c = app('Poste-C');
    await c.call('workspace.open', { directory: dirC });
    await c.call('access.selectAccount', { accountId: camille.id });
    expect((await c.call('sync.status')).files ?? null).toBeNull();
  }, 120_000);
});

describe('AUD-7 : curseur de réception d’un autre point', () => {
  it('un poste déjà synchronisé ne s’inscrit pas, par « adresse » puis « inscription », auprès d’un autre point (nouvelles opérations jamais reçues)', async () => {
    const { a, camille, alpha } = await setup();
    for (const t of ['Une', 'Deux', 'Trois']) await a.call('items.create', { projectId: alpha, typeKey: 'action', title: t });
    await a.call('sync.syncNow');
    const seqBefore = (await a.call('sync.journal')).lastSeq;
    expect(seqBefore).toBeGreaterThan(0);
    const other = app('Autre-point');
    await openPointWorkspace(other, join(root, 'autre-point'), join(root, 'etat-initial.zip'));
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(other, join(root, 'autre-point')) });
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url2 = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url: url2, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    // Inscription refusée : jamais le curseur d'un autre point gardé (les opérations du nouveau point ne seraient pas reçues).
    await expect(a.call('sync.register', { confirm: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/autre point/) });
    expect((await a.call('sync.journal')).lastSeq).toBe(seqBefore);
  }, 120_000);
});
