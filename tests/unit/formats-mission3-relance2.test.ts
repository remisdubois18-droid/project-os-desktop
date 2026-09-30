/**
 * Chantier L, relance 2 de la mission 3 : R1-L-3 (type de la partie principale lu dans son `Override`), R1-L-4 (coupe
 * sans séparer une paire de substitution), R1-L-9 (contrôle pur de la borne de 1 000 000 de cellules, à la limite).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { checkExportCells, cutAt, MAX_EXPORT_CELLS, sheetNameOf } from '../../src/backend/modules/documents/export-view';
import { invalidPackage, overrideType } from '../../src/backend/modules/documents/package';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { AFTER_CAP, ALLOC_NOMINAL_MS, allocFactor } from '../fixtures/formats/timing-alloc';
import { writeZip, zipEntries } from '../fixtures/formats/odf-builder';

const dir = mkdtempSync(join(tmpdir(), 'formats-m3r2-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function errorOf(fn: () => unknown): (Error & { code?: string; details?: { detail?: string } }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string; details?: { detail?: string } };
  }
  return undefined;
}

/** Fichier sans macros, avec un `Override` à macros pour une partie inexistante, renommé en variante avec macros. */
function fabricated(source: string, ext: string, macroType: string): string {
  const entries = zipEntries(join(CORPUS_DIR, source)).map((e) => ({
    name: e.name,
    data: e.name === '[Content_Types].xml' ? Buffer.from(e.data.toString('utf8').replace('</Types>', `<Override PartName="/leurre.xml" ContentType="${macroType}"/></Types>`)) : e.data,
  }));
  return writeZip(join(dir, `leurre${ext}`), entries);
}

describe('R1-L-3 : type de la partie principale, jamais un type cité ailleurs', () => {
  it.each([
    ['texte/note.docx', '.docm', 'application/vnd.ms-word.document.macroEnabled.main+xml'],
    ['tableur/note.xlsx', '.xlsm', 'application/vnd.ms-excel.sheet.macroEnabled.main+xml'],
    ['presentation/note.pptx', '.pptm', 'application/vnd.ms-powerpoint.presentation.macroEnabled.main+xml'],
  ])('%s avec un Override à macros sur une partie inexistante, renommé %s : refusé', (source, ext, type) => {
    const file = fabricated(source, ext, type);
    const e = errorOf(() => adapterFor(file).inspect(file));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne correspond pas à son extension') });
  });

  it('overrideType lit l’Override de la partie (casse ASCII ignorée) ; sans Override : le Default de l’extension (LL3-5) ; ni l’un ni l’autre : undefined', () => {
    const entries = zipEntries(join(CORPUS_DIR, 'texte/note.docm')).map((e) => ({ name: e.name, data: e.data }));
    const invalid = invalidPackage('un essai');
    expect(overrideType(entries, 'word/document.xml', invalid)).toBe('application/vnd.ms-word.document.macroEnabled.main+xml');
    expect(overrideType(entries, '/WORD/Document.XML', invalid)).toBe('application/vnd.ms-word.document.macroEnabled.main+xml');
    expect(overrideType(entries, 'word/absente.xml', invalid)).toBe('application/xml');
    expect(overrideType(entries, 'word/absente.zzz', invalid)).toBeUndefined();
  });
});

describe('R1-L-4 : coupe sans séparer une paire de substitution', () => {
  it('cutAt recule d’une unité quand la coupe tomberait après une moitié haute', () => {
    expect(cutAt('abc', 5)).toBe('abc');
    expect(cutAt('ab\u{1F600}', 3)).toBe('ab');
    expect(cutAt('ab\u{1F600}', 4)).toBe('ab\u{1F600}');
    expect(cutAt('abcd', 3)).toBe('abc');
    expect(sheetNameOf(`${'x'.repeat(30)}\u{1F600}`)).toBe('x'.repeat(30));
    expect(sheetNameOf('\u0001\u000B')).toBe('Vue');
  });
});

describe('R1-L-9 : borne de 1 000 000 de cellules, contrôle pur à la limite', () => {
  it('exactement 1 000 000 de cellules (en-tête compris) : accepté ; une ligne de plus : refus expliqué', () => {
    expect(MAX_EXPORT_CELLS).toBe(1_000_000);
    expect(() => checkExportCells(999_999, 1)).not.toThrow();
    expect(() => checkExportCells(499_999, 2)).not.toThrow();
    expect(errorOf(() => checkExportCells(1_000_000, 1))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Export impossible : la vue compte 1.000.001 cellules \(1.000.000 lignes × 1 colonnes\), au-delà de 1.000.000/u) });
    expect(errorOf(() => checkExportCells(500_000, 2))).toMatchObject({ code: 'VALIDATION' });
  });
});

describe('LL3-5 (relance 3) : type de la partie principale donné par un Default (règle de l’OPC)', () => {
  it('sans Override de la partie principale, le Default de son extension fait foi : .xlsm accepté si ce type est à macros ; refusé sinon', () => {
    const base = zipEntries(join(CORPUS_DIR, 'tableur/note.xlsm'));
    const withDefault = (type: string) =>
      base.map((e) => ({
        name: e.name,
        data:
          e.name === '[Content_Types].xml'
            ? Buffer.from(
                e.data
                  .toString('utf8')
                  .replace(/<Override PartName="\/xl\/workbook\.xml"[^>]*\/>/, '')
                  .replace('<Default Extension="xml" ContentType="application/xml"/>', `<Default Extension="xml" ContentType="${type}"/>`),
              )
            : e.data,
      }));
    const macro = withDefault('application/vnd.ms-excel.sheet.macroEnabled.main+xml');
    expect(overrideType(macro, 'xl/workbook.xml', invalidPackage('un essai'))).toBe('application/vnd.ms-excel.sheet.macroEnabled.main+xml');
    const ok = writeZip(join(dir, 'defaut.xlsm'), macro);
    expect(errorOf(() => adapterFor(ok).inspect(ok))).toBeUndefined();
    const plain = writeZip(join(dir, 'defaut-sans.xlsm'), withDefault('application/xml'));
    expect(errorOf(() => adapterFor(plain).inspect(plain))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('(application/xml) ne correspond pas à son extension') });
  });

  it('LL4-4 (relance 4) : extension du Default comparée sans la casse (`Extension="XML"`) ; deux Default de la même extension : le premier fait foi', () => {
    const MACRO = 'application/vnd.ms-excel.sheet.macroEnabled.main+xml';
    const withDefaults = (defaults: string) =>
      zipEntries(join(CORPUS_DIR, 'tableur/note.xlsm')).map((e) => ({
        name: e.name,
        data:
          e.name === '[Content_Types].xml'
            ? Buffer.from(
                e.data
                  .toString('utf8')
                  .replace(/<Override PartName="\/xl\/workbook\.xml"[^>]*\/>/, '')
                  .replace('<Default Extension="xml" ContentType="application/xml"/>', defaults),
              )
            : e.data,
      }));
    const invalid = invalidPackage('un essai');
    const upper = withDefaults(`<Default Extension="XML" ContentType="${MACRO}"/>`);
    expect(overrideType(upper, 'xl/workbook.xml', invalid)).toBe(MACRO);
    const upperFile = writeZip(join(dir, 'defaut-majuscules.xlsm'), upper);
    expect(errorOf(() => adapterFor(upperFile).inspect(upperFile))).toBeUndefined();
    const macroFirst = withDefaults(`<Default Extension="xml" ContentType="${MACRO}"/><Default Extension="xml" ContentType="application/xml"/>`);
    expect(overrideType(macroFirst, 'xl/workbook.xml', invalid)).toBe(MACRO);
    const plainFirst = withDefaults(`<Default Extension="xml" ContentType="application/xml"/><Default Extension="xml" ContentType="${MACRO}"/>`);
    expect(overrideType(plainFirst, 'xl/workbook.xml', invalid)).toBe('application/xml');
    const plainFirstFile = writeZip(join(dir, 'defaut-deux.xlsm'), plainFirst);
    expect(errorOf(() => adapterFor(plainFirstFile).inspect(plainFirstFile))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('(application/xml) ne correspond pas à son extension') });
  });
});

describe('LL5-2 : la référence « d’après », mesurée dans le tas laissé par le produit, a un effet plafonné', () => {
  it('facteur : maximum d’avant et d’après, la mesure d’après plafonnée à 1,5 fois celle d’avant ; au moins 1', () => {
    expect(AFTER_CAP).toBe(1.5);
    expect(allocFactor(ALLOC_NOMINAL_MS, ALLOC_NOMINAL_MS)).toBe(1);
    expect(allocFactor(10, 10)).toBe(1);
    // Cas relevé par la revue (MO1i) : 114 ms avant, 230 ms après : borné à 171 ms.
    expect(allocFactor(114, 230)).toBeCloseTo(171 / ALLOC_NOMINAL_MS, 10);
    expect(allocFactor(114, 150)).toBeCloseTo(150 / ALLOC_NOMINAL_MS, 10);
    expect(allocFactor(300, 100)).toBeCloseTo(300 / ALLOC_NOMINAL_MS, 10);
  });
});
