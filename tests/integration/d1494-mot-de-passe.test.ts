/** D-1494 (SDN-07) : un document Office ou LibreOffice fermé par un mot de passe est nommé, avec le geste à faire, jamais dit abîmé. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ZipWriter } from '../../src/backend/util/zip';
import { writeCfb } from '../fixtures/formats/cfb-writer';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  projectId = (await app.call('projects.create', { name: 'Projet', code: 'PRJ', methodKey: 'builtin.simple', fields: {} })).id;
});
afterEach(() => env.cleanup());

const said = (program: string) => `Ce fichier est protégé par un mot de passe. Retirez ce mot de passe dans ${program}, puis recommencez.`;
/** Forme d'un document Office chiffré : deux flux dans un fichier composé. Le contenu chiffré n'est jamais lu. */
const office = (name: string, streams = ['EncryptionInfo', 'EncryptedPackage']): string => {
  const path = join(env.root, name);
  writeFileSync(path, writeCfb(streams.map((stream) => ({ name: stream, data: Buffer.alloc(900, 7) }))));
  return path;
};
const libreOffice = (name: string, parts: Record<string, string>): string => {
  const path = join(env.root, name);
  const zip = new ZipWriter(path);
  for (const [part, text] of Object.entries(parts)) zip.add(part, Buffer.from(text));
  zip.finish();
  return path;
};
const manifest = '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="content.xml"><manifest:encryption-data/></manifest:file-entry></manifest:manifest>';

describe('fichier fermé par un mot de passe', () => {
  it('modèle : Word, Excel, PowerPoint et LibreOffice', async () => {
    const files: [string, string][] = [
      [office('lettre.docx'), 'Word'],
      [office('suivi.xlsx'), 'Excel'],
      [office('point.pptx'), 'PowerPoint'],
      [libreOffice('note.odt', { mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml': 'chiffré', 'META-INF/manifest.xml': manifest }), 'LibreOffice'],
      [libreOffice('liste.ods', { mimetype: 'application/vnd.oasis.opendocument.spreadsheet', 'encrypted-package': 'chiffré' }), 'LibreOffice'],
    ];
    for (const [sourcePath, program] of files) await expect(app.call('documents.importTemplate', { sourcePath, name: program }), sourcePath).rejects.toMatchObject({ code: 'VALIDATION', message: said(program) });
  });
  it('pièce du projet : gardée, l’aperçu et l’éditeur disent quoi faire', async () => {
    const { item } = await app.call('documents.importFile', { projectId, typeKey: 'document', title: 'Lettre', sourcePath: office('lettre.docx') });
    await expect(app.call('documents.previewFile', { documentId: item.id })).rejects.toMatchObject({ message: said('Word') });
    expect(await app.call('documents.readNative', { documentId: item.id })).toMatchObject({ editable: false, refusal: said('Word') });
  });
  it('import d’éléments depuis un classeur', async () => {
    await expect(app.call('imports.preview', { target: { projectId }, sourcePath: office('suivi.xlsx'), typeKey: 'action' })).rejects.toMatchObject({ message: said('Excel') });
  });
  it('un ancien classeur renommé en .xlsx, sans contenu chiffré, garde le message d’avant', async () => {
    await expect(app.call('documents.importTemplate', { sourcePath: office('ancien.xlsx', ['Workbook']), name: 'Ancien' })).rejects.toThrow(/n’est pas un classeur Excel .* exploitable/);
  });
});
