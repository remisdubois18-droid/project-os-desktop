/** SCR-A4 (UC-32) : publication refusée si les données ont changé depuis la génération ; version publiée conservée. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(() => {
  env = testEnv();
  app = env.makeApp();
});
afterEach(() => env.cleanup());

async function meeting() {
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = noteMethod();
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
  const m = await app.call('meetings.schedule', { projectId, title: 'Revue 1', date: '2026-10-10' });
  return m.meeting.id;
}

describe('empreinte de la source du compte rendu', () => {
  it('refuse après changement, accepte après régénération, conserve la version 1', async () => {
    const meetingId = await meeting();
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Première note' });
    const d1 = await app.call('meetings.generateMinutes', { meetingId });
    expect(d1.sourceChanged).toBe(false);
    const v1 = await app.call('meetings.publishMinutes', { meetingId });
    expect(v1.version).toBe(1);

    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Note modifiée' });
    expect((await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged).toBe(true);
    await expect(app.call('meetings.publishMinutes', { meetingId, reason: 'Correction' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.stringContaining('régénérez'),
    });

    await app.call('meetings.generateMinutes', { meetingId });
    expect((await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged).toBe(false);
    const v2 = await app.call('meetings.publishMinutes', { meetingId, reason: 'Note corrigée' });
    expect(v2.version).toBe(2);
    expect(v2.reason).toBe('Note corrigée');

    const versions = (await app.call('meetings.get', { meetingId })).minutesVersions;
    expect(versions.map((v) => v.version)).toEqual([1, 2]);
    expect(versions[0]).toMatchObject({ id: v1.id, checksum: v1.checksum, publishedAt: v1.publishedAt, publishedBy: v1.publishedBy, reason: null });
    expect(versions[0]!.sections).toEqual(v1.sections);
    expect(JSON.stringify(versions[0]!.sections)).toContain('Première note');
    expect(JSON.stringify(versions[1]!.sections)).toContain('Note modifiée');
  });
});
