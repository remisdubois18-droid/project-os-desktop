/** Publisher : pipeline avec sorties réelles enregistrées, puis conversions réelles séparées quand Draw est installé. */
import { closeSync, ftruncateSync, mkdtempSync, openSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, converterLimits, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { PUB_TEXT_LIMITS } from '../../src/backend/modules/documents/conversions';
import { PREVIEW_TOO_LARGE, READ_TOOL_MAX_BYTES } from '../../src/backend/modules/documents/package';
import { odgReader } from '../../src/backend/modules/documents/readers';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { sha256 } from '../../src/backend/util/hash';
import { openCfb } from '../../src/core/documents/cfb';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { withPrivateTmp } from '../fixtures/formats/private-tmp';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { sansCopiesPretees } from '../helpers/magasin';
import { copyFileSync, existsSync, readFileSync } from '../../src/backend/util/fs';

const FIXTURES = join(__dirname, '../fixtures/formats/tiers/apache-poi');
const ENV = [CONVERTER_ENV, 'FAKE_CONVERTER_MODE', 'FAKE_CONVERTER_OUTPUT_DIR', 'FAKE_CONVERTER_LOG'] as const;
const initial = ENV.map((key) => [key, process.env[key]] as const);
delete process.env[CONVERTER_ENV];
// D-228 : LibreOffice du poste sur toute plate-forme (avant : Linux seulement, sans dépendance à Linux dans ces essais ;
// l'import de Publisher par LibreOffice Draw est offert sous Windows). Sous Linux : même sonde qu'avant. Exigé par la
// recette Windows qui l'a installé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) : Draw absent, le fichier échoue.
const real = await converterStatus(true);
for (const [key, value] of initial) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
resetConverterCache();
const drawReel = exigerLibreOffice(real.families.drawing, real.detail);

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let outputDir: string;
let converterLog: string;
const limits = { ...converterLimits };
const textLimits = { ...PUB_TEXT_LIMITS };
beforeEach(async () => {
  env = testEnv(); app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Publications fictives' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Publications', methodKey: NOTE_METHOD_KEY })).id;
  outputDir = mkdtempSync(join(env.root, 'sortie-enregistree-'));
  copyFileSync(join(FIXTURES, 'demonstration.odg'), join(outputDir, 'source.odg'));
  converterLog = join(env.root, 'converter.jsonl');
  process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'convertisseur-')));
  process.env['FAKE_CONVERTER_OUTPUT_DIR'] = outputDir;
  process.env['FAKE_CONVERTER_LOG'] = converterLog;
  delete process.env['FAKE_CONVERTER_MODE'];
  resetConverterCache();
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const [key, value] of initial) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  Object.assign(converterLimits, limits); Object.assign(PUB_TEXT_LIMITS, textLimits);
  resetConverterCache(); env.cleanup();
});
const importFile = (sourcePath = join(FIXTURES, 'demonstration.pub')) => app.call('documents.importFile', { projectId, typeKey: 'note', title: 'Publication fictive', sourcePath });

describe('Publisher : pipeline, convertisseur simulé avec ODG réellement enregistré', () => {
  it('PUB original intact, texte cherchable et aperçu ; note de fidélité, nouvelle version et nettoyage (formats:pub:import)', async () => {
    const source = join(FIXTURES, 'demonstration.pub');
    const before = sha256(readFileSync(source));
    const run = await withPrivateTmp(env.root, () => importFile(source));
    const doc = run.result;
    expect(run.created.some((name) => name.startsWith('project-os-publication-'))).toBe(true);
    expect(sansCopiesPretees(run.tmp)).toEqual([]);
    expect(doc.versions).toHaveLength(1);
    expect(doc.versions[0]).toMatchObject({ sha256: before, note: expect.stringContaining('fichier PUB original est conservé') });
    expect(doc.versions[0]!.fileName).toMatch(/\.pub$/);
    expect(sha256(readFileSync(doc.versions[0]!.absolutePath))).toBe(before);
    expect((await app.call('documents.search', { projectId, query: 'P2 table right' }))[0]?.matchedIn).toEqual(['text']);
    const preview = await app.call('documents.previewFile', { documentId: doc.item.id });
    expect(preview.paragraphs[0]).toContain('mise en page, images et objets incorporés non indexés');
    expect(preview.paragraphs.slice(1)).toEqual(odgReader.paragraphs(join(FIXTURES, 'demonstration.odg')));
    expect(sha256(readFileSync(source))).toBe(before);
    const calls = readFileSync(converterLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { args: string[]; profile: string });
    expect(calls.some((call) => call.args.includes('odg:draw8'))).toBe(true);
    expect(calls.every((call) => call.profile.includes('MacroSecurityLevel'))).toBe(true);

    copyFileSync(join(FIXTURES, 'texte-simple.odg'), join(outputDir, 'source.odg'));
    const simple = join(FIXTURES, 'texte-simple.pub');
    const updated = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: simple, note: 'Deuxième témoin' });
    expect(updated.versions).toHaveLength(2);
    expect(updated.versions[0]!.sha256).toBe(before);
    expect(updated.versions[1]).toMatchObject({ sha256: sha256(readFileSync(simple)), note: expect.stringMatching(/^Deuxième témoin\nTexte lu par conversion/) });
    expect((await app.call('documents.search', { projectId, query: '0123456789abcdef' }))[0]?.matchedIn).toEqual(['text']);
  });

  it('même instantané pour le texte et la version, même si la source change pendant le traitement', async () => {
    const source = join(env.root, 'change.pub'); copyFileSync(join(FIXTURES, 'demonstration.pub'), source);
    const before = sha256(readFileSync(source));
    const original = DocumentService.prototype.importFile;
    vi.spyOn(DocumentService.prototype, 'importFile').mockImplementation(function (this: DocumentService, p, read) {
      expect(p.sourcePath).not.toBe(source);
      writeFileSync(source, 'source modifiée après lecture');
      return original.call(this, p, read);
    });
    const doc = await importFile(source);
    expect(doc.versions[0]!.sha256).toBe(before);
    expect((await app.call('documents.search', { projectId, query: 'P2 table right' }))[0]?.matchedIn).toEqual(['text']);
    expect(readFileSync(source, 'utf8')).toBe('source modifiée après lecture');
  });

  it.each(['absent', 'sortie invalide', 'délai', 'sortie trop grande', 'trop de paragraphes', 'trop de caractères'] as const)('%s : refus expliqué sans création ni modification de source, temporaires nettoyés', async (kind) => {
    await converterStatus(true); // témoin positif du convertisseur avant de provoquer l’échec de l’opération.
    if (kind === 'absent') { process.env[CONVERTER_ENV] = 'none'; resetConverterCache(); }
    if (kind === 'sortie invalide') writeFileSync(join(outputDir, 'source.odg'), 'aucun document ODF');
    if (kind === 'délai') { process.env['FAKE_CONVERTER_MODE'] = 'hang'; converterLimits.timeoutMs = 30; }
    if (kind === 'sortie trop grande') converterLimits.maxBytes = 100;
    if (kind === 'trop de paragraphes') PUB_TEXT_LIMITS.paragraphs = 1;
    if (kind === 'trop de caractères') PUB_TEXT_LIMITS.chars = 10;
    const source = join(FIXTURES, 'demonstration.pub'); const before = sha256(readFileSync(source));
    const run = await withPrivateTmp(env.root, async () => {
      await expect(importFile(source)).rejects.toMatchObject({ code: kind === 'absent' ? 'UNSUPPORTED' : kind === 'délai' ? 'INTERNAL' : 'VALIDATION' });
    });
    expect(run.created.some((name) => name.startsWith('project-os-publication-'))).toBe(true);
    expect(sansCopiesPretees(run.tmp)).toEqual([]);
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(sha256(readFileSync(source))).toBe(before);
  });

  it.each(['ODG renommé', 'OLE d’une autre famille', 'PUB tronqué'] as const)('%s : refus avant lancement du convertisseur', async (kind) => {
    const path = join(env.root, 'faux.pub');
    if (kind === 'ODG renommé') copyFileSync(join(FIXTURES, 'demonstration.odg'), path);
    if (kind === 'OLE d’une autre famille') copyFileSync(join(__dirname, '../fixtures/formats/exports-office/source.doc'), path);
    if (kind === 'PUB tronqué') writeFileSync(path, readFileSync(join(FIXTURES, 'demonstration.pub')).subarray(0, 256));
    const before = sha256(readFileSync(path));
    await expect(importFile(path)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(converterLog)).toBe(false);
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(sha256(readFileSync(path))).toBe(before);
  });

  // D-SD-5 (décision du propriétaire, 18 octobre 2026 ; tranche T2b de `sync-documents`) : aucune limite de taille d'un
  // document en usage individuel. Inversé : une publication plus grosse que la capacité de sa lecture était refusée.
  it('source plus grosse que la capacité de lecture : document accepté sans texte, convertisseur non lancé', async () => {
    const path = join(env.root, 'grande.pub');
    const fd = openSync(path, 'w'); try { ftruncateSync(fd, READ_TOOL_MAX_BYTES + 1); } finally { closeSync(fd); }
    const before = sha256(readFileSync(path));
    const doc = await importFile(path);
    expect(existsSync(converterLog)).toBe(false);
    expect([doc.versions[0]!.size, doc.versions[0]!.sha256]).toEqual([READ_TOOL_MAX_BYTES + 1, before]);
    expect(doc.versions[0]!.note).toContain(PREVIEW_TOO_LARGE);
    await expect(app.call('documents.previewFile', { documentId: doc.item.id, versionId: doc.versions[0]!.id })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining(PREVIEW_TOO_LARGE) });
    expect(existsSync(converterLog)).toBe(false);
    expect(sha256(readFileSync(path))).toBe(before);
  });

  it('nouvelle version illisible refusée avant toute version supplémentaire', async () => {
    const doc = await importFile();
    writeFileSync(join(outputDir, 'source.odg'), 'ODG illisible');
    await expect(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: join(FIXTURES, 'texte-simple.pub') })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions).toEqual(doc.versions);
  });
});

describe.skipIf(!drawReel)('Publisher : conversions réelles par LibreOffice Draw du poste, aucun simulateur', () => {
  it.each([
    { file: 'demonstration', text: ['This is some text on the first page', 'This is the second page', 'P2 table right', 'Bottom Right'], pages: 2 },
    { file: 'texte-simple', text: ['0123456789', '0123456789abcdef0123456789abcdef0123456789abcdef'], pages: 1 },
  ])('$file.pub : original conservé, texte réellement importé et aperçu converti', async ({ file, text, pages }) => {
    delete process.env[CONVERTER_ENV]; delete process.env['FAKE_CONVERTER_OUTPUT_DIR']; delete process.env['FAKE_CONVERTER_LOG'];
    resetConverterCache();
    const source = join(FIXTURES, `${file}.pub`); const before = sha256(readFileSync(source));
    const doc = await importFile(source);
    expect(doc.versions[0]).toMatchObject({ sha256: before, note: expect.stringContaining(real.name!) });
    expect(doc.versions[0]!.note).not.toContain('simulé');
    const preview = await app.call('documents.previewFile', { documentId: doc.item.id });
    expect(preview.paragraphs.filter((p) => p.startsWith('Page «'))).toHaveLength(pages);
    for (const expected of text) {
      expect(preview.paragraphs.join('\n')).toContain(expected);
      expect((await app.call('documents.search', { projectId, query: expected }))[0]?.matchedIn).toEqual(['text']);
    }
    expect(sha256(readFileSync(source))).toBe(before);
    expect(sha256(readFileSync(doc.versions[0]!.absolutePath))).toBe(before);
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions).toHaveLength(1);
  }, 120_000);
});

it('corpus dérivé : transformations réversibles limitées aux offsets déclarés, empreintes et structures OLE intactes', () => {
  const records = JSON.parse(readFileSync(join(FIXTURES, 'transformations.json'), 'utf8')) as { destination: string; size: number; sourceSha256: string; sha256: string; edits: { field: string; replacement: string; encoding: BufferEncoding; offsets: number[] }[] }[];
  for (const record of records) {
    const derived = readFileSync(join(FIXTURES, record.destination));
    expect(derived.length).toBe(record.size); expect(sha256(derived)).toBe(record.sha256);
    const original = Buffer.from(derived);
    for (const edit of record.edits) {
      const before = Buffer.from(edit.field, edit.encoding); const after = Buffer.from(edit.replacement, edit.encoding);
      expect(before.length).toBe(after.length); expect(derived.includes(before)).toBe(false);
      for (const offset of edit.offsets) { expect(derived.subarray(offset, offset + after.length)).toEqual(after); before.copy(original, offset); }
    }
    expect(sha256(original)).toBe(record.sourceSha256);
    expect(openCfb(derived).children.map((entry) => entry.name)).toEqual(openCfb(original).children.map((entry) => entry.name));
  }
  const converted = JSON.parse(readFileSync(join(FIXTURES, 'conversions.json'), 'utf8')) as { output: string; size: number; sha256: string }[];
  for (const record of converted) {
    const bytes = readFileSync(join(FIXTURES, record.output));
    expect(bytes.length).toBe(record.size); expect(sha256(bytes)).toBe(record.sha256);
  }
});
