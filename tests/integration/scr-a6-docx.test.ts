/** SCR-A6 (UC-32, UC-23, UC-25) : export Word du compte rendu publié, relu par le lecteur DOCX du dépôt. */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { ZipReader } from '../../src/backend/util/zip';
import { noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(() => {
  env = testEnv();
  app = env.makeApp();
});
afterEach(() => env.cleanup());

async function published() {
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = noteMethod();
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
  const m = await app.call('meetings.schedule', { projectId, title: 'Revue 1', date: '2026-10-10' });
  const meetingId = m.meeting.id;
  await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Décision <importante>' });
  await app.call('meetings.generateMinutes', { meetingId });
  await app.call('meetings.publishMinutes', { meetingId });
  return { meetingId, ref: m.meeting.ref };
}

describe('export Word du compte rendu publié', () => {
  it('range un DOCX relisible comme pièce jointe, distinct du HTML', async () => {
    const { meetingId, ref } = await published();
    const r = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx' });
    expect(r.fileName).toBe(`CR-${ref}-v1.docx`);
    expect(r.attachment!.fileName).toBe(r.fileName);
    const file = r.attachment!.absolutePath;
    const names = ZipReader.open(file).entries.map((e) => e.name);
    expect(names).toEqual(expect.arrayContaining(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']));
    const read = docxAdapter.read(file);
    expect(read.text).toContain(`Compte rendu — ${ref} — Revue 1`);
    expect(read.text).toContain('version 1');
    expect(read.text).toContain('Décision <importante>');
    expect(docxAdapter.inspect(file).problems).toEqual([]);

    const again = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx' });
    expect(again.attachment!.id).toBe(r.attachment!.id);
    const html = await app.call('meetings.exportMinutes', { meetingId, version: 1 });
    expect(html.fileName).toBe(`CR-${ref}-v1.html`);
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(2);
  });

  it('écrit un DOCX au chemin choisi hors de l’espace et ajoute l’extension', async () => {
    const { meetingId } = await published();
    const out = join(env.root, 'sortie');
    mkdirSync(out);
    const r = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx', targetPath: join(out, 'cr') });
    expect(r.attachment).toBeNull();
    expect(r.written!.path).toBe(join(out, 'cr.docx'));
    expect(readFileSync(r.written!.path).subarray(0, 2).toString()).toBe('PK');
    expect(docxAdapter.read(r.written!.path).text).toContain('Décision <importante>');
  });

  it('refuse une version non publiée', async () => {
    const { meetingId } = await published();
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 9, format: 'docx' })).rejects.toThrow(/n’est pas publiée/);
  });
});
