/** SEC-002 : vraie base, vrai fichier et EACCES POSIX ; reprise durable et bilan exact. Sons en clair, d'avant D-500. */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual, rmSync: vi.fn(actual.rmSync) };
});
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { SEAL_PACE } from '../../src/backend/workspace/seal-existing';
import { sonEnClair } from '../helpers/magasin';
const nativeFs = await vi.importActual<typeof import('node:fs')>('node:fs');

let root: string;
let app: BackendApp;
let ws: string;
let meetingId: string;
let now: Date;
const changedDirs: string[] = [];
const rythme = { ...SEAL_PACE };
let sons = 0;
beforeEach(async () => {
  SEAL_PACE.startMs = 3_600_000;
  root = mkdtempSync(join(tmpdir(), 'audit-audio-purge-'));
  ws = join(root, 'espace');
  now = new Date('2026-10-01T09:00:00Z');
  app = new BackendApp({ settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false,
    defaultWorkspacesDir: root, defaultUserName: 'Test audio', clock: () => now, secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: ws, name: 'Purge audio' });
  const project = await app.call('projects.create', { name: 'Projet fictif', methodKey: 'builtin.simple' });
  meetingId = (await app.call('meetings.schedule', { projectId: project.id, title: 'Réunion fictive', date: '2026-10-01' })).meeting.id;
  await app.call('recordings.setNotice', { notice: { purpose: 'Test de conservation', controller: 'Test', recipients: 'Test', contact: 'test@example.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
});
afterEach(() => {
  Object.assign(SEAL_PACE, rythme);
  vi.mocked(fs.rmSync).mockImplementation(nativeFs.rmSync);
  for (const dir of changedDirs.splice(0)) if (existsSync(dir)) chmodSync(dir, 0o700);
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});
async function imported() {
  const source = join(root, 'source.wav');
  writeFileSync(source, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, (sons += 1))]));
  const recording = await app.call('recordings.importAudio', { meetingId, sourcePath: source });
  return { recording, file: sonEnClair(app, recording.id) };
}
async function expired() {
  now = new Date('2026-10-12T09:00:00Z');
  await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Audio de test expiré' });
  return app.call('recordings.previewRetention', { kind: 'audio' });
}
async function reopen() {
  await app.call('workspace.close');
  await app.call('workspace.open', { directory: ws });
}

describe('purge audio après audit', () => {
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('EACCES réel : retrait inaccessible, aucun succès mensonger, reprise malgré un aperçu vide et une règle automatique désactivée', async () => {
    const { recording, file } = await imported();
    const preview = await expired();
    const dir = dirname(file);
    changedDirs.push(dir);
    chmodSync(dir, 0o500);
    const result = await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: preview.fingerprint });
    expect(result).toMatchObject({ deleted: 0, pending: 1 });
    expect(existsSync(file)).toBe(true);
    expect((await app.call('recordings.list', { meetingId }))[0]).toMatchObject({ audioDeletedAt: now.toISOString(), audioPurgePending: true });
    await expect(app.call('recordings.audioData', { recordingId: recording.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(app.requireSession().db.get<{ deleted_ids: string }>('SELECT deleted_ids FROM recording_retention_runs WHERE id = ?', result.id)!.deleted_ids).toBe('[]');
    const history = await app.call('history.list', {});
    expect(history.filter((e) => e.entityKind === 'recording_retention' && e.action === 'applied').at(-1)!.data).toMatchObject({ deleted: 0, pending: 1 });
    expect(history.some((e) => e.action === 'purge_failed' && (e.data as { cause?: string }).cause === 'EACCES')).toBe(true);
    await reopen();
    expect(existsSync(file)).toBe(true);
    expect(app.requireSession().db.get<{ attempts: number }>('SELECT attempts FROM recording_audio_purges WHERE recording_id = ?', recording.id)!.attempts).toBe(2);
    chmodSync(dir, 0o700);
    const retry = await app.call('recordings.previewRetention', { kind: 'audio' });
    expect(retry.candidates).toEqual([]);
    expect(await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: retry.fingerprint })).toMatchObject({ deleted: 0, pending: 0 });
    expect(existsSync(file)).toBe(false);
    expect((await app.call('recordings.list', { meetingId }))[0]!.audioPurgePending).toBe(false);
    expect(JSON.parse(app.requireSession().db.get<{ deleted_ids: string }>('SELECT deleted_ids FROM recording_retention_runs WHERE id = ?', result.id)!.deleted_ids)).toEqual([recording.id]);
  });

  it('lot partiellement supprimé (EPERM injecté) : bilan exact, le reste continue et le fichier retenu disparaît à la réouverture', async () => {
    const a = await imported();
    const b = await imported();
    const preview = await expired();
    const original = nativeFs.rmSync;
    const removal = vi.mocked(fs.rmSync).mockImplementation((path, options) => {
      if (path === a.file) throw Object.assign(new Error('verrou de fichier simulé'), { code: 'EPERM' });
      return original(path, options);
    });
    expect(await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: preview.fingerprint })).toMatchObject({ deleted: 1, pending: 1 });
    expect(existsSync(a.file)).toBe(true);
    expect(existsSync(b.file)).toBe(false);
    removal.mockImplementation(nativeFs.rmSync);
    await reopen();
    expect(existsSync(a.file)).toBe(false);
    expect((await app.call('recordings.list', { meetingId })).every((r) => r.audioPurgePending === false)).toBe(true);
  });

  it('notice : accords, originaux et conservation propres au poste ; aucun partage annoncé (G-reunions-12)', async () => {
    const notes = (await app.call('recordings.settings')).notes.join(' ');
    expect(notes).toContain('restent propres à ce poste. Ils');
    expect(notes).toContain('ne sont pas synchronisés automatiquement');
    expect(notes).not.toContain('publication explicite');
    expect(notes).not.toContain('partagés entre les postes');
  });

  it('ancienne suppression logique avec fichier orphelin : migration puis purge à la réouverture, sans activer de règle', async () => {
    const { recording, file } = await imported();
    const db = app.requireSession().db;
    db.run('UPDATE recordings SET audio_deleted_at = ?, audio_deleted_by = ? WHERE id = ?', now.toISOString(), 'Ancienne version', recording.id);
    db.exec('DROP TABLE recording_audio_purges');
    db.run('DELETE FROM _migrations WHERE id = ?', 'recordings.0009_audio_purge');
    expect(existsSync(file)).toBe(true);
    await reopen();
    expect(existsSync(file)).toBe(false);
    expect(app.requireSession().db.get('SELECT 1 FROM recording_audio_purges WHERE recording_id = ? AND completed_at IS NOT NULL', recording.id)).toBeTruthy();
    expect((await app.call('recordings.settings')).retention.audio.auto).toBeNull();
  });

  it('reprise après arrêt entre décision et retrait ; fichier déjà absent traité sans erreur', async () => {
    const a = await imported();
    const b = await imported();
    const db = app.requireSession().db;
    for (const { recording } of [a, b]) {
      db.run('UPDATE recordings SET audio_deleted_at = ? WHERE id = ?', now.toISOString(), recording.id);
      db.run('INSERT INTO recording_audio_purges(recording_id, requested_at) VALUES (?, ?)', recording.id, now.toISOString());
    }
    rmSync(b.file);
    await reopen();
    expect(existsSync(a.file)).toBe(false);
    expect(existsSync(b.file)).toBe(false);
    expect(app.requireSession().db.all('SELECT 1 FROM recording_audio_purges WHERE completed_at IS NULL')).toEqual([]);
  });

  it.skipIf(process.platform === 'win32')('un chemin remplacé par un lien ne supprime jamais un fichier extérieur', async () => {
    const { file } = await imported();
    const preview = await expired();
    const dir = dirname(file);
    const outside = join(root, 'exterieur');
    mkdirSync(outside);
    const target = join(outside, file.slice(file.lastIndexOf('/') + 1));
    writeFileSync(target, 'à garder');
    rmSync(dir, { recursive: true });
    symlinkSync(outside, dir);
    const result = await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: preview.fingerprint });
    expect(result).toMatchObject({ deleted: 0, pending: 1 });
    expect(existsSync(target)).toBe(true);
  });
});
