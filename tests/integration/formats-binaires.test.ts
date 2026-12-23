/**
 * Mission 4 de L, FMT-5 : formats binaires anciens (`.doc`, `.dot`, `.xls`, `.xlt`, `.xlsb`, `.ppt`, `.pot`, `.pps`)
 * importés par conversion vers le format OOXML de la même famille, par l'API réelle. Convertisseur **simulé** : il
 * « convertit » en recopiant un fichier OOXML renommé (jamais une conversion réelle) ; la chaîne du produit est prouvée
 * (copie isolée, contrôle du fichier converti par l'adaptateur, trace, refus sans convertisseur).
 */
import { copyFileSync, existsSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { testEnv, type TestEnv } from '../helpers/backend';
import { withPrivateTmp } from '../fixtures/formats/private-tmp';
import { sansCopiesPretees } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;
const bindings = NOTE_BINDINGS as unknown as Binding[];
const saved = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };

beforeEach(async () => {
  env = testEnv();
  process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
  delete process.env['FAKE_CONVERTER_MODE'];
  resetConverterCache();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => {
  if (saved.converter === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = saved.converter;
  if (saved.mode === undefined) delete process.env['FAKE_CONVERTER_MODE'];
  else process.env['FAKE_CONVERTER_MODE'] = saved.mode;
  resetConverterCache();
  env.cleanup();
});

/** Fichier « binaire ancien » simulé : un fichier OOXML du corpus renommé (le convertisseur simulé le recopie). */
function legacyFile(source: string, name: string): string {
  const path = join(env.root, name);
  copyFileSync(join(CORPUS_DIR, source), path);
  return path;
}

const CASES = [
  { format: 'doc', source: 'texte/note.docx', name: 'note.doc', out: '.docx', converted: 'docx', expected: 'Objectif : Moderniser l’intranet', generate: true },
  { format: 'doc', source: 'texte/note.docx', name: 'note.dot', out: '.docx', converted: 'docx', expected: 'Objectif : Moderniser l’intranet', generate: true },
  { format: 'xls', source: 'tableur/note.xlsx', name: 'note.xls', out: '.xlsx', converted: 'xlsx', expected: 'Objectif | Moderniser l’intranet', generate: true },
  { format: 'xls', source: 'tableur/note.xlsx', name: 'note.xlt', out: '.xlsx', converted: 'xlsx', expected: 'Objectif | Moderniser l’intranet', generate: true },
  { format: 'xlsb', source: 'tableur/note.xlsx', name: 'note.xlsb', out: '.xlsx', converted: 'xlsx', expected: 'Objectif | Moderniser l’intranet', generate: false },
  { format: 'ppt', source: 'presentation/note.pptx', name: 'note.ppt', out: '.pptx', converted: 'pptx', expected: 'Objectif : Moderniser l’intranet', generate: true },
  { format: 'ppt', source: 'presentation/note.pptx', name: 'note.pps', out: '.pptx', converted: 'pptx', expected: 'Objectif : Moderniser l’intranet', generate: true },
] as const;

describe.each(CASES)('$name (convertisseur simulé)', (k) => {
  it(`inspecté et importé comme modèle par conversion en .${k.converted}, trace écrite ; aperçu ; génération (formats:${k.format}:import, formats:${k.format}:preview${k.generate ? `, formats:${k.format}:generate` : ''})`, async () => {
    const source = legacyFile(k.source, k.name);
    const note = `Converti depuis « ${k.name} » par LibreOffice 24.8.0.1 : relisez la mise en forme.`;
    const inspected = await app.call('documents.inspectFile', { sourcePath: source });
    expect(inspected.format).toBe(k.converted);
    expect(inspected.convertedFrom).toBe(note);
    expect(inspected.slots.length).toBeGreaterThan(0);

    const t0 = await app.call('documents.importTemplate', { sourcePath: source, name: 'Ancien', description: 'Note historique', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t0.format).toBe(k.converted);
    expect(t0.description).toBe(`Note historique\n${note}`);
    expect(t0.versions[0]!.fileName).toBe(k.name.replace(/\.[^.]+$/, `.${k.converted}`));
    await app.call('documents.setBindings', { versionId: t0.versions[0]!.id, bindings });
    const t = await app.call('documents.publishTemplateVersion', { versionId: t0.versions[0]!.id });
    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs.join('\n')).toContain(k.expected);
    if (k.generate) {
      const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Généré' });
      expect(g.version.absolutePath.endsWith(k.out)).toBe(true);
    }
  });
});

describe('FMT-5 : dossiers temporaires de la conversion (MC10-L-5)', () => {
  it('import réussi ou refusé : aucun dossier de conversion ni fichier converti laissé dans le dossier temporaire', async () => {
    // Dossier temporaire privé (TMPDIR, TEMP, TMP : toute plateforme, MC36-L-2) ; création observée : non vide pendant l'import.
    const { tmp, created } = await withPrivateTmp(env.root, async () => {
      await app.call('documents.importTemplate', { sourcePath: legacyFile('texte/note.docx', 'note.doc'), name: 'Ancien' });
      await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: legacyFile('tableur/note.xlsx', 'note.xls'), title: 'Classeur' });
      await expect(app.call('documents.importTemplate', { sourcePath: legacyFile('texte/note.odt', 'faux.ppt'), name: 'Faux' })).rejects.toMatchObject({ code: 'VALIDATION' });
    });
    expect(created.some((n) => n.startsWith('project-os-conversion-'))).toBe(true);
    expect(created.some((n) => n.startsWith('project-os-converti-'))).toBe(true);
    expect(sansCopiesPretees(tmp)).toEqual([]);
  });
});

describe('FMT-5 : documents, versions, refus', () => {
  it('document importé par conversion ; nouvelle version d’un modèle et d’un document : trace dans la note', async () => {
    const doc = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: legacyFile('texte/note.docx', 'compte-rendu.doc'), title: 'Compte rendu' });
    expect(doc.versions[0]!.fileName.endsWith('.docx')).toBe(true);
    const v2 = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: legacyFile('texte/note.docx', 'compte-rendu-2.doc'), note: 'Relu' });
    expect(v2.versions[1]!.note).toBe('Relu\nConverti depuis « compte-rendu-2.doc » par LibreOffice 24.8.0.1 : relisez la mise en forme.');
    const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte/note.docx'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const t2 = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: legacyFile('texte/note.docx', 'note-v2.dot') });
    expect(t2.versions[1]!.note).toBe('Converti depuis « note-v2.dot » par LibreOffice 24.8.0.1 : relisez la mise en forme.');
  });

  it('sans convertisseur : refus expliqué, rien d’importé', async () => {
    process.env[CONVERTER_ENV] = 'none';
    const source = legacyFile('texte/note.docx', 'note.doc');
    await expect(app.call('documents.importTemplate', { sourcePath: source, name: 'Ancien' })).rejects.toMatchObject({
      code: 'UNSUPPORTED',
      message: expect.stringMatching(/^Import de « note\.doc » \(format binaire ancien, par conversion\) : à faire sur ce poste, faute de convertisseur pour les textes\./u),
    });
    await expect(app.call('documents.inspectFile', { sourcePath: source })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(await app.call('documents.listTemplates')).toEqual([]);
    expect(existsSync(join(wsDir, 'files', 'documents', 'modeles'))).toBe(false);
  });

  it('résultat jamais cru : conversion sans fichier produit, ou fichier converti qui n’est pas du format attendu, refusés', async () => {
    await app.call('documents.converterStatus', {});
    // Un « .doc » qui, converti, donne en réalité un paquet ODF : refusé par l'adaptateur .docx.
    await expect(app.call('documents.importTemplate', { sourcePath: legacyFile('texte/note.odt', 'faux.doc'), name: 'Faux' })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Un « .doc » qui n'est pas une archive : le convertisseur simulé ne produit rien.
    const text = join(env.root, 'texte.doc');
    copyFileSync(join(CORPUS_DIR, 'texte/note.fodt'), text);
    await expect(app.call('documents.importTemplate', { sourcePath: text, name: 'Rien' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('le convertisseur n’a produit aucun fichier') });
    expect(await app.call('documents.listTemplates')).toEqual([]);
  });
});
