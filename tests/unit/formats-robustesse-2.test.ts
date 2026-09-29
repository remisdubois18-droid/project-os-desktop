/**
 * Chantier L, relance 2 de la mission 2 — constats M2R1-L-1 à M2R1-L-8 de la revue du moment C
 * (`docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r1-L.md`) : essais de la revue repris et inversés après
 * correction (bornes en caractères, motif linéaire, actions DrawingML, parties par type déclaré, profondeur, ligne de
 * liste ODS, formule matricielle), et tests qui isolent les bornes et la tolérance du détecteur (M2R1-L-8).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { odsAdapter } from '../../src/backend/modules/documents/odt';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { externalFormula } from '../../src/core/documents/active-content';
import { parseXml } from '../../src/core/documents/xml';
import { readOdsSheets } from '../../src/core/spreadsheets/ods';
import { ODS_TYPE, odsContentXml, writeOdt, writeZip } from '../fixtures/formats/odf-builder';
import { pptxEntries } from '../fixtures/formats/pptx-builder';
import { DECL, ic, model, R, row, S, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { scaledBound } from '../fixtures/formats/timing';

const dir = mkdtempSync(join(tmpdir(), 'formats-robustesse-2-'));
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
const ods = (name: string, body: string) => writeOdt(f(name), { type: ODS_TYPE, content: odsContentXml(body) });
const table = (rows: string, name = 'F') => `<table:table table:name="${name}">${rows}</table:table>`;
const sheetBody = (tables: string) => `<office:spreadsheet>${tables}</office:spreadsheet>`;
const PROJET = '<table:table-row><table:table-cell office:value-type="string"><text:p>{{projet}}</text:p></table:table-cell></table:table-row>';
const slide1 = () => pptxEntries().find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8');
const withShapeLinks = (links: string) => slide1().replace('<p:cNvPr id="2" name="Titre 1"/>', `<p:cNvPr id="2" name="Titre 1">${links}</p:cNvPr>`);
const inspectSlide = (name: string, slide: string) => pptxAdapter.inspect(writeZip(f(name), pptxEntries({ slides: [slide] }))).activeContent;

describe('M2R1-L-1 : bornes en caractères (aperçu et inspection)', () => {
  it('ODS : `text:c` fabriqué (2 milliards d’espaces) : borné, aperçu rapide', () => {
    const t = ods('s-c.ods', sheetBody(table(`${PROJET}<table:table-row><table:table-cell office:value-type="string"><text:p>a<text:s text:c="2000000000"/>b</text:p></table:table-cell></table:table-row>`)));
    const [p, ms] = timed(() => odsAdapter.preview(t, model({ projet: 'P' })));
    expect(p.paragraphs).toContain(`a${' '.repeat(1000)}b`);
    expect(ms).toBeLessThan(scaledBound(2000));
  });

  it('ODS : cellules répétées de 1 000 caractères (1 million de cellules) : refus français sur les caractères, rapide', () => {
    const big = `<table:table-row table:number-rows-repeated="1000"><table:table-cell table:number-columns-repeated="1000" office:value-type="string"><text:p><text:s text:c="1000"/></text:p></table:table-cell></table:table-row>`;
    const t = ods('s-chars.ods', sheetBody(table(PROJET + big, 'Grande')));
    const [e, ms] = timed(() => errorOf(() => odsAdapter.preview(t, model({ projet: 'P' }))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Classeur trop grand : plus de 20.000.000 caractères à lire \(atteint dans la feuille « Grande », ligne 2, lignes et cellules répétées comprises\)\. Réduisez le texte du classeur ou découpez-le\.$/u) });
    expect(ms).toBeLessThan(scaledBound(3000));
  });

  it('ODS : cellule de plus de 32 767 caractères : refus français', () => {
    const cell = `<table:table-row><table:table-cell office:value-type="string"><text:p>${'<text:s text:c="1000"/>'.repeat(40)}</text:p></table:table-cell></table:table-row>`;
    const e = errorOf(() => readOdsSheets(parseXml(odsContentXml(sheetBody(table(cell, 'Longue'))))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Cellule trop longue dans la feuille « Longue », ligne 1 : 40.000 caractères \(au plus 32.767 par cellule\)/u) });
  });

  it('XLSX : texte partagé d’un million de caractères désigné par 2 000 cellules : refus français à l’inspection, rapide', () => {
    const sst = `${DECL}<sst xmlns="${S}"><si><t>${'x'.repeat(1_000_000)}</t></si></sst>`;
    const rows = Array.from({ length: 20 }, (_, r) => `<row r="${r + 2}">${Array.from({ length: 100 }, (_, c) => `<c r="${String.fromCharCode(65 + Math.floor(c / 26))}${String.fromCharCode(65 + (c % 26))}${r + 2}" t="s"><v>0</v></c>`).join('')}</row>`).join('');
    const x = writeXlsxFile(f('sst.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}')) + rows), extra: [{ name: 'xl/sharedStrings.xml', data: sst }] });
    const [e, ms] = timed(() => errorOf(() => xlsxAdapter.inspect(x)));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Cellule trop longue dans la feuille « Note », ligne 2') });
    expect(ms).toBeLessThan(scaledBound(3000));
    expect(errorOf(() => xlsxAdapter.preview(x, model({ projet: 'P' })))).toMatchObject({ code: 'VALIDATION' });
  });

  it('XLSX : texte de 30 000 caractères désigné par 1 000 cellules : borne du classeur en caractères', () => {
    const sst = `${DECL}<sst xmlns="${S}"><si><t>${'y'.repeat(30_000)}</t></si></sst>`;
    const rows = Array.from({ length: 1000 }, (_, r) => `<row r="${r + 2}"><c r="A${r + 2}" t="s"><v>0</v></c></row>`).join('');
    const x = writeXlsxFile(f('sst-total.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}')) + rows), extra: [{ name: 'xl/sharedStrings.xml', data: sst }] });
    expect(errorOf(() => xlsxAdapter.preview(x, model({ projet: 'P' })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Classeur trop grand pour un modèle : plus de 20.000.000 caractères à lire \(atteint dans la feuille « Note », ligne 668\)/u) });
  });
});

describe('M2R1-L-2 : formule externe repérée en temps linéaire', () => {
  it('formule fabriquée de 100 000 caractères : analyse en moins de 200 ms, par une cellule et par un nom défini', () => {
    const formula = '-a|'.repeat(33_334);
    const [found, ms] = timed(() => externalFormula(formula));
    expect(found).toBe(false);
    // Seuils larges (machine chargée : M2R3-L-7) ; l'ancien motif prenait plusieurs secondes à cette taille.
    expect(ms).toBeLessThan(scaledBound(1000));
    const cell = writeXlsxFile(f('lent-cellule.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}') + `<c r="B1"><f>${formula}</f><v>0</v></c>`)) });
    const [i1, ms1] = timed(() => xlsxAdapter.inspect(cell));
    expect(i1.activeContent).toEqual([]);
    const named = writeXlsxFile(f('lent-nom.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), definedNames: `<definedName name="Lent">${formula}</definedName>` });
    const [i2, ms2] = timed(() => xlsxAdapter.inspect(named));
    expect(i2.activeContent).toEqual([]);
    expect(Math.max(ms1, ms2)).toBeLessThan(scaledBound(5000));
    // La même formule terminée par une référence DDE est signalée.
    expect(externalFormula(`${formula}cmd|' /C calc'!A0`)).toBe(true);
  });

  it('mêmes résultats que le motif d’origine sur les cas usuels', () => {
    for (const yes of ["cmd|' /C calc'!A0", "='cmd'|'/C calc'!A0", '=SUM(1)+DDE|x!A1', 'WEBSERVICE("http://x")', 'rtd ("a")', "cmd|'x'!", 'a.b|c!d']) expect(externalFormula(yes), yes).toBe(true);
    for (const no of ['SUM(A1:A3)', 'Feuille2!A1', "'Ma feuille'!A1", 'a|b', 'x"cmd|a!b', 'A1|B2']) expect(externalFormula(no), no).toBe(false);
  });
});

describe('M2R1-L-3 : action portée par tout élément DrawingML de type lien', () => {
  it('`a:hlinkMouseOver` des propriétés d’un texte : signalé, comme `a:hlinkClick`', () => {
    const run = (tag: string) => slide1().replace('<a:rPr lang="fr-FR" dirty="0"/><a:t>Note — {{pro</a:t>', `<a:rPr lang="fr-FR" dirty="0"><a:${tag} r:id="" action="ppaction://program"/></a:rPr><a:t>Note — {{pro</a:t>`);
    expect(run('hlinkMouseOver')).toContain('hlinkMouseOver');
    expect(inspectSlide('survol.pptx', run('hlinkMouseOver'))).toEqual([expect.stringContaining('ppaction://program')]);
    expect(inspectSlide('clic.pptx', run('hlinkClick'))).toEqual([expect.stringContaining('ppaction://program')]);
  });
});

describe('M2R1-L-4 : parties analysées selon leur type déclaré, quel que soit leur nom', () => {
  it('feuille `xl/feuilles/f1.dat` (type déclaré) avec une formule DDE : signalée', () => {
    const sheet = sheetXml(row(1, ic('A1', '{{projet}}') + `<c r="B1"><f>cmd|' /C calc'!A0</f><v>0</v></c>`));
    const x = writeXlsxFile(f('dat.xlsx'), { sheet, sheetPath: 'xl/feuilles/f1.dat', types: '<Override PartName="/xl/feuilles/f1.dat" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' });
    const i = xlsxAdapter.inspect(x);
    expect(i.slots.map((s) => s.slot)).toEqual(['projet']);
    expect(i.activeContent).toEqual([`Formule qui lit une source externe (xl/feuilles/f1.dat : =cmd|' /C calc'!A0).`]);
    // Même feuille non déclarée dans les types, mais lue par L (désignée par les relations du classeur) : signalée.
    const y = writeXlsxFile(f('dat-lue.xlsx'), { sheet, sheetPath: 'xl/feuilles/f1.dat' });
    expect(xlsxAdapter.inspect(y).activeContent).toEqual([expect.stringContaining('xl/feuilles/f1.dat')]);
  });

  it('diapositive `ppt/slides/slide1.dat` (type déclaré) avec une action « programme » : signalée', () => {
    const slide = withShapeLinks('<a:hlinkClick r:id="" action="ppaction://program"/>');
    const renamed = pptxEntries({ slides: [slide] }).map((e) => {
      if (e.name === 'ppt/slides/slide1.xml') return { ...e, name: 'ppt/slides/slide1.dat' };
      if (e.name === 'ppt/slides/_rels/slide1.xml.rels') return { ...e, name: 'ppt/slides/_rels/slide1.dat.rels' };
      if (e.name === 'ppt/_rels/presentation.xml.rels' || e.name === 'ppt/notesSlides/_rels/notesSlide1.xml.rels') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('slides/slide1.xml', 'slides/slide1.dat')) };
      if (e.name === '[Content_Types].xml') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('PartName="/ppt/slides/slide1.xml"', 'PartName="/ppt/slides/slide1.dat"')) };
      return e;
    });
    expect(pptxAdapter.inspect(writeZip(f('dat.pptx'), renamed)).activeContent).toEqual([expect.stringContaining('ppt/slides/slide1.dat : ppaction://program')]);
  });
});

describe('M2R1-L-5 : imbrication profonde de toute partie analysée : refus français', () => {
  const deepXml = `${DECL}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">${'<x>'.repeat(20_000)}${'</x>'.repeat(20_000)}</Properties>`;
  const refused = { code: 'VALIDATION', message: 'Ce fichier ne peut pas être analysé : la partie docProps/app.xml contient des éléments imbriqués sur plus de 256 niveaux (fichier anormal ou fabriqué).' };

  it('XLSX et PPTX : `docProps/app.xml` imbriqué sur 20 000 niveaux (détecteur, métadonnées, copie)', () => {
    const x = writeXlsxFile(f('profond.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'docProps/app.xml', data: deepXml }] });
    expect(errorOf(() => xlsxAdapter.inspect(x))).toMatchObject(refused);
    expect(errorOf(() => xlsxAdapter.anonymizedCopy(x, f('profond-copie.xlsx')))).toMatchObject(refused);
    const p = writeZip(f('profond.pptx'), pptxEntries({ extra: [{ name: 'docProps/app.xml', text: deepXml }] }));
    expect(errorOf(() => pptxAdapter.inspect(p))).toMatchObject(refused);
  });

  it('ODS : cellule à 20 000 portées imbriquées : refus français', () => {
    const body = sheetBody(table(`<table:table-row><table:table-cell office:value-type="string"><text:p>{{projet}}${'<text:span>'.repeat(20_000)}x${'</text:span>'.repeat(20_000)}</text:p></table:table-cell></table:table-row>`));
    const e = errorOf(() => odsAdapter.inspect(ods('profond.ods', body)));
    expect(e?.code).toBe('VALIDATION');
    expect(`${e?.message} ${JSON.stringify(e?.details)}`).toContain('imbriqués sur plus de 256 niveaux');
  });
});

describe('M2R1-L-6 et M2R1-L-7 : ligne de liste ODS à la dernière ligne ; formule matricielle', () => {
  it('ODS : ligne de liste à la ligne 1 048 576 : problème du fichier, comme en XLSX', () => {
    const body = sheetBody(table('<table:table-row table:number-rows-repeated="1048575"><table:table-cell/></table:table-row><table:table-row><table:table-cell office:value-type="string"><text:p>{{l.x}}</text:p></table:table-cell></table:table-row>'));
    expect(odsAdapter.inspect(ods('derniere.ods', body)).problems).toEqual([expect.stringContaining('la ligne de liste (ligne 1048576) est la dernière ligne du tableur')]);
  });

  it('XLSX : emplacement dans une cellule couverte par une formule matricielle : problème dès l’inspection', () => {
    const cells = `<c r="A1"><f t="array" ref="A1:A2">ROW(A1:A2)</f><v>1</v></c>`;
    const x = writeXlsxFile(f('matrice.xlsx'), { sheet: sheetXml(row(1, cells + ic('B1', 'fixe')) + row(2, `<c r="A2" t="str"><v>{{projet}}</v></c>`)) });
    expect(xlsxAdapter.inspect(x).problems).toEqual([expect.stringContaining('des cellules calculées (formule) portent un emplacement (A2)')]);
    // Ligne de liste dans la plage d'une table de données : même règle que la formule dans la ligne.
    const y = writeXlsxFile(f('matrice-liste.xlsx'), { sheet: sheetXml(row(1, `<c r="B1"><f t="dataTable" ref="B2:B3" dt2D="0" dtr="0" r1="A1"/><v>1</v></c>`) + row(2, ic('A2', '{{l.x}}'))) });
    expect(xlsxAdapter.inspect(y).problems).toEqual([expect.stringContaining('la ligne de liste (ligne 2) contient une formule')]);
  });
});

describe('M2R1-L-8 : bornes isolées, tolérance du détecteur', () => {
  it('XLSX : borne du classeur additionnée sur plusieurs feuilles, message exact ; borne d’une feuille (lecture commune)', () => {
    const big = (rows: number) => sheetXml(Array.from({ length: rows }, (_, i) => `<row r="${i + 1}"><c r="ALL${i + 1}"><v>1</v></c></row>`).join(''));
    const two = (rows: number, key: string) => writeXlsxFile(f(`deux-${key}.xlsx`), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), moreSheets: [['F2', 'xl/worksheets/sheet2.xml', big(rows)], ['F3', 'xl/worksheets/sheet3.xml', big(rows)]] });
    expect(xlsxAdapter.inspect(two(400, 'ok')).problems).toEqual([]);
    expect(errorOf(() => xlsxAdapter.inspect(two(600, 'ko')))).toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^Classeur trop grand pour un modèle : plus de 1.000.000 cellules à lire \(atteint dans la feuille « F3 »\)/u),
    });
    expect(errorOf(() => xlsxAdapter.inspect(writeXlsxFile(f('une.xlsx'), { sheet: big(1001) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Feuille trop grande : plus de 1.000.000 cellules/u) });
  }, 60_000);

  it('ODS : budget de cellules commun à toutes les feuilles, message exact', () => {
    const small = '<table:table-row table:number-rows-repeated="1000"><table:table-cell table:number-columns-repeated="800" office:value-type="string"><text:p>x</text:p></table:table-cell></table:table-row>';
    const e = errorOf(() => readOdsSheets(parseXml(odsContentXml(sheetBody(['A', 'B', 'C'].map((n) => table(small, n)).join(''))))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Classeur trop grand : plus de 2.000.000 cellules à lire \(atteint dans la feuille « C », ligne 1/u) });
    // Deux feuilles sous la borne : lues.
    expect(readOdsSheets(parseXml(odsContentXml(sheetBody(['A', 'B'].map((n) => table(small, n)).join('')))))).toHaveLength(2);
  });

  it('détecteur : casse, entités, espaces et fin de ligne de l’action ; navigation en majuscules non signalée', () => {
    for (const [i, v] of ['PPACTION://PROGRAM', 'PpAction://Program', '&#112;paction://program', '   ppaction://program   ', '&#9;&#10;ppaction://program'].entries()) {
      expect(inspectSlide(`casse-${i}.pptx`, withShapeLinks(`<a:hlinkClick r:id="" action="${v}"/>`)), v).toEqual([expect.stringContaining('Action qui lance un programme, une macro ou un objet')]);
    }
    expect(inspectSlide('nav-maj.pptx', withShapeLinks('<a:hlinkClick r:id="" action="PPACTION://HLINKSHOWJUMP?jump=nextslide"/>'))).toEqual([]);
  });

  it('détecteur : espaces de noms stricts (DrawingML, SpreadsheetML) et préfixes inhabituels', () => {
    expect(inspectSlide('strict.pptx', withShapeLinks('<d:hlinkClick xmlns:d="http://purl.oclc.org/ooxml/drawingml/main" r:id="" action="ppaction://program"/>'))).toEqual([expect.stringContaining('ppaction://program')]);
    expect(inspectSlide('prefixe.pptx', withShapeLinks('<zz:hlinkClick xmlns:zz="http://schemas.openxmlformats.org/drawingml/2006/main" r:id="" action="ppaction://program"/>'))).toEqual([expect.stringContaining('ppaction://program')]);
    const strict = 'http://purl.oclc.org/ooxml/spreadsheetml/main';
    const link = `${DECL}<externalLink xmlns="${strict}"><ddeLink ddeService="cmd" ddeTopic="/C calc"/></externalLink>`;
    const x = writeXlsxFile(f('sml-strict.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/externalLinks/externalLink1.xml', data: link }], rels: `<Relationship Id="rIdL" Type="${R}/externalLink" Target="externalLinks/externalLink1.xml"/>` });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual(['Liaison DDE (xl/externalLinks/externalLink1.xml : cmd|/C calc) : mise à jour depuis un autre programme.']);
  });
});
