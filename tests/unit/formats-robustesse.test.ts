/**
 * Chantier L, relance 1 de la mission 2 — constats M2-L-1 à M2-L-11 de la revue du moment C
 * (`docs/chantiers/controle/revues/2026-09-28-moment-C-mission2-L.md`) : essais de la revue repris et inversés après
 * correction, sur les adaptateurs réels du module Documents et des fichiers fabriqués. Chaque test échoue si la
 * correction est retirée (mutations M5, M10, M16, M23, M28 à M34 de la revue).
 */
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { odpAdapter, odsAdapter } from '../../src/backend/modules/documents/odt';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { parseXml } from '../../src/core/documents/xml';
import { readSheet } from '../../src/core/imports/xlsx';
import { MAX_REPEAT, readOdsSheets } from '../../src/core/spreadsheets/ods';
import { definedNameOf, extractValue, readXlsxControls } from '../../src/core/spreadsheets/xlsx-template';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { ODP_TYPE, odpContentXml, ODS_TYPE, odsContentXml, readZipPart, writeOdt, writeZip } from '../fixtures/formats/odf-builder';
import { pptxEntries } from '../fixtures/formats/pptx-builder';
import { cellOf, DECL, esc, hex, ic, model, R, row, rowsOf, S, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { scaledBound } from '../fixtures/formats/timing';

const dir = mkdtempSync(join(tmpdir(), 'formats-robustesse-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const f = (name: string) => join(dir, name);
const SHEET = 'xl/worksheets/sheet1.xml';

/** Erreur levée par `fn` (ou `undefined`). */
function errorOf(fn: () => unknown): (Error & { code?: string; details?: unknown }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}

describe('M2-L-1 : noms définis `_pos.` du modèle, relecture en temps linéaire', () => {
  const planted = (name: string) => `<definedName name="${name}" hidden="1">'Note'!$B$1</definedName>`;

  it('un nom réservé du modèle (toute casse, entités décodées) est retiré du classeur produit, jamais relu, et signalé à l’inspection', () => {
    for (const [i, name] of [`_POS.${hex('pos:objectif')}.1`, `_pos.${hex('pos:objectif')}.1`, `&#95;pos.${hex('pos:objectif')}.1`].entries()) {
      const t = writeXlsxFile(f(`c1-${i}.xlsx`), { sheet: sheetXml(row(1, ic('A1', '{{projet}}') + ic('B1', 'Valeur plantée'))), definedNames: planted(name) });
      expect(xlsxAdapter.inspect(t).notices.join(' ')).toContain('Noms définis réservés à la relecture présents dans le classeur (1');
      const out = f(`c1-${i}-out.xlsx`);
      xlsxAdapter.render(t, model({ projet: 'P' }), out);
      expect(readZipPart(out, 'xl/workbook.xml').toLowerCase()).not.toContain(hex('pos:objectif'));
      expect(xlsxAdapter.read(out).controls.map((c) => [c.tag, c.text])).toEqual([['pos:projet', 'P']]);
    }
  });

  it('commentaire à emplacements accolés : extraction en temps linéaire (30 emplacements, cellule longue)', () => {
    const comment = JSON.stringify({ t: `${'{{a}}'.repeat(30)}Z`, i: 0 });
    const workbook = `<workbook xmlns="${S}"><sheets/><definedNames><definedName name="${definedNameOf('pos:objectif', 1)}" comment="${esc(comment)}">'F'!$A$1</definedName></definedNames></workbook>`;
    const parsed = readSheet(sheetXml(row(1, ic('A1', 'a'.repeat(5000)))), [], new Set(), false);
    const t0 = performance.now();
    const controls = readXlsxControls(workbook, [{ name: 'F', parsed }]);
    expect(performance.now() - t0).toBeLessThan(scaledBound(200));
    // Le texte ne suit plus le modèle (pas de « Z » final) : la cellule entière est relue.
    expect(controls[0]!.raw).toBe('a'.repeat(5000));
  });

  it('extraction : même résultat que la correspondance la plus courte', () => {
    expect(extractValue('Note — {{projet}}', 0, 'Note — Refonte')).toBe('Refonte');
    expect(extractValue('{{a}}-{{b}}-x', 0, '1-2-3-x')).toBe('1');
    expect(extractValue('{{a}}-{{b}}-x', 1, '1-2-3-x')).toBe('2-3');
    expect(extractValue('{{a}}{{b}}', 0, 'xy')).toBe('');
    expect(extractValue('{{a}}{{b}}', 1, 'xy')).toBe('xy');
    expect(extractValue('statut {{s}}', 0, 'état Brouillon')).toBeNull();
    expect(extractValue('ab{{s}}ba', 0, 'aba')).toBeNull();
  });
});

describe('M2-L-2 : lecture bornée (mémoire)', () => {
  it('ODS : 1 000 lignes répétées × 10 000 cellules répétées : refus français explicite, sans tout lire', () => {
    const body = `<office:spreadsheet><table:table table:name="F"><table:table-row><table:table-cell office:value-type="string"><text:p>{{projet}}</text:p></table:table-cell></table:table-row><table:table-row table:number-rows-repeated="1000"><table:table-cell table:number-columns-repeated="10000" office:value-type="string"><text:p>x</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet>`;
    const e = errorOf(() => readOdsSheets(parseXml(odsContentXml(body))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Classeur trop grand : plus de 2') });
    const t = writeOdt(f('f1.ods'), { type: ODS_TYPE, content: odsContentXml(body) });
    expect(errorOf(() => odsAdapter.preview(t, model({ projet: 'P' })))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('feuille « F »') });
  });

  it('ODS : répétition d’une ligne non vide au-delà de la limite : signalée et tronquée', () => {
    const body = `<office:spreadsheet><table:table table:name="F"><table:table-row table:number-rows-repeated="${MAX_REPEAT * 2}"><table:table-cell office:value-type="string"><text:p>x</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet>`;
    const [sheet] = readOdsSheets(parseXml(odsContentXml(body)));
    expect(sheet!.result.records).toHaveLength(MAX_REPEAT);
    expect(sheet!.result.issues).toEqual([{ line: 1, message: `Ligne 1 : ligne répétée ${MAX_REPEAT * 2} fois (limite ${MAX_REPEAT}).` }]);
  });

  it('XLSX : 20 000 lignes avec une cellule en XFD (≈ 100 Ko) : refus français à l’inspection, sans tout lire', () => {
    const rows = [row(1, ic('A1', '{{projet}}'))];
    for (let r = 2; r <= 20_000; r++) rows.push(`<row r="${r}"><c r="XFD${r}"><v>1</v></c></row>`);
    const t = writeXlsxFile(f('f1.xlsx'), { sheet: sheetXml(rows.join('')) });
    const t0 = performance.now();
    const e = errorOf(() => xlsxAdapter.inspect(t));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^(Feuille|Classeur) trop grand/) });
    expect(performance.now() - t0).toBeLessThan(scaledBound(10_000));
  });
});

describe('M2-L-3 : présentations, actions PowerPoint', () => {
  const slide = () => pptxEntries().find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8');
  const withShapeLinks = (links: string) => slide().replace('<p:cNvPr id="2" name="Titre 1"/>', `<p:cNvPr id="2" name="Titre 1">${links}</p:cNvPr>`);

  it('« exécuter un programme » et « macro » (au clic comme au survol) : contenu actif ; navigation entre diapositives : non', () => {
    const t = writeZip(
      f('e1.pptx'),
      pptxEntries({ slides: [withShapeLinks('<a:hlinkClick r:id="rIdX9" action="ppaction://program"/><a:hlinkHover r:id="" action="ppaction://macro?name=Lancer"/>')], extraRels: [['rIdX9', 'hyperlink', 'file:///C:/Windows/System32/calc.exe']] }),
    );
    expect(pptxAdapter.inspect(t).activeContent).toEqual([
      'Action qui lance un programme, une macro ou un objet (ppt/slides/slide1.xml : ppaction://program) : la présentation peut l’exécuter au clic ou au survol.',
      'Action qui lance un programme, une macro ou un objet (ppt/slides/slide1.xml : ppaction://macro?name=Lancer) : la présentation peut l’exécuter au clic ou au survol.',
    ]);
    const nav = writeZip(f('e1-nav.pptx'), pptxEntries({ slides: [withShapeLinks('<a:hlinkClick r:id="" action="ppaction://hlinkshowjump?jump=nextslide"/><a:hlinkHover r:id="" action="ppaction://noaction"/>')] }));
    expect(pptxAdapter.inspect(nav).activeContent).toEqual([]);
    const ole = writeZip(f('e1-ole.pptx'), pptxEntries({ slides: [withShapeLinks('<a:hlinkClick r:id="" action="ppaction://ole?verb=0"/>')] }));
    expect(pptxAdapter.inspect(ole).activeContent).toEqual([expect.stringContaining('ppaction://ole?verb=0')]);
  });

  it('contrôle ActiveX d’une diapositive (`p:control`), même rangé hors du chemin usuel : contenu actif', () => {
    const s = slide().replace('</p:spTree>', '</p:spTree><p:controls><p:control name="Bouton" r:id="rIdC"/></p:controls>');
    const t = writeZip(f('e1-ctrl.pptx'), pptxEntries({ slides: [s] }));
    expect(pptxAdapter.inspect(t).activeContent).toEqual(['Contrôle ActiveX (ppt/slides/slide1.xml : Bouton).']);
  });

  it('objet lié hors du paquet et objet incorporé du corpus (`objet-lie.pptx`) : signalés (mutation M16)', () => {
    expect(pptxAdapter.inspect(join(CORPUS_DIR, 'presentation', 'objet-lie.pptx')).activeContent).toEqual([
      'Objet incorporé (ppt/embeddings/oleObject1.bin) : il peut contenir un programme ou un autre fichier.',
      'Ressource externe chargée à l’ouverture (objet lié : https://exemple.invalid/o.bin).',
    ]);
  });
});

describe('M2-L-4 : contenu actif des classeurs repéré sur le contenu', () => {
  const dde = `<c r="B1"><f>cmd|' /C calc'!A0</f><v>0</v></c>`;

  it('formule DDE dans une feuille rangée hors de xl/worksheets/ (atteinte par les relations) : signalée (mutation M10)', () => {
    const sheet = sheetXml(row(1, ic('A1', '{{projet}}') + dde));
    for (const [name, sheetPath] of [['usuel', undefined], ['autre', 'xl/feuilles/f1.xml']] as const) {
      const i = xlsxAdapter.inspect(writeXlsxFile(f(`e2-${name}.xlsx`), { sheet, ...(sheetPath ? { sheetPath } : {}) }));
      expect(i.slots.map((s) => s.slot)).toEqual(['projet']);
      expect(i.activeContent).toEqual([`Formule qui lit une source externe (${sheetPath ?? SHEET} : =cmd|' /C calc'!A0).`]);
    }
  });

  it('liaison DDE rangée hors de xl/externalLinks/ ; formule DDE portée par un nom défini : signalées', () => {
    const link = `${DECL}<externalLink xmlns="${S}"><ddeLink ddeService="cmd" ddeTopic="/C calc"/></externalLink>`;
    const x = writeXlsxFile(f('e3.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/liens/lien1.xml', data: link }], rels: `<Relationship Id="rIdL" Type="${R}/externalLink" Target="liens/lien1.xml"/>` });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual(['Liaison DDE (xl/liens/lien1.xml : cmd|/C calc) : mise à jour depuis un autre programme.']);
    const named = writeXlsxFile(f('e6.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}') + '<c r="B1"><f>Calcul</f><v>0</v></c>')), definedNames: `<definedName name="Calcul">cmd|' /C calc'!A0</definedName>` });
    expect(xlsxAdapter.inspect(named).activeContent).toEqual([`Formule qui lit une source externe (xl/workbook.xml, nom « Calcul » : =cmd|' /C calc'!A0).`]);
  });

  it('macros `xl/vbaProject.bin` et `ppt/vbaProject.bin` signalées par les adaptateurs (mutation M23)', () => {
    const x = writeXlsxFile(f('e4.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/vbaProject.bin', data: Buffer.from('vba') }] });
    expect(xlsxAdapter.inspect(x).activeContent).toEqual(['Macros (xl/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.']);
    const p = writeZip(f('e4.pptx'), pptxEntries({ extra: [{ name: 'ppt/vbaProject.bin', text: Buffer.from('vba') }] }));
    expect(pptxAdapter.inspect(p).activeContent).toEqual(['Macros (ppt/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.']);
  });
});

describe('M2-L-5 : ligne de liste, même règle que l’écrivain', () => {
  const NOT_LAST = 'doit être la dernière ligne remplie';

  it('XLSX : formule sans valeur enregistrée, ou texte vide, sous la ligne de liste : problème du fichier', () => {
    const b1 = writeXlsxFile(f('b1.xlsx'), { sheet: sheetXml([row(1, ic('A1', 'Titre')), row(2, ic('A2', '{{l.x}}') + '<c r="B2"><v>1</v></c>'), row(3, '<c r="B3"><f>SUM(B2:B2)</f></c>')].join('')) });
    expect(xlsxAdapter.inspect(b1).problems).toEqual([expect.stringContaining(`ligne de liste (ligne 2) ${NOT_LAST}`)]);
    const b2 = writeXlsxFile(f('b2.xlsx'), { sheet: sheetXml([row(1, ic('A1', '{{l.x}}')), row(2, ic('A2', ''))].join('')) });
    expect(xlsxAdapter.inspect(b2).problems).toEqual([expect.stringContaining(`ligne de liste (ligne 1) ${NOT_LAST}`)]);
    // Témoin : une valeur vide (`<v></v>`) ne remplit pas la ligne, comme pour l'écrivain.
    const empty = writeXlsxFile(f('b2-vide.xlsx'), { sheet: sheetXml([row(1, ic('A1', '{{l.x}}')), row(2, '<c r="A2"><v></v></c>')].join('')) });
    expect(xlsxAdapter.inspect(empty).problems).toEqual([]);
  });

  it('ODS : formule dans la ligne de liste, ou cellule à formule sans texte sous elle : problèmes du fichier (mutation M31)', () => {
    const b4 = `<office:spreadsheet><table:table table:name="F"><table:table-row><table:table-cell office:value-type="string"><text:p>{{l.x}}</text:p></table:table-cell><table:table-cell table:formula="of:=[.C1]*2" office:value-type="float" office:value="0"><text:p>0</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet>`;
    expect(odsAdapter.inspect(writeOdt(f('b4.ods'), { type: ODS_TYPE, content: odsContentXml(b4) })).problems).toEqual([expect.stringContaining('la ligne de liste contient une formule')]);
    const b5 = `<office:spreadsheet><table:table table:name="F"><table:table-row><table:table-cell office:value-type="string"><text:p>{{l.x}}</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell table:formula="of:=COUNTA([.A1:.A1])" office:value-type="float" office:value="1"/></table:table-row></table:table></office:spreadsheet>`;
    expect(odsAdapter.inspect(writeOdt(f('b5.ods'), { type: ODS_TYPE, content: odsContentXml(b5) })).problems).toEqual([expect.stringContaining(NOT_LAST)]);
    // Texte fixe sous la liste : problème (règle d'origine).
    const text = b5.replace('<table:table-cell table:formula="of:=COUNTA([.A1:.A1])" office:value-type="float" office:value="1"/>', '<table:table-cell office:value-type="string"><text:p>Total</text:p></table:table-cell>');
    expect(odsAdapter.inspect(writeOdt(f('b5-texte.ods'), { type: ODS_TYPE, content: odsContentXml(text) })).problems).toEqual([expect.stringContaining(NOT_LAST)]);
  });

  it('ODS : feuille ramenée à 1 048 576 lignes après l’ajout des lignes d’une liste (mutation M32)', () => {
    const out = f('b6-out.ods');
    odsAdapter.render(join(CORPUS_DIR, 'tableur', 'note.ods'), model({}, { actions: [{ ref: '1' }, { ref: '2' }, { ref: '3' }, { ref: '4' }] }), out);
    const xml = readZipPart(out, 'content.xml');
    const note = xml.slice(xml.indexOf('table:name="Note"'), xml.indexOf('table:name="Annexe"'));
    const total = [...note.matchAll(/<table:table-row([^>]*)>/g)].reduce((n, m) => n + Number(/number-rows-repeated="(\d+)"/.exec(m[1]!)?.[1] ?? 1), 0);
    expect(total).toBe(1_048_576);
  });
});

describe('M2-L-6 : métadonnées identifiantes restantes d’un classeur', () => {
  it('chemin d’enregistrement (`x15ac:absPath`) et réservation (`fileSharing userName`) : détectés et retirés', () => {
    const workbook = `${DECL}<workbook xmlns="${S}" xmlns:r="${R}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="x15" xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main"><fileVersion appName="xl"/><fileSharing userName="Camille Martin" reservationPassword="CC3D"/><workbookPr/><mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="x15"><x15ac:absPath url="C:\\Users\\camille.martin\\Documents\\" xmlns:x15ac="http://schemas.microsoft.com/office/spreadsheetml/2010/11/ac"/></mc:Choice></mc:AlternateContent><sheets><sheet name="Note" sheetId="1" r:id="rId1"/></sheets></workbook>`;
    const t = writeXlsxFile(f('d1.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), workbook });
    expect(xlsxAdapter.inspect(t).identifying).toEqual(['Nom d’utilisateur (réservation du classeur) : Camille Martin', 'Chemin d’enregistrement : C:\\Users\\camille.martin\\Documents\\']);
    const out = f('d1-copie.xlsx');
    xlsxAdapter.anonymizedCopy(t, out);
    const wb = readZipPart(out, 'xl/workbook.xml');
    expect(wb).not.toContain('camille.martin');
    expect(wb).not.toContain('Camille Martin');
    expect(wb).toContain('reservationPassword="CC3D"');
    expect(xlsxAdapter.inspect(out).identifying).toEqual([]);
  });

  it('auteurs des commentaires reconnus par l’élément racine, quel que soit le nom de la partie ; personnes (mutations M28, M29)', () => {
    const comments = `${DECL}<comments xmlns="${S}"><authors><author>Camille Martin</author></authors><commentList><comment ref="A1" authorId="0"><text><t>Note</t></text></comment></commentList></comments>`;
    const persons = `${DECL}<personList xmlns="http://schemas.microsoft.com/office/spreadsheetml/2018/threadedcomments"><person displayName="Dominique Durand" id="{A}" userId="dominique@exemple.invalid" providerId="AD"/></personList>`;
    for (const part of ['xl/comments1.xml', 'xl/comments/comment1.xml']) {
      const x = writeXlsxFile(f(`d2-${part.length}.xlsx`), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: part, data: comments }, { name: 'xl/persons/person.xml', data: persons }] });
      expect(xlsxAdapter.inspect(x).identifying).toEqual([
        'Auteur (commentaire) : Camille Martin',
        'Auteur (commentaire ou personne) : Dominique Durand',
        'Auteur (commentaire ou personne) : dominique@exemple.invalid',
        'Auteur (commentaire ou personne) : AD',
      ]);
      const out = f(`d2-${part.length}-copie.xlsx`);
      xlsxAdapter.anonymizedCopy(x, out);
      expect(xlsxAdapter.inspect(out).identifying).toEqual([]);
      expect(readZipPart(out, part)).toContain('<author>Anonyme</author>');
      expect(readZipPart(out, 'xl/persons/person.xml')).not.toContain('Dominique');
    }
  });

  it('révisions partagées : noms d’utilisateurs détectés et retirés', () => {
    const headers = `${DECL}<headers xmlns="${S}" guid="{1}"><header guid="{2}" dateTime="2026-09-28T10:00:00" userName="Camille Martin" r:id="rId1" xmlns:r="${R}"/></headers>`;
    const users = `${DECL}<users xmlns="${S}" count="1"><userInfo guid="{3}" name="Dominique Durand" id="1" dateTime="2026-09-28T10:00:00"/></users>`;
    const x = writeXlsxFile(f('d2-rev.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'xl/revisions/revisionHeaders.xml', data: headers }, { name: 'xl/revisions/userNames.xml', data: users }] });
    expect(xlsxAdapter.inspect(x).identifying).toEqual(['Nom d’utilisateur (révision partagée) : Camille Martin', 'Nom d’utilisateur (révision partagée) : Dominique Durand']);
    const out = f('d2-rev-copie.xlsx');
    xlsxAdapter.anonymizedCopy(x, out);
    expect(xlsxAdapter.inspect(out).identifying).toEqual([]);
  });

  it('présentations : auteurs des commentaires (anciens et modernes) détectés et retirés (mutation M30)', () => {
    const authors = `${DECL}<p:cmAuthorLst xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cmAuthor id="1" name="Camille Martin" initials="CM" lastIdx="1" clrIdx="0"/></p:cmAuthorLst>`;
    const modern = `${DECL}<p188:authorLst xmlns:p188="http://schemas.microsoft.com/office/powerpoint/2018/8/main"><p188:author id="{1}" name="Dominique Durand" initials="DD" userId="dd@exemple.invalid" providerId="AD"/></p188:authorLst>`;
    const t = writeZip(f('d3.pptx'), pptxEntries({ extra: [{ name: 'ppt/commentAuthors.xml', text: authors }, { name: 'ppt/authors.xml', text: modern }] }));
    expect(pptxAdapter.inspect(t).identifying).toEqual(
      expect.arrayContaining(['Auteur (commentaire ou personne) : Camille Martin', 'Initiales (commentaire) : CM', 'Auteur (commentaire ou personne) : Dominique Durand', 'Auteur (commentaire ou personne) : dd@exemple.invalid']),
    );
    const out = f('d3-copie.pptx');
    pptxAdapter.anonymizedCopy(t, out);
    expect(pptxAdapter.inspect(out).identifying).toEqual([]);
    expect(readZipPart(out, 'ppt/authors.xml')).not.toContain('Dominique');
  });
});

describe('M2-L-8 : aperçu d’une présentation ODF par diapositive (mutation M33)', () => {
  it('une ligne de titre par diapositive, puis son texte', () => {
    const p = odpAdapter.preview(join(CORPUS_DIR, 'presentation', 'note.odp'), model({ projet: 'Refonte', objectif: 'O' }));
    expect(p.paragraphs[0]).toBe('Diapositive 1 — Titre');
    expect(p.paragraphs).toContain('Diapositive 2 — Actions');
    expect(p.paragraphs.indexOf('Objectif : O')).toBeLessThan(p.paragraphs.indexOf('Diapositive 2 — Actions'));
  });
});

describe('M2-L-9 : robustesse et messages', () => {
  it('XLSX : 150 000 lignes remplies : inspection sans erreur de pile, problème en français', () => {
    const rows: string[] = [row(1, ic('A1', '{{l.x}}'))];
    for (let r = 2; r <= 150_000; r++) rows.push(`<row r="${r}"><c r="A${r}"><v>${r}</v></c></row>`);
    const t = writeXlsxFile(f('f2.xlsx'), { sheet: sheetXml(rows.join('')) });
    expect(xlsxAdapter.inspect(t).problems).toEqual([expect.stringContaining('la ligne de liste (ligne 1) doit être la dernière ligne remplie')]);
  }, 60_000);

  it('DrawingML imbriqué sur 20 000 niveaux : refus expliqué en français (pas d’erreur de pile)', () => {
    const depth = 20_000;
    const nested = '<p:grpSp>'.repeat(depth) + '<p:sp><p:txBody><a:p><a:r><a:t>{{projet}}</a:t></a:r></a:p></p:txBody></p:sp>' + '</p:grpSp>'.repeat(depth);
    const s = pptxEntries().find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8').replace('</p:spTree>', `${nested}</p:spTree>`);
    const e = errorOf(() => pptxAdapter.inspect(writeZip(f('f3.pptx'), pptxEntries({ slides: [s] }))));
    expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est pas une présentation PowerPoint') });
    expect(JSON.stringify(e!.details)).toContain('imbriqués sur plus de 256 niveaux');
  });

  it('cellule à formule visée par un emplacement : problème du fichier dès l’inspection', () => {
    const x = writeXlsxFile(f('f7.xlsx'), { sheet: sheetXml(row(1, `<c r="A1" t="str"><f>"{{"&amp;"projet}}"</f><v>{{projet}}</v></c>`)) });
    expect(xlsxAdapter.inspect(x).problems).toEqual([expect.stringContaining('des cellules calculées (formule) portent un emplacement (A1)')]);
  });

  it('ligne de liste à la dernière ligne du tableur : problème du fichier ; génération refusée au-delà', () => {
    const t = writeXlsxFile(f('b3.xlsx'), { sheet: sheetXml(row(1048576, ic('A1048576', '{{l.x}}'))) });
    expect(xlsxAdapter.inspect(t).problems).toEqual([expect.stringContaining('est la dernière ligne du tableur')]);
    const e = errorOf(() => xlsxAdapter.render(t, model({}, { l: [{ x: 'un' }, { x: 'deux' }] }), f('b3-out.xlsx')));
    expect(JSON.stringify(e?.details)).toContain('dépasserait la dernière ligne du tableur');
    expect(existsSync(f('b3-out.xlsx'))).toBe(false);
  });

  it('message du type de paquet ODF accordé (« présentation ODF attendue »)', () => {
    const t = writeOdt(f('m1.odp'), { type: ODS_TYPE, content: odsContentXml() });
    expect(errorOf(() => odpAdapter.inspect(t))?.details).toMatchObject({ detail: expect.stringContaining('(présentation ODF attendue)') });
    const o = writeOdt(f('m1.ods'), { type: ODP_TYPE, content: odpContentXml() });
    expect(errorOf(() => odsAdapter.inspect(o))?.details).toMatchObject({ detail: expect.stringContaining('(classeur ODF attendu)') });
  });
});

describe('M2-L-10 : emplacements hors des cellules, tableaux Excel', () => {
  it('en-tête de page et zone de texte : problèmes à l’inspection, restés tels quels au compte rendu de génération', () => {
    const drawing = `${DECL}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:twoCellAnchor><xdr:sp><xdr:txBody><a:bodyPr/><a:p><a:r><a:t>Projet {{projet}}</a:t></a:r></a:p></xdr:txBody></xdr:sp></xdr:twoCellAnchor></xdr:wsDr>`;
    const sheet = sheetXml(row(1, ic('A1', '{{objectif}}')), '<headerFooter><oddHeader>&amp;CRéférence {{reference}}</oddHeader></headerFooter>');
    const t = writeXlsxFile(f('h1.xlsx'), { sheet, extra: [{ name: 'xl/drawings/drawing1.xml', data: drawing }] });
    expect(xlsxAdapter.inspect(t).problems).toEqual([
      expect.stringContaining('l’emplacement {{reference}} est dans l’en-tête ou le pied de page'),
      expect.stringContaining('Emplacements dans une zone de texte ou une forme ({{projet}})'),
    ]);
    const report = xlsxAdapter.render(t, model({ objectif: 'O', projet: 'P', reference: 'R' }), f('h1-out.xlsx'));
    expect([...report.leftover].sort()).toEqual(['{{projet}}', '{{reference}}']);
  });

  it('ligne de liste dans une feuille qui contient un tableau Excel : problème du fichier', () => {
    const table = `${DECL}<table xmlns="${S}" id="1" name="Actions" displayName="Actions" ref="A1:B2"><autoFilter ref="A1:B2"/><tableColumns count="2"><tableColumn id="1" name="Titre"/><tableColumn id="2" name="Échéance"/></tableColumns></table>`;
    const sheet = sheetXml(row(1, ic('A1', 'Titre') + ic('B1', 'Échéance')) + row(2, ic('A2', '{{l.x}}') + ic('B2', '{{l.y}}')), '<tableParts count="1"><tablePart r:id="rIdTab"/></tableParts>');
    const t = writeXlsxFile(f('h2.xlsx'), {
      sheet,
      extra: [
        { name: 'xl/tables/table1.xml', data: table },
        { name: 'xl/worksheets/_rels/sheet1.xml.rels', data: `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdTab" Type="${R}/table" Target="../tables/table1.xml"/></Relationships>` },
      ],
    });
    expect(xlsxAdapter.inspect(t).problems).toEqual([expect.stringContaining('contient un tableau Excel (objet « Tableau »)')]);
  });

  it('témoin : classeur sans cas limite, lignes de liste ajoutées à la suite, valeurs en texte', () => {
    const t = writeXlsxFile(f('ok.xlsx'), { sheet: sheetXml(row(1, ic('A1', 'Titre')) + row(2, ic('A2', '{{l.x}}'))) });
    expect(xlsxAdapter.inspect(t).problems).toEqual([]);
    const out = f('ok-out.xlsx');
    xlsxAdapter.render(t, model({}, { l: [{ x: '=1+1' }, { x: 'deux' }] }), out);
    const xml = readZipPart(out, SHEET);
    expect(rowsOf(xml)).toEqual([1, 2, 3]);
    expect(cellOf(xml, 'A2')).toContain('t="inlineStr"');
    expect(cellOf(xml, 'A3')).toContain('deux');
  });
});
