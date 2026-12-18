/**
 * D-341 (audit US-040 / INT-02) — conversions par Word, Excel et PowerPoint du poste, sans LibreOffice.
 *
 * Aucun Office dans les sessions Linux : le lanceur Windows PowerShell est remplacé par un programme d'essai (désigné par
 * `PROJECT_OS_CONVERTER=office:<programme>`, sources seulement) qui contrôle ce que le produit lui passe (script encodé,
 * copie privée de l'entrée, format demandé) et écrit le fichier qu'Office produirait. Ce qui est prouvé : le chemin
 * complet du produit (détection, choix du format, copie, contrôle du résultat, messages). Ce qui ne l'est pas : le
 * comportement réel de Word, Excel et PowerPoint, à éprouver sur un poste Windows avec Office (recette du propriétaire).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { locateOffice, officeArgs, officeBaseEnv, OFFICE_SCRIPT, officeSaveFormat, officeStatusFrom, protectedPresentation } from '../../src/backend/modules/documents/office-converter';
import { LIBREOFFICE_MISSING } from '../../src/core/documents/view-formats';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writePptx } from '../fixtures/formats/pptx-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { writeFakeOffice } from '../fixtures/formats/fake-office';
import { writeCfb } from '../fixtures/formats/cfb-writer';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let scratch: string;
let journal: string;

const fakeOffice = () => writeFakeOffice(scratch);
const calls = (): Record<string, unknown>[] => (existsSync(journal) ? readFileSync(journal, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>) : []);

beforeEach(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'd341-office-'));
  journal = join(scratch, 'journal.jsonl');
  const pdf = join(scratch, 'office.pdf');
  writeFileSync(pdf, makePdf(2));
  process.env.FAKE_OFFICE_PDF = pdf;
  process.env.FAKE_OFFICE_OOXML = resolve('tests/fixtures/formats/texte/note.docx');
  process.env[CONVERTER_ENV] = `office:${fakeOffice()}`;
  resetConverterCache();
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Office' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Office', code: 'OFF', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => {
  for (const k of [CONVERTER_ENV, 'FAKE_OFFICE_PDF', 'FAKE_OFFICE_OOXML', 'FAKE_OFFICE_APPS', 'FAKE_OFFICE_FAIL']) delete process.env[k];
  resetConverterCache();
  env.cleanup();
  rmSync(scratch, { recursive: true, force: true });
});
const importPath = (file: string, title: string) => app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: file, title });

async function rejects(p: Promise<unknown>, code: string): Promise<PosError> {
  try { await p; } catch (e) { expect(e).toBeInstanceOf(PosError); expect((e as PosError).code, (e as Error).message).toBe(code); return e as PosError; }
  throw new Error(`Refus ${code} attendu`);
}

describe('détection et choix du format (fonctions pures)', () => {
  it('Windows seulement, Windows PowerShell par son chemin absolu', () => {
    expect(locateOffice('linux', {}, () => true)).toBeNull();
    expect(locateOffice('win32', { SystemRoot: 'D:\\Win' }, () => true)).toBe('office:D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
    expect(locateOffice('win32', {}, () => false)).toBeNull();
  });

  it('formats produits : PDF, OOXML et formats 97–2003 ; jamais un dessin', () => {
    expect(officeSaveFormat('text', 'pdf')).toEqual({ ext: 'pdf', code: 17 });
    expect(officeSaveFormat('text', 'docx:MS Word 2007 XML')).toEqual({ ext: 'docx', code: 16 });
    expect(officeSaveFormat('spreadsheet', 'xlsx:Calc MS Excel 2007 XML')).toEqual({ ext: 'xlsx', code: 51 });
    expect(officeSaveFormat('spreadsheet', 'xls:MS Excel 97')).toEqual({ ext: 'xls', code: 56 });
    expect(officeSaveFormat('presentation', 'pdf')).toEqual({ ext: 'pdf', code: 32 });
    expect(officeSaveFormat('presentation', 'pps:MS PowerPoint 97 AutoPlay')).toEqual({ ext: 'pps', code: 7 });
    expect(officeSaveFormat('drawing', 'pdf')).toBeNull();
    expect(officeSaveFormat('text', 'odt')).toBeNull();
  });

  it('script : lecture seule, macros coupées, aucune fenêtre, la session de la personne jamais fermée', () => {
    expect(OFFICE_SCRIPT.match(/AutomationSecurity = 3/g)).toHaveLength(3);
    expect(OFFICE_SCRIPT).toContain('$app.Documents.Open($in, $false, $true, $false,');
    expect(OFFICE_SCRIPT).toContain('$app.Workbooks.Open($in, 0, $true,');
    expect(OFFICE_SCRIPT).toContain('$app.Presentations.Open($in, -1, 0, 0)');
    // D-373 : PowerPoint, second essai en PDF par ExportAsFixedFormat (type 2) si SaveAs échoue, les deux motifs rendus.
    expect(OFFICE_SCRIPT).toContain('try { $doc.SaveAs($out, $code) } catch {');
    expect(OFFICE_SCRIPT).toContain("try { $doc.ExportAsFixedFormat($out, 2) } catch { throw ('SaveAs : ' + $first + ' ; ExportAsFixedFormat : ' + $_.Exception.Message) }");
    // Seule l'application lancée par la conversion (nouveau processus de la session Windows de la personne) est fermée,
    // et seulement si aucun document n'y est ouvert, en cas de réussite comme d'échec ; ses réglages sont remis.
    expect(OFFICE_SCRIPT).toContain('Where-Object { $_.SessionId -eq $session }');
    expect(OFFICE_SCRIPT).toContain('$mine = @(Get-AppIds | Where-Object { $before -notcontains $_ })');
    expect(OFFICE_SCRIPT).toContain('if (($mine.Count -gt 0 -or $before.Count -eq 0) -and $open -eq 0) { try { $app.Quit() } catch {} }');
    expect(OFFICE_SCRIPT).toContain('$env:POS_OFFICE_PIDFILE');
    expect(OFFICE_SCRIPT).not.toContain('Stop-Process');
    expect(OFFICE_SCRIPT).not.toMatch(/\$env:POS_OFFICE_IN.*Invoke-Expression|iex /i);
  });

  // PowerShell 7 (pwsh), quand il est installé sur le poste d'essai : le vrai interpréteur lit le script encodé (syntaxe),
  // exécute la détection et refuse proprement une conversion sans Office. Absent : essai ignoré, rien n'est prouvé.
  const pwsh = spawnSync('pwsh', ['-v'], { encoding: 'utf8' }).status === 0;
  it.skipIf(!pwsh)('script exécuté par PowerShell : détection en une ligne JSON, conversion sans Office refusée en JSON', () => {
    const run = (extra: Record<string, string>) => spawnSync('pwsh', officeArgs(), { encoding: 'utf8', env: { ...process.env, ...extra } });
    const detect = run({ POS_OFFICE_MODE: 'detect' });
    expect(detect.status, detect.stderr).toBe(0);
    // Poste qui a Office (recette Windows du 18/12/2026 sur le PC du propriétaire) : la détection le trouve, et la conversion
    // sans Office n'y est pas éprouvée (aucune application de la personne n'est lancée par un essai).
    const detected = officeStatusFrom('office:x', detect.stdout);
    if (detected.state !== 'absent') {
      expect(detected).toMatchObject({ name: 'Microsoft Office' });
      return;
    }
    const convert = run({ POS_OFFICE_MODE: 'convert', POS_OFFICE_FAMILY: 'text', POS_OFFICE_IN: join(scratch, 'x.docx'), POS_OFFICE_OUT: join(scratch, 'x.pdf'), POS_OFFICE_FORMAT: '17', POS_OFFICE_PDF: '1' });
    expect(convert.status).toBe(1);
    expect(JSON.parse(convert.stdout.trim())).toMatchObject({ ok: false });
    expect(existsSync(join(scratch, 'x.pdf'))).toBe(false);
  });

  it('état : applications trouvées, versions, applications manquantes nommées', () => {
    const all = officeStatusFrom('office:x', '{"text":{"present":true,"version":"Word.Application.16"},"spreadsheet":{"present":true,"version":"Excel.Application.16"},"presentation":{"present":true,"version":"PowerPoint.Application.16"}}');
    expect(all).toMatchObject({ state: 'available', name: 'Microsoft Office', version: '16.0', families: { text: true, spreadsheet: true, presentation: true, drawing: false } });
    const partial = officeStatusFrom('office:x', '{"text":{"present":true,"version":"Word.Application.16"},"spreadsheet":{"present":false},"presentation":{"present":false}}');
    expect(partial.state).toBe('incomplete');
    expect(partial.detail).toContain('Excel, PowerPoint absents');
    expect(officeStatusFrom('office:x', 'illisible').state).toBe('absent');
  });
});

describe('formats:pptx:preview et formats:docx:preview par Microsoft Office du poste (lanceur d’essai)', () => {
  it('état du convertisseur : Microsoft Office détecté sans lancer d’application', async () => {
    const status = await converterStatus(true);
    expect(status).toMatchObject({ state: 'available', name: 'Microsoft Office', version: '16.0' });
    expect(calls().map((c) => c.mode)).toEqual(['detect']);
    expect(calls()[0]!.args).toEqual(['-NoLogo', '-NoProfile', '-NonInteractive']);
    expect(calls()[0]!.script).toBe(OFFICE_SCRIPT);
  });

  it('.pptx joint : diapositives en PDF par PowerPoint, sur une copie privée, notes gardées', async () => {
    const src = join(scratch, 'seance.pptx');
    writePptx(src, {});
    const doc = await importPath(src, 'seance.pptx');
    const r = await app.call('documents.viewVersion', { documentId: doc.item.id });
    expect(r).toMatchObject({ kind: 'pdf', converted: true, converter: 'Microsoft Office 16.0' });
    expect(Buffer.from(r.dataBase64, 'base64').subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(r.notes).toEqual(['Référence {{reference}}', null]);
    const convert = calls().find((c) => c.mode === 'convert')!;
    expect(convert).toMatchObject({ family: 'presentation', format: '32', pdf: '1', inputExists: true });
    expect(String(convert.input)).toMatch(/project-os-conversion-.*entree[\\/]source\.pptx$/);
    expect(String(convert.input)).not.toBe(src);
  });

  it('.docx : aperçu par Word ; format ancien .doc importé par Word (conversion en .docx tracée)', async () => {
    const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'note.docx');
    const r = await app.call('documents.viewVersion', { documentId: doc.item.id });
    expect(r).toMatchObject({ kind: 'pdf', converted: true, converter: 'Microsoft Office 16.0' });
    expect(calls().find((c) => c.mode === 'convert')).toMatchObject({ family: 'text', format: '17', pdf: '1' });
    // Fichier .doc : son contenu n'est pas relu ici (le lanceur d'essai rend un .docx réel) ; seul le chemin compte.
    const legacy = join(scratch, 'ancien.doc');
    writeFileSync(legacy, readFileSync(resolve('tests/fixtures/formats/texte/note.docx')));
    const imported = await importPath(legacy, 'ancien.doc');
    expect(JSON.stringify(imported)).toContain('Microsoft Office 16.0');
    expect(calls().filter((c) => c.mode === 'convert').at(-1)).toMatchObject({ family: 'text', format: '16', pdf: '0' });
  });

  it('échec d’Office (document protégé) : phrase pour la personne, cause gardée, rien de gardé', async () => {
    // D-373 : motif tel que PowerShell rend une erreur COM (parenthèses imbriquées) : dit en entier à la personne.
    process.env.FAKE_OFFICE_FAIL = 'Exception calling "SaveAs" with "2" argument(s): "PowerPoint (x)" (Exception from HRESULT: 0x80004005 (E_FAIL))';
    {
      const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'com.docx');
      const e = await rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'VALIDATION');
      expect(e.message).toContain('(motif donné : Exception calling "SaveAs" with "2" argument(s): "PowerPoint (x)" (Exception from HRESULT: 0x80004005 (E_FAIL)))');
    }
    process.env.FAKE_OFFICE_FAIL = 'Le mot de passe est incorrect.';
    const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'protege.docx');
    const e = await rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'VALIDATION');
    expect(e.message).toMatch(/Microsoft Office n’a pas réussi à convertir ce fichier/);
    // D-373 : le motif donné par l'application est dit à la personne (diagnostic d'un refus vu sur un poste).
    expect(e.message).toContain('(motif donné : Le mot de passe est incorrect.)');
    expect(JSON.stringify(e.details)).toContain('Le mot de passe est incorrect.');
  });

  it('Excel et PowerPoint absents, ou dessin : conduite « installez LibreOffice », jamais « module manquant »', async () => {
    process.env.FAKE_OFFICE_APPS = 'text';
    resetConverterCache();
    const src = join(scratch, 'p.pptx');
    writePptx(src, {});
    const doc = await importPath(src, 'p.pptx');
    const e = await rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'UNSUPPORTED');
    expect(e.message).toBe(LIBREOFFICE_MISSING);
    const odg = await importPath(resolve('tests/fixtures/formats/exports-office/source.odg'), 'source.odg');
    expect((await rejects(app.call('documents.viewVersion', { documentId: odg.item.id }), 'UNSUPPORTED')).message).toBe(LIBREOFFICE_MISSING);
  });

  it('présentation protégée par mot de passe : refusée avant tout lancement de PowerPoint (aucune fenêtre cachée)', async () => {
    expect(protectedPresentation('.pptx', null)).toBe(false);
    expect(protectedPresentation('.pptx', ['EncryptionInfo', 'EncryptedPackage'])).toBe(true);
    expect(protectedPresentation('.ppt', ['PowerPoint Document', 'EncryptedSummary'])).toBe(true);
    expect(protectedPresentation('.ppt', ['PowerPoint Document', 'Current User'])).toBe(false);
    // .ppt protégé : flux EncryptedSummary dans le conteneur OLE. (Un .pptx chiffré, conteneur OLE et non ZIP, est déjà
    // refusé plus tôt comme présentation illisible.)
    const cfb = join(scratch, 'chiffre.ppt');
    writeFileSync(cfb, writeCfb([{ name: 'Current User', data: new Uint8Array(64) }, { name: 'PowerPoint Document', data: new Uint8Array(1024) }, { name: 'EncryptedSummary', data: new Uint8Array(128) }]));
    const doc = await importPath(cfb, 'chiffre.ppt').catch((e: unknown) => e);
    expect(doc).toBeInstanceOf(PosError);
    expect((doc as PosError).message).toMatch(/protégée par un mot de passe/);
    expect(calls().filter((c) => c.mode === 'convert')).toHaveLength(0);
  });

  it('environnement de PowerShell : réglages de modules et de stratégie de la personne écartés', () => {
    const env = officeBaseEnv({ PATH: '/x', PSModulePath: '/m', PSExecutionPolicyPreference: 'Bypass' });
    expect(env).toEqual({ PATH: '/x' });
  });
});
