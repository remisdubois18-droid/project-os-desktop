/** SCR-A5b (UC-32) : deux « Ranger dans la réunion » simultanés d'une même version et d'un même format ne créent qu'une pièce. */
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

async function publishedMeeting() {
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = noteMethod();
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
  const m = await app.call('meetings.schedule', { projectId, title: 'Revue 1', date: '2026-10-10' });
  const meetingId = m.meeting.id;
  await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Note' });
  await app.call('meetings.generateMinutes', { meetingId });
  await app.call('meetings.publishMinutes', { meetingId });
  return { meetingId, ref: m.meeting.ref };
}

describe('rangement concurrent du compte rendu', () => {
  it('deux rangements parallèles du même format ne créent qu’une pièce, la même pour les deux', async () => {
    const { meetingId, ref } = await publishedMeeting();
    const [a, b, c] = await Promise.all([
      app.call('meetings.exportMinutes', { meetingId, version: 1 }),
      app.call('meetings.exportMinutes', { meetingId, version: 1 }),
      app.call('meetings.exportMinutes', { meetingId, version: 1 }),
    ]);
    expect(a.attachment!.id).toBe(b.attachment!.id);
    expect(a.attachment!.id).toBe(c.attachment!.id);
    const atts = (await app.call('meetings.get', { meetingId })).attachments;
    expect(atts.filter((x) => x.fileName === `CR-${ref}-v1.html`)).toHaveLength(1);
    expect(atts).toHaveLength(1);
  });

  it('formats différents en parallèle : une pièce par format', async () => {
    const { meetingId, ref } = await publishedMeeting();
    const [h1, h2, d1, d2] = await Promise.all([
      app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'html' }),
      app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'html' }),
      app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx' }),
      app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx' }),
    ]);
    expect(h1.attachment!.id).toBe(h2.attachment!.id);
    expect(d1.attachment!.id).toBe(d2.attachment!.id);
    expect(h1.attachment!.id).not.toBe(d1.attachment!.id);
    const names = (await app.call('meetings.get', { meetingId })).attachments.map((x) => x.fileName).sort();
    expect(names).toEqual([`CR-${ref}-v1.docx`, `CR-${ref}-v1.html`]);
  });

  it('une demande en échec ne bloque pas la suivante', async () => {
    const { meetingId } = await publishedMeeting();
    const [bad, good] = await Promise.allSettled([
      app.call('meetings.exportMinutes', { meetingId, version: 9 }),
      app.call('meetings.exportMinutes', { meetingId, version: 1 }),
    ]);
    expect(bad.status).toBe('rejected');
    expect(good.status).toBe('fulfilled');
  });
});
