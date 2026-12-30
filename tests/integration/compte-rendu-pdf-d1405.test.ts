/** D-1405 : compte rendu publié en PDF sans modèle, rangé, enregistré et joint à un courriel. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { minutesPiece } from '../../src/backend/modules/connectors/minutes-piece';
import { noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const printed: { html: string; orientation: string }[] = [];
let answer: (html: string) => string;

/** Comme le vrai moteur : chaque impression porte sa propre heure. */
const stamped = (html: string) => `%PDF-1.4\n/CreationDate (D:202612302016${String(10 + printed.length)}+00'00')\n${html.length}\n%%EOF`;

beforeEach(() => {
  env = testEnv();
  printed.length = 0;
  answer = stamped;
  app = env.makeApp({ printer: { htmlToPdf: async (html: string, o: { orientation: string }) => (printed.push({ html, orientation: o.orientation }), new TextEncoder().encode(answer(html))) } } as never);
});
afterEach(() => env.cleanup());

async function publishedMeeting() {
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = noteMethod();
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
  const m = await app.call('meetings.schedule', { projectId, title: 'Revue 1', date: '2026-10-10' });
  const meetingId = m.meeting.id;
  await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Note prise en séance' });
  await app.call('meetings.generateMinutes', { meetingId });
  await app.call('meetings.publishMinutes', { meetingId });
  return { meetingId, ref: m.meeting.ref };
}

describe('compte rendu en PDF sans modèle', () => {
  it('se range une seule fois, même si le moteur date chaque impression', async () => {
    const { meetingId, ref } = await publishedMeeting();
    const first = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'pdf' });
    expect(first.fileName).toBe(`CR-${ref}-v1.pdf`);
    const again = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'pdf' });
    expect(printed).toHaveLength(2);
    expect(again.attachment!.id).toBe(first.attachment!.id);
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(1);
    expect(printed[0]!.orientation).toBe('portrait');
    expect(printed[0]!.html).toContain('Projet « Refonte », réunion du 10/10/2026');
    expect(printed[0]!.html).toContain('Note prise en séance');
  });

  it('s’enregistre à l’emplacement choisi ; une impression ratée n’écrit rien', async () => {
    const { meetingId } = await publishedMeeting();
    const target = join(env.root, 'compte-rendu.pdf');
    const out = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'pdf', targetPath: target });
    expect(out.written!.path).toBe(target);
    const day = (await app.call('meetings.get', { meetingId })).minutesVersions[0]!.publishedAt.replace(/\D/g, '').slice(0, 14);
    expect(readFileSync(target, 'latin1')).toContain(`/CreationDate (D:${day}+00'00')`);
    answer = () => 'pas un PDF';
    const other = join(env.root, 'autre.pdf');
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'pdf', targetPath: other })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(other)).toBe(false);
  });

  it('sans l’application de bureau : refus net, et le PDF avec un modèle ne passe pas par là', async () => {
    const bare = testEnv();
    try {
      app = bare.makeApp();
      await app.call('workspace.create', { directory: join(bare.workspacesDir, 'ws'), name: 'WS' });
      const def = noteMethod();
      await app.call('methods.importDefinition', { definition: def });
      const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
      const { meeting } = await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2026-10-10' });
      await app.call('meetings.generateMinutes', { meetingId: meeting.id });
      await app.call('meetings.publishMinutes', { meetingId: meeting.id });
      await expect(app.call('meetings.exportMinutes', { meetingId: meeting.id, version: 1, format: 'pdf' })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    } finally {
      bare.cleanup();
    }
  });

  it('pièce d’un courriel : le fichier de l’envoi est celui de l’aperçu', async () => {
    const { meetingId } = await publishedMeeting();
    const ports = { meeting: (id: string) => app.call('meetings.get', { meetingId: id }), exportMinutes: (p: never) => app.call('meetings.exportMinutes', p) };
    const [shown, sent] = [await minutesPiece(ports, meetingId, { version: 1, format: 'pdf' }), await minutesPiece(ports, meetingId, { version: 1, format: 'pdf' })];
    expect(shown.info).toMatchObject({ format: 'pdf', version: 1 });
    expect(shown.info.fileName).toMatch(/^CR-.+-v1\.pdf$/);
    expect(sent.info.sha256).toBe(shown.info.sha256);
  });
});
