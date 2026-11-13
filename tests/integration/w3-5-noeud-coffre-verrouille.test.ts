/**
 * W3-5 : sans trousseau du système, le coffre de l'application est verrouillé à chaque lancement. Le nœud du poste, lu pendant le
 * verrouillage (« illisible »), ne doit pas rester « illisible » une fois le coffre déverrouillé : sinon le poste relancé ne peut
 * plus se synchroniser tant que l'application n'est pas relancée, et elle redemande alors le mot de passe (impasse).
 */
import { mkdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

class CoffreVerrouillable extends MemorySecretStore {
  locked = false;
  override get(key: string): string | null {
    if (this.locked) throw vaultLockedError();
    return super.get(key);
  }
}

describe('W3-5 : nœud du poste et coffre verrouillé', () => {
  const closers: (() => Promise<void> | void)[] = [];
  afterEach(async () => {
    for (const c of closers.splice(0)) await c();
  });

  it('lu pendant le verrouillage (« illisible »), puis redevient « inscrit » au déverrouillage', async () => {
    const env = testEnv();
    closers.push(() => env.cleanup());
    const secrets = new CoffreVerrouillable();
    const root = env.root;
    const a = env.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', secrets });
    mkdirSync(join(root, 'espaces'), { recursive: true });
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = env.makeApp({ settingsDir: join(root, 'reglages-p'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point', secrets: new MemorySecretStore() });
    await openPointWorkspace(p, join(root, 'point'), archive);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    closers.push(async () => {
      server.closeAllConnections?.();
      await new Promise<void>((r) => server.close(() => r()));
    });
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    const token = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
    await a.call('sync.setToken', { token });
    await a.call('sync.register');
    expect((await a.call('sync.node')).state).toBe('registered');

    // Relance simulée : le coffre se verrouille, l'état du nœud est relu (fenêtre ouverte, avant la saisie du mot de passe).
    secrets.locked = true;
    // Un autre appel qui relit l'état (la page « Point de synchronisation » s'ouvre) : le cache d'avant le verrouillage est vidé comme à la relance.
    await a.call('sync.configure', { url, profile: 'poste' });
    expect((await a.call('sync.node')).state).toBe('unreadable');
    // La personne saisit le mot de passe : le coffre est déverrouillé.
    secrets.locked = false;
    expect((await a.call('sync.node')).state).toBe('registered');
    a.dispose();
    p.dispose();
  });
});
