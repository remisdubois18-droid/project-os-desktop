import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { CONVERTER_ENV, convertFile, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { readerFor } from '../../src/backend/modules/documents/readers';
import { sha256 } from '../../src/backend/util/hash';
import type { OfficeExportFormat } from '../../src/core/documents/office-exports';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { testEnv, type TestEnv } from '../helpers/backend';
import { estLibreOffice, exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { existsSync, readFileSync } from '../../src/backend/util/fs';

const CASES: { format: OfficeExportFormat; source: string; neighbour: string; expected: string; tag: string }[] = [
  ...(['doc', 'dot'] as const).map((format) => ({ format, source: 'texte/note.docx', neighbour: 'docx', expected: '{{objectif}}', tag: 'formats:doc:export' })),
  ...(['xls', 'xlt'] as const).map((format) => ({ format, source: 'tableur/note.xlsx', neighbour: 'xlsx', expected: '{{objectif}}', tag: 'formats:xls:export' })),
  ...(['ppt', 'pot', 'pps'] as const).map((format) => ({ format, source: 'presentation/note.pptx', neighbour: 'pptx', expected: '{{objectif}}', tag: 'formats:ppt:export' })),
  ...(['odg', 'otg', 'fodg'] as const).map((format) => ({ format, source: 'pieces/organisation.odg', neighbour: 'odg', expected: 'Direction', tag: 'formats:odg:export' })),
];
let env: TestEnv;
let app: BackendApp;
let projectId: string;
const saved = process.env[CONVERTER_ENV];
const savedOutput = process.env['FAKE_CONVERTER_OUTPUT_DIR'];
const savedMode = process.env['FAKE_CONVERTER_MODE'];
beforeEach(async () => {
  env = testEnv(); app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Export Office' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Fichiers fictifs', code: 'EX', methodKey: NOTE_METHOD_KEY })).id;
  resetConverterCache();
});
afterEach(() => {
  env.cleanup();
  for (const [key, value] of [[CONVERTER_ENV, saved], ['FAKE_CONVERTER_OUTPUT_DIR', savedOutput], ['FAKE_CONVERTER_MODE', savedMode]]) {
    if (value === undefined) delete process.env[key!]; else process.env[key!] = value;
  }
  resetConverterCache();
});
const importDocument = async (source: string) => await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, source), title: 'Données fictives' });

describe('export Office : garanties sans dépendre de LibreOffice', () => {
  it.each(CASES)('$format : export par API, original intact et aucune version ajoutée ($tag)', async ({ format, source }) => {
    process.env[CONVERTER_ENV] = writeFakeConverter(env.root);
    process.env['FAKE_CONVERTER_OUTPUT_DIR'] = join(CORPUS_DIR, 'exports-office');
    const d = await importDocument(source);
    const original = readFileSync(d.versions[0]!.absolutePath);
    const targetPath = join(env.root, `export.${format}`);
    const r = await app.call('documents.exportOfficeFile', { documentId: d.item.id, versionId: d.versions[0]!.id, format, targetPath });
    const bytes = readFileSync(targetPath);
    expect(r).toMatchObject({ path: targetPath, version: 1, size: bytes.length, sha256: sha256(bytes), replaced: false });
    expect(bytes).toEqual(readFileSync(join(CORPUS_DIR, 'exports-office', `source.${format}`)));
    expect(readFileSync(d.versions[0]!.absolutePath)).toEqual(original);
    expect((await app.call('documents.get', { documentId: d.item.id })).versions).toHaveLength(1);
    await expect(app.call('documents.exportOfficeFile', { documentId: d.item.id, format, targetPath })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(targetPath)).toEqual(bytes);
  });

  it('sans convertisseur : copie Draw identique possible ; conversion, mauvaise famille, extension et destination refusées sans écriture', async () => {
    process.env[CONVERTER_ENV] = 'none';
    const drawing = await importDocument('pieces/organisation.odg');
    const copied = await app.call('documents.exportOfficeFile', { documentId: drawing.item.id, format: 'odg', targetPath: join(env.root, 'copie.odg') });
    expect(copied.converter).toBeNull();
    expect(readFileSync(copied.path)).toEqual(readFileSync(drawing.versions[0]!.absolutePath));
    const d = await importDocument('texte/note.docx');
    for (const [format, targetPath, code] of [
      ['doc', join(env.root, 'absent.doc'), 'UNSUPPORTED'],
      ['xls', join(env.root, 'famille.xls'), 'UNSUPPORTED'],
      ['doc', join(env.root, 'suffixe.exe'), 'VALIDATION'],
      ['doc', join(env.workspacesDir, 'ws', 'interdit.doc'), 'VALIDATION'],
    ] as const) {
      await expect(app.call('documents.exportOfficeFile', { documentId: d.item.id, format, targetPath })).rejects.toMatchObject({ code });
      expect(existsSync(targetPath)).toBe(false);
    }
  });

  it('résultat de convertisseur trompeur : OOXML renommé .doc refusé, ancienne destination conservée', async () => {
    process.env[CONVERTER_ENV] = writeFakeConverter(env.root);
    delete process.env['FAKE_CONVERTER_OUTPUT_DIR'];
    const d = await importDocument('texte/note.docx');
    const targetPath = join(env.root, 'ancien.doc');
    writeFileSync(targetPath, 'à conserver');
    await expect(app.call('documents.exportOfficeFile', { documentId: d.item.id, format: 'doc', targetPath, overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readFileSync(targetPath, 'utf8')).toBe('à conserver');
  });
});

describe('exports réellement convertis puis relus par LibreOffice sur ce poste', () => {
  it('dix extensions : contenu retrouvé après export et retour vers un format relu', { timeout: 180_000 }, async (context) => {
    delete process.env[CONVERTER_ENV];
    const status = await converterStatus(true);
    // Exigé par la recette Windows qui l'a installé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) : absent, l'essai échoue.
    if (!exigerLibreOffice(status.state === 'available' && estLibreOffice(status.path), status.detail)) context.skip(`LibreOffice complet absent : ${status.detail}`);
    for (const { format, source, neighbour, expected } of CASES) {
    const d = await importDocument(source);
    const targetPath = join(env.root, `export.${format}`);
    await app.call('documents.exportOfficeFile', { documentId: d.item.id, format, targetPath });
    const roundtrip = await convertFile(status.path!, targetPath, neighbour, 'Vérification de retour');
    const returned = join(env.root, `retour.${neighbour}`);
    writeFileSync(returned, roundtrip);
    const text = neighbour === 'odg' ? readerFor(returned)!.paragraphs(returned).join('\n') : adapterFor(returned).read(returned).text;
    expect(text, format).toContain(expected);
    if (process.env['UPDATE_OFFICE_EXPORT_CORPUS'] === '1') {
      mkdirSync(join(CORPUS_DIR, 'exports-office'), { recursive: true });
      writeFileSync(join(CORPUS_DIR, 'exports-office', `source.${format}`), readFileSync(targetPath));
    }
    }
  });
});
