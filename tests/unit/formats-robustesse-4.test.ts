/**
 * Chantier L, relance 4 de la mission 2 — constats M2R3-L-1 à M2R3-L-9 et écart EC-49 de la revue du moment C
 * (`docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r3-L.md`) : essais T de la revue repris et inversés
 * (types XML au sens de la RFC 7303, images exclues en dernier recours, casse ASCII, contenu actif repéré par le type
 * de relation et le type déclaré pour DOCX, XLSX et PPTX, instruction de traitement, forme `c = "…"`, borne d'éléments),
 * et un test isolé par règle et par borne (M2R3-L-9).
 */
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { odtAdapter } from '../../src/backend/modules/documents/odt';
import { isXmlContentType, ooxmlMetadataParts, ooxmlXmlParts } from '../../src/backend/modules/documents/package';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { findIdentifyingMetadata } from '../../src/core/documents/library';
import { odfSpacesEstimate } from '../../src/core/documents/odf';
import { depthExceeds, parseXml, rawDepthExceeds, rawElementsExceed, rootElement } from '../../src/core/documents/xml';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { contentXml, readZipPart, writeOdt, writeZip, zipEntries } from '../fixtures/formats/odf-builder';
import { pptxEntries } from '../fixtures/formats/pptx-builder';
import { DECL, ic, model, R, row, S, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';

const dir = mkdtempSync(join(tmpdir(), 'formats-robustesse-4-'));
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
const flagged = (list: string[], part: string) => list.some((m) => m.includes(part));
const rewrite = (path: string, name: string, fn: (xml: string) => string) =>
  writeZip(path.replace(/(\.\w+)$/, '-b$1'), zipEntries(path).map((e) => (e.name === name ? { name: e.name, data: Buffer.from(fn(e.data.toString('utf8'))) } : { name: e.name, data: e.data })));

const DDE = `<c r="B1"><f>cmd|' /C calc'!A0</f><v>0</v></c>`;
const WS_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
const SLIDE_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const KELVIN = '\u212A';
const slide1 = () => pptxEntries().find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8');
const PROGRAM = slide1().replace('<p:cNvPr id="2" name="Titre 1"/>', '<p:cNvPr id="2" name="Titre 1"><a:hlinkClick r:id="" action="ppaction://program"/></p:cNvPr>');
const PRINTER = 'application/vnd.openxmlformats-officedocument.spreadsheetml.printerSettings';
const DEVMODE = Buffer.concat([Buffer.from('4d006900630072006f0073006f0066007400', 'hex'), Buffer.alloc(200, 1)]);
const OLE = Buffer.from('d0cf11e0a1b11ae1', 'hex');

describe('M2R3-L-1 : types XML au sens de la RFC 7303 (parties binaires « openxmlformats » jamais lues comme XML)', () => {
  it('types reconnus', () => {
    for (const t of ['application/xml', 'text/xml', 'TEXT/XML; charset=utf-8', WS_TYPE, 'application/vnd.ms-office.activeX+xml ; x=y']) expect(isXmlContentType(t), t).toBe(true);
    for (const t of [PRINTER, 'application/vnd.openxmlformats-officedocument.oleObject', 'application/vnd.openxmlformats-officedocument.obfuscatedFont', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream', 'application/xmlx']) {
      expect(isXmlContentType(t), t).toBe(false);
    }
  });

  it('T8a, T8d : réglages d’impression d’un classeur ou d’une présentation : ni contenu actif, ni partie illisible ; copie faite', () => {
    const sheetRels = `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdP" Type="${R}/printerSettings" Target="../printerSettings/printerSettings1.bin"/></Relationships>`;
    const x = writeXlsxFile(f('t8a.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}')), '<pageSetup paperSize="9" orientation="portrait" r:id="rIdP"/>'), types: `<Default Extension="bin" ContentType="${PRINTER}"/>`, extra: [{ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: sheetRels }, { name: 'xl/printerSettings/printerSettings1.bin', data: DEVMODE }] });
    const i = xlsxAdapter.inspect(x);
    expect(i.activeContent).toEqual([]);
    expect(i.unreadable).toEqual([]);
    expect(errorOf(() => xlsxAdapter.anonymizedCopy(x, f('t8a-copie.xlsx')))).toBeUndefined();
    const entries = pptxEntries({ extra: [{ name: 'ppt/printerSettings/printerSettings1.bin', text: DEVMODE }] }).map((e) =>
      e.name === '[Content_Types].xml' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('<Default Extension="xml"', '<Default Extension="bin" ContentType="application/vnd.openxmlformats-officedocument.presentationml.printerSettings"/><Default Extension="xml"')) } : e,
    );
    expect(pptxAdapter.inspect(writeZip(f('t8d.pptx'), entries)).activeContent).toEqual([]);
  });

  it('T8b, T8c : DOCX à classeur incorporé ou à police incorporée : aucune partie illisible, copie sans métadonnées faite (régression du DOCX corrigée)', () => {
    const inner = readFileSync(writeXlsxFile(f('t8b-inner.xlsx'), { sheet: sheetXml(row(1, ic('A1', '1'))) }));
    const docx = writeDocx(f('t8b.docx'));
    const d2 = writeZip(f('t8b-2.docx'), [
      ...zipEntries(docx).map((e) =>
        e.name === '[Content_Types].xml'
          ? { name: e.name, data: Buffer.from(e.data.toString('utf8').replace('<Default Extension="xml"', '<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/><Default Extension="xml"')) }
          : { name: e.name, data: e.data },
      ),
      { name: 'word/embeddings/Microsoft_Excel_Worksheet.xlsx', data: inner },
      { name: 'word/fonts/font1.odttf', data: Buffer.alloc(64, 0x9c) },
    ]);
    expect(docxAdapter.inspect(d2).unreadable).toEqual([]);
    expect(errorOf(() => docxAdapter.anonymizedCopy(d2, f('t8b-copie.docx')))).toBeUndefined();
  });

  it('un type `…+xml` sous un nom `.dat` (partie non lue par L) reste analysé ; Default en MAJUSCULES aussi (R17, R19)', () => {
    const renamed = (name: string, types: (t: string) => string) =>
      writeZip(
        f(name),
        pptxEntries({ slides: [PROGRAM] }).map((e) => {
          if (e.name === 'ppt/slides/slide1.xml') return { ...e, name: 'ppt/slides/slide1.dat' };
          if (e.name === 'ppt/slides/_rels/slide1.xml.rels') return { ...e, name: 'ppt/slides/_rels/slide1.dat.rels' };
          if (e.name === 'ppt/_rels/presentation.xml.rels' || e.name === 'ppt/notesSlides/_rels/notesSlide1.xml.rels') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('slides/slide1.xml', 'slides/slide1.dat')) };
          if (e.name === '[Content_Types].xml') return { ...e, data: Buffer.from(types(e.data.toString('utf8').replace(`<Override PartName="/ppt/slides/slide1.xml" ContentType="${SLIDE_TYPE}"/>`, ''))) };
          return e;
        }),
      );
    // Override : type XML sous un nom `.dat`.
    expect(pptxAdapter.inspect(renamed('dat-override.pptx', (t) => t.replace('</Types>', `<Override PartName="/ppt/slides/slide1.dat" ContentType="${SLIDE_TYPE}"/></Types>`))).activeContent).toEqual([expect.stringContaining('slide1.dat : ppaction://program')]);
    // Default de l'extension, en majuscules (la diapositive n'est pas lue par L : seul le Default la retient).
    expect(pptxAdapter.inspect(renamed('dat-default.pptx', (t) => t.replace('<Default Extension="xml"', `<Default Extension="DAT" ContentType="${SLIDE_TYPE}"/><Default Extension="xml"`))).activeContent).toEqual([expect.stringContaining('slide1.dat : ppaction://program')]);
    // Sans déclaration : non analysée (information).
    expect(pptxAdapter.inspect(renamed('dat-rien.pptx', (t) => t)).activeContent).toEqual([]);
  });
});

describe('M2R3-L-2 : image exclue seulement si aucune autre règle ne retient la partie ; casse ASCII', () => {
  it('T1a, T1b, T1e : feuille ou diapositive lue par L déclarée `image/png` (seule, ou en double dans les deux ordres) : analysée', () => {
    const one = (name: string, types: string) => xlsxAdapter.inspect(writeXlsxFile(f(name), { sheet: sheetXml(row(1, ic('A1', '{{projet}}') + DDE)), types })).activeContent;
    expect(one('t1a.xlsx', '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="image/png"/>')).toEqual([expect.stringContaining('xl/worksheets/sheet1.xml')]);
    expect(one('t1b-1.xlsx', `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${WS_TYPE}"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="image/png"/>`)).toEqual([expect.stringContaining('xl/worksheets/sheet1.xml')]);
    expect(one('t1b-2.xlsx', `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="image/png"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${WS_TYPE}"/>`)).toEqual([expect.stringContaining('xl/worksheets/sheet1.xml')]);
    const entries = pptxEntries({ slides: [PROGRAM] }).map((e) => (e.name === '[Content_Types].xml' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace(`<Override PartName="/ppt/slides/slide1.xml" ContentType="${SLIDE_TYPE}"/>`, '<Override PartName="/ppt/slides/slide1.xml" ContentType="image/png"/>')) } : e));
    expect(pptxAdapter.inspect(writeZip(f('t1e.pptx'), entries)).activeContent).toEqual([expect.stringContaining('ppt/slides/slide1.xml : ppaction://program')]);
  });

  it('T1c, T1d : noms comparés en casse ASCII seulement (signe kelvin, « É ») : la vraie partie reste analysée', () => {
    const types = `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${WS_TYPE}"/><Override PartName="/xl/wor${KELVIN}sheets/sheet1.xml" ContentType="image/png"/>`;
    const x = writeXlsxFile(f('t1c.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}') + DDE)), types });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual([expect.stringContaining('xl/worksheets/sheet1.xml')]);
    const entries = zipEntries(x).map((e) => ({ name: e.name, data: e.data }));
    expect(ooxmlXmlParts(entries, ['xl/worksheets/sheet1.xml'])('xl/worksheets/sheet1.xml')).toBe(true);
    const slides = pptxEntries({ slides: [PROGRAM] }).map((e) => {
      if (e.name === 'ppt/slides/slide1.xml') return { ...e, name: 'ppt/slides/diapoé.xml' };
      if (e.name === 'ppt/slides/_rels/slide1.xml.rels') return { ...e, name: 'ppt/slides/_rels/diapoé.xml.rels' };
      if (e.name === 'ppt/_rels/presentation.xml.rels' || e.name === 'ppt/notesSlides/_rels/notesSlide1.xml.rels') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('slides/slide1.xml', 'slides/diapoé.xml')) };
      if (e.name === '[Content_Types].xml') return { ...e, data: Buffer.from(e.data.toString('utf8').replace(`<Override PartName="/ppt/slides/slide1.xml" ContentType="${SLIDE_TYPE}"/>`, `<Override PartName="/ppt/slides/diapoé.xml" ContentType="${SLIDE_TYPE}"/><Override PartName="/ppt/slides/diapoÉ.xml" ContentType="image/png"/>`)) };
      return e;
    });
    expect(pptxAdapter.inspect(writeZip(f('t1d.pptx'), slides)).activeContent).toEqual([expect.stringContaining('diapoé.xml : ppaction://program')]);
  });

  it('un Override non XML dont le nom ne diffère que par une lettre non ASCII (signe kelvin) ne masque pas le Default XML d’une autre partie', () => {
    const entries = pptxEntries({ slides: [PROGRAM] }).map((e) => {
      if (e.name === 'ppt/slides/slide1.xml') return { ...e, name: 'ppt/slides/k.dat' };
      if (e.name === 'ppt/slides/_rels/slide1.xml.rels') return { ...e, name: 'ppt/slides/_rels/k.dat.rels' };
      if (e.name === 'ppt/_rels/presentation.xml.rels' || e.name === 'ppt/notesSlides/_rels/notesSlide1.xml.rels') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('slides/slide1.xml', 'slides/k.dat')) };
      if (e.name === '[Content_Types].xml') {
        const t = e.data.toString('utf8').replace(`<Override PartName="/ppt/slides/slide1.xml" ContentType="${SLIDE_TYPE}"/>`, `<Override PartName="/ppt/slides/${KELVIN}.dat" ContentType="image/png"/>`);
        return { ...e, data: Buffer.from(t.replace('<Default Extension="xml"', `<Default Extension="dat" ContentType="${SLIDE_TYPE}"/><Default Extension="xml"`)) };
      }
      return e;
    });
    expect(pptxAdapter.inspect(writeZip(f('kelvin.pptx'), entries)).activeContent).toEqual([expect.stringContaining('ppt/slides/k.dat : ppaction://program')]);
  });

  it('T1f : Default `rels` → `image/png` : les relations restent analysées (objet lié externe signalé)', () => {
    const sheetRels = `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdO" Type="${R}/oleObject" Target="file:///C:/x/objet.bin" TargetMode="External"/></Relationships>`;
    const x = writeXlsxFile(f('t1f.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: sheetRels }] });
    const y = rewrite(x, '[Content_Types].xml', (t) => t.replace('<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>', '<Default Extension="rels" ContentType="image/png"/>'));
    expect(xlsxAdapter.inspect(y).activeContent).toEqual([expect.stringContaining('objet lié')]);
  });

  it('image déclarée comme telle, non retenue par une autre règle : jamais analysée (S17 conservé, mutation T7)', () => {
    const svg = `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "b">]><svg xmlns="http://www.w3.org/2000/svg"/>`;
    const entries = pptxEntries({ extra: [{ name: 'ppt/media/image9.svg', text: Buffer.from(svg) }] }).map((e) =>
      e.name === '[Content_Types].xml' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('<Default Extension="xml"', '<Override PartName="/ppt/media/image9.svg" ContentType="image/svg+xml"/><Default Extension="xml"')) } : e,
    );
    const i = pptxAdapter.inspect(writeZip(f('svg.pptx'), entries));
    expect(i.activeContent).toEqual([]);
    expect(i.unreadable).toEqual([]);
  });
});

describe('M2R3-L-3 : contenu actif repéré par le type de relation et le type déclaré, quel que soit le chemin', () => {
  const XM = 'http://schemas.microsoft.com/office/excel/2006/main';
  const macrosheet = `${DECL}<xm:macrosheet xmlns="${S}" xmlns:xm="${XM}"><sheetData><row r="1"><c r="A1"><f>EXEC("calc.exe")</f></c></row></sheetData></xm:macrosheet>`;
  const withMacro = (name: string, entry: string, declared = true) =>
    writeXlsxFile(f(name), {
      sheet: sheetXml(row(1, ic('A1', '{{projet}}'))),
      workbook: `${DECL}<workbook xmlns="${S}" xmlns:r="${R}"><workbookPr/><sheets><sheet name="Note" sheetId="1" r:id="rId1"/><sheet name="Macro1" sheetId="2" r:id="rIdM"/></sheets></workbook>`,
      rels: `<Relationship Id="rIdM" Type="http://schemas.microsoft.com/office/2006/relationships/xlMacrosheet" Target="${entry.replace(/^xl\//, '')}"/>`,
      types: declared ? `<Override PartName="/${entry}" ContentType="application/vnd.ms-excel.macrosheet+xml"/>` : '',
      extra: [{ name: entry, data: macrosheet }],
    });

  it('T3a : feuille de macros Excel 4.0 rangée sous `xl/worksheets/` : signalée (par la relation, et par le type déclaré)', () => {
    expect(xlsxAdapter.inspect(withMacro('t3a.xlsx', 'xl/worksheets/sheet2.xml')).activeContent).toEqual(expect.arrayContaining(['Feuille de macros Excel 4.0 (xl/worksheets/sheet2.xml) : du code que le tableur peut exécuter.']));
    expect(xlsxAdapter.inspect(withMacro('t3a-rel.xlsx', 'xl/worksheets/sheet2.xml', false)).activeContent).toEqual(expect.arrayContaining(['Feuille de macros Excel 4.0 (xl/worksheets/sheet2.xml) : du code que le tableur peut exécuter.']));
  });

  it('feuille de macros repérée par son seul type déclaré (partie ni lue par L ni désignée par une relation)', () => {
    const x = writeXlsxFile(f('t3a-type.xlsx'), {
      sheet: sheetXml(row(1, ic('A1', '{{projet}}'))),
      types: '<Override PartName="/xl/autres/m.xml" ContentType="application/vnd.ms-excel.macrosheet+xml"/>',
      extra: [{ name: 'xl/autres/m.xml', data: macrosheet }],
    });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual(['Feuille de macros Excel 4.0 (xl/autres/m.xml) : du code que le tableur peut exécuter.']);
  });

  it('T3b : objet OLE incorporé hors de `embeddings/` (relation interne `oleObject` ou `package`) : signalé en PPTX, XLSX et DOCX', () => {
    const pptx = writeZip(
      f('t3b.pptx'),
      pptxEntries({ extra: [{ name: 'ppt/objets/oleObject1.bin', text: OLE }] }).map((e) => {
        if (e.name === 'ppt/slides/_rels/slide1.xml.rels') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('</Relationships>', `<Relationship Id="rIdOle" Type="${R}/oleObject" Target="../objets/oleObject1.bin"/></Relationships>`)) };
        if (e.name === '[Content_Types].xml') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('<Default Extension="xml"', '<Default Extension="bin" ContentType="application/vnd.openxmlformats-officedocument.oleObject"/><Default Extension="xml"')) };
        return e;
      }),
    );
    expect(pptxAdapter.inspect(pptx).activeContent).toEqual(['Objet incorporé (ppt/objets/oleObject1.bin) : il peut contenir un programme ou un autre fichier.']);
    const sheetRels = `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdOle" Type="${R}/package" Target="../objets/classeur.xlsx"/></Relationships>`;
    const xlsx = writeXlsxFile(f('t3b.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: sheetRels }, { name: 'xl/objets/classeur.xlsx', data: OLE }] });
    expect(xlsxAdapter.inspect(xlsx).activeContent).toEqual(['Objet incorporé (xl/objets/classeur.xlsx) : il peut contenir un programme ou un autre fichier.']);
    // DOCX : par le type déclaré (Override `oleObject`), sans relation.
    const docx = writeDocx(f('t3b.docx'), undefined, undefined, [{ name: 'word/objets/oleObject1.bin', text: 'x' }]);
    const d2 = rewrite(docx, '[Content_Types].xml', (t) => t.replace('</Types>', '<Override PartName="/word/objets/oleObject1.bin" ContentType="application/vnd.openxmlformats-officedocument.oleObject"/></Types>'));
    expect(docxAdapter.inspect(d2).activeContent).toEqual(['Objet incorporé (word/objets/oleObject1.bin) : il peut contenir un programme ou un autre fichier.']);
  });

  it('T3c : contrôle ActiveX hors de `activeX/` (relation `control`) ; projet de macros hors du nom usuel (relation `vbaProject`) : signalés', () => {
    const ax = `${DECL}<ax:ocx xmlns:ax="http://schemas.microsoft.com/office/2006/activeX" ax:classid="{8BD21D40-EC42-11CE-9E0D-00AA006002F3}" ax:persistence="persistStorage"/>`;
    const sheetRels = `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdC" Type="${R}/control" Target="../controles/c1.xml"/></Relationships>`;
    const x = writeXlsxFile(f('t3c.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}')), '<controls><control shapeId="1025" r:id="rIdC" name="CommandButton1"/></controls>'), extra: [{ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: sheetRels }, { name: 'xl/controles/c1.xml', data: ax }] });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual(['Contrôle ActiveX (xl/controles/c1.xml).']);
    const docRels = (t: string) => t.replace('</Relationships>', '<Relationship Id="rIdV" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="code/projet.bin"/></Relationships>');
    const docx = writeDocx(f('t3c.docx'), undefined, undefined, [{ name: 'word/code/projet.bin', text: 'x' }]);
    const d2 = rewrite(docx, 'word/_rels/document.xml.rels', docRels);
    expect(docxAdapter.inspect(d2).activeContent).toEqual(['Macros (word/code/projet.bin) : du code que l’application qui ouvre le fichier peut exécuter.']);
  });
});

describe('M2R3-L-5, M2R3-L-6, EC-49 : profondeur, estimation des espaces, nombre d’éléments', () => {
  it('instruction de traitement : sautée jusqu’à `?>`, comme l’analyseur (T4a)', () => {
    const N = 20_000;
    for (const xml of [`<a><?x "?>${'<b>'.repeat(N)}${'</b>'.repeat(N)}</a>`, `<a><?x ${'</b>'.repeat(N)}?>${'<b>'.repeat(N)}${'</b>'.repeat(N)}</a>`]) {
      expect(depthExceeds(rootElement(parseXml(xml)))).toBe(true);
      expect(rawDepthExceeds(xml)).toBe(true);
    }
  });

  it('feuille de 300 cellules auto-fermantes : acceptée (les balises `/>` ne comptent pas en profondeur, mutation T30)', () => {
    const cells = Array.from({ length: 300 }, (_, i) => `<c r="${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26) + 2}" s="0"/>`).join('');
    const x = writeXlsxFile(f('autofermantes.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}')) + `<row r="2">${cells}</row>`) });
    expect(errorOf(() => xlsxAdapter.inspect(x))).toBeUndefined();
    expect(rawDepthExceeds(`<a>${'<b/>'.repeat(1000)}</a>`)).toBe(false);
  });

  it('en-tête de page profond derrière une instruction de traitement : message de profondeur (plus d’erreur de pile)', () => {
    const deep = `<?x "?>${'<ext>'.repeat(20_000)}${'</ext>'.repeat(20_000)}`;
    const x = writeXlsxFile(f('pi.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}')), `<headerFooter><oddHeader>a</oddHeader>${deep}</headerFooter>`) });
    for (const run of [() => xlsxAdapter.inspect(x), () => xlsxAdapter.preview(x, model({ projet: 'P' }))]) {
      const e = errorOf(run);
      expect(e?.code).toBe('VALIDATION');
      expect(`${e?.message} ${JSON.stringify(e?.details)}`).toContain('imbriqués sur plus de 256 niveaux');
      expect(JSON.stringify(e?.details ?? '')).not.toContain('Maximum call stack');
    }
  });

  it('estimation des espaces : forme `c = "1000"` (espaces autour de `=`) comptée ; refus avant l’analyse', () => {
    expect(odfSpacesEstimate('<text:s text:c = "1000"/><text:s text:c=\'7\'/><text:s text:c\n=\n"3"/>')).toBe(1010);
    expect(odfSpacesEstimate('<table:covered-table-cell/><text:s/>')).toBe(0);
    const para = `<text:p>${'<text:s text:c = "1000"/>'.repeat(1000)}</text:p>`;
    const t = writeOdt(f('espaces.odt'), { content: contentXml(`<office:text>${para.repeat(21)}</office:text>`) });
    expect(errorOf(() => odtAdapter.inspect(t))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Texte trop long') });
  });

  it('EC-49 : partie de plus de 2 000 000 de nœuds (DOCX, ODT) : refus français avant l’analyse', () => {
    expect(rawElementsExceed('<a/>'.repeat(10), 9)).toBe(true);
    expect(rawElementsExceed('<a/></b><!-- x --><?p?>'.repeat(3), 3)).toBe(false);
    const docx = writeDocx(f('noeuds.docx'), `<w:p><w:r><w:t>{{projet}}</w:t></w:r></w:p>${'<w:p/>'.repeat(3_000_001)}`);
    expect(errorOf(() => docxAdapter.inspect(docx))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/word\/document\.xml contient plus de 2.000.000 nœuds XML/u) });
    const odt = writeOdt(f('noeuds.odt'), { content: contentXml(`<office:text><text:p>{{projet}}</text:p>${'<text:p/>'.repeat(3_000_001)}</office:text>`) });
    expect(errorOf(() => odtAdapter.inspect(odt))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/content\.xml contient plus de 2.000.000 nœuds XML/u) });
    // Aperçu : même refus, dès la lecture du paquet (budget de nœuds, avant toute analyse).
    expect(errorOf(() => docxAdapter.preview(docx, model({ projet: 'P' })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/word\/document\.xml contient plus de 2.000.000 nœuds XML/u) });
    expect(errorOf(() => odtAdapter.preview(odt, model({ projet: 'P' })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/content\.xml contient plus de 2.000.000 nœuds XML/u) });
  }, 60_000);
});

describe('M2R3-L-9 : un exemple isolé par mot du filtre des métadonnées ; sélection des métadonnées DOCX et PPTX', () => {
  const WORDS = ['creator', 'lastModifiedBy', 'Company', 'Manager', 'Template', 'HyperlinkBase', 'printed-by', 'user-defined', 'property', 'author', 'initials', 'userId', 'providerId', 'displayName', 'userName', 'userInfo', 'absPath'];
  const CASES: [string, string, string][] = [
    ['creator', 'docProps/core.xml', '<cp:coreProperties xmlns:cp="c" xmlns:dc="d"><dc:creator>A</dc:creator></cp:coreProperties>'],
    ['lastModifiedBy', 'docProps/core.xml', '<cp:coreProperties xmlns:cp="c"><cp:lastModifiedBy>B</cp:lastModifiedBy></cp:coreProperties>'],
    ['Company', 'docProps/app.xml', '<Properties><Company>C</Company></Properties>'],
    ['Manager', 'docProps/app.xml', '<Properties><Manager>M</Manager></Properties>'],
    ['Template', 'docProps/app.xml', '<Properties><Template>T.dotx</Template></Properties>'],
    ['HyperlinkBase', 'docProps/app.xml', '<Properties><HyperlinkBase>H</HyperlinkBase></Properties>'],
    ['printed-by', 'meta.xml', '<office:document-meta><office:meta><meta:printed-by>P</meta:printed-by></office:meta></office:document-meta>'],
    ['user-defined', 'meta.xml', '<office:document-meta><office:meta><meta:user-defined meta:name="N">V</meta:user-defined></office:meta></office:document-meta>'],
    ['property', 'docProps/custom.xml', '<Properties><property name="N"><vt:lpwstr xmlns:vt="v">X</vt:lpwstr></property></Properties>'],
    ['author', 'xl/comments1.xml', '<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><authors><author>Jeanne</author></authors></comments>'],
    ['initials', 'word/comments.xml', '<w:comments><w:comment w:initials="CM"/></w:comments>'],
    ['userId', 'word/people.xml', '<w15:people><w15:person w15:userId="U"/></w15:people>'],
    ['providerId', 'word/people.xml', '<w15:people><w15:person w15:providerId="P"/></w15:people>'],
    ['displayName', 'xl/persons/person.xml', '<personList><person displayName="D"/></personList>'],
    ['userName', 'xl/workbook.xml', '<workbook><fileSharing userName="U"/></workbook>'],
    ['userInfo', 'xl/revisions/userNames.xml', '<users><userInfo name="N"/></users>'],
    ['absPath', 'xl/workbook.xml', '<workbook><x15ac:absPath url="C:\\Users\\u\\" xmlns:x15ac="z"/></workbook>'],
  ];
  it.each(CASES)('%s : relevé, et seul mot du filtre présent dans l’exemple', (word, part, xml) => {
    expect(WORDS.filter((w) => xml.toLowerCase().includes(w.toLowerCase()))).toEqual([word]);
    expect(findIdentifyingMetadata(part, xml).length).toBeGreaterThan(0);
  });

  it('DOCX et PPTX : `docProps/core.dat` déclaré « propriétés principales » relevé et retiré (T24, T25) ; relations exclues des métadonnées (T26)', () => {
    const core = `${DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Jeanne Martin</dc:creator></cp:coreProperties>`;
    const declare = (t: string) => t.replace('</Types>', '<Override PartName="/docProps/core.dat" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
    const docx = rewrite(writeDocx(f('meta.docx'), undefined, undefined, [{ name: 'docProps/core.dat', text: core }]), '[Content_Types].xml', declare);
    expect(docxAdapter.inspect(docx).identifying).toContain('Auteur : Jeanne Martin');
    docxAdapter.anonymizedCopy(docx, f('meta-copie.docx'));
    expect(readZipPart(f('meta-copie.docx'), 'docProps/core.dat')).not.toContain('Jeanne Martin');
    const pptx = writeZip(f('meta.pptx'), pptxEntries({ extra: [{ name: 'docProps/core.dat', text: Buffer.from(core) }] }).map((e) => (e.name === '[Content_Types].xml' ? { ...e, data: Buffer.from(declare(e.data.toString('utf8'))) } : e)));
    expect(pptxAdapter.inspect(pptx).identifying).toContain('Auteur : Jeanne Martin');
    const entries = zipEntries(docx).map((e) => ({ name: e.name, data: e.data }));
    expect(ooxmlXmlParts(entries)('word/_rels/document.xml.rels')).toBe(true);
    expect(ooxmlMetadataParts(entries)('word/_rels/document.xml.rels')).toBe(false);
    expect(ooxmlMetadataParts(entries)('docProps/core.dat')).toBe(true);
  });

  it('DOCX : partie de propriétés profonde lue par la recherche des métadonnées : refus de profondeur (R24)', () => {
    const deep = `<Properties><Company>C</Company>${'<x>'.repeat(20_000)}${'</x>'.repeat(20_000)}</Properties>`;
    const docx = writeDocx(f('profond.docx'), undefined, undefined, [{ name: 'docProps/app.xml', text: deep }]);
    expect(errorOf(() => docxAdapter.inspect(docx))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('docProps/app.xml contient des éléments imbriqués sur plus de 256 niveaux') });
  });
});
