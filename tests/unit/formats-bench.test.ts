/**
 * Chantier L, lot FMT-0 — banc des formats : chaque fichier exploitable du corpus (`tests/fixtures/formats/`) passe par
 * les quatre opérations de son adaptateur, avec une vérification de la fidélité déclarée. Les titres portent les
 * marques `formats:<format>:<opération>` citées par la matrice (`docs/formats/MATRICE.md`).
 *
 * Normalisation documentée de la fidélité F3 (génération) : chaque partie est comparée après analyse et
 * resérialisation par `core/documents/xml.ts` (guillemets doubles, éléments vides abrégés) ; les paragraphes qui
 * portent un emplacement (modèle) ou une valeur générée (document) sont remplacés par un repère ; les autres parties du
 * paquet sont comparées octet pour octet, sauf le type du paquet d'un modèle (`.dotx` → `.docx`, `.ott` → `.odt`…).
 * Mission 2 :
 * - présentations PowerPoint : les paragraphes `a:p` qui portent un emplacement dans le modèle sont repérés par leur rang
 *   (les valeurs générées n'y sont pas balisées) ;
 * - classeurs XLSX : dans chaque feuille, les cellules à emplacement (lues par la lecture de l'import) et la zone
 *   utilisée (`dimension`) sont remplacées par un repère ; dans le classeur (`xl/workbook.xml`), les noms définis de
 *   relecture (`_pos.…`) sont retirés ; les textes partagés sont repris à l'identique (textes des emplacements compris).
 */
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import type { RenderModel } from '../../src/core/documents/wordml';
import { elements, parseXml, rootElement, serializeNode, type XmlElement, type XmlNode } from '../../src/core/documents/xml';
import { proofTag } from '../../src/core/formats/types';
import { dateStyles, readSheet, sharedStrings, workbookSheets } from '../../src/core/imports/xlsx';
import { CORPUS, CORPUS_DIR, NOTE_FIXED_TEXTS, NOTE_SLOTS } from '../fixtures/formats/corpus';
import { zipEntries } from '../fixtures/formats/odf-builder';

const tmp = mkdtempSync(join(tmpdir(), 'formats-bench-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const PARAGRAPHS = new Set(['w:p', 'text:p', 'text:h', 'a:p']);
const TEXT_PARTS = /^(word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml|content\.xml|styles\.xml|ppt\/(slides|notesSlides|slideLayouts|slideMasters)\/[^/]+\.xml)$/;
const SHEET_PARTS = /^xl\/worksheets\/[^/]+\.xml$/;
const PACKAGE_TYPE_PARTS = new Set(['[Content_Types].xml', 'mimetype', 'META-INF/manifest.xml']);
const OUTPUT: Record<string, { ext: string; type: RegExp }> = {
  docx: { ext: '.docx', type: /wordprocessingml\.document\.main\+xml/ },
  dotx: { ext: '.docx', type: /wordprocessingml\.document\.main\+xml/ },
  odt: { ext: '.odt', type: /^application\/vnd\.oasis\.opendocument\.text$/ },
  ott: { ext: '.odt', type: /^application\/vnd\.oasis\.opendocument\.text$/ },
  ods: { ext: '.ods', type: /^application\/vnd\.oasis\.opendocument\.spreadsheet$/ },
  odp: { ext: '.odp', type: /^application\/vnd\.oasis\.opendocument\.presentation$/ },
  xlsx: { ext: '.xlsx', type: /spreadsheetml\.sheet\.main\+xml/ },
  xltx: { ext: '.xlsx', type: /spreadsheetml\.sheet\.main\+xml/ },
  pptx: { ext: '.pptx', type: /presentationml\.presentation\.main\+xml/ },
  // Mission 3 : variantes avec macros (un modèle produit le document de la même variante, macros conservées).
  docm: { ext: '.docm', type: /ms-word\.document\.macroEnabled\.main\+xml/ },
  xlsm: { ext: '.xlsm', type: /ms-excel\.sheet\.macroEnabled\.main\+xml/ },
  pptm: { ext: '.pptm', type: /ms-powerpoint\.presentation\.macroEnabled\.main\+xml/ },
};

/** Modèle de rendu complet : chaque valeur présente, une ligne par liste (même nombre de lignes que le modèle). */
function oneRowModel(slots: { slot: string; kind: 'scalar' | 'list'; columns: string[] }[]): RenderModel {
  const model: RenderModel = { scalars: {}, lists: {} };
  for (const s of slots) {
    if (s.kind === 'scalar') model.scalars[s.slot] = { text: `Valeur ${s.slot}`, label: s.slot };
    else model.lists[s.slot] = { label: s.slot, rows: [{ key: 'L-1', cells: Object.fromEntries(s.columns.map((c) => [c, { text: `Cellule ${c}`, label: c }])) }] };
  }
  return model;
}

/**
 * Squelette d'une partie : paragraphes à emplacement ou à valeur générée remplacés par un repère ; `indices` : rangs
 * (ordre du document) des paragraphes à repérer, quand les valeurs générées ne sont pas balisées (PowerPoint).
 */
function skeleton(xml: string, indices?: Set<number>): string {
  const doc = parseXml(xml);
  const marked = (p: XmlElement) => {
    const s = serializeNode(p);
    return s.includes('{{') || s.includes('"pos:');
  };
  let rank = 0;
  const visit = (e: XmlElement) => {
    e.children = e.children.map((c): XmlNode => {
      if (c.type !== 'element' || !PARAGRAPHS.has(c.name)) return c;
      const hit = indices ? indices.has(rank) : marked(c);
      rank++;
      return hit ? { type: 'element', name: 'PARAGRAPHE-A-EMPLACEMENT', attrs: [], children: [] } : c;
    });
    for (const c of elements(e)) visit(c);
  };
  visit(rootElement(doc));
  return doc.nodes.map(serializeNode).join('');
}

/** Rangs des paragraphes qui portent un emplacement dans une partie de modèle. */
function placeholderRanks(xml: string): Set<number> {
  const out = new Set<number>();
  let rank = 0;
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (PARAGRAPHS.has(c.name)) {
        if (serializeNode(c).includes('{{')) out.add(rank);
        rank++;
      }
      visit(c);
    }
  };
  visit(rootElement(parseXml(xml)));
  return out;
}

/** Squelette d'une feuille XLSX : cellules `refs` et zone utilisée remplacées par un repère. */
function sheetSkeleton(xml: string, refs: Set<string>): string {
  const doc = parseXml(xml);
  const visit = (e: XmlElement) => {
    e.children = e.children.map((c): XmlNode => {
      if (c.type !== 'element') return c;
      if (c.name === 'dimension') return { type: 'element', name: 'ZONE', attrs: [], children: [] };
      if (c.name === 'c' && refs.has(c.attrs.find((a) => a.name === 'r')?.raw ?? '')) return { type: 'element', name: 'CELLULE-A-EMPLACEMENT', attrs: [], children: [] };
      return c;
    });
    for (const c of elements(e)) visit(c);
  };
  visit(rootElement(doc));
  return doc.nodes.map(serializeNode).join('');
}

/** Références des cellules à emplacement de chaque feuille d'un classeur XLSX (lecture de l'import). */
function placeholderCells(entries: { name: string; data: Buffer }[]): Map<string, Set<string>> {
  const text = (n: string) => entries.find((e) => e.name === n)?.data.toString('utf8') ?? '';
  const { sheets, date1904 } = workbookSheets(text('xl/workbook.xml'), text('xl/_rels/workbook.xml.rels'));
  const strings = sharedStrings(text('xl/sharedStrings.xml'));
  const dates = dateStyles(text('xl/styles.xml'));
  const out = new Map<string, Set<string>>();
  for (const sh of sheets) {
    const refs = new Set<string>();
    for (const r of readSheet(text(sh.path), strings, dates, date1904).records) {
      r.cells.forEach((c, col) => c.includes('{{') && refs.add(`${String.fromCharCode(65 + col)}${r.line}`));
    }
    out.set(sh.path, refs);
  }
  return out;
}

/** Réglages d'impression posés à la génération (D-883) : titres de tableau répétés, feuille ajustée à la largeur. */
const withoutPrintSetup = (xml: string) => xml.replace('<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>', '').replace('<w:trPr><w:cantSplit/></w:trPr>', '').replace('<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>', '').replace('<pageSetup fitToHeight="0"/>', '');

/**
 * Colonnes égales d'un tableau rempli par une liste : elles prennent la place de leur contenu (D-1422). Comparées par la largeur de chaque
 * tableau, qui ne change pas ; les autres largeurs du fichier restent comparées telles quelles (`before` n'a pas de colonnes égales).
 */
const evenColumns = (xml: string, before: string) => {
  const grids = (x: string) => [...x.matchAll(/<w:tblGrid>(.*?)<\/w:tblGrid>/gs)].map((m) => [...m[1]!.matchAll(/w:w="(\d+)"/g)].map((w) => Number(w[1])));
  const [now, was] = [grids(xml), grids(before)];
  const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
  let out = xml;
  for (const [k, widths] of was.entries()) {
    const got = now[k] ?? [];
    if (JSON.stringify(got) === JSON.stringify(widths)) continue;
    expect(new Set(widths).size, 'seules des colonnes égales changent').toBe(1);
    expect(Math.abs(sum(got) - sum(widths)), 'la largeur du tableau reste').toBeLessThanOrEqual(widths.length);
    for (const w of got) out = out.replaceAll(`w:w="${w}"`, `w:w="${widths[0]}"`);
  }
  return out;
};

/** Classeur sans les noms définis de relecture, les titres répétés à l'impression (D-883) ni la demande de recalcul à l'ouverture (D-670, classeur à formules), posés à la génération. */
const withoutPosNames = (xml: string) => xml.replace(/<definedName name="_pos\.[^"]*"[^>]*>[^<]*<\/definedName>/g, '').replace(/<definedName name="_xlnm\.Print_Titles"[^>]*>[^<]*<\/definedName>/g, '').replace('<definedNames></definedNames>', '').replace(/<calcPr fullCalcOnLoad="1"\/>/, '');

/** Paquets seulement : les documents ODF à plat (un seul fichier XML) ont leur banc, `formats-plat.test.ts` (mission 3). */
// Bancs propres : documents à plat (`formats-plat.test.ts`), texte enrichi (`formats-rtf.test.ts`), formats importés
// comme pièce (`formats-pieces.test.ts`).
const FLAT = /\.(fod[tspg]|rtf|xml|eml|msg|odg|odf|vsdx|mpx)$/;
const valid = CORPUS.filter((f) => f.kind === 'valid' && !FLAT.test(f.file));

describe.each(valid.map((f) => [f.format, f] as const))('%s — banc du corpus', (format, f) => {
  const file = join(CORPUS_DIR, f.file);
  const adapter = adapterFor(file);

  it(`importer : emplacements, métadonnées identifiantes, aucun contenu actif, aide à la relecture (${proofTag(format, 'import')})`, () => {
    const i = adapter.inspect(file);
    expect(i.slots.map((s) => s.slot)).toEqual(NOTE_SLOTS);
    expect(i.problems).toEqual([]);
    expect(i.activeContent).toEqual(f.activeContent ?? []);
    expect(i.identifying.map((x) => x.split(' : ')[0])).toEqual(f.identifying);
    expect(i.review.texts.some((t) => t.text === 'Généré le […].')).toBe(true);
    // Fidélité F3 à l'import : la copie conservée sans retrait de métadonnées est identique octet pour octet.
    const copy = join(tmp, `import-${f.file.replace('/', '-')}`);
    copyFileSync(file, copy);
    expect(readFileSync(copy).equals(readFileSync(file))).toBe(true);
    expect(adapter.inspect(copy).slots).toEqual(i.slots);
  });

  it(`prévisualiser : texte des paragraphes, valeurs insérées, textes fixes conservés (${proofTag(format, 'preview')})`, () => {
    const slots = adapter.inspect(file).slots;
    const { paragraphs, report } = adapter.preview(file, oneRowModel(slots));
    expect(report.missing).toEqual([]);
    expect(report.leftover).toEqual([]);
    const all = paragraphs.join('\n');
    for (const t of NOTE_FIXED_TEXTS) expect(all).toContain(t);
    expect(all).toContain('Responsable');
    expect(all).toContain('Valeur objectif');
    expect(all).toContain('Cellule titre');
    expect(all).not.toContain('{{');
  });

  it(`générer : emplacements remplis et relus, tout le reste repris à l’identique après normalisation (${proofTag(format, 'generate')})`, () => {
    const slots = adapter.inspect(file).slots;
    const out = join(tmp, `gen-${f.file.replace('/', '-')}${OUTPUT[format]!.ext}`);
    const report = adapter.render(file, oneRowModel(slots), out);
    expect(report.missing).toEqual([]);
    expect(report.unbound).toEqual([]);
    expect(report.leftover).toEqual([]);
    expect(adapter.outputExtension).toBe(OUTPUT[format]!.ext);
    const before = zipEntries(file);
    const after = zipEntries(out);
    expect(after.map((e) => e.name)).toEqual(before.map((e) => e.name));
    const cells = ['xlsx', 'xltx', 'xlsm'].includes(format) ? placeholderCells(before) : null;
    for (const b of before) {
      const a = after.find((x) => x.name === b.name)!;
      const [ta, tb] = [a.data.toString('utf8'), b.data.toString('utf8')];
      if (TEXT_PARTS.test(b.name)) {
        // Présentations : valeurs générées non balisées (PowerPoint ; ODF depuis la mission 4, aucun signet) : repérées par leur rang.
        const ranks = ['pptx', 'pptm', 'odp'].includes(format) ? placeholderRanks(tb) : undefined;
        expect(evenColumns(withoutPrintSetup(skeleton(ta, ranks)), tb), b.name).toBe(skeleton(tb, ranks));
      } else if (cells && SHEET_PARTS.test(b.name)) expect(withoutPrintSetup(sheetSkeleton(ta, cells.get(b.name) ?? new Set())), b.name).toBe(sheetSkeleton(tb, cells.get(b.name) ?? new Set()));
      else if (cells && b.name === 'xl/workbook.xml') expect(withoutPosNames(ta), b.name).toBe(tb);
      else if (!PACKAGE_TYPE_PARTS.has(b.name)) expect(a.data.equals(b.data), b.name).toBe(true);
    }
    // Type du paquet produit : document (un modèle produit un document).
    const typePart = after.find((e) => e.name === 'mimetype') ?? after.find((e) => e.name === '[Content_Types].xml')!;
    expect(typePart.data.toString('utf8')).toMatch(OUTPUT[format]!.type);
    expect(typePart.data.toString('utf8')).not.toMatch(/template/);
    if (typePart.name === 'mimetype') {
      // ODF : `mimetype` en tête et non compressé.
      expect(after[0]!.name).toBe('mimetype');
      expect(after[0]!.method).toBe(0);
    }
    // Relecture : chaque valeur générée est retrouvée par son étiquette (sauf format sans relecture, dit comme tel).
    const read = adapter.read(out);
    expect(adapter.readsBack).toBe(f.readsBack ?? true);
    if (adapter.readsBack) {
      expect(read.controls.find((c) => c.tag === 'pos:objectif')?.text).toBe('Valeur objectif');
      expect(read.controls.find((c) => c.tag === 'pos:actions[L-1].titre')?.text).toBe('Cellule titre');
      expect(read.controls.find((c) => c.tag === 'pos:reference')?.text).toBe('Valeur reference');
    } else expect(read.controls).toEqual([]);
    expect(read.text).toContain('Valeur date');
    // Le document produit est lui-même exploitable (inspecté sans erreur, sans emplacement restant).
    expect(adapterFor(out).inspect(out).slots).toEqual([]);
  });

  it(`exporter : copie sans métadonnées identifiantes, seules les parties concernées modifiées (${proofTag(format, 'export')})`, () => {
    const out = join(tmp, `export-${f.file.replace('/', '-')}`);
    const removed = adapter.anonymizedCopy(file, out);
    expect(removed.map((x) => x.split(' : ')[0])).toEqual(f.identifying);
    expect(adapter.inspect(out).identifying).toEqual([]);
    const before = zipEntries(file);
    const after = zipEntries(out);
    expect(after.map((e) => e.name)).toEqual(before.map((e) => e.name));
    const changed = after.filter((a) => !a.data.equals(before.find((b) => b.name === a.name)!.data)).map((e) => e.name);
    expect(changed.length).toBeGreaterThan(0);
    for (const n of changed) expect(n).toMatch(/^(docProps\/|meta\.xml$)/);
    // Sans rien à retirer : copie à l'identique.
    const again = join(tmp, `export2-${f.file.replace('/', '-')}`);
    expect(adapter.anonymizedCopy(out, again)).toEqual([]);
    expect(readFileSync(again).equals(readFileSync(out))).toBe(true);
  });
});

describe('corpus : contenu actif et refus expliqués', () => {
  it('contenu actif ODF signalé, jamais exécuté : macros Basic, macro à l’ouverture, image liée, objet OLE (formats:odt:import)', () => {
    const macros = adapterFor('x.odt').inspect(join(CORPUS_DIR, 'texte/macros.odt'));
    expect(macros.activeContent.join('\n')).toMatch(/Macros \(Basic\/Standard\/Module1\.xml\)/);
    expect(macros.activeContent.join('\n')).toMatch(/Macro liée à un événement/);
    expect(macros.activeContent.join('\n')).toMatch(/Lien qui lance une macro \(vnd\.sun\.star\.script:Standard\.Module1\.Main/);
    expect(macros.activeContent.join('\n')).not.toMatch(/script-lc\.xml|script-lb\.xml/);
    expect(macros.remarks.filter((r) => r.code === 'active_content')).toHaveLength(macros.activeContent.length);
    const linked = adapterFor('x.odt').inspect(join(CORPUS_DIR, 'texte/lien-externe.odt'));
    expect(linked.activeContent).toEqual([
      'Ressource externe chargée à l’ouverture (image liée : https://exemple.invalid/logo.png).',
      'Objet OLE incorporé (./Object 1) : il peut contenir un programme ou un autre fichier.',
    ]);
    // Modèle attaché (`meta:template`) : contenu actif, comme le modèle attaché d'un DOCX ; aussi métadonnée identifiante.
    const attached = adapterFor('x.odt').inspect(join(CORPUS_DIR, 'texte/modele-attache.odt'));
    expect(attached.activeContent).toEqual(['Ressource externe chargée à l’ouverture (modèle attaché : ../modeles/exemple.ott).']);
    expect(attached.identifying).toContain('Modèle d’origine : Modèle Exemple SA');
  });

  it('refus expliqués : paquet d’un autre type, fichier corrompu (formats:odt:import)', () => {
    const adapter = adapterFor('x.odt');
    expect(() => adapter.inspect(join(CORPUS_DIR, 'texte/tableur.odt'))).toThrow(/n’est pas un texte ODF \(\.odt, \.ott\) exploitable/);
    try {
      adapter.inspect(join(CORPUS_DIR, 'texte/tableur.odt'));
    } catch (e) {
      expect((e as { details?: { detail?: string } }).details?.detail).toMatch(/spreadsheet/);
    }
    expect(() => adapter.inspect(join(CORPUS_DIR, 'texte/corrompu.odt'))).toThrow(/n’est pas un texte ODF/);
  });
});
