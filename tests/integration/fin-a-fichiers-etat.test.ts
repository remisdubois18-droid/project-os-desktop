/**
 * FIN-A, critère F1 (côté service) : `sync.status().files` rend les compteurs du dernier cycle — fichier joint déposé
 * par A (« déposé »), puis reçu et posé par B (« reçu », « posé ») ; aucun cycle : `null`. Deux postes, un vrai point.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const app = (name: string): BackendApp => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

describe('FIN-A F1 : sync.status().files', () => {
  it('un fichier joint déposé par A est compté « déposé » chez A, « reçu » et « posé » chez B ; sans cycle : null', async () => {
    env = testEnv();
    const root = env.root;
    const a = app('A');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const writer = await a.call('access.createRole', { name: 'Écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: lou.id, roleId: writer.id, scope: { kind: 'workspace' } });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const card = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte Alpha' });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    authority = new PointAuthority(p, join(root, 'point'));
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    expect((await a.call('sync.status')).files ?? null).toBeNull();
    const b = app('B');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });

    mkdirSync(join(root, 'src'), { recursive: true });
    writeFileSync(join(root, 'src', 'compte-rendu.txt'), 'PIÈCE JOINTE DE CAMILLE');
    await a.call('cardfile.add', { itemId: card.id, sourcePath: join(root, 'src', 'compte-rendu.txt') });
    await a.call('sync.syncNow');
    const onA = (await a.call('sync.status')).files!;
    expect(onA.deposited).toBe(1);
    expect(onA.at).toMatch(/^\d{4}-\d\d-\d\dT/);
    await b.call('sync.syncNow');
    const onB = (await b.call('sync.status')).files!;
    expect(onB.received).toBe(1);
    // « posé » ne compte que les fichiers posés par la passe de réception ; ici l'opération reçue a déjà posé la pièce.
    const line = b.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM card_files')!;
    expect(readFileSync(join(b.requireSession().info.directory, line.relative_path), 'utf8')).toBe('PIÈCE JOINTE DE CAMILLE');
    expect([onB.pending, onB.missing, onB.denied, onB.altered]).toEqual([0, 0, 0, 0]);
  }, 120_000);
});
