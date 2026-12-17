/**
 * Audit du 16/12/2026, lot C2 (D-377) — fichiers reçus de l'extérieur, par l'API réelle.
 *
 * - SEC-N07 : sans LibreOffice, un document dont l'inspection repère une ressource chargée hors du poste (modèle attaché
 *   distant) n'est jamais confié à Microsoft Office (lanceur d'essai : aucune conversion lancée) ; refus qui dit pourquoi.
 * - SEC-N17 : `documents.pathToOpen` rend le contenu actif (avis avant l'ouverture, tous systèmes) ; l'origine relevée à
 *   l'import et la règle d'un document reçu d'ailleurs. La pose réelle du flux `Zone.Identifier` n'est pas éprouvable
 *   sous Linux (essai unitaire avec un double du disque, `tests/unit/sec-n17-n18-ouverture.test.ts`) : recette Windows.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { noteImportedOrigin, openingZone } from '../../src/backend/modules/documents/origin-mark';
import { PosError } from '../../src/core/contracts/errors';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeFakeOffice } from '../fixtures/formats/fake-office';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let scratch: string;
let journal: string;

const calls = (): Record<string, unknown>[] => (existsSync(journal) ? readFileSync(journal, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>) : []);

/** Document Word dont le modèle attaché est sur un partage réseau extérieur (chargé par Word à l'ouverture). */
const SETTINGS_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/attachedTemplate" Target="file://serveur.exemple/partage/modele.dotm" TargetMode="External"/></Relationships>`;
const remoteTemplateDocx = (path: string) => writeDocx(path, undefined, undefined, [{ name: 'word/_rels/settings.xml.rels', text: SETTINGS_RELS }]);

beforeEach(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'sec-n07-'));
  journal = join(scratch, 'journal.jsonl');
  const pdf = join(scratch, 'office.pdf');
  writeFileSync(pdf, makePdf(2));
  process.env.FAKE_OFFICE_PDF = pdf;
  process.env.FAKE_OFFICE_OOXML = resolve('tests/fixtures/formats/texte/note.docx');
  process.env[CONVERTER_ENV] = `office:${writeFakeOffice(scratch)}`;
  resetConverterCache();
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Reçus' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Reçus', code: 'REC', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => {
  for (const k of [CONVERTER_ENV, 'FAKE_OFFICE_PDF', 'FAKE_OFFICE_OOXML']) delete process.env[k];
  resetConverterCache();
  env.cleanup();
  rmSync(scratch, { recursive: true, force: true });
});
const importPath = (file: string, title: string) => app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: file, title });
const db = () => (app as unknown as { session: { db: Parameters<typeof openingZone>[0] } }).session?.db;

describe('SEC-N07 : jamais Office pour un document qui va chercher une ressource hors du poste', () => {
  it('modèle attaché distant : aperçu fidèle refusé avant tout lancement d’Office, message qui explique', async () => {
    const doc = await importPath(remoteTemplateDocx(join(scratch, 'piege.docx')), 'Pièce reçue');
    let refusal: PosError | null = null;
    try {
      await app.call('documents.viewVersion', { documentId: doc.item.id });
    } catch (e) {
      refusal = e as PosError;
    }
    expect(calls().filter((c) => c.mode === 'convert')).toEqual([]);
    expect(refusal?.code).toBe('UNSUPPORTED');
    expect(refusal?.message).toMatch(/hors du poste.*LibreOffice/s);
  });

  it('un document ordinaire passe toujours par Office (D-341 inchangé)', async () => {
    const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'Note');
    await app.call('documents.viewVersion', { documentId: doc.item.id });
    expect(calls().filter((c) => c.mode === 'convert')).toHaveLength(1);
  });
});

describe('SEC-N17 : avis avant l’ouverture et origine du document', () => {
  it('pathToOpen rend le contenu actif d’un document à ressource externe, vide pour un document ordinaire', async () => {
    const piege = await importPath(remoteTemplateDocx(join(scratch, 'piege.docx')), 'Pièce reçue');
    const r = await app.call('documents.pathToOpen', { documentId: piege.item.id });
    expect(r.activeContent.join('\n')).toMatch(/Ressource externe chargée à l’ouverture/);
    expect(r.protectedView).toBe(false); // Linux : aucun flux Zone.Identifier
    const note = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'Note');
    expect((await app.call('documents.pathToOpen', { documentId: note.item.id })).activeContent).toEqual([]);
  });

  it('origine : import sans marque → zone 0 ; plus grande zone gardée ; document reçu d’ailleurs (sans ligne) → Internet', async () => {
    const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'Note');
    const base = db()!;
    expect(openingZone(base, doc.item.id)).toBe(0);
    noteImportedOrigin(base, doc.item.id, 3, new Date().toISOString());
    noteImportedOrigin(base, doc.item.id, 0, new Date().toISOString());
    expect(openingZone(base, doc.item.id)).toBe(3);
    // Dossier de projet reçu, sauvegarde d'un autre poste ou import antérieur : aucune origine relevée sur ce poste.
    base.run('DELETE FROM document_origin_marks WHERE document_id = ?', doc.item.id);
    expect(openingZone(base, doc.item.id)).toBe(3);
  });

  it('l’import relève l’origine dans la table propre au poste', async () => {
    const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'Note');
    const base = db()!;
    expect(base.get('SELECT 1 AS x FROM document_origin_marks WHERE document_id = ?', doc.item.id)).toBeTruthy();
  });
});

describe('SEC-N07 : .docx piégé renommé en .doc (relecture)', () => {
  it('import d’un « .doc » qui est un paquet Word à modèle distant : jamais confié à Office', async () => {
    const deguise = join(scratch, 'deguise.doc');
    writeFileSync(deguise, readFileSync(remoteTemplateDocx(join(scratch, 'source.docx'))));
    await expect(importPath(deguise, 'Déguisé')).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/hors du poste/) });
    expect(calls().filter((c) => c.mode === 'convert')).toEqual([]);
  });
});
