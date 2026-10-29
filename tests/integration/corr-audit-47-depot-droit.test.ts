/**
 * CORR-AUDIT-47, point 6 — dépôt d'un contenu (`PUT /v1/contents/…`) : le droit d'écriture du compte sur le projet (ou sur
 * l'espace) est contrôlé avant d'écrire le premier octet du corps sur le disque du point. Un compte qui ne peut pas écrire
 * reçoit le refus sans temporaire créé ; un compte qui écrit dépose comme avant (le contrôle sous verrou reste).
 * Point réel (`PointAuthority` + serveur HTTP en boucle locale), postes simulés dans un seul processus.
 */
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

async function world() {
  env = testEnv();
  const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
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
  authority = new PointAuthority(p, pointDir);
  const temps: string[] = [];
  const original = authority.contentTempFile.bind(authority);
  authority.contentTempFile = () => {
    const t = original();
    temps.push(t);
    return t;
  };
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokenOf = async (id: string) => (await a.call('sync.issueAccountToken', { accountId: id, bootstrapToken: BOOT })).token;
  const tokens = { camille: await tokenOf(camille.id), lou: await tokenOf(lou.id) };
  await a.call('sync.setToken', { token: tokens.camille });
  await a.call('sync.register');
  const put = (token: string, bytes: Buffer, query: string) =>
    fetch(`${url}/v1/contents/${createHash('sha256').update(bytes).digest('hex')}?${query}`, { method: 'PUT', headers: { authorization: `Bearer ${token}` }, body: bytes });
  return { alpha, tokens, put, temps, pointDir };
}

describe('CORR-AUDIT-47 point 6 — droit d’écriture contrôlé avant le corps', () => {
  it('compte en lecture seule : refus 403, aucun temporaire créé au point', async () => {
    const w = await world();
    const bytes = Buffer.alloc(200_000, 7);
    const res = await w.put(w.tokens.lou, bytes, `projectId=${w.alpha}`);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'no_write_access' });
    expect(w.temps, 'aucun temporaire demandé au point').toEqual([]);
    // Rien ne traîne non plus dans le dossier des contenus du point.
    const leftovers = readdirSync(w.pointDir, { recursive: true }).map(String).filter((n) => /tmp/i.test(n));
    expect(leftovers).toEqual([]);
  }, 60_000);

  it('compte en lecture seule, contenu d’espace : même refus, aucun temporaire', async () => {
    const w = await world();
    const res = await w.put(w.tokens.lou, Buffer.alloc(1000, 3), 'scope=space');
    expect(res.status).toBe(403);
    expect(w.temps).toEqual([]);
  }, 60_000);

  it('compte qui écrit : dépôt accepté comme avant', async () => {
    const w = await world();
    const bytes = Buffer.from('contenu déposé par Camille');
    const res = await w.put(w.tokens.camille, bytes, `projectId=${w.alpha}`);
    expect(res.status).toBe(200);
    expect(w.temps).toHaveLength(1);
  }, 60_000);
});
