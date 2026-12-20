/**
 * Chantier S2 de l'audit du 18/12/2026 — fichiers reçus, par l'API réelle.
 *
 * - FIC-01 : la marque « venu d'Internet » est posée dès l'arrivée (pièce de carte, pièce jointe de réunion, document importé
 *   d'un fichier marqué : version, copie de travail) ; les types qui lancent du code ou montent un disque sont refusés à
 *   l'ajout (carte, réunion, document).
 * - FIC-03 : sans LibreOffice, un document reçu n'est jamais confié à Word, Excel ou PowerPoint pilotés en arrière-plan
 *   (aperçu fidèle, aperçu PDF, export PDF, import d'un ancien format) ; l'aperçu du texte reste disponible. Avec LibreOffice,
 *   c'est lui qui convertit.
 *
 * Windows est simulé par un double du disque des flux `Zone.Identifier` (`zoneMarkIo`, remplacé le temps de l'essai) ; Office
 * par le lanceur d'essai (`fake-office.ts`, journal des appels). La pose réelle du flux et le mode protégé : recette Windows.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, locateLibreOffice, receivedConversion, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { noteImportedOrigin } from '../../src/backend/modules/documents/origin-mark';
import { zoneMarkIo, type ZoneMarkIo } from '../../src/backend/util/zone-mark';
import { PROGRAM_IMPORT_REFUSAL } from '../../src/core/documents/program-files';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeFakeOffice } from '../fixtures/formats/fake-office';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

const STREAM = ':Zone.Identifier';
const MARK = '[ZoneTransfer]\r\nZoneId=3\r\n';
const realIo: ZoneMarkIo = { ...zoneMarkIo };
const realLocate = receivedConversion.locateLibreOffice;
const libreOffice = (() => {
  const saved = process.env[CONVERTER_ENV];
  delete process.env[CONVERTER_ENV];
  try {
    return locateLibreOffice();
  } finally {
    if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
  }
})();

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let scratch: string;
let journal: string;
/** Flux secondaires du double de Windows (chemin + `:Zone.Identifier` → texte). */
let streams: Map<string, string>;

const officeCalls = (): unknown[] =>
  existsSync(journal) ? readFileSync(journal, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { mode?: string }).filter((c) => c.mode === 'convert') : [];
const db = () => app.requireSession().db;

/** Windows simulé : la marque se lit et s'écrit dans `streams`, jamais sur le disque de l'essai. */
function simulateWindows(): void {
  streams = new Map();
  Object.assign(zoneMarkIo, {
    platform: 'win32',
    read: (p: string) => {
      const v = streams.get(p);
      if (v === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return v;
    },
    write: (p: string, text: string) => void streams.set(p, text),
  } satisfies Partial<ZoneMarkIo>);
}

/** Fichier choisi sur le poste ; `received` : marqué « venu d'Internet » par Windows (double). */
function source(name: string, content: Buffer | string, received = false): string {
  const d = join(scratch, 'telechargements');
  mkdirSync(d, { recursive: true });
  const p = join(d, name);
  writeFileSync(p, content);
  if (received) streams.set(`${p}${STREAM}`, '[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://exemple.invalid/\r\n');
  return p;
}

beforeEach(async () => {
  scratch = mkdtempSync(join(tmpdir(), 's2-recus-'));
  journal = join(scratch, 'journal.jsonl');
  const pdf = join(scratch, 'office.pdf');
  writeFileSync(pdf, makePdf(1));
  process.env.FAKE_OFFICE_PDF = pdf;
  process.env.FAKE_OFFICE_OOXML = resolve('tests/fixtures/formats/texte/note.docx');
  process.env[CONVERTER_ENV] = `office:${writeFakeOffice(scratch)}`;
  resetConverterCache();
  simulateWindows();
  receivedConversion.locateLibreOffice = () => null; // Poste sans LibreOffice (celui de l'essai en a un).
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Reçus' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Reçus', code: 'REC', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => {
  Object.assign(zoneMarkIo, realIo);
  receivedConversion.locateLibreOffice = realLocate;
  for (const k of [CONVERTER_ENV, 'FAKE_OFFICE_PDF', 'FAKE_OFFICE_OOXML']) delete process.env[k];
  resetConverterCache();
  env.cleanup();
  rmSync(scratch, { recursive: true, force: true });
});

const importNote = (file: string, title = 'Note') => app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: file, title });

describe('FIC-03 : sans LibreOffice, un document reçu n’est jamais confié à Office en arrière-plan', () => {
  it('document importé d’un fichier marqué : aperçu fidèle, aperçu PDF et export PDF refusés avant tout lancement d’Office', async () => {
    const doc = await importNote(source('recu.docx', readFileSync(resolve('tests/fixtures/formats/texte/note.docx')), true));
    await expect(app.call('documents.viewVersion', { documentId: doc.item.id })).rejects.toMatchObject({
      code: 'UNSUPPORTED',
      message: expect.stringMatching(/vient de l’extérieur.*sans leur mode protégé/),
      details: expect.objectContaining({ received: true, converter: 'absent', family: 'text' }),
    });
    await expect(app.call('documents.previewPdf', { documentId: doc.item.id })).rejects.toMatchObject({ code: 'UNSUPPORTED', details: expect.objectContaining({ received: true }) });
    await expect(app.call('documents.exportPdf', { documentId: doc.item.id, targetPath: join(scratch, 'sortie.pdf') })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(officeCalls()).toEqual([]);
    // L'aperçu simple (texte lu par Project OS) reste disponible.
    const text = await app.call('documents.previewFile', { documentId: doc.item.id });
    expect(text.paragraphs.join(' ').trim().length).toBeGreaterThan(0);
  });

  it('document reçu d’ailleurs (aucune origine relevée sur ce poste) : même refus ; document sans marque : Office comme avant (D-341)', async () => {
    const doc = await importNote(source('note.docx', readFileSync(resolve('tests/fixtures/formats/texte/note.docx'))));
    await app.call('documents.viewVersion', { documentId: doc.item.id });
    expect(officeCalls()).toHaveLength(1);
    db().run('DELETE FROM document_origin_marks WHERE document_id = ?', doc.item.id);
    await expect(app.call('documents.viewVersion', { documentId: doc.item.id })).rejects.toMatchObject({ details: expect.objectContaining({ received: true }) });
    expect(officeCalls()).toHaveLength(1);
    // Origine relevée de nouveau sur ce poste (fichier sans marque) : Office comme avant.
    noteImportedOrigin(db(), doc.item.id, 0, new Date().toISOString());
    await app.call('documents.viewVersion', { documentId: doc.item.id });
    expect(officeCalls()).toHaveLength(2);
  });

  it('nouvelle version et modèle d’un ancien format marqué : refusés avant tout lancement d’Office', async () => {
    const bytes = readFileSync(resolve('tests/fixtures/formats/texte/note.docx'));
    const doc = await importNote(source('ancien-local.doc', bytes), 'Ancien local');
    expect(officeCalls()).toHaveLength(1);
    const recu = source('version-recue.doc', bytes, true);
    await expect(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: recu })).rejects.toMatchObject({ code: 'UNSUPPORTED', details: expect.objectContaining({ received: true }) });
    await expect(app.call('documents.importTemplate', { sourcePath: recu, name: 'Modèle reçu' })).rejects.toMatchObject({ code: 'UNSUPPORTED', details: expect.objectContaining({ received: true }) });
    expect(officeCalls()).toHaveLength(1);
  });

  it('import d’un ancien format marqué (.doc) : refusé avant tout lancement d’Office, inspection comprise ; sans marque : converti', async () => {
    const bytes = readFileSync(resolve('tests/fixtures/formats/texte/note.docx')); // Le lanceur d'essai rend un .docx.
    const recu = source('ancien-recu.doc', bytes, true);
    await expect(app.call('documents.inspectFile', { sourcePath: recu })).rejects.toMatchObject({ code: 'UNSUPPORTED', details: expect.objectContaining({ received: true }) });
    await expect(importNote(recu, 'Ancien reçu')).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/^Import de « ancien-recu\.doc »/) });
    expect(officeCalls()).toEqual([]);
    expect((await app.call('documents.list', { projectId })).length).toBe(0);
    await importNote(source('ancien-local.doc', bytes), 'Ancien local');
    expect(officeCalls()).toHaveLength(1);
  });
});

describe.skipIf(!libreOffice)('FIC-03 : avec LibreOffice, c’est lui qui fait l’aperçu d’un document reçu', () => {
  it('Office jamais lancé, PDF produit par LibreOffice', async () => {
    receivedConversion.locateLibreOffice = realLocate;
    const doc = await importNote(source('recu.docx', readFileSync(resolve('tests/fixtures/formats/texte/note.docx')), true));
    const view = await app.call('documents.viewVersion', { documentId: doc.item.id });
    expect(view.kind).toBe('pdf');
    expect(officeCalls()).toEqual([]);
  }, 120_000);
});

describe('FIC-01 : marque posée dès l’arrivée d’un fichier reçu', () => {
  it('document importé d’un fichier marqué : version et copie de travail marquées ; fichier sans marque : rien posé', async () => {
    const doc = await importNote(source('recu.docx', readFileSync(resolve('tests/fixtures/formats/texte/note.docx')), true));
    const marked = [...streams.entries()].filter(([k, v]) => k.startsWith(join(env.workspacesDir, 'ws')) && v === MARK).map(([k]) => k);
    const working = (await app.call('documents.pathToOpen', { documentId: doc.item.id })).path;
    expect(marked).toContain(`${working}${STREAM}`);
    expect(marked.length).toBeGreaterThanOrEqual(2); // version figée et copie de travail
    const before = streams.size;
    await importNote(source('local.docx', readFileSync(resolve('tests/fixtures/formats/texte/note.docx'))), 'Locale');
    expect(streams.size).toBe(before);
  });

  it('pièce de carte et pièce jointe de réunion : marque posée sur le fichier posé dans l’espace', async () => {
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const p = await app.call('projects.create', { name: 'Cartes', code: 'CAR', methodKey: 'exemple.simple_pilotage' });
    const card = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte' });
    const list = await app.call('cardfile.add', { itemId: card.id, sourcePath: source('cr.txt', 'compte rendu') });
    const piece = list.files[0]!.absolutePath!;
    expect(streams.get(`${piece}${STREAM}`)).toBe(MARK);
    const meeting = (await app.call('meetings.schedule', { projectId: p.id, title: 'Comité', date: '2026-12-18' })).meeting;
    const att = await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: source('annexe.txt', 'annexe') });
    expect(streams.get(`${att.absolutePath}${STREAM}`)).toBe(MARK);
  });

  it.each(['maquette.iso', 'aide.chm', 'complement.xlam', 'acces.rdp', 'disque.vhdx'])('%s refusé à l’ajout (carte, réunion, document), rien déposé', async (name) => {
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const p = await app.call('projects.create', { name: 'Cartes', code: 'CAR', methodKey: 'exemple.simple_pilotage' });
    const card = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte' });
    const file = source(name, 'contenu');
    await expect(app.call('cardfile.add', { itemId: card.id, sourcePath: file })).rejects.toMatchObject({ code: 'VALIDATION', message: PROGRAM_IMPORT_REFUSAL });
    const meeting = (await app.call('meetings.schedule', { projectId: p.id, title: 'Comité', date: '2026-12-18' })).meeting;
    await expect(app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: file })).rejects.toMatchObject({ code: 'VALIDATION', message: PROGRAM_IMPORT_REFUSAL });
    await expect(importNote(file, 'Programme')).rejects.toMatchObject({ code: 'VALIDATION', message: PROGRAM_IMPORT_REFUSAL });
    expect((await app.call('cardfile.list', { itemId: card.id })).files).toEqual([]);
  });

  it('rejeu d’une pièce de carte acceptée par un poste plus ancien (.iso) : rejouée, gardée, signalée comme programme', async () => {
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const p = await app.call('projects.create', { name: 'Cartes', code: 'CAR', methodKey: 'exemple.simple_pilotage' });
    const card = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Carte' });
    const content = 'image disque reçue';
    await app.call('cardfile.add', { itemId: card.id, sourcePath: source('depot.txt', content) }); // contenu au magasin
    const ref = { sha256: createHash('sha256').update(content).digest('hex'), size: Buffer.byteLength(content), fileName: 'ancien.iso' };
    const list = await app.call('cardfile.add', { itemId: card.id, fileRef: ref, projectId: p.id });
    const iso = list.files.find((f) => f.fileName === 'ancien.iso')!;
    expect(iso.program).toBe(true);
    expect(iso.absolutePath).toBeNull();
    // La liste d'avant reste refusée au rejeu.
    await expect(app.call('cardfile.add', { itemId: card.id, fileRef: { ...ref, fileName: 'outil.exe' }, projectId: p.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
