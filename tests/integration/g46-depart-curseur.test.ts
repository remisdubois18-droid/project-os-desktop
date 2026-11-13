/**
 * g46 (D-B d’AUD-7, option 1 décidée par ORCH) — après « Quitter le point » (`sync.leave`), le poste garde
 * l’identité du point quitté (`left_point_id`, sans migration) : une inscription auprès d’un **autre** point est refusée
 * comme pour un point réinstallé (le curseur de réception de l’ancien point ne vaut pas pour l’autre : ses premières
 * opérations ne seraient jamais reçues) ; la réinscription au **même** point reste permise.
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


async function secondPoint(): Promise<string> {
  const other = app('Autre-point');
  await openPointWorkspace(other, join(root, 'autre-point'), join(root, 'etat-initial.zip'));
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(other, join(root, 'autre-point')) });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('g46 : départ du point puis inscription', () => {
  it('quitter le point puis s’inscrire auprès d’un autre point : refusé, curseur gardé, aucune opération perdue en silence', async () => {
    const { a, camille, alpha } = await setup();
    for (const t of ['Une', 'Deux', 'Trois']) await a.call('items.create', { projectId: alpha, typeKey: 'action', title: t });
    await a.call('sync.syncNow');
    const seqBefore = (await a.call('sync.journal')).lastSeq;
    expect(seqBefore).toBeGreaterThan(0);
    await a.call('sync.leave', { confirm: true });
    const url2 = await secondPoint();
    await a.call('sync.configure', { url: url2, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await expect(a.call('sync.register', { confirm: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/autre point/) });
    expect((await a.call('sync.journal')).lastSeq).toBe(seqBefore);
    // Phrase vraie pour ce cas (contrôle de la clôture g46) : le poste a quitté un point ; sortie à l'écran.
    const refus = await a.call('sync.register', { confirm: true }).then(() => '', (e: Error) => e.message);
    expect(refus).toMatch(/a quitté un autre point/);
    expect(refus).toContain('assistant « Rejoindre une équipe »');
    expect(refus).not.toMatch(/jeton saisi|synchronisé/);
  }, 120_000);

  it('quitter le point, saisir l’adresse d’un autre point puis « déménager » : refusé (aucun contournement par movePoint)', async () => {
    const { a, camille } = await setup();
    await a.call('sync.syncNow');
    const seqBefore = (await a.call('sync.journal')).lastSeq;
    await a.call('sync.leave', { confirm: true });
    const url2 = await secondPoint();
    await a.call('sync.configure', { url: url2, profile: 'poste' });
    await expect(a.call('sync.movePoint', { url: url2 })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/autre point/) });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await expect(a.call('sync.register', { confirm: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await a.call('sync.journal')).lastSeq).toBe(seqBefore);
  }, 120_000);

  it('quitter le point puis se réinscrire au même point : permis (parcours inchangé)', async () => {
    const { a, camille } = await setup();
    const p1 = (await a.call('sync.status')).point?.url ?? null;
    await a.call('sync.leave', { confirm: true });
    if (p1) await a.call('sync.configure', { url: p1, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await expect(a.call('sync.register', { confirm: true })).resolves.toBeTruthy();
  }, 120_000);
});
