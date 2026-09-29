/**
 * Chantier L, relance 3 de la mission 2 — constats M2R2-L-1 à M2R2-L-10 de la revue du moment C
 * (`docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r2-L.md`) : essais S de la revue repris et inversés
 * (noms de parties sans casse, `.rels` hors `_rels/`, motifs linéaires, budget de texte ODF, plages calculées indexées,
 * images non analysées, profondeur du classeur, liste ODS en fin de feuille, bornes ODS à l'inspection, métadonnées par
 * type déclaré), et tests qui isolent chaque borne avec son message (M2R2-L-10).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { odpAdapter, odsAdapter, odtAdapter } from '../../src/backend/modules/documents/odt';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { parseXml } from '../../src/core/documents/xml';
import { readOdsSheets } from '../../src/core/spreadsheets/ods';
import { coveredByRanges } from '../../src/core/spreadsheets/xlsx-template';
import { contentXml, ODP_TYPE, odpContentXml, ODS_TYPE, odsContentXml, readZipPart, writeOdt, writeZip } from '../fixtures/formats/odf-builder';
import { pptxEntries } from '../fixtures/formats/pptx-builder';
import { DECL, ic, model, R, row, S, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { scaledBound } from '../fixtures/formats/timing';

const dir = mkdtempSync(join(tmpdir(), 'formats-robustesse-3-'));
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

const DDE = `<c r="B1"><f>cmd|' /C calc'!A0</f><v>0</v></c>`;
const WS_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
const SLIDE_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const slide1 = () => pptxEntries().find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8');
const PROGRAM = slide1().replace('<p:cNvPr id="2" name="Titre 1"/>', '<p:cNvPr id="2" name="Titre 1"><a:hlinkClick r:id="" action="ppaction://program"/></p:cNvPr>');

/** Classeur à deux feuilles : « Note » (emplacement) au nom usuel, « Autre » rangée sous `entry`, désignée par `target`. */
function twoSheets(name: string, o: { entry: string; target: string; types?: string; second?: string }): string {
  const workbook = `${DECL}<workbook xmlns="${S}" xmlns:r="${R}"><workbookPr/><sheets><sheet name="Note" sheetId="1" r:id="rId1"/><sheet name="Autre" sheetId="2" r:id="rIdX"/></sheets></workbook>`;
  return writeXlsxFile(f(name), {
    sheet: sheetXml(row(1, ic('A1', '{{projet}}'))),
    workbook,
    rels: `<Relationship Id="rIdX" Type="${R}/worksheet" Target="${o.target}"/>`,
    types: o.types ?? '',
    extra: [{ name: o.entry, data: o.second ?? sheetXml(row(1, ic('A1', 'fixe') + DDE)) }],
  });
}

/** Présentation dont la diapositive 1 est rangée sous `entry` (relations et types réécrits). */
function renamedSlide(name: string, entry: string, override: string, overrideType = SLIDE_TYPE): string {
  const base = entry.replace(/^ppt\//, '');
  const relsName = entry.replace(/([^/]+)$/, '_rels/$1.rels');
  const entries = pptxEntries({ slides: [PROGRAM] }).map((e) => {
    if (e.name === 'ppt/slides/slide1.xml') return { ...e, name: entry };
    if (e.name === 'ppt/slides/_rels/slide1.xml.rels') return { ...e, name: relsName };
    if (e.name === 'ppt/_rels/presentation.xml.rels' || e.name === 'ppt/notesSlides/_rels/notesSlide1.xml.rels') return { ...e, data: Buffer.from(e.data.toString('utf8').replace('slides/slide1.xml', base)) };
    if (e.name === '[Content_Types].xml') return { ...e, data: Buffer.from(e.data.toString('utf8').replace(`<Override PartName="/ppt/slides/slide1.xml" ContentType="${SLIDE_TYPE}"/>`, `<Override PartName="${override}" ContentType="${overrideType}"/>`)) };
    return e;
  });
  return writeZip(f(name), entries);
}

describe('M2R2-L-1 : noms de parties sans casse ; parties de relations dans `_rels/` seulement', () => {
  it('S1a : diapositive `.dat` déclarée par un Override en MAJUSCULES : action signalée', () => {
    expect(pptxAdapter.inspect(renamedSlide('s1a-maj.pptx', 'ppt/slides/slide1.dat', '/PPT/SLIDES/SLIDE1.DAT')).activeContent).toEqual([expect.stringContaining('ppt/slides/slide1.dat : ppaction://program')]);
  });

  it('S1b : feuille désignée par `feuilles/F2.DAT` (entrée `xl/feuilles/f2.dat`) : lue par L, formule DDE signalée', () => {
    const x = twoSheets('s1b.xlsx', { entry: 'xl/feuilles/f2.dat', target: 'feuilles/F2.DAT', types: `<Override PartName="/XL/FEUILLES/F2.DAT" ContentType="${WS_TYPE}"/>`, second: sheetXml(row(1, ic('A1', '{{objectif}}') + DDE)) });
    const i = xlsxAdapter.inspect(x);
    expect(i.slots.map((s) => s.slot).sort()).toEqual(['objectif', 'projet']);
    expect(i.activeContent).toEqual([`Formule qui lit une source externe (xl/feuilles/f2.dat : =cmd|' /C calc'!A0).`]);
  });

  it('S1c : extension déclarée en majuscules (Default `DAT`) : partie analysée', () => {
    const x = twoSheets('s1c.xlsx', { entry: 'xl/feuilles/f2.dat', target: 'feuilles/F2.DAT', types: `<Default Extension="DAT" ContentType="${WS_TYPE}"/>` });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual([expect.stringContaining('xl/feuilles/f2.dat')]);
  });

  it('feuille désignée par les relations mais absente du paquet : refus expliqué (jamais ignorée en silence)', () => {
    const x = writeXlsxFile(f('absente.xlsx'), {
      sheet: sheetXml(row(1, ic('A1', '{{projet}}'))),
      workbook: `${DECL}<workbook xmlns="${S}" xmlns:r="${R}"><workbookPr/><sheets><sheet name="Note" sheetId="1" r:id="rId1"/><sheet name="Fantôme" sheetId="2" r:id="rIdX"/></sheets></workbook>`,
      rels: `<Relationship Id="rIdX" Type="${R}/worksheet" Target="worksheets/absente.xml"/>`,
    });
    expect(errorOf(() => xlsxAdapter.inspect(x))).toMatchObject({ code: 'VALIDATION', details: { detail: expect.stringContaining('la feuille « Fantôme » désigne une partie absente du paquet') } });
  });

  it('S2a, S2b : feuille ou diapositive nommée `.rels` hors d’un dossier `_rels/` : analysée sur son contenu', () => {
    const x = twoSheets('s2a.xlsx', { entry: 'xl/worksheets/sheet2.rels', target: 'worksheets/sheet2.rels', types: `<Override PartName="/xl/worksheets/sheet2.rels" ContentType="${WS_TYPE}"/>`, second: sheetXml(row(1, ic('A1', '{{objectif}}') + DDE)) });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual([expect.stringContaining('xl/worksheets/sheet2.rels')]);
    expect(pptxAdapter.inspect(renamedSlide('s2b.pptx', 'ppt/slides/slide1.rels', '/ppt/slides/slide1.rels')).activeContent).toEqual([expect.stringContaining('ppt/slides/slide1.rels : ppaction://program')]);
  });

  it('S3 : feuille hors de `xl/` (chemin relatif `../` ou absolu) : signalée', () => {
    expect(xlsxAdapter.inspect(twoSheets('s3a.xlsx', { entry: 'feuilles/f2.dat', target: '../feuilles/f2.dat', types: `<Default Extension="dat" ContentType="${WS_TYPE}"/>` })).activeContent).toEqual([expect.stringContaining('feuilles/f2.dat')]);
    expect(xlsxAdapter.inspect(twoSheets('s3b.xlsx', { entry: 'feuilles/f2.dat', target: '/feuilles/f2.dat' })).activeContent).toEqual([expect.stringContaining('feuilles/f2.dat')]);
  });

  it('S4 : type déclaré non XML : feuille lue par L analysée ; diapositive non lue par L non analysée', () => {
    expect(xlsxAdapter.inspect(twoSheets('s4.xlsx', { entry: 'xl/feuilles/f2.dat', target: 'feuilles/f2.dat', types: '<Override PartName="/xl/feuilles/f2.dat" ContentType="application/octet-stream"/>' })).activeContent).toEqual([expect.stringContaining('xl/feuilles/f2.dat')]);
    expect(pptxAdapter.inspect(renamedSlide('s4.pptx', 'ppt/slides/slide1.dat', '/ppt/slides/slide1.dat', 'application/octet-stream')).activeContent).toEqual([]);
  });
});

describe('M2R2-L-5 : images jamais analysées comme XML', () => {
  const withMedia = (name: string, media: string, data: string | Buffer, type: string) => {
    const entries = pptxEntries({ extra: [{ name: media, text: Buffer.isBuffer(data) ? data : Buffer.from(data) }] }).map((e) =>
      e.name === '[Content_Types].xml' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('<Default ', `<Default Extension="${media.slice(media.lastIndexOf('.') + 1)}" ContentType="${type}"/><Default `)) } : e,
    );
    return writeZip(f(name), entries);
  };

  it('S17 : SVG à sous-ensemble DTD interne : ni contenu actif, ni partie illisible', () => {
    const svg = `<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [<!ENTITY ns_svg "http://www.w3.org/2000/svg">]><svg xmlns="&ns_svg;" width="10" height="10"/>`;
    const i = pptxAdapter.inspect(withMedia('svg.pptx', 'ppt/media/image9.svg', svg, 'image/svg+xml'));
    expect(i.activeContent).toEqual([]);
    expect(i.unreadable).toEqual([]);
  });

  it('image PNG déclarée `image/png` : jamais analysée', () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const i = pptxAdapter.inspect(withMedia('png.pptx', 'ppt/media/image1.png', png, 'image/png'));
    expect(i.activeContent).toEqual([]);
    expect(i.unreadable).toEqual([]);
  });
});

describe('M2R2-L-2 : motifs à retour arrière remplacés (temps linéaires)', () => {
  it('S8 : aperçu XLSX de lignes A…XFD (cellules vides entre) : rapide, cellules vides de fin retirées', () => {
    const body = Array.from({ length: 30 }, (_, r) => row(r + 2, ic(`A${r + 2}`, 'x') + ic(`XFD${r + 2}`, 'y'))).join('');
    const x = writeXlsxFile(f('s8.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}')) + body) });
    const [p, ms] = timed(() => xlsxAdapter.preview(x, model({ projet: 'P' })));
    expect(p.paragraphs[1]).toBe('P');
    expect(ms).toBeLessThan(scaledBound(3000));
  });

  it('S8b : aperçu ODS, deux cellules séparées par 80 000 colonnes vides : rapide', () => {
    const body = `<office:spreadsheet><table:table table:name="F"><table:table-row><table:table-cell office:value-type="string"><text:p>{{projet}}</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell office:value-type="string"><text:p>x</text:p></table:table-cell><table:table-cell table:number-columns-repeated="80000"/><table:table-cell office:value-type="string"><text:p>y</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet>`;
    const [, ms] = timed(() => odsAdapter.preview(writeOdt(f('s8b.ods'), { type: ODS_TYPE, content: odsContentXml(body) }), model({ projet: 'P' })));
    expect(ms).toBeLessThan(scaledBound(1500));
  });

  it('S9 : dessin mal formé (80 000 « < ») : inspection rapide, dessin non lu', () => {
    const x = writeXlsxFile(f('s9.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/drawings/drawing1.xml', data: `{{${'<'.repeat(80_000)}` }] });
    const [e, ms] = timed(() => errorOf(() => xlsxAdapter.inspect(x)));
    expect(ms).toBeLessThan(scaledBound(1500));
    // Partie illisible au sens du détecteur (XML mal formé) : signalée, jamais analysée par un motif.
    expect(e).toBeUndefined();
  });

  it('S18 : entrée `xl/worksheets/x.bin` (`{{` puis `<oddHeader>` répété) : aperçu rapide (seules les feuilles lues sont parcourues)', () => {
    const x = writeXlsxFile(f('s18.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/worksheets/x.bin', data: `{{${'<oddHeader>'.repeat(40_000)}` }] });
    const [, ms] = timed(() => xlsxAdapter.preview(x, model({ projet: 'P' })));
    expect(ms).toBeLessThan(scaledBound(1500));
  });

  it('S10 : relecture ODT, valeur suivie de 40 000 fins de ligne puis d’un caractère : rapide', () => {
    const body = `<office:text><text:p><text:bookmark-start text:name="pos:projet"/>${'<text:line-break/>'.repeat(40_000)}x<text:bookmark-end text:name="pos:projet"/></text:p></office:text>`;
    const t = writeOdt(f('s10.odt'), { content: contentXml(body) });
    const [r, ms] = timed(() => odtAdapter.read(t));
    expect(r.controls.map((c) => [c.tag, c.raw.length])).toEqual([['pos:projet', 40_001]]);
    expect(ms).toBeLessThan(scaledBound(1500));
    // Fins de ligne finales retirées.
    const u = writeOdt(f('s10-fin.odt'), { content: contentXml(`<office:text><text:p><text:bookmark-start text:name="pos:projet"/>v${'<text:line-break/>'.repeat(3)}<text:bookmark-end text:name="pos:projet"/></text:p></office:text>`) });
    expect(odtAdapter.read(u).controls[0]!.raw).toBe('v');
  });
});

describe('M2R2-L-3 : budget de texte par partie ODF (20 000 000 de caractères)', () => {
  const para = (k: number) => `<text:p>a${'<text:s text:c="1000"/>'.repeat(k)}b</text:p>`;
  const MESSAGE = /^Texte trop long : la partie content\.xml contient plus de 20.000.000 caractères \(espaces répétés compris\)\. Réduisez le document ou découpez-le\.$/u;

  it('S12a : ODT de 21 paragraphes d’un million de caractères : refus à l’aperçu, à l’inspection et à la relecture', () => {
    const t = writeOdt(f('s12a.odt'), { content: contentXml(`<office:text>${para(1000).repeat(21)}<text:p>{{projet}}</text:p></office:text>`) });
    for (const run of [() => odtAdapter.preview(t, model({ projet: 'P' })), () => odtAdapter.inspect(t), () => odtAdapter.read(t)]) {
      expect(errorOf(run)).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(MESSAGE) });
    }
    // Sous la borne (19 paragraphes) : accepté.
    const ok = writeOdt(f('s12a-ok.odt'), { content: contentXml(`<office:text>${para(1000).repeat(19)}<text:p>{{projet}}</text:p></office:text>`) });
    expect(odtAdapter.inspect(ok).slots.map((s) => s.slot)).toContain('projet');
  });

  it('S12b : ODP de 21 cadres d’un million de caractères : refus', () => {
    const frames = Array.from({ length: 21 }, () => `<draw:frame><draw:text-box>${para(1000)}</draw:text-box></draw:frame>`).join('');
    const body = `<office:presentation><draw:page draw:name="D1"><draw:frame><draw:text-box><text:p>{{projet}}</text:p></draw:text-box></draw:frame>${frames}</draw:page></office:presentation>`;
    expect(errorOf(() => odpAdapter.preview(writeOdt(f('s12b.odp'), { type: ODP_TYPE, content: odpContentXml(body) }), model({ projet: 'P' })))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(MESSAGE) });
  });

  it('S12c : inspection ODS : cellule d’un million de caractères refusée dès l’inspection (borne de 32 767)', () => {
    const body = `<office:spreadsheet><table:table table:name="F"><table:table-row><table:table-cell office:value-type="string"><text:p>{{projet}}</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell office:value-type="string">${para(1000)}</table:table-cell></table:table-row></table:table></office:spreadsheet>`;
    expect(errorOf(() => odsAdapter.inspect(writeOdt(f('s12c.ods'), { type: ODS_TYPE, content: odsContentXml(body) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Cellule trop longue dans la feuille « F », ligne 2') });
  });

  it('texte brut de 21 millions de caractères (sans espaces répétés) : refusé par le décompte exact après analyse', () => {
    const t = writeOdt(f('s12-brut.odt'), { content: contentXml(`<office:text>${`<text:p>${'a'.repeat(1_000_000)}</text:p>`.repeat(21)}</office:text>`) });
    expect(errorOf(() => odtAdapter.inspect(t))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(MESSAGE) });
  }, 60_000);

  it('`.odt` de 2,5 milliards d’espaces (≈ 150 Ko) : refusé avant l’analyse, en temps borné (seuil large, machine chargée : M2R3-L-7)', () => {
    // 2 500 000 éléments `text:s` : refusé dès la lecture du paquet par le budget de nœuds (EC-49, relance 5).
    const t = writeOdt(f('bombe.odt'), { content: contentXml(`<office:text>${para(1000).repeat(2500)}</office:text>`) });
    const [e, ms] = timed(() => errorOf(() => odtAdapter.inspect(t)));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/content\.xml contient plus de 2.000.000 nœuds XML/u) });
    // Même multiplicateur sous le budget de nœuds (22 000 éléments, 22 millions d'espaces) : refusé par l'estimation.
    const u = writeOdt(f('bombe-estimation.odt'), { content: contentXml(`<office:text>${para(1000).repeat(22)}</office:text>`) });
    expect(errorOf(() => odtAdapter.inspect(u))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(MESSAGE) });
    expect(ms).toBeLessThan(scaledBound(5000));
  });
});

describe('M2R2-L-4 : plages calculées indexées', () => {
  it('80 000 plages calculées et 80 000 cellules interrogées : couverture en moins de 2 s ; inspection linéaire', () => {
    const n = 80_000;
    const ranges = Array.from({ length: n }, (_, i) => ({ r1: i + 1, c1: 1, r2: i + 1, c2: 1 }));
    const queries = Array.from({ length: n }, (_, i) => ({ line: i + 1, col: 0 }));
    const [covered, ms] = timed(() => coveredByRanges(ranges, queries));
    expect(covered.some(Boolean)).toBe(false);
    expect(ms).toBeLessThan(scaledBound(2000));
    // Par l'adaptateur (M2R3-L-9, T16) : 40 000 cellules à emplacement AVEC 40 000 plages calculées, comparées au même
    // classeur SANS plage (témoin mesuré dans le même test) : les plages ne doivent presque rien coûter.
    const inspect = (k: number, array: boolean) => {
      const sst = `${DECL}<sst xmlns="${S}"><si><t>{{projet}}</t></si></sst>`;
      const f1 = (i: number) => (array ? `<f t="array" ref="B${i + 1}">1</f>` : '<f>1</f>');
      const rows = Array.from({ length: k }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}" t="s"><v>0</v></c><c r="B${i + 1}">${f1(i)}<v>1</v></c></row>`).join('');
      const x = writeXlsxFile(f(`s11-${k}-${array}.xlsx`), { sheet: sheetXml(rows), extra: [{ name: 'xl/sharedStrings.xml', data: sst }] });
      const [i, t] = timed(() => xlsxAdapter.inspect(x));
      expect(i.problems).toEqual([]);
      return t;
    };
    const plain = inspect(40_000, false);
    const withRanges = inspect(40_000, true);
    expect(withRanges).toBeLessThan(plain * 2 + 1000);
  }, 120_000);

  it('couverture : cellules, lignes entières, plage inversée (`B2:A1`) normalisée (R33)', () => {
    const ranges = [{ r1: 1, c1: 0, r2: 2, c2: 1 }, { r1: 10, c1: 5, r2: 10, c2: 5 }];
    expect(coveredByRanges(ranges, [{ line: 2, col: 1 }, { line: 3, col: 0 }, { line: 10, col: 5 }, { line: 10, col: 4 }, { line: 10 }, { line: 5 }])).toEqual([true, false, true, false, true, false]);
    const inverted = `<c r="B2"><f t="array" ref="B2:A1">1</f><v>1</v></c>`;
    const x = writeXlsxFile(f('inverse.xlsx'), { sheet: sheetXml(row(1, `<c r="A1" t="str"><v>{{projet}}</v></c>`) + row(2, inverted)) });
    expect(xlsxAdapter.inspect(x).problems).toEqual([expect.stringContaining('portent un emplacement (A1)')]);
  });
});

describe('M2R2-L-6 à M2R2-L-9 : profondeur du classeur, liste ODS en fin de feuille, bornes ODS à l’inspection, métadonnées', () => {
  const deep = (n = 20_000) => '<ext>'.repeat(n) + '</ext>'.repeat(n);

  it('S13 : classeur ou feuille imbriqués sur 20 000 niveaux : message de profondeur (pas d’erreur de pile)', () => {
    const note = sheetXml(row(1, ic('A1', '{{projet}}')));
    const sheet = writeXlsxFile(f('s13-feuille.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}')), `<extLst>${deep()}</extLst>`) });
    expect(errorOf(() => xlsxAdapter.inspect(sheet))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier ne peut pas être analysé : la partie xl/worksheets/sheet1.xml contient des éléments imbriqués sur plus de 256 niveaux (fichier anormal ou fabriqué).' });
    const wb = writeXlsxFile(f('s13-wb.xlsx'), { sheet: note, workbook: `${DECL}<workbook xmlns="${S}" xmlns:r="${R}"><workbookPr/><sheets><sheet name="Note" sheetId="1" r:id="rId1"/></sheets><extLst>${deep()}</extLst></workbook>` });
    expect(errorOf(() => xlsxAdapter.inspect(wb))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('la partie xl/workbook.xml contient des éléments imbriqués sur plus de 256 niveaux') });
  });

  it('ODS : liste à l’avant-dernière ligne, trois lignes produites : génération refusée (feuille de plus de 1 048 576 lignes)', () => {
    const body = `<office:spreadsheet><table:table table:name="F"><table:table-row table:number-rows-repeated="1048574"><table:table-cell/></table:table-row><table:table-row><table:table-cell office:value-type="string"><text:p>{{l.x}}</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell/></table:table-row></table:table></office:spreadsheet>`;
    const t = writeOdt(f('avant-derniere.ods'), { type: ODS_TYPE, content: odsContentXml(body) });
    expect(odsAdapter.inspect(t).problems).toEqual([]);
    expect(errorOf(() => odsAdapter.render(t, model({}, { l: [{ x: 'un' }, { x: 'deux' }, { x: 'trois' }] }), f('avant-derniere-out.ods')))).toMatchObject({
      code: 'VALIDATION',
      message: 'Génération impossible : les lignes de la liste dépasseraient la dernière ligne du tableur (1 048 576) dans la feuille « F ». Remontez la liste dans le modèle ou réduisez la liste.',
    });
    // Deux lignes produites : la ligne vide finale absorbe la seconde, la feuille garde 1 048 576 lignes.
    expect(errorOf(() => odsAdapter.render(t, model({}, { l: [{ x: 'un' }, { x: 'deux' }] }), f('avant-derniere-ok.ods')))).toBeUndefined();
  });

  it('S16 : ODS, 10 millions de cellules répétées : refusé dès l’inspection (plus seulement à l’aperçu)', () => {
    const rep = '<table:table-row table:number-rows-repeated="1000"><table:table-cell table:number-columns-repeated="10000" office:value-type="string"><text:p>x</text:p></table:table-cell></table:table-row>';
    const body = `<office:spreadsheet><table:table table:name="F"><table:table-row><table:table-cell office:value-type="string"><text:p>{{projet}}</text:p></table:table-cell></table:table-row>${rep}</table:table></office:spreadsheet>`;
    expect(errorOf(() => odsAdapter.inspect(writeOdt(f('s16.ods'), { type: ODS_TYPE, content: odsContentXml(body) })))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Classeur trop grand : plus de 2') });
  });

  it('S14 : `docProps/core.dat` déclaré « propriétés principales » : auteur relevé et retiré à la copie', () => {
    const core = `${DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Jeanne Martin</dc:creator></cp:coreProperties>`;
    const x = writeXlsxFile(f('s14.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), types: '<Override PartName="/docProps/core.dat" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>', extra: [{ name: 'docProps/core.dat', data: core }] });
    expect(xlsxAdapter.inspect(x).identifying).toEqual(['Auteur : Jeanne Martin']);
    const out = f('s14-copie.xlsx');
    expect(xlsxAdapter.anonymizedCopy(x, out)).toEqual(['Auteur : Jeanne Martin']);
    expect(readZipPart(out, 'docProps/core.dat')).not.toContain('Jeanne Martin');
  });
});

describe('M2R2-L-10 : chaque borne isolée, avec son message', () => {
  it('ODS : une seule ligne de plus de 2 000 000 de cellules répétées (N20)', () => {
    const body = `<office:spreadsheet><table:table table:name="Large"><table:table-row>${'<table:table-cell table:number-columns-repeated="10000" office:value-type="string"><text:p>x</text:p></table:table-cell>'.repeat(201)}</table:table-row></table:table></office:spreadsheet>`;
    expect(errorOf(() => readOdsSheets(parseXml(odsContentXml(body))))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Classeur trop grand : plus de 2.000.000 cellules à lire \(atteint dans la feuille « Large », ligne 1, colonne 2000001,/u), details: { column: 2_000_001 } });
  });

  it('ODS : budget de caractères décompté ligne après ligne (R3)', () => {
    // Chaque ligne : 1 000 cellules de 1 000 caractères (1 000 000) ; 21 lignes : plus de 20 000 000 au total.
    const line = '<table:table-row><table:table-cell table:number-columns-repeated="1000" office:value-type="string"><text:p><text:s text:c="1000"/></text:p></table:table-cell></table:table-row>';
    expect(readOdsSheets(parseXml(odsContentXml(`<office:spreadsheet><table:table table:name="F">${line.repeat(19)}</table:table></office:spreadsheet>`)))[0]!.result.records).toHaveLength(19);
    expect(errorOf(() => readOdsSheets(parseXml(odsContentXml(`<office:spreadsheet><table:table table:name="F">${line.repeat(21)}</table:table></office:spreadsheet>`))))).toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^Classeur trop grand : plus de 20.000.000 caractères à lire \(atteint dans la feuille « F », ligne 21,/u),
    });
  }, 60_000);

  it('texte d’un paragraphe, valeur relue et texte d’une cellule ODF bornés à 1 000 000 de caractères (R8, R9, R10)', () => {
    const big = `a${'<text:s text:c="1000"/>'.repeat(1500)}b`;
    // R8 : paragraphe (aperçu ODT).
    const t = writeOdt(f('r8.odt'), { content: contentXml(`<office:text><text:p>${big}</text:p><text:p>{{projet}}</text:p></office:text>`) });
    const p = odtAdapter.preview(t, model({ projet: 'P' }));
    expect(p.paragraphs[0]!.length).toBeLessThanOrEqual(1_001_001);
    expect(p.paragraphs[0]!.endsWith('b')).toBe(false);
    // R9 : valeur relue d'un signet.
    const r = writeOdt(f('r9.odt'), { content: contentXml(`<office:text><text:p><text:bookmark-start text:name="pos:projet"/>${big}<text:bookmark-end text:name="pos:projet"/></text:p></office:text>`) });
    const raw = odtAdapter.read(r).controls[0]!.raw;
    expect(raw.length).toBeLessThanOrEqual(1_001_001);
    expect(raw.endsWith('b')).toBe(false);
    // R10 : texte d'une cellule ODF (paragraphes suivants non lus au-delà de la borne) : la longueur citée par le refus
    // de la cellule le montre (600 000 + 1 + 600 000 caractères, le troisième paragraphe non lu).
    const cell = `<table:table-row><table:table-cell office:value-type="string"><text:p>${'<text:s text:c="1000"/>'.repeat(600)}</text:p><text:p>${'<text:s text:c="1000"/>'.repeat(600)}</text:p><text:p>FIN</text:p></table:table-cell></table:table-row>`;
    expect(errorOf(() => readOdsSheets(parseXml(odsContentXml(`<office:spreadsheet><table:table table:name="F">${cell}</table:table></office:spreadsheet>`)))))
      .toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ligne 1 : 1.200.001 caractères/u) });
  });
});
