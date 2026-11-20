/**
 * BAO-16, étape 1 (UC-15, UC-21) — brique commune « document imprimable → classeur » (`core/documents/print-workbook.ts`).
 * Le classeur est relu par le lecteur du produit (`readSheet`, `core/imports/xlsx.ts`) après mise en archive par l'aide du
 * module (`packageBytes`) : une feuille, tableaux l'un sous l'autre, valeurs en texte, cellule raccourcie et comptée,
 * figures ignorées et comptées.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { packageBytes } from '../../src/backend/modules/documents/package';
import { cutAt as viaExportView, sheetNameOf as sheetViaExportView } from '../../src/backend/modules/documents/export-view';
import type { PrintDocument } from '../../src/core/documents/print-html';
import { cutAt, printWorkbook, printWorkbookRows, sheetNameOf } from '../../src/core/documents/print-workbook';
import { readSheet } from '../../src/core/imports/xlsx';
import { MAX_CELL_CHARS } from '../../src/core/spreadsheets/ods';
import { zipEntries } from '../fixtures/formats/odf-builder';

const dir = mkdtempSync(join(tmpdir(), 'bao16-classeur-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const doc = (extra: Partial<PrintDocument> = {}): PrintDocument => ({
  title: 'Tableau de bord',
  subtitle: 'Refonte intranet',
  tables: [
    { heading: 'Avancement', columns: ['Type', 'Terminés', 'Total'], rows: [['Actions', '1', '3'], ['Jalons', '0', '2']] },
    { heading: 'En retard', columns: ['Réf.', 'Titre'], rows: [] },
    { columns: ['Valeur'], rows: [['=1+1'], ['+33 1'], ['-2'], ['@SOMME(A1)']] },
  ],
  footer: 'Produit par Project OS le 20 novembre 2026 à 10:00',
  ...extra,
});

/** Écrit le classeur en archive (comme le module `documents`) puis relit sa feuille par le lecteur du produit. */
function reread(d: PrintDocument, name: string) {
  const wb = printWorkbook(d);
  const file = join(dir, name);
  writeFileSync(file, packageBytes(wb.parts.map((p) => ({ name: p.name, data: Buffer.from(p.text, 'utf8') })), ['[Content_Types].xml']));
  const entries = zipEntries(file);
  const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const workbook = entries.find((e) => e.name === 'xl/workbook.xml')!.data.toString('utf8');
  return { wb, entries, sheet, workbook, rows: readSheet(sheet, [], new Set(), false).records.map((r) => r.cells) };
}

const trim = (rows: string[][]) =>
  rows.map((r) => {
    const c = [...r];
    while (c.length && c[c.length - 1] === '') c.pop();
    return c;
  });

describe('BAO-16 — document imprimable → classeur', () => {
  it('une feuille, au nom du titre ; titre, sous-titre, tableaux l’un sous l’autre avec intitulé et ligne vide, mention de production', () => {
    const { entries, workbook, rows, wb } = reread(doc(), 'a.xlsx');
    expect(entries[0]!.name).toBe('[Content_Types].xml');
    expect(entries.filter((e) => e.name.startsWith('xl/worksheets/'))).toHaveLength(1);
    expect(workbook).toContain('name="Tableau de bord"');
    // Le lecteur du produit saute les lignes vides : elles sont prouvées par les numéros de ligne de la feuille.
    expect(trim(rows)).toEqual([
      ['Tableau de bord'],
      ['Refonte intranet'],
      ['Avancement'],
      ['Type', 'Terminés', 'Total'],
      ['Actions', '1', '3'],
      ['Jalons', '0', '2'],
      ['En retard'],
      ['Aucune ligne.'],
      ['Valeur'],
      ['=1+1'],
      ['+33 1'],
      ['-2'],
      ['@SOMME(A1)'],
      ['Produit par Project OS le 20 novembre 2026 à 10:00'],
    ]);
    const { sheet } = reread(doc(), 'a2.xlsx');
    const lines = [...sheet.matchAll(/<row r="(\d+)"/g)].map((m) => Number(m[1]));
    expect(lines).toEqual([1, 2, 4, 5, 6, 7, 9, 10, 12, 13, 14, 15, 16, 18]);
    expect(wb.rows).toBe(18);
    expect(wb.truncated).toBe(0);
  });

  it('toute valeur est du texte : aucune formule, aucune cellule numérique, même pour « =1+1 » ou « -2 »', () => {
    const { sheet } = reread(doc(), 'b.xlsx');
    expect(sheet).not.toMatch(/<(?:\w+:)?f[\s>/]/);
    expect(sheet).not.toMatch(/<(?:\w+:)?v>/);
    expect(sheet).toContain('<t xml:space="preserve">=1+1</t>');
    const cells = sheet.match(/<c [^>]*>/g)!;
    for (const c of cells) expect(c).toContain('t="inlineStr"');
  });

  it('cellule de plus de 32 767 caractères : raccourcie et comptée ; les autres intactes', () => {
    const long = 'x'.repeat(MAX_CELL_CHARS + 10);
    const { rows, wb } = reread(doc({ tables: [{ columns: ['A', 'B'], rows: [[long, 'court'], [long, long]] }] }), 'c.xlsx');
    expect(wb.truncated).toBe(3);
    // Lignes relues (lignes vides sautées) : titre, sous-titre, colonnes, puis les deux lignes.
    expect(rows[3]).toEqual([long.slice(0, MAX_CELL_CHARS), 'court']);
    expect(rows[4]!.map((c) => c.length)).toEqual([MAX_CELL_CHARS, MAX_CELL_CHARS]);
  });

  it('un document avec figures donne le même classeur ; les figures sont comptées', () => {
    const plain = printWorkbook(doc());
    const figures = [{ heading: 'Schéma', model: { kind: 'flow', nodes: [], edges: [] } }] as unknown as PrintDocument['figures'];
    const withFigures = printWorkbook(doc({ figures }));
    expect(withFigures.parts).toEqual(plain.parts);
    expect(withFigures.ignoredFigures).toBe(1);
    expect(plain.ignoredFigures).toBe(0);
  });

  it('cellules manquantes d’une ligne courte : vides ; cellules en trop : ignorées (comme `printHtml`)', () => {
    const rows = printWorkbookRows({ title: 'T', tables: [{ columns: ['A', 'B'], rows: [['1'], ['1', '2', '3']] }], footer: 'f' });
    expect(rows).toEqual([['T'], [], ['A', 'B'], ['1', ''], ['1', '2'], [], ['f']]);
  });

  it('nom de feuille : celui donné, sinon le titre, sans caractères refusés par les tableurs', () => {
    expect(printWorkbook(doc(), 'Indicateurs').parts.find((p) => p.name === 'xl/workbook.xml')!.text).toContain('name="Indicateurs"');
    expect(printWorkbook(doc({ title: 'Budget [2026] : a/b' })).parts.find((p) => p.name === 'xl/workbook.xml')!.text).toContain('name="Budget  2026    a b"');
  });

  it('`sheetNameOf` et `cutAt` déplacés : `export-view.ts` réexporte les mêmes fonctions', () => {
    expect(viaExportView).toBe(cutAt);
    expect(sheetViaExportView).toBe(sheetNameOf);
  });
});
