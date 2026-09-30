/**
 * Mission 4 de L, FMT-4 et FMT-5 : convertisseur facultatif du poste (`src/backend/modules/documents/converter.ts`).
 * Détection (variable, `PATH`), bornes (taille), arguments d'isolement ; essai avec le **vrai** LibreOffice seulement
 * s'il sait convertir les textes (sinon ignoré : conversion réelle non vérifiée ici).
 */
import { chmodSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { conversionArgs, convertFile, CONVERTER_ENV, converterFamilyOf, converterLimits, converterStatus, locateConverter, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';

const dir = mkdtempSync(join(tmpdir(), 'formats-conversion-'));
const saved = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };
afterEach(() => {
  if (saved.converter === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = saved.converter;
  if (saved.mode === undefined) delete process.env['FAKE_CONVERTER_MODE'];
  else process.env['FAKE_CONVERTER_MODE'] = saved.mode;
  converterLimits.maxBytes = 50 * 1024 * 1024;
  resetConverterCache();
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function errorOf(p: Promise<unknown>): Promise<(Error & { code?: string }) | undefined> {
  try {
    await p;
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}

describe('détection du convertisseur', () => {
  it('variable : chemin exécutable retenu ; `none` : aucun ; fichier non exécutable : introuvable', () => {
    const fake = writeFakeConverter(mkdtempSync(join(dir, 'a-')));
    process.env[CONVERTER_ENV] = fake;
    expect(locateConverter()).toEqual({ path: fake, disabled: false, configured: true });
    process.env[CONVERTER_ENV] = 'NONE';
    expect(locateConverter()).toEqual({ path: null, disabled: true, configured: true });
    const plain = join(dir, 'pas-executable');
    writeFileSync(plain, '#!/bin/sh\n');
    chmodSync(plain, 0o644);
    process.env[CONVERTER_ENV] = plain;
    expect(locateConverter()).toEqual({ path: null, disabled: false, configured: true });
  });

  it('famille d’un fichier d’après son extension ; arguments d’isolement', () => {
    expect(converterFamilyOf('a.DOCX')).toBe('text');
    expect(converterFamilyOf('a.rtf')).toBe('text');
    expect(converterFamilyOf('a.xls')).toBe('spreadsheet');
    expect(converterFamilyOf('a.pps')).toBe('presentation');
    expect(converterFamilyOf('a.pdf')).toBeNull();
    const args = conversionArgs('/tmp/profil', 'pdf', '/tmp/sortie', ['/tmp/entree/source.docx']);
    expect(args[0]).toBe('-env:UserInstallation=file:///tmp/profil');
    expect(args).toEqual(expect.arrayContaining(['--headless', '--norestore', '--nolockcheck', '--nodefault', '--convert-to', 'pdf', '--outdir', '/tmp/sortie']));
    expect(args.at(-1)).toBe('/tmp/entree/source.docx');
  });
});

describe('bornes de la conversion', () => {
  it('résultat plus grand que la borne : refusé, rien gardé', async () => {
    const fake = writeFakeConverter(mkdtempSync(join(dir, 'b-')));
    process.env['FAKE_CONVERTER_MODE'] = 'huge';
    converterLimits.maxBytes = 1024 * 1024;
    const e = await errorOf(convertFile(fake, join(CORPUS_DIR, 'texte/note.docx'), 'pdf', 'Essai'));
    expect(e).toMatchObject({ code: 'VALIDATION', message: 'Essai : le fichier converti dépasse la taille maximale de 1 Mo ; il n’a pas été gardé.' });
  });

  it('entrée introuvable : erreur, aucun dossier temporaire laissé', async () => {
    const fake = writeFakeConverter(mkdtempSync(join(dir, 'c-')));
    const before = readdirSync(tmpdir()).filter((x) => x.startsWith('project-os-conversion-')).length;
    expect(await errorOf(convertFile(fake, join(dir, 'absent.docx'), 'pdf', 'Essai'))).toBeDefined();
    expect(readdirSync(tmpdir()).filter((x) => x.startsWith('project-os-conversion-')).length).toBe(before);
  });
});

// LibreOffice réel du poste, sans la variable : essayé seulement s'il convertit les textes.
delete process.env[CONVERTER_ENV];
const real = locateConverter().path ? await converterStatus(true) : null;
if (saved.converter !== undefined) process.env[CONVERTER_ENV] = saved.converter;
resetConverterCache();

describe('convertisseur réel du poste', () => {
  it.runIf(real !== null)('un LibreOffice trouvé est « disponible » ou « incomplet », jamais « absent » ; version relevée', () => {
    expect(['available', 'incomplete']).toContain(real!.state);
    expect(real!.path).toBeTruthy();
  });

  it.runIf(real?.families.text === true)('conversion réelle d’un .docx en PDF', async () => {
    const pdf = await convertFile(real!.path!, join(CORPUS_DIR, 'texte/note.docx'), 'pdf', 'Essai réel');
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(existsSync(join(CORPUS_DIR, 'texte/note.pdf'))).toBe(false);
  }, 180_000);
});
