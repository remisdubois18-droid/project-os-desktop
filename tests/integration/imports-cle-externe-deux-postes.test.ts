/**
 * CONN-S1b, première vérification (D-41) : une provenance d'import enrichie voyage-t-elle sur un second poste ?
 * Deux postes et un point (même montage que `sync-replication.test.ts`).
 * Adapté par REP-IMP (2026-10-26) : le constat d'origine (opération « locale » `local-path`, aucun élément sur B) est
 * levé ; l'exécution se journalise sous `imports.apply` et B reçoit les éléments (essais complets :
 * `imports-replication-deux-postes.test.ts`).
 */
import { writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
}

describe('CONN-S1b : provenance d’import sur deux postes', () => {
  it('un import est répliqué : opération `imports.apply` (plan converti, sans chemin), les éléments arrivent sur le second poste', async () => {
    env = testEnv();
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, pointDir) });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    await a.call('sync.setToken', { token: tokA.token });
    await a.call('sync.register');
    const b = app('Camille-2');
    await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: join(env.root, 'espaces', 'B') });

    const csv = join(env.root, 'tickets.csv');
    writeFileSync(csv, 'Titre\nPremier ticket\nSecond ticket\n', 'utf8');
    const preview = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: csv, typeKey: 'action' });
    await a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: csv, typeKey: 'action', fingerprint: preview.fingerprint });
    const journal = await a.call('sync.journal');
    expect(journal.entries.map((e) => ({ method: e.method, state: e.state }))).toEqual([{ method: 'imports.apply', state: 'pending' }]);
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    const countA = a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM items WHERE origin LIKE '%\"kind\":\"import\"%'")!.n;
    const countB = b.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM items WHERE origin LIKE '%\"kind\":\"import\"%'")!.n;
    expect(countA).toBe(2);
    expect(countB).toBe(2);
  }, 60_000);
});
