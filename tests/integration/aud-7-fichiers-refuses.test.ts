/**
 * AUD-7, constats 2 et 3 d'ORCH sur l'écran « Fichiers » : un fichier refusé (`403 no_write_access`) n'est compté qu'une
 * fois (refusé, pas aussi « en attente ») ; `last_files` n'est jamais gardé quand le poste quitte le point.
 * Deux postes, un vrai point (même chaîne que `sync-depot-ecrivain-limite.test.ts`, cas (4)).
 */
import { writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { describeFiles } from '../../src/core/sync/files-summary';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
const servers: Server[] = [];
const authorities: PointAuthority[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});
const app = (name: string): BackendApp => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

/** Camille (A, titulaire), Lou (B) écrit les réunions d'Alpha ; Camille retire ensuite son écriture, B garde une pièce hors ligne. */
async function denied() {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
  const ecriture = await a.call('access.createRole', { name: 'Écriture réunions', permissions: [{ grant: { kind: 'group', group: 'meetings', nature: 'write' }, scope: { kind: 'type', typeKey: 'reunion' } }] });
  const write = await a.call('access.assign', { accountId: lou.id, roleId: ecriture.id, scope: { kind: 'project', projectId: alpha.id } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  await openPointWorkspace(p, join(root, 'point'), archive);
  const authority = new PointAuthority(p, join(root, 'point'));
  authorities.push(authority);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Lou');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12', fields: { lieu: 'Salle 1' } });
  await a.call('sync.syncNow');
  await b.call('sync.syncNow');
  writeFileSync(join(root, 'annexe.txt'), 'PIECE-AUD7');
  await b.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: join(root, 'annexe.txt') });
  await a.call('access.unassign', { id: write.id });
  await a.call('sync.syncNow');
  await b.call('sync.syncNow');
  return { a, b, root, url };
}

describe('AUD-7 constat 2 : un fichier refusé n’est compté qu’une fois', () => {
  it('dépôt refusé 403 : « 1 fichier joint refusé » seul, jamais aussi « en attente »', async () => {
    const { b } = await denied();
    const files = (await b.call('sync.status')).files!;
    expect(files).toMatchObject({ denied: 1, pending: 0 });
    expect([files.deposited, files.received, files.materialized, files.missing, files.altered, files.deniedTemplates]).toEqual([0, 0, 0, 0, 0, 0]);
    const lines = describeFiles(files);
    expect(lines).toEqual(['1 fichier joint refusé : le compte de ce poste n’écrit pas dans le projet au point.']);
  }, 120_000);
});
