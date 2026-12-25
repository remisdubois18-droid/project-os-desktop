/**
 * G-reunions-1 (UC-30), côté espace : une capture dont l'écran est parti n'est jamais laissée « en cours ». La pause est permise même
 * quand le projet vient d'être clôturé (elle rend le micro et inscrit le passage manqué), et une capture interrompue garde sa durée.
 */
import { mkdtempSync, readdirSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';

const NOTICE = { purpose: 'Rédiger le compte rendu', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

let root: string;
let app: BackendApp;
let wsDir: string;
let now: Date;

const webm = (n: number) => {
  const b = new Uint8Array(n).fill(1);
  b.set([0x1a, 0x45, 0xdf, 0xa3], 0);
  return b;
};

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-relecture2-enr-'));
  now = new Date('2026-12-08T09:00:00Z');
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Testeur',
    clock: () => now,
    secrets: new MemorySecretStore(),
  });
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('recordings.setNotice', { notice: NOTICE });
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

/** Projet, réunion avec accord, capture démarrée et premier morceau écrit. */
async function capturing() {
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de suivi', date: '2026-12-08' })).meeting.id;
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const captureId = (await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' })).id;
  await app.call('recordings.appendCapture', { captureId, seq: 0, chunk: webm(500) });
  return { projectId, meetingId, captureId };
}
const closeProject = async (id: string) => {
  const rev = (await app.call('projects.get', { id })).project.rev;
  await app.call('projects.close', { id, rev, kind: 'approved', comment: 'Clôture pour l’essai.' });
};
const captureOf = async (meetingId: string) => (await app.call('recordings.captures', { meetingId }))[0]!;

describe('G-reunions-1 — la pause protège, même sur un projet clôturé', () => {
  it('projet clôturé pendant l’enregistrement : la pause passe, le passage manqué est noté, reprendre et garder restent refusés', async () => {
    const { projectId, meetingId, captureId } = await capturing();
    await closeProject(projectId);
    now = new Date('2026-12-08T09:10:00Z');
    await expect(app.call('recordings.appendCapture', { captureId, seq: 1, chunk: webm(10) })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await app.call('recordings.pauseCapture', { captureId });

    const c = await captureOf(meetingId);
    expect(c.status).toBe('paused');
    expect(c.seconds).toBe(600);
    expect(c.gaps).toEqual([{ kind: 'pause', from: '2026-12-08T09:10:00.000Z', to: null, atMs: 600_000 }]);
    await expect(app.call('recordings.resumeCapture', { captureId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('micro rendu : une fois la capture finie, le test du micro et une nouvelle capture sont possibles dans une autre réunion', async () => {
    const { projectId, captureId } = await capturing();
    await closeProject(projectId);
    await app.call('recordings.pauseCapture', { captureId });
    await app.call('recordings.abortCapture', { captureId });
    const other = await capturing();
    await app.call('recordings.stopCapture', { captureId: other.captureId });
    const test = await app.call('recordings.testMicrophone', { meetingId: other.meetingId, action: 'start' });
    expect(test.testId).toBeTruthy();
    await app.call('recordings.testMicrophone', { meetingId: other.meetingId, action: 'stop', testId: test.testId });
  });
});

describe('G-reunions-1 — durée d’une capture interrompue', () => {
  it('fermeture pendant l’enregistrement : durée jusqu’au dernier son écrit, sans la pause ; la partie gardée la reprend', async () => {
    const { meetingId, captureId } = await capturing();
    now = new Date('2026-12-08T09:12:00Z');
    await app.call('recordings.pauseCapture', { captureId });
    now = new Date('2026-12-08T09:20:00Z');
    await app.call('recordings.resumeCapture', { captureId });
    await app.call('recordings.appendCapture', { captureId, seq: 1, chunk: webm(500) });
    await app.call('workspace.close');
    const dir = join(wsDir, 'files', 'recordings', meetingId);
    const partial = join(dir, readdirSync(dir).find((f) => f.startsWith(captureId))!);
    utimesSync(partial, new Date('2026-12-08T09:35:00Z'), new Date('2026-12-08T09:35:00Z'));
    now = new Date('2026-12-08T11:00:00Z');
    await app.call('workspace.open', { directory: wsDir });

    const c = await captureOf(meetingId);
    expect(c.status).toBe('interrupted');
    // 12 min avant la pause, 15 min après la reprise.
    expect(c.seconds).toBe(27 * 60);
    expect(c.gaps!.at(-1)).toEqual({ kind: 'interruption', from: '2026-12-08T09:35:00.000Z', to: null, atMs: 27 * 60_000 });

    const kept = await app.call('recordings.recoverCapture', { captureId, keep: true });
    expect(kept.seconds).toBe(27 * 60);
  });
});
