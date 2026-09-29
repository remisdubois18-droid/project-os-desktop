/**
 * Chantier L, relance 5 de la mission 2 — préalables M2R4-L-1 et M2R4-L-2 (b) de la revue du moment C
 * (`docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r4-L.md`) : cible d'une relation résolue depuis un dossier
 * `_RELS/` (casse ASCII) pour DOCX, XLSX et PPTX (essai U3f inversé) ; nombre d'éléments borné avant l'analyse de
 * `[Content_Types].xml` et des dessins d'un classeur (refus français). Relance 6 (préalable M2R5-L-1, M2R5-L-5) : relations
 * de la racine du paquet (`_rels/.rels`) ; dossier `_Rels/` en casse mixte.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { isRelsPart, ooxmlXmlParts } from '../../src/backend/modules/documents/package';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { writeZip, zipEntries } from '../fixtures/formats/odf-builder';
import { pptxEntries } from '../fixtures/formats/pptx-builder';
import { DECL, ic, R, row, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { scaledBound } from '../fixtures/formats/timing';

const dir = mkdtempSync(join(tmpdir(), 'formats-robustesse-5-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const f = (name: string) => join(dir, name);

function errorOf(fn: () => unknown): (Error & { code?: string; details?: unknown }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string; details?: unknown };
  }
  return undefined;
}
const timed = <T>(fn: () => T): [T, number] => {
  const t0 = performance.now();
  const r = fn();
  return [r, performance.now() - t0];
};
const OLE = Buffer.from('d0cf11e0a1b11ae1', 'hex');
const rels = (inner: string) => `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${inner}</Relationships>`;

describe('M2R4-L-1 : cible d’une relation résolue depuis un dossier `_RELS/` (casse ASCII ignorée)', () => {
  // `_Rels/` (casse mixte) : relance 6, M2R5-L-5 (mutation W2 : seules `_rels` et `_RELS` reconnues).
  it.each(['_RELS', '_Rels'])('DOCX : objet OLE et contrôle ActiveX désignés depuis `word/%s/document.xml.rels` : signalés (U3f)', (folder) => {
    const docx = writeDocx(f('u3f.docx'), undefined, undefined, [
      { name: 'word/objets/o.bin', text: 'x' },
      { name: 'word/ctl/c1.xml', text: '<ax:ocx xmlns:ax="http://schemas.microsoft.com/office/2006/activeX"/>' },
    ]);
    const entries = zipEntries(docx).map((e) => {
      if (e.name !== 'word/_rels/document.xml.rels') return { name: e.name, data: e.data };
      const t = e.data.toString('utf8').replace('</Relationships>', `<Relationship Id="rIdOle" Type="${R}/oleObject" Target="objets/o.bin"/><Relationship Id="rIdCtl" Type="${R}/control" Target="ctl/c1.xml"/></Relationships>`);
      return { name: `word/${folder}/document.xml.rels`, data: Buffer.from(t) };
    });
    const a = docxAdapter.inspect(writeZip(f(`u3f-2-${folder}.docx`), entries)).activeContent;
    expect(a).toEqual(expect.arrayContaining(['Objet incorporé (word/objets/o.bin) : il peut contenir un programme ou un autre fichier.', 'Contrôle ActiveX (word/ctl/c1.xml).']));
  });

  it('XLSX : `xl/worksheets/_RELS/sheet1.xml.rels`, `oleObject` vers `../objets/o.bin` : signalé (U3f)', () => {
    const x = writeXlsxFile(f('u3f.xlsx'), {
      sheet: sheetXml(row(1, ic('A1', '{{projet}}'))),
      extra: [
        { name: 'xl/worksheets/_RELS/sheet1.xml.rels', data: rels(`<Relationship Id="rIdOle" Type="${R}/oleObject" Target="../objets/o.bin"/>`) },
        { name: 'xl/objets/o.bin', data: OLE },
      ],
    });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual(['Objet incorporé (xl/objets/o.bin) : il peut contenir un programme ou un autre fichier.']);
  });

  it('PPTX : `ppt/slides/_RELS/slide1.xml.rels`, `oleObject` vers `../objets/o.bin` : signalé (U3f)', () => {
    const entries = pptxEntries({ extra: [{ name: 'ppt/objets/o.bin', text: OLE }] }).map((e) =>
      e.name === 'ppt/slides/_rels/slide1.xml.rels' ? { name: 'ppt/slides/_RELS/slide1.xml.rels', data: Buffer.from(e.data.toString('utf8').replace('</Relationships>', `<Relationship Id="rIdOle" Type="${R}/oleObject" Target="../objets/o.bin"/></Relationships>`)) } : e,
    );
    expect(pptxAdapter.inspect(writeZip(f('u3f.pptx'), entries)).activeContent).toEqual(['Objet incorporé (ppt/objets/o.bin) : il peut contenir un programme ou un autre fichier.']);
  });
});

describe('M2R5-L-1 : relations de la racine du paquet (`_rels/.rels`)', () => {
  const ROOT_RELS = (inner: string) =>
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/>${inner}</Relationships>`;

  it('`_rels/.rels` et `_RELS/.rels` sont des parties de relations ; `x.rels` hors d’un dossier `_rels/` n’en est pas une', () => {
    for (const n of ['_rels/.rels', '_RELS/.rels', '_Rels/.rels', 'word/_rels/document.xml.rels', 'word/_rels/.rels']) expect(isRelsPart(n)).toBe(true);
    for (const n of ['.rels', 'word/.rels', 'word/rels/.rels', '_rels/.rels.xml']) expect(isRelsPart(n)).toBe(false);
  });

  it.each(['_rels/.rels', '_RELS/.rels'])('DOCX : ressource externe et objet OLE désignés depuis `%s` : signalés', (name) => {
    const base = writeDocx(f('racine-base.docx'), undefined, undefined, [{ name: 'word/objets/o.bin', text: 'x' }]);
    const rels = ROOT_RELS(
      `<Relationship Id="rIdT" Type="${R}/attachedTemplate" Target="http://exemple.invalid/modele.dotm" TargetMode="External"/><Relationship Id="rIdO" Type="${R}/oleObject" Target="word/objets/o.bin"/>`,
    );
    const entries = zipEntries(base).map((e) => (e.name === '_rels/.rels' ? { name, data: Buffer.from(rels) } : { name: e.name, data: e.data }));
    const a = docxAdapter.inspect(writeZip(f(`racine-${name.slice(0, 5)}.docx`), entries)).activeContent;
    expect(a).toEqual(
      expect.arrayContaining([
        'Ressource externe chargée à l’ouverture (modèle attaché : http://exemple.invalid/modele.dotm).',
        'Objet incorporé (word/objets/o.bin) : il peut contenir un programme ou un autre fichier.',
      ]),
    );
  });

  it('témoin : sans ces relations, rien n’est signalé', () => {
    expect(docxAdapter.inspect(writeDocx(f('racine-temoin.docx'))).activeContent).toEqual([]);
  });
});

describe('M2R4-L-2 (b) : nombre d’éléments borné avant l’analyse des types et des dessins', () => {
  const MESSAGE = (part: string) => `Ce fichier ne peut pas être analysé : la partie ${part} contient plus de `;
  const many = '<a/>'.repeat(3_000_001);

  it('`[Content_Types].xml` de plus de 3 000 000 d’éléments (PPTX, XLSX, copie DOCX) : refus français, en temps borné', () => {
    const pptx = writeZip(f('types.pptx'), pptxEntries().map((e) => (e.name === '[Content_Types].xml' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('</Types>', `${many}</Types>`)) } : e)));
    const [e1, ms1] = timed(() => errorOf(() => pptxAdapter.inspect(pptx)));
    expect(e1).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(MESSAGE('[Content_Types].xml')) });
    const xlsx = writeXlsxFile(f('types.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), types: many });
    const [e2, ms2] = timed(() => errorOf(() => xlsxAdapter.inspect(xlsx)));
    expect(e2).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(MESSAGE('[Content_Types].xml')) });
    const docx = writeZip(f('types.docx'), zipEntries(writeDocx(f('types-base.docx'))).map((e) => ({ name: e.name, data: e.name === '[Content_Types].xml' ? Buffer.from(e.data.toString('utf8').replace('</Types>', `${many}</Types>`)) : e.data })));
    expect(errorOf(() => docxAdapter.anonymizedCopy(docx, f('types-copie.docx')))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(MESSAGE('[Content_Types].xml')) });
    // Seuil large (machine chargée) : sans la borne, l'analyse épuisait la mémoire en plus d'une minute.
    expect(Math.max(ms1, ms2)).toBeLessThan(scaledBound(5000));
  }, 60_000);

  it('la sélection des parties elle-même refuse les types trop grands, avant de les analyser (chemin de `ooxmlXmlParts`)', () => {
    const entries = [{ name: '[Content_Types].xml', data: Buffer.from(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${many}</Types>`) }];
    expect(errorOf(() => ooxmlXmlParts(entries))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(MESSAGE('[Content_Types].xml')) });
  });

  it('dessin d’un classeur (`{{x}}` puis plus de 3 000 000 d’éléments) : refus français à l’aperçu (chemin des dessins)', () => {
    const drawing = `${DECL}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing">{{x}}${many}</xdr:wsDr>`;
    const x = writeXlsxFile(f('dessin.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/drawings/drawing1.dat', data: drawing }] });
    const renamed = writeZip(f('dessin-2.xlsx'), zipEntries(x).map((e) => ({ name: e.name === 'xl/drawings/drawing1.dat' ? 'xl/drawings/drawing1.xml' : e.name, data: e.data })));
    const [e, ms] = timed(() => errorOf(() => xlsxAdapter.preview(renamed, { scalars: {}, lists: {} })));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(MESSAGE('xl/drawings/drawing1.xml')) });
    expect(ms).toBeLessThan(scaledBound(5000));
  }, 60_000);
});
