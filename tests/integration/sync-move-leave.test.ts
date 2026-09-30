/**
 * C7 (d) et (e) (ADR-K10) : point déménagé (dossier du point recopié, même identité) suivi sans réinscription ; autre
 * point refusé sans y envoyer le jeton ; sortie d'un poste inscrit (nœud détaché au point, file gardée, retour au mode
 * individuel possible).
 */
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let root: string;
const apps: BackendApp[] = [];
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  for (const a of apps.splice(0)) a.dispose();
  rmSync(root, { recursive: true, force: true });
});

function app(name: string): BackendApp {
  const a = new BackendApp({ settingsDir: join(root, `reglages-${name}`), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
  apps.push(a);
  return a;
}

async function point(name: string, dir: string, archive?: string) {
  const p = app(name);
  await openPointWorkspace(p, dir, archive);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, dir) });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return { p, server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function setup() {
  root = mkdtempSync(join(tmpdir(), 'pos-c7-'));
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const first = await point('Point', join(root, 'point'), archive);
  await a.call('sync.configure', { url: first.url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  return { a, alpha, camille, first, archive };
}

describe('C7 (d) : point déménagé', () => {
  it('identité lue sans jeton ; même point à une autre adresse : suivi sans réinscription, file conservée et envoyée', async () => {
    const s = await setup();
    const identity = (await (await fetch(`${s.first.url}/v1/identity`)).json()) as { pointId: string };
    expect(identity.pointId).toMatch(/^[0-9a-f-]{36}$/);
    await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Pendant le déménagement' });
    // Déménagement : point arrêté, dossier entier recopié, relancé ailleurs.
    const srv = servers.pop()!;
    srv.closeAllConnections?.();
    await new Promise<void>((r) => srv.close(() => r()));
    s.first.p.dispose();
    cpSync(join(root, 'point'), join(root, 'point-demenage'), { recursive: true });
    const moved = await point('Point-demenage', join(root, 'point-demenage'));
    const before = (await s.a.call('sync.node')).node;
    const st = await s.a.call('sync.movePoint', { url: moved.url });
    expect(st).toMatchObject({ token: 'ok', node: { state: 'registered', node: before }, point: { url: moved.url } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
  });

  it('autre point (créé depuis une archive) : refus exact, adresse inchangée, jeton jamais envoyé', async () => {
    const s = await setup();
    const other = await point('Autre-point', join(root, 'autre-point'), s.archive);
    let authorized = 0;
    other.server.prependListener('request', (req) => {
      if (req.headers.authorization) authorized += 1;
    });
    await expect(s.a.call('sync.movePoint', { url: other.url })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/La nouvelle adresse est un autre point/) });
    expect((await s.a.call('sync.status')).point!.url).toBe(s.first.url);
    expect(authorized).toBe(0);
  });
});

describe('C7 (e) : sortie d’un poste inscrit', () => {
  it('nœud détaché au point ; file gardée et présentée ; retour au mode individuel possible', async () => {
    const s = await setup();
    const node = (await s.a.call('sync.node')).node!;
    await s.a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Non envoyée' });
    await expect(s.a.call('access.disableTeam', { reason: 'fin' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const out = await s.a.call('sync.leave', { confirm: true });
    expect(out.message).toMatch(/nœud détaché au point ; 1 opération\(s\) non envoyée\(s\) gardée\(s\) ici/);
    expect(out.status).toMatchObject({ point: null, node: { state: 'not-registered' } });
    const nodes = (JSON.parse(readFileSync(join(root, 'point', 'jetons-des-comptes.json'), 'utf8')) as { nodes: { node: string }[] }).nodes.map((n) => n.node);
    expect(nodes).not.toContain(node);
    expect((await s.a.call('sync.journal')).entries).toEqual([expect.objectContaining({ state: 'local', reason: 'not-registered', resendable: true })]);
    await s.a.call('access.disableTeam', { reason: 'fin' });
    expect((await s.a.call('access.status')).team).toBe(false);
  });
});
