/**
 * ATQ-01 (audit du 21/12/2026) — par l'API réelle : une présentation qui annonce une partie `[Content_Types].xml` de 3,5 Gio est
 * refusée à l'import (`documents.importFile`), avec une phrase claire, et rien n'est créé ; une présentation saine s'importe.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { INFLATED_PRESENTATION_REFUSAL } from '../../src/backend/modules/documents/pptx-outbound';
import { ZipWriter } from '../../src/backend/util/zip';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let scratch: string;

const TYPES = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>';

function presentation(name: string, declaredTypesSize?: number): string {
  const file = join(scratch, name);
  const w = new ZipWriter(file);
  w.add('[Content_Types].xml', Buffer.from(TYPES));
  w.add('ppt/presentation.xml', Buffer.from('<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>'));
  w.finish();
  if (declaredTypesSize !== undefined) {
    const buf = readFileSync(file);
    buf.writeUInt32LE(declaredTypesSize, 22);
    const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    buf.writeUInt32LE(declaredTypesSize, buf.readUInt32LE(end + 16) + 24);
    writeFileSync(file, buf);
  }
  return file;
}

beforeEach(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'atq01-'));
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Piège' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Piège', code: 'PIE', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => {
  env.cleanup();
  rmSync(scratch, { recursive: true, force: true });
});

describe('ATQ-01 — import d’une présentation piégée', () => {
  it('3,5 Gio annoncés : refus VALIDATION à l’import, aucun document créé', async () => {
    const file = presentation('piege.pptx', 0xe0000000);
    await expect(app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: file, title: 'Piège' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: INFLATED_PRESENTATION_REFUSAL,
    });
    expect(await app.call('documents.list', { projectId })).toHaveLength(0);
  });
  it('nouvelle version piégée d’un document existant : refusée, la version 1 reste seule', async () => {
    const doc = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: presentation('saine.pptx'), title: 'Saine' });
    await expect(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: presentation('piege-v2.pptx', 0xe0000000) })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: INFLATED_PRESENTATION_REFUSAL,
    });
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions).toHaveLength(1);
  });
});
