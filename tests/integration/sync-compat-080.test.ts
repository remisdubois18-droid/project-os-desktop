/**
 * Revue MC36-KS-1 : compatibilité du point avec un poste 0.8.0 (`af86ecd`). Le schéma strict de la réponse de
 * `GET /v1/ops` de 0.8.0, figé ici à l'identique, accepte la réponse **réelle** du point ; le compte du jeton voyage
 * dans l'en-tête `x-pos-account` (ignoré par un poste 0.8.0), et le poste actuel confirme le titulaire avec lui.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { z } from 'zod';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { POS_ACCOUNT_HEADER, pullResponseSchema } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

/* ------------------------------------------------ Schéma de 0.8.0 (`af86ecd:src/core/sync/protocol.ts`), figé. */
const id = z.string().min(1).max(64);
const syncOperationSchema080 = z.strictObject({
  id,
  method: z.string().min(1).max(120),
  params: z.unknown(),
  createdIds: z.array(id).max(10_000),
  baseRevs: z.record(z.string(), z.number().int()),
  accountId: id,
  accountName: z.string().min(1).max(200),
  hlc: z.string().min(1).max(200),
  at: z.string().min(1).max(40),
  node: id,
  changes: z.array(z.strictObject({ key: z.string().min(1).max(200), before: z.unknown(), after: z.unknown() })).max(2000).optional(),
  baseSeq: z.number().int().min(0).optional(),
});
const refsSchema080 = z.record(z.string(), z.string()).optional();
const pullResponseSchema080 = z.strictObject({
  ops: z.array(syncOperationSchema080.extend({ seq: z.number().int(), refs: refsSchema080 })).max(1000),
  last: z.number().int(),
});

let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  env.cleanup();
});

describe('MC36-KS-1 : réponse de `GET /v1/ops` lisible par un poste 0.8.0', () => {
  it('corps accepté par le schéma strict de 0.8.0 et par le schéma actuel ; compte du jeton dans `x-pos-account`', async () => {
    env = testEnv();
    const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(env.root, 'point')) });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    const token = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
    await a.call('sync.setToken', { token });
    await a.call('sync.register');
    await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Opération à recevoir' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });

    const res = await fetch(`${url}/v1/ops?after=0`, { headers: { authorization: `Bearer ${token}` } });
    expect(res.status).toBe(200);
    expect(res.headers.get(POS_ACCOUNT_HEADER)).toBe(camille.id);
    const body = (await res.json()) as unknown;
    const old = pullResponseSchema080.safeParse(body);
    expect(old.success, JSON.stringify(old.error?.issues)).toBe(true);
    expect(old.data!.ops.length).toBeGreaterThan(0);
    expect(pullResponseSchema.safeParse(body).success).toBe(true);
  });
});
