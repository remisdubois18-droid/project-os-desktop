/** SCR-A5 (UC-32, UC-23, UC-25) : export d'une version publiée du compte rendu, rangé en pièce jointe ou écrit hors de l'espace. */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
beforeEach(() => {
  env = testEnv();
  app = env.makeApp();
});
afterEach(() => env.cleanup());

async function meeting() {
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  const def = noteMethod();
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
  const m = await app.call('meetings.schedule', { projectId, title: 'Revue 1', date: '2026-10-10' });
  return { meetingId: m.meeting.id, ref: m.meeting.ref };
}

describe('export du compte rendu publié', () => {
  it('range une copie lisible comme pièce jointe, une seule par version', async () => {
    const { meetingId, ref } = await meeting();
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Décision <importante>' });
    await app.call('meetings.generateMinutes', { meetingId });
    const v1 = await app.call('meetings.publishMinutes', { meetingId });

    const r = await app.call('meetings.exportMinutes', { meetingId, version: v1.version });
    expect(r.written).toBeNull();
    expect(r.fileName).toBe(`CR-${ref}-v1.html`);
    expect(r.attachment!.fileName).toBe(r.fileName);
    expect(r.attachment!.file.state).toBe('available');
    const html = readFileSync(r.attachment!.absolutePath, 'utf8');
    expect(html).toContain('Décision &lt;importante&gt;');
    expect(html).toContain('version 1');
    expect(r.attachment!.absolutePath.startsWith(wsDir)).toBe(true);

    const again = await app.call('meetings.exportMinutes', { meetingId, version: 1 });
    expect(again.attachment!.id).toBe(r.attachment!.id);
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(1);
  });

  it('écrit vers un chemin choisi hors de l’espace, sans pièce jointe', async () => {
    const { meetingId } = await meeting();
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Note' });
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    const out = join(env.root, 'sortie');
    mkdirSync(out);
    const targetPath = join(out, 'cr.html');
    const r = await app.call('meetings.exportMinutes', { meetingId, version: 1, targetPath });
    expect(r.attachment).toBeNull();
    expect(r.written).toMatchObject({ path: targetPath, replaced: false });
    expect(readFileSync(targetPath, 'utf8')).toContain('Note');
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(0);
    // Fichier existant : jamais remplacé sans confirmation.
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, targetPath })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('meetings.exportMinutes', { meetingId, version: 1, targetPath, overwrite: true })).written!.replaced).toBe(true);
  });

  it('refuse un chemin dans l’espace', async () => {
    const { meetingId } = await meeting();
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    const inside = join(wsDir, 'cr.html');
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, targetPath: inside })).rejects.toMatchObject({ message: expect.stringContaining('Espace de travail') });
    expect(existsSync(inside)).toBe(false);
  });

  it('refuse sans version publiée, avec le brouillon seul', async () => {
    const { meetingId } = await meeting();
    await app.call('meetings.generateMinutes', { meetingId });
    const targetPath = join(env.root, 'cr.html');
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1 })).rejects.toMatchObject({ code: 'NOT_FOUND', message: expect.stringContaining('publiez') });
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, targetPath })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(existsSync(targetPath)).toBe(false);
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(0);
  });
});
