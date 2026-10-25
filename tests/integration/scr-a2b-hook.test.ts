/**
 * SCR-A2b (UC-30, UC-32) : crochet « après transition » — le brouillon du compte rendu se génère à la clôture, dans
 * la transaction de `items.transition` (captée et rejouée avec elle), sans doublon, sans jamais bloquer la clôture.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { MeetingService } from '../../src/backend/modules/meetings/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  env?.cleanup();
});

const draftCount = (x: BackendApp, meetingId: string) =>
  x.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId)!.n;
const closeIt = async (x: BackendApp, id: string) => x.call('items.transition', { id, rev: (await x.call('items.get', { id })).rev, to: 'tenue' });

async function single() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' })).meeting.id;
  return { app, projectId, meetingId };
}

describe('SCR-A2b : brouillon à la clôture', () => {
  it('[1] clôture → brouillon présent sans ouvrir l’écran, tracé dans l’historique', async () => {
    const { app, meetingId } = await single();
    expect(draftCount(app, meetingId)).toBe(0);
    await expect(closeIt(app, meetingId)).resolves.toMatchObject({ state: 'tenue' });
    expect(draftCount(app, meetingId)).toBe(1);
    expect((await app.call('meetings.get', { meetingId })).minutesDraft).not.toBeNull();
    expect(app.requireSession().db.get('SELECT 1 AS x FROM events WHERE action = ? AND entity_id = ?', 'meetings.minutes_generated', meetingId)).toBeTruthy();
  });

  it('[3] génération en échec → la clôture réussit, l’échec est dit en français, « Générer » relance', async () => {
    const { app, meetingId } = await single();
    const spy = vi.spyOn(MeetingService.prototype, 'generateMinutes').mockImplementationOnce(() => {
      throw new Error('panne simulée');
    });
    await expect(closeIt(app, meetingId)).resolves.toMatchObject({ state: 'tenue' });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(draftCount(app, meetingId)).toBe(0);
    const ev = app.requireSession().db.get<{ data: string }>('SELECT data FROM events WHERE action = ? AND entity_id = ?', 'meetings.minutes_generation_failed', meetingId);
    expect(ev?.data).toContain('n’a pas pu être généré');
    await app.call('meetings.generateMinutes', { meetingId });
    expect(draftCount(app, meetingId)).toBe(1);
  });

  it('[4] version publiée existante → pas de brouillon automatique', async () => {
    const { app, meetingId } = await single();
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    app.requireSession().db.run('DELETE FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId);
    expect((await app.call('meetings.get', { meetingId })).minutesVersions).toHaveLength(1);
    await closeIt(app, meetingId);
    expect(draftCount(app, meetingId)).toBe(0);
  });

  it('autre transition (hors catégorie « terminé ») et autre type d’objet : aucun brouillon', async () => {
    const { app, projectId, meetingId } = await single();
    await app.call('items.transition', { id: meetingId, rev: (await app.call('items.get', { id: meetingId })).rev, to: 'annulee' });
    expect(draftCount(app, meetingId)).toBe(0);
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'A' });
    await expect(app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_cours' })).resolves.toBeTruthy();
  });
});

describe('SCR-A2b : rejeu synchronisé', () => {
  it('[2] clôture rejouée sur un autre poste et au point → un seul brouillon partout', async () => {
    env = testEnv();
    const root = env.root;
    const mk = (name: string) => env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
    const a = mk('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const meetingId = (await a.call('meetings.schedule', { projectId: alpha, title: 'Séance', date: '2026-10-10' })).meeting.id;
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const role = await a.call('access.createRole', {
      name: 'Lecture et écriture',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = mk('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
    server.keepAliveTimeout = 120_000;
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = mk('Poste-de-Lou');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });
    expect(draftCount(b, meetingId)).toBe(0);

    await closeIt(a, meetingId);
    expect(draftCount(a, meetingId)).toBe(1);
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    await a.call('sync.syncNow');

    expect((await b.call('items.get', { id: meetingId })).state).toBe('tenue');
    for (const x of [a, b, p]) expect(draftCount(x, meetingId)).toBe(1);
  }, 60_000);
});
