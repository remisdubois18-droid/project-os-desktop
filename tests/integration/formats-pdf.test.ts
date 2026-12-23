/**
 * Mission 4 de L, FMT-4 : export PDF d'une version de document par le convertisseur facultatif, par l'API réelle.
 * Convertisseur **simulé** (`tests/fixtures/formats/fake-converter.ts`) : prouve la chaîne du produit (détection, copie
 * isolée, contrôle du résultat, écriture hors de l'espace), jamais une conversion réelle ; comportement sans
 * convertisseur prouvé (refus expliqué, rien d'écrit).
 */
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { converterLimits, CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { sha256 } from '../../src/backend/util/hash';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { testEnv, type TestEnv } from '../helpers/backend';
import { redirectTmp } from '../fixtures/formats/private-tmp';
import { sansCopiesPretees } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let fake: string;
let log: string;
let temp: string;
const saved = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'], log: process.env['FAKE_CONVERTER_LOG'], outputDir: process.env['FAKE_CONVERTER_OUTPUT_DIR'] };
/** Rétablit TMPDIR, TEMP et TMP (dossier temporaire de l'essai sur toute plateforme, MC36-L-2). */
let restoreTmp: () => void = () => {};

beforeEach(async () => {
  env = testEnv();
  fake = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
  log = join(env.root, 'convertisseur.log');
  temp = mkdtempSync(join(env.root, 'tmp-'));
  process.env[CONVERTER_ENV] = fake;
  process.env['FAKE_CONVERTER_LOG'] = log;
  restoreTmp = () => {};
  restoreTmp = redirectTmp(temp);
  delete process.env['FAKE_CONVERTER_MODE'];
  delete process.env['FAKE_CONVERTER_OUTPUT_DIR'];
  resetConverterCache();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
});

afterEach(() => {
  for (const [k, v] of [
    [CONVERTER_ENV, saved.converter],
    ['FAKE_CONVERTER_MODE', saved.mode],
    ['FAKE_CONVERTER_LOG', saved.log],
    ['FAKE_CONVERTER_OUTPUT_DIR', saved.outputDir],
  ] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  restoreTmp();
  converterLimits.timeoutMs = 120_000;
  resetConverterCache();
  env.cleanup();
});

async function importDoc(source: string, title: string): Promise<string> {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, source), title });
  return d.item.id;
}

function launches(): { args: string[]; inputs: string[]; profile: string | null }[] {
  return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { args: string[]; inputs: string[]; profile: string | null }) : [];
}

describe('FMT-4 : export PDF par le convertisseur (simulé)', () => {
  it.each([
    ['texte/note.docx', 'texte'],
    ['tableur/note.xlsx', 'classeur'],
    ['presentation/note.odp', 'présentation'],
  ])('%s (%s) : PDF écrit hors de l’espace, dernière version, copie isolée, profil jetable sans macros (formats:pdf:export)', async (source) => {
    const documentId = await importDoc(source, 'Document à exporter');
    const before = readFileSync(join(CORPUS_DIR, source));
    // Dossier de destination existant (aide commune R-41 : un dossier absent est refusé).
    mkdirSync(join(env.root, 'sortie'), { recursive: true });
    const target = join(env.root, 'sortie', 'document.pdf');
    const r = await app.call('documents.exportPdf', { documentId, targetPath: target });
    const pdf = readFileSync(target);
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(r).toMatchObject({ path: target, version: 1, size: pdf.length, sha256: sha256(pdf), converter: 'LibreOffice 24.8.0.1' });
    // L'original n'est jamais passé au convertisseur : une copie dans un dossier temporaire, supprimé ensuite.
    const run = launches().at(-1)!;
    expect(run.inputs).toHaveLength(1);
    expect(run.inputs[0]!.startsWith(temp)).toBe(true);
    expect(run.args).toEqual(expect.arrayContaining(['--headless', '--norestore', '--nolockcheck', '--convert-to', 'pdf']));
    expect(run.profile).toContain('<prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop>');
    expect(run.profile).toContain('<prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop>');
    expect(sansCopiesPretees(temp)).toEqual([]);
    expect(readFileSync(join(CORPUS_DIR, source)).equals(before)).toBe(true);
    // Fichier dérivé : aucune nouvelle version.
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
  });

  it('version choisie ; fichier existant jamais remplacé ; cible dans l’espace refusée', async () => {
    const documentId = await importDoc('texte/note.odt', 'Note');
    await app.call('documents.importVersion', { documentId, sourcePath: join(CORPUS_DIR, 'texte/note.odt') });
    const versions = (await app.call('documents.get', { documentId })).versions;
    const first = await app.call('documents.exportPdf', { documentId, versionId: versions[0]!.id, targetPath: join(env.root, 'v1.pdf') });
    expect(first.version).toBe(1);
    expect((await app.call('documents.exportPdf', { documentId, targetPath: join(env.root, 'v2.pdf') })).version).toBe(2);
    writeFileSync(join(env.root, 'existant.pdf'), 'à moi');
    await expect(app.call('documents.exportPdf', { documentId, targetPath: join(env.root, 'existant.pdf') })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(join(env.root, 'existant.pdf'), 'utf8')).toBe('à moi');
    // Remplacement confirmé dans la fenêtre d'enregistrement (`overwrite`, R-41, MC17-L-2) : remplacé, signalé.
    const replaced = await app.call('documents.exportPdf', { documentId, targetPath: join(env.root, 'existant.pdf'), overwrite: true });
    expect(replaced.replaced).toBe(true);
    expect(readFileSync(join(env.root, 'existant.pdf')).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    await expect(app.call('documents.exportPdf', { documentId, targetPath: join(env.workspacesDir, 'ws', 'dedans.pdf'), overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(env.workspacesDir, 'ws', 'dedans.pdf'))).toBe(false);
  });

  it('résultat non cru : un fichier qui n’est pas un PDF, ou aucun fichier, est refusé ; rien d’écrit', async () => {
    const documentId = await importDoc('texte/note.docx', 'Note');
    // Conversion témoin réussie (état mémorisé), puis un convertisseur qui se met à mal répondre.
    expect((await app.call('documents.converterStatus', {})).state).toBe('available');
    process.env['FAKE_CONVERTER_MODE'] = 'not-pdf';
    const target = join(env.root, 'refus.pdf');
    await expect(app.call('documents.exportPdf', { documentId, targetPath: target })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est pas un PDF') });
    expect(existsSync(target)).toBe(false);
    process.env['FAKE_CONVERTER_MODE'] = 'fail';
    await expect(app.call('documents.exportPdf', { documentId, targetPath: target })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Export PDF : le convertisseur n’a produit aucun fichier \(Error: source file could not be loaded\)\.$/u) });
    expect(existsSync(target)).toBe(false);
    // Non-vacuité (MC36-L-2 e) : la conversion a bien travaillé dans le dossier temporaire de l'essai, puis l'a vidé.
    expect(launches().at(-1)!.inputs[0]!.startsWith(temp)).toBe(true);
    expect(sansCopiesPretees(temp)).toEqual([]);
  });

  it('délai dépassé : conversion arrêtée, message clair, rien d’écrit, dossier temporaire supprimé', async () => {
    const documentId = await importDoc('texte/note.docx', 'Note');
    await app.call('documents.converterStatus', {});
    process.env['FAKE_CONVERTER_MODE'] = 'hang';
    converterLimits.timeoutMs = 1500;
    const target = join(env.root, 'lent.pdf');
    await expect(app.call('documents.exportPdf', { documentId, targetPath: target })).rejects.toMatchObject({ code: 'INTERNAL', message: expect.stringContaining('dans le délai de 2 s ; elle a été arrêtée') });
    expect(existsSync(target)).toBe(false);
    expect(launches().at(-1)!.inputs[0]!.startsWith(temp)).toBe(true);
    expect(sansCopiesPretees(temp)).toEqual([]);
  }, 30_000);
});

describe('FMT-4 : aperçu fidèle', () => {
  it('PDF d’une version produit dans le dossier temporaire du système (jamais l’espace), remplacé à chaque aperçu ; sans convertisseur : refus (formats:pdf:preview)', async () => {
    const documentId = await importDoc('texte/note.docx', 'Note');
    const a = await app.call('documents.previewPdf', { documentId });
    expect(a).toMatchObject({ version: 1, converter: 'LibreOffice 24.8.0.1' });
    // MC10-L-1 : dossier privé de la session (0700), fichier 0600.
    const previews = dirname(a.path);
    expect(dirname(previews)).toBe(temp);
    expect(basename(previews)).toMatch(/^project-os-apercus-/);
    expect(basename(a.path)).toBe(`${documentId}-v1.pdf`);
    // Droits POSIX : sans objet sous Windows (pas de bits de mode ; dossier sous le profil de la personne, MC36-L-2 d).
    if (process.platform !== 'win32') {
      expect(statSync(previews).mode & 0o777).toBe(0o700);
      expect(statSync(a.path).mode & 0o777).toBe(0o600);
    }
    expect(readFileSync(a.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const b = await app.call('documents.previewPdf', { documentId });
    expect(b.path).toBe(a.path);
    // FDP-05 : le dossier porte aussi le numéro de son processus (`.processus`), pour le ménage après un arrêt brutal.
    expect(readdirSync(previews).sort()).toEqual(['.processus', `${documentId}-v1.pdf`]);
    // L-12 : fermeture de l'espace : dossier des aperçus vidé et retiré (`dispose` des services de la session).
    await app.call('workspace.close', {});
    expect(existsSync(previews)).toBe(false);
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
    process.env[CONVERTER_ENV] = 'none';
    await app.call('documents.converterStatus', { refresh: true });
    await expect(app.call('documents.previewPdf', { documentId })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/^Aperçu fidèle : à faire sur ce poste/u) });
  });
});

describe('FMT-6 : dessins, diagrammes et publications par le module Draw (convertisseur simulé)', () => {
  it('publication .pub, diagramme .vsdx, dessin .odg importés comme pièce : aperçu fidèle et export PDF (formats:pub:preview, formats:pub:export)', async () => {
    // Vrai PUB de démonstration : l’import contrôle désormais le binaire et lit son texte avant création.
    // Le convertisseur de cet essai reste simulé ; il recopie une sortie ODG enregistrée d’un essai réel.
    const fixtures = join(CORPUS_DIR, 'tiers/apache-poi');
    const pub = join(fixtures, 'demonstration.pub');
    const converted = mkdtempSync(join(env.root, 'conversion-pub-'));
    copyFileSync(join(fixtures, 'demonstration.odg'), join(converted, 'source.odg'));
    process.env['FAKE_CONVERTER_OUTPUT_DIR'] = converted;
    for (const source of [pub, join(CORPUS_DIR, 'pieces/processus.vsdx'), join(CORPUS_DIR, 'pieces/organisation.odg')]) {
      const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Pièce' });
      const preview = await app.call('documents.previewPdf', { documentId: d.item.id });
      expect(readFileSync(preview.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
      const target = join(env.root, `${d.item.id}.pdf`);
      await app.call('documents.exportPdf', { documentId: d.item.id, targetPath: target });
      expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    }
    expect((await app.call('documents.converterStatus', {})).families.drawing).toBe(true);
  });
});

describe('FMT-4 : sans convertisseur, ou convertisseur incomplet', () => {
  it('aucun convertisseur : état « absent », export refusé avec l’explication, rien d’écrit', async () => {
    const documentId = await importDoc('texte/note.docx', 'Note');
    process.env[CONVERTER_ENV] = 'none';
    const s = await app.call('documents.converterStatus', { refresh: true });
    expect(s).toMatchObject({ state: 'absent', path: null, families: { text: false, spreadsheet: false, presentation: false } });
    const target = join(env.root, 'absent.pdf');
    await expect(app.call('documents.exportPdf', { documentId, targetPath: target })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/^Export PDF : à faire sur ce poste, faute de convertisseur pour les textes\. Aucun convertisseur n’est utilisé/u) });
    expect(existsSync(target)).toBe(false);
    process.env[CONVERTER_ENV] = join(env.root, 'introuvable', 'soffice');
    expect((await app.call('documents.converterStatus', { refresh: true })).detail).toContain('introuvable ou n’est pas exécutable');
  });

  it('convertisseur incomplet (textes seulement) : état « incomplet » ; texte exporté, présentation refusée', async () => {
    process.env['FAKE_CONVERTER_MODE'] = 'text-only';
    const s = await app.call('documents.converterStatus', { refresh: true });
    expect(s).toMatchObject({ state: 'incomplete', name: 'LibreOffice', version: '24.8.0.1', families: { text: true, spreadsheet: false, presentation: false } });
    expect(s.detail).toMatch(/La conversion témoin a échoué pour les classeurs, présentations, dessins, diagrammes et publications\. Elle a réussi pour les textes\./u);
    const text = await importDoc('texte/note.docx', 'Texte');
    await app.call('documents.exportPdf', { documentId: text, targetPath: join(env.root, 'texte.pdf') });
    const slides = await importDoc('presentation/note.pptx', 'Diapositives');
    await expect(app.call('documents.exportPdf', { documentId: slides, targetPath: join(env.root, 'diapos.pdf') })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('faute de convertisseur pour les présentations') });
    expect(existsSync(join(env.root, 'diapos.pdf'))).toBe(false);
  });

  it('état mémorisé ; `refresh` refait la détection', async () => {
    const a = await app.call('documents.converterStatus', {});
    expect(a.state).toBe('available');
    const count = launches().length;
    await app.call('documents.converterStatus', {});
    expect(launches().length).toBe(count);
    await app.call('documents.converterStatus', { refresh: true });
    expect(launches().length).toBe(count + 1);
  });
});

