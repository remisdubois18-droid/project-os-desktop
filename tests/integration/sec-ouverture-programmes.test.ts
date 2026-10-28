/**
 * SEC-OUVERTURE-PROGRAMMES, par l'API réelle : `documents.importFile` et `documents.importVersion` refusent un fichier
 * programme au service (sans passer par la fenêtre d'A2), un document déjà présent dont l'extension est un programme n'est
 * pas ouvrable, et `documents.importFile` d'un ancien format reporte la note de conversion sur la version 1.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { PROGRAM_IMPORT_REFUSAL } from '../../src/core/documents/program-files';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let src: string;
const saved = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };

beforeEach(async () => {
  env = testEnv();
  process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
  delete process.env['FAKE_CONVERTER_MODE'];
  resetConverterCache();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  src = join(env.root, 'sources');
  mkdirSync(src, { recursive: true });
});
afterEach(() => {
  if (saved.converter === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = saved.converter;
  if (saved.mode === undefined) delete process.env['FAKE_CONVERTER_MODE'];
  else process.env['FAKE_CONVERTER_MODE'] = saved.mode;
  resetConverterCache();
  env.cleanup();
});

const program = (name: string) => {
  const path = join(src, name);
  writeFileSync(path, '@echo off\r\necho bonjour\r\n');
  return path;
};
const add = (path: string) => app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: path, title: 'Essai' });
const noDocument = async () => expect(await app.call('documents.list', { projectId })).toEqual([]);

describe('refus au service', () => {
  it.each(['lance.bat', 'LANCE.EXE', 'lance.exe.', 'lance.exe ', 'facture.pdf.exe', 'raccourci.lnk', 'script.js'])('documents.importFile refuse %s (VALIDATION), aucun document créé', async (name) => {
    await expect(add(program(name))).rejects.toMatchObject({ code: 'VALIDATION', message: PROGRAM_IMPORT_REFUSAL });
    await noDocument();
  });

  it('documents.importVersion refuse un programme : le document garde sa seule version', async () => {
    const pdf = join(src, 'plan.pdf');
    writeFileSync(pdf, makePdf(2));
    const d = await add(pdf);
    await expect(app.call('documents.importVersion', { documentId: d.item.id, sourcePath: program('plan.pdf.exe') })).rejects.toMatchObject({ code: 'VALIDATION', message: PROGRAM_IMPORT_REFUSAL });
    expect((await app.call('documents.get', { documentId: d.item.id })).versions).toHaveLength(1);
  });

  it('un document ordinaire est toujours importé', async () => {
    const docx = join(src, 'note.docx');
    writeDocx(docx);
    expect((await add(docx)).versions).toHaveLength(1);
  });
});

describe('ancien format : note de conversion', () => {
  it('documents.importFile d’un .doc reporte la note « Converti depuis… » sur la version 1', async () => {
    const path = join(src, 'note.doc');
    writeDocx(path);
    const d = await add(path);
    expect(d.versions[0]!.note).toMatch(/note\.doc/);
  });
});
