/**
 * V2-7, points 1 et 2 (revue adverse d’ORCH sur AUD-7.11) : un poste inscrit à un point qui est réinstallé à la même
 * adresse sans son fichier d’identité (`identite-du-point.json`) est refusé **avant** toute inscription (aucun nœud
 * attribué sur le nouveau point, jeton non présenté) ; la phrase mène à un chemin qui existe à l’écran et dit où vont
 * les saisies non envoyées (elles restent dans cet espace, intact).
 */
import { readFileSync } from 'node:fs';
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
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env.cleanup();
});

describe('V2-7 : point réinstallé à la même adresse, sans son fichier d’identité', () => {
  it('refus avant l’inscription (aucun nœud au nouveau point), phrase vers l’assistant « Rejoindre une équipe », saisies gardées', async () => {
    env = testEnv();
    const root = env.root;
    const a: BackendApp = env.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = env.makeApp({ settingsDir: join(root, 'reglages-p'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point', secrets: new MemorySecretStore() });
    await openPointWorkspace(p, join(root, 'point'), archive);
    const first = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
    servers.push(first);
    await new Promise<void>((r) => first.listen(0, '127.0.0.1', () => r()));
    const port = (first.address() as AddressInfo).port;
    const url = `http://127.0.0.1:${port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    await a.call('sync.syncNow');
    // Saisie faite et pas encore envoyée.
    const unsent = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Saisie non envoyée' });
    // Le point est réinstallé à la même adresse : nouveau dossier de données, donc nouvelle identité.
    first.closeAllConnections?.();
    await new Promise<void>((r) => first.close(() => r()));
    const other = env.makeApp({ settingsDir: join(root, 'reglages-o'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point2', secrets: new MemorySecretStore() });
    await openPointWorkspace(other, join(root, 'point-reinstalle'), archive);
    const second = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(other, join(root, 'point-reinstalle')) });
    servers.push(second);
    await new Promise<void>((r) => second.listen(port, '127.0.0.1', () => r()));
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });

    const refused = await a.call('sync.register', { confirm: true }).then(
      () => null,
      (e: { code: string; message: string }) => e,
    );
    expect(refused?.code).toBe('VALIDATION');
    // Chemin qui existe à l’écran, jamais une méthode d’API sans écran.
    expect(refused?.message).toMatch(/« Rejoindre une équipe »/);
    expect(refused?.message).toMatch(/« Mise en place de l’équipe »/);
    expect(refused?.message).not.toMatch(/sync\.join/);
    // Où vont les saisies non envoyées.
    expect(refused?.message).toMatch(/saisies non envoyées restent dans cet espace/);
    // Point 2 : le refus précède l’inscription — aucun nœud attribué par le nouveau point.
    const tokens = JSON.parse(readFileSync(join(root, 'point-reinstalle', 'jetons-des-comptes.json'), 'utf8')) as { nodes: unknown[] };
    expect(tokens.nodes).toEqual([]);
    // Saisie gardée dans l’espace.
    expect((await a.call('items.get', { id: unsent.id })).title).toBe('Saisie non envoyée');
  }, 120_000);
});
