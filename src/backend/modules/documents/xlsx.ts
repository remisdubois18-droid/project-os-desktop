/**
 * Adaptateur des classeurs Excel comme MODÈLES (`.xlsx`, modèle `.xltx` qui produit un `.xlsx`) — mission 2 du
 * chantier L (FMT-2, partie modèles). Lecture des cellules par l'import (`core/imports/xlsx.ts`), écriture par les
 * primitives des connecteurs (`core/connectors/xlsx-sheet.ts`) : aucun second lecteur ni écrivain ; logique des modèles
 * dans `core/spreadsheets/xlsx-template.ts`. Mêmes garanties que les documents : contenu actif signalé (macros,
 * liaisons, DDE, connexions de données, formules externes), métadonnées identifiantes retirées au choix, aide à la
 * relecture, génération qui ne change que les cellules à emplacement (et ajoute les lignes des listes et les noms
 * définis de relecture). Une donnée n'est jamais écrite comme une formule ; un nombre ou une date seuls dans leur case le restent (D-670).
 */
import { NATIVE_LIMITS, type ContentReview, type NativeSheet } from '../../../core/contracts/api/documents';
import { editSheetXml, requestRecalcOnLoad, sheetHasFormula } from '../../../core/connectors/xlsx-sheet';
import { cellValues, numberFormatStyles, parseRef, readSheetGrid, richStringIndexes, SHEET_LOSSES, SheetCellError, type SheetCellContext, type SheetGrid } from '../../../core/spreadsheets/sheet-cells';
import { depthError, findActiveContent, sizeError } from '../../../core/documents/active-content';
import { XmlError, decodeXml, depthExceeds, parseXml, rawDepthExceeds, rawElementsExceed, rootElement, type XmlElement, type XmlNode } from '../../../core/documents/xml';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { summarizeInspection, type PartInspection, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import type { CsvParseResult } from '../../../core/imports/csv';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import { dateStyles, sharedStrings, workbookSheets } from '../../../core/imports/xlsx';
import { sheetPreviewLines } from '../../../core/spreadsheets/ods';
import { cellWriter } from '../../../core/spreadsheets/shown-cell';
import { inspectXlsxTemplate, readTemplateSheets, readXlsxControls, renderXlsxTemplate, headerFooterPlaceholders, reservedDefinedNames, type SheetContext, type TemplateSheet } from '../../../core/spreadsheets/xlsx-template';
import { PosError } from '../../../core/contracts/errors';
import { PLACEHOLDER_RE } from '../../../core/documents/wordml';
import { sheetCells } from '../../../core/spreadsheets/calc-results';
import { filledChart, type FilledSheet } from '../../../core/spreadsheets/sheet-charts';
import { CellStyles } from '../../../core/spreadsheets/typed-cells';
import type { DocumentFormatAdapter } from './adapters';
import { relatedPart, relationshipsOf } from './pptx';
import { pushTo } from '../../../core/domain/grouping';
import { plural } from '../../../core/domain/text';
import { anonymizedCopy, checkMainType, entryByPartName, ooxmlMetadataParts, encodeLike, identifyingOf, invalidPackage, ooxmlXmlParts, packageParts, packageRemarks, partText, readEntries as readPackage, replaceInPart, unreadableParts, writeEntries as writePackage, type Entry } from './package';
import { withoutDesign } from './template-design-file';

const CONTENT_TYPES = '[Content_Types].xml';
const WORKBOOK = 'xl/workbook.xml';
const STYLES = 'xl/styles.xml';
const WORKBOOK_RELS = 'xl/_rels/workbook.xml.rels';
const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml';
const SHEET_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
/** Dessins (zones de texte, formes) : leur texte n'est pas traité par la génération. */
const DRAWING_PART = /^xl\/drawings\/[^/]+\.xml$/i;
const CHART_PART = /^xl\/charts\/chart[^/]*\.xml$/i;

/** Types principaux avec macros (mission 3 de L : `.xlsm`, `.xltm`). */
const MACRO_TEMPLATE_MAIN = 'application/vnd.ms-excel.template.macroEnabled.main+xml';
const MACRO_SHEET_MAIN = 'application/vnd.ms-excel.sheet.macroEnabled.main+xml';

/**
 * Variante des classeurs Excel : sans macros (`.xlsx`, `.xltx` → `.xlsx`) ou avec macros (`.xlsm`, `.xltm` → `.xlsm`,
 * mission 3 de L ; macros jamais exécutées, signalées, conservées dans le classeur produit). `types` : types principaux
 * acceptés ; `conversions` : type d'un modèle → type du classeur produit.
 */
interface SheetVariant {
  format: 'xlsx' | 'xlsm';
  label: string;
  what: string;
  extensions: string[];
  outputExtension: string;
  declared: string[];
  types: string[];
  expected: string;
  conversions: [string, string][];
}
type Invalid = ReturnType<typeof invalidPackage>;
const defaultInvalid = invalidPackage('un classeur Excel (.xlsx, .xltx)');

const writeEntries = (out: string, entries: Entry[]): void => writePackage(out, entries, [CONTENT_TYPES]);

interface Model {
  sheets: TemplateSheet[];
  ctx: SheetContext;
  workbookXml: string;
  stylesXml: string | null;
}

/** Feuilles, textes partagés, styles de date et système de dates du classeur. */
function modelOf(entries: Entry[], invalid: Invalid = defaultInvalid): Model {
  /**
   * Texte d'une partie désignée par son nom de partie (casse ASCII ignorée, règle de l'OPC : M2R2-L-1), dont la
   * profondeur est contrôlée avant la lecture commune (M2R2-L-6) : refus expliqué, jamais une erreur de pile.
   */
  const text = (name: string) => {
    const e = entryByPartName(entries, name);
    const t = e ? partText(e) : undefined;
    // Profondeur mesurée sur le texte brut (sans analyse) : la lecture commune analyse ensuite la partie une seule fois.
    if (e && t !== undefined && rawDepthExceeds(t)) throw depthError(e.name);
    // Nombre d'éléments borné avant la lecture commune (EC-49).
    if (e && t !== undefined && rawElementsExceed(t)) throw sizeError(e.name);
    return t;
  };
  try {
    const workbookXml = text(WORKBOOK) ?? '';
    const { sheets, date1904 } = workbookSheets(workbookXml, text(WORKBOOK_RELS) ?? '');
    const strings = text('xl/sharedStrings.xml');
    const styles = text(STYLES);
    return {
      // Chemin de la feuille = nom réel de l'entrée (une relation peut différer par la casse) ; feuille absente : refus.
      sheets: sheets.map((s) => {
        const entry = entryByPartName(entries, s.path);
        if (!entry) throw new Error(`la feuille « ${s.name} » désigne une partie absente du paquet (${s.path})`);
        return { name: s.name, path: entry.name, xml: text(entry.name) ?? '' };
      }).filter((s) => s.xml !== ''),
      ctx: { strings: strings ? sharedStrings(strings) : [], dates: styles ? dateStyles(styles) : new Set(), date1904 },
      workbookXml,
      stylesXml: styles ?? null,
    };
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw invalid(e instanceof Error ? e.message : String(e));
  }
}

/** Graphiques liés aux feuilles : leurs plages suivent les lignes ajoutées (D-713). Un graphique illisible reste tel quel. */
function chartsOf(entries: Entry[], m: Model, result: ReturnType<typeof renderXlsxTemplate>, styles: CellStyles | null): Map<string, string> {
  const out = new Map<string, string>();
  const parts = entries.filter((e) => CHART_PART.test(e.name));
  if (parts.length === 0) return out;
  const sheets = new Map(
    m.sheets.map((s): [string, FilledSheet] => [
      s.name,
      { grown: result.grown.get(s.path) ?? new Map<number, number>(), cells: new Map(sheetCells(rootElement(parseXml(result.sheets.get(s.path) ?? s.xml)), m.ctx.strings).map((c) => [`${c.line}:${c.col}`, c])) },
    ]),
  );
  for (const e of parts) {
    const text = partText(e);
    if (!text || rawDepthExceeds(text) || rawElementsExceed(text)) continue;
    try {
      const next = filledChart(text, sheets, styles, m.ctx.date1904);
      if (next !== null) out.set(e.name, next);
    } catch (error) {
      if (!(error instanceof XmlError)) throw error;
    }
  }
  return out;
}

function render(entries: Entry[], model: RenderModel, v: SheetVariant, invalid: Invalid): { entries: Entry[]; report: RenderReport; sheets: TemplateSheet[]; ctx: SheetContext; stylesXml: string | null; shown: Map<string, Map<string, string>> } {
  const m = modelOf(entries, invalid);
  let result: ReturnType<typeof renderXlsxTemplate>;
  let stylesXml = m.stylesXml;
  let workbook: string;
  let charts = new Map<string, string>();
  try {
    const styles = stylesXml === null ? null : new CellStyles(stylesXml);
    result = renderXlsxTemplate(m.sheets, m.ctx, m.workbookXml, model, undefined, styles);
    charts = chartsOf(entries, m, result, styles);
    stylesXml = styles?.xml() ?? null;
    // Un calcul du modèle compte désormais de vrais nombres : le tableur le refait à l'ouverture.
    workbook = m.sheets.some((s) => sheetHasFormula(result.sheets.get(s.path) ?? s.xml)) ? requestRecalcOnLoad(result.workbookXml) : result.workbookXml;
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw invalid(e instanceof Error ? e.message : String(e));
  }
  // Emplacements hors des cellules (dessins, en-têtes et pieds de page) : non remplacés, signalés comme restés tels quels.
  const rendered = m.sheets.map((s) => ({ ...s, xml: result.sheets.get(s.path) ?? s.xml }));
  for (const x of outsideCells(entries, rendered)) if (!result.report.leftover.includes(x)) result.report.leftover.push(x);
  const stylesEntry = stylesXml === m.stylesXml ? undefined : entryByPartName(entries, STYLES);
  const out = entries.map((e) => {
    const sheet = result.sheets.get(e.name);
    if (sheet !== undefined) return { name: e.name, data: encodeLike(e, sheet) };
    const chart = charts.get(e.name);
    if (chart !== undefined) return { name: e.name, data: encodeLike(e, chart) };
    if (e.name === WORKBOOK) return { name: e.name, data: encodeLike(e, workbook) };
    if (e === stylesEntry) return { name: e.name, data: encodeLike(e, stylesXml!) };
    // Un modèle produit un classeur de la même variante (.xltx → .xlsx, .xltm → .xlsm).
    if (e.name === CONTENT_TYPES) return v.conversions.reduce((x, [from, to]) => replaceInPart(x, from, to), e);
    return e;
  });
  return { entries: out, report: result.report, sheets: rendered, ctx: m.ctx, stylesXml, shown: result.shown };
}

const isImage = (name: string) => /^xl\/media\//.test(name);

/**
 * Emplacements du texte d'un dessin (zones de texte, formes), paragraphe par paragraphe, sur le XML analysé (parcours
 * itératif, sans motif sur le texte brut : M2R2-L-2) ; dessin mal formé : aucun (il n'est pas lu).
 */
function drawingPlaceholders(e: Entry): string[] {
  const text = partText(e);
  if (!text || !text.includes('{{')) return [];
  // Nombre d'éléments borné avant l'analyse du dessin (M2R4-L-2 b).
  if (rawElementsExceed(text)) throw sizeError(e.name);
  let root: XmlElement;
  try {
    root = rootElement(parseXml(text, { externalDoctype: true }));
  } catch {
    return [];
  }
  if (depthExceeds(root)) throw depthError(e.name);
  const found: string[] = [];
  const stack: XmlElement[] = [root];
  while (stack.length) {
    const x = stack.pop()!;
    if (x.name.replace(/^.*:/, '') === 'p') {
      for (const m of textOf(x).matchAll(PLACEHOLDER_RE)) found.push(m[0]);
      continue;
    }
    for (const c of x.children) if (c.type === 'element') stack.push(c);
  }
  return found;
}

/** Texte des descendants d'un élément (parcours itératif). */
function textOf(e: XmlElement): string {
  const parts: string[] = [];
  const stack: XmlNode[] = [e];
  while (stack.length) {
    const n = stack.pop()!;
    if (n.type === 'text') parts.push(decodeXml(n.raw));
    else if (n.type === 'element') for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i]!);
  }
  return parts.join('');
}

/** Emplacements des dessins et des en-têtes ou pieds de page des feuilles lues (non traités : M2-L-10). */
function outsideCells(entries: Entry[], sheets: TemplateSheet[]): string[] {
  const found = new Set<string>();
  for (const e of entries) if (DRAWING_PART.test(e.name)) for (const x of drawingPlaceholders(e)) found.add(x);
  for (const s of sheets) for (const x of headerFooterPlaceholders(s.xml)) found.add(x);
  return [...found];
}

/** Une ligne de texte par ligne remplie de chaque feuille. */
const rowsText = (sheets: ReturnType<typeof readTemplateSheets>): string =>
  sheets.flatMap((s) => s.parsed.records.map((r) => r.cells.filter((c) => c.trim() !== '').join(' '))).filter((t) => t !== '').join('\n');

function reviewOf(entries: Entry[], read?: ReturnType<typeof readTemplateSheets>): ContentReview {
  const sheets = read ?? (() => {
    const m = modelOf(entries);
    return readTemplateSheets(m.sheets, m.ctx);
  })();
  const groups = sheets.map(({ sheet, parsed }) => ({ label: `Feuille « ${sheet.name} »`, paragraphs: parsed.records.flatMap((r) => r.cells.filter((c) => c.trim() !== '')) }));
  const images = entries.filter((e) => isImage(e.name)).map((e) => ({ name: e.name.slice('xl/media/'.length), bytes: e.data.length }));
  return reviewParagraphs(groups, images);
}

/** Aperçu en texte ; un nombre ou une date y a l'écriture de son format, comme dans le tableur (D-1490). */
const previewOf = (r: ReturnType<typeof render>) =>
  sheetPreviewLines(
    readTemplateSheets(r.sheets, r.ctx, undefined, cellWriter(r.stylesXml, r.ctx.date1904)).map(({ sheet, parsed }) => {
      const shown = r.shown.get(sheet.path);
      return { name: sheet.name, result: shown?.size ? { ...parsed, records: parsed.records.map((x) => ({ ...x, cells: x.cells.map((t, col) => shown.get(`${x.line}:${col}`) ?? t) })) } : parsed };
    }),
  );

/**
 * Feuille relue pour ses valeurs : un pourcentage retapé dans le tableur y est rangé 0,13 et affiché « 13 % ». Il se relit comme il
 * s'affiche, sinon il serait reporté cent fois trop petit dans la donnée.
 */
function withPercents(sheet: TemplateSheet, parsed: CsvParseResult, percent: ReadonlySet<number>): CsvParseResult {
  if (percent.size === 0) return parsed;
  const shown = new Map<number, Map<number, string>>();
  for (const c of elementsByLocalName(rootElement(parseXml(sheet.xml)), 'c')) {
    const attr = (name: string) => c.attrs.find((a) => a.name === name)?.raw;
    const at = parseRef(attr('r') ?? '');
    if (!at || !percent.has(Number(attr('s') ?? 0)) || (attr('t') ?? 'n') !== 'n') continue;
    const value = Number(textOf({ ...c, children: c.children.filter((x) => x.type === 'element' && x.name.replace(/^.*:/, '') === 'v') }) || NaN);
    // Quinze chiffres, comme le tableur : 0,07 × 100 donne 7 et non 7,000000000000001.
    if (Number.isFinite(value)) shown.set(at.line, (shown.get(at.line) ?? new Map<number, string>()).set(at.col, `${String(Number((value * 100).toPrecision(15))).replace('.', ',')} %`));
  }
  return { ...parsed, records: parsed.records.map((r) => (shown.has(r.line) ? { ...r, cells: r.cells.map((t, col) => shown.get(r.line)!.get(col) ?? t) } : r)) };
}

function sheetAdapter(v: SheetVariant): DocumentFormatAdapter {
  const invalid = invalidPackage(v.what);
  const readEntries = (file: string): Entry[] => {
    const entries = readPackage(file, invalid, [CONTENT_TYPES, WORKBOOK, WORKBOOK_RELS]);
    checkMainType(entries, WORKBOOK, v.types, v.what, v.expected, invalid);
    return entries;
  };
  return {
    format: v.format,
    label: v.label,
    extensions: v.extensions,
    outputExtension: v.outputExtension,
    readsBack: true,
    declarations: DOCUMENTS_FORMATS.filter((d) => v.declared.includes(d.format)),

    inspect(file) {
      const entries = readEntries(file);
      const m = modelOf(entries, invalid);
      const acc: PartInspection = { slots: new Map(), malformed: [] };
      let extra: string[];
      let read: ReturnType<typeof readTemplateSheets>;
      try {
        read = readTemplateSheets(m.sheets, m.ctx);
        extra = inspectXlsxTemplate(m.sheets, m.ctx, acc, read);
      } catch (e) {
        if (PosError.is(e)) throw e;
        throw invalid(e instanceof Error ? e.message : String(e));
      }
      const drawings = entries.filter((e) => DRAWING_PART.test(e.name)).flatMap(drawingPlaceholders);
      if (drawings.length) extra.push(`Emplacements dans une zone de texte ou une forme (${[...new Set(drawings)].join(', ')}) : ils ne sont pas remplacés dans un classeur. Placez-les dans des cellules, puis importez une nouvelle version.`);
      const { slots, problems } = summarizeInspection(acc);
      // Détection sur le contenu de toutes les parties XML (type déclaré compris) et des feuilles lues, quel que soit leur
      // nom (M2-L-4, M2R1-L-4).
      const activeContent = findActiveContent(packageParts(entries, ooxmlXmlParts(entries, m.sheets.map((x) => x.path))));
      const identifying = identifyingOf(entries, ooxmlMetadataParts(entries));
      const unreadable = unreadableParts(entries, undefined, ooxmlMetadataParts(entries));
      const remarks = packageRemarks(activeContent, identifying, entries.filter((e) => isImage(e.name)).length, unreadable);
      // Noms réservés à la relecture déjà présents dans le modèle : retirés à chaque génération (M2-L-1).
      const reserved = reservedDefinedNames(m.workbookXml);
      const notices = remarks.map((r) => r.message);
      if (reserved.length) notices.push(`Noms définis réservés à la relecture présents dans le classeur (${reserved.length}, préfixe « _pos. ») : ils sont retirés de chaque classeur produit et ne sont jamais relus.`);
      return { slots, problems: [...problems.map((p) => p.message), ...extra], notices, remarks, identifying, activeContent, unreadable, review: reviewOf(entries, read) };
    },

    review(file) {
      return reviewOf(readEntries(file));
    },

    render(template, model, out) {
      const r = render(readEntries(template), model, v, invalid);
      writeEntries(out, withoutDesign(r.entries));
      return r.report;
    },

    read(file) {
      const entries = readEntries(file);
      const m = modelOf(entries, invalid);
      const read = readTemplateSheets(m.sheets, m.ctx);
      // Styles lus seulement pour un classeur généré ici : lui seul porte des valeurs à relire.
      const styles = reservedDefinedNames(m.workbookXml).length ? entryByPartName(entries, 'xl/styles.xml') : undefined;
      const stylesText = styles && partText(styles);
      const percent = stylesText ? numberFormatStyles(stylesText).percent : new Set<number>();
      const sheets = read.map(({ sheet, parsed }) => ({ name: sheet.name, parsed: withPercents(sheet, parsed, percent) }));
      return { controls: readXlsxControls(m.workbookXml, sheets), text: rowsText(read) };
    },

    shownText(file) {
      const m = modelOf(readEntries(file), invalid);
      return rowsText(readTemplateSheets(m.sheets, m.ctx, undefined, cellWriter(m.stylesXml, m.ctx.date1904)));
    },

    anonymizedCopy(source, out) {
      const entries = readEntries(source);
      return anonymizedCopy(source, out, entries, writeEntries, undefined, ooxmlMetadataParts(entries));
    },

    preview(template, model) {
      const r = render(readEntries(template), model, v, invalid);
      return { paragraphs: previewOf(r), report: r.report };
    },
  };
}

export const xlsxAdapter = sheetAdapter({
  format: 'xlsx',
  label: 'classeurs Excel',
  what: 'un classeur Excel (.xlsx, .xltx)',
  extensions: ['.xlsx', '.xltx'],
  outputExtension: '.xlsx',
  declared: ['xlsx', 'xltx'],
  types: [SHEET_MAIN, TEMPLATE_MAIN],
  expected: 'classeur ou modèle Excel sans macros',
  conversions: [[TEMPLATE_MAIN, SHEET_MAIN]],
});

export const xlsmAdapter = sheetAdapter({
  format: 'xlsm',
  label: 'classeurs Excel avec macros',
  what: 'un classeur Excel avec macros (.xlsm, .xltm)',
  extensions: ['.xlsm', '.xltm'],
  outputExtension: '.xlsm',
  declared: ['xlsm'],
  // Type « macroEnabled » exigé (M3-L-5) : un classeur sans macros renommé en .xlsm est refusé, jamais produit sous une
  // extension qui ne correspond pas à son type.
  types: [MACRO_SHEET_MAIN, MACRO_TEMPLATE_MAIN],
  expected: 'classeur ou modèle Excel avec macros ; un classeur sans macros garde l’extension .xlsx ou .xltx',
  conversions: [[MACRO_TEMPLATE_MAIN, MACRO_SHEET_MAIN]],
});

/* ============================================================ Modification ciblée d'un classeur reçu (D-288, tranche Doc-G) */

/** Classeur sans macros, seule variante modifiée dans Project OS (Doc-G) : un `.xlsm` ou un modèle `.xltx` ne l'est pas. */
const NATIVE_WHAT = 'un classeur Excel sans macros (.xlsx)';
const nativeInvalid = invalidPackage(NATIVE_WHAT);

/** Entrées d'un classeur `.xlsx` à modifier : type principal « classeur sans macros » exigé (refus expliqué sinon). */
export function nativeWorkbookEntries(file: string): Entry[] {
  const entries = readPackage(file, nativeInvalid, [CONTENT_TYPES, WORKBOOK]);
  checkMainType(entries, WORKBOOK, [SHEET_MAIN], NATIVE_WHAT, 'classeur Excel sans macros', nativeInvalid);
  return entries;
}

/** Objets « Tableau » d'une feuille (relations `table` de la feuille) : plage et lignes d'en-tête (1 par défaut). */
function sheetTables(entries: Entry[], sheetPath: string): { ref: string; headerRows: number }[] {
  return relationshipsOf(entries, sheetPath, false, nativeInvalid)
    .filter((r) => /\/table$/.test(r.type))
    .flatMap((r) => {
      const entry = entryByPartName(entries, relatedPart(sheetPath, r.target));
      const t = entry ? partText(entry) : undefined;
      if (!t) return [];
      // Partie mal formée, trop profonde ou trop grande : refus expliqué (« paquet illisible »), jamais une erreur interne.
      if (rawDepthExceeds(t)) throw depthError(entry!.name);
      if (rawElementsExceed(t)) throw sizeError(entry!.name);
      let root: XmlElement;
      try {
        root = rootElement(parseXml(t));
      } catch (e) {
        throw nativeInvalid(`${entry!.name} : ${e instanceof Error ? e.message : String(e)}`);
      }
      const raw = (name: string) => root.attrs.find((a) => a.name === name)?.raw;
      return [{ ref: raw('ref') ?? '', headerRows: Number(raw('headerRowCount') ?? 1) }];
    });
}

interface NativeWorkbook {
  model: Model;
  grids: SheetGrid[];
}

function nativeWorkbook(entries: Entry[]): NativeWorkbook {
  const model = modelOf(entries, nativeInvalid);
  const sst = entryByPartName(entries, 'xl/sharedStrings.xml');
  const sstText = sst ? partText(sst) : undefined;
  let hidden: Set<string>;
  let rich: Set<number>;
  let formats: ReturnType<typeof numberFormatStyles> | undefined;
  try {
    hidden = new Set(
      elementsByLocalName(rootElement(parseXml(model.workbookXml)), 'sheet')
        .filter((s) => ['hidden', 'veryHidden'].includes(s.attrs.find((a) => a.name === 'state')?.raw ?? ''))
        .map((s) => decodeXml(s.attrs.find((a) => a.name === 'name')?.raw ?? '')),
    );
    rich = sstText ? richStringIndexes(sstText) : new Set();
    const styles = entryByPartName(entries, 'xl/styles.xml');
    const stylesText = styles ? partText(styles) : undefined;
    formats = stylesText ? numberFormatStyles(stylesText) : undefined;
  } catch (e) {
    throw nativeInvalid(e instanceof Error ? e.message : String(e));
  }
  const ctx: SheetCellContext = { strings: model.ctx.strings, rich, dates: model.ctx.dates, date1904: model.ctx.date1904, ...(formats ? { formats } : {}) };
  const limits = { rows: NATIVE_LIMITS.rows, columns: NATIVE_LIMITS.columns };
  const grids = model.sheets.map((s) => readSheetGrid({ name: s.name, xml: s.xml, hidden: hidden.has(s.name), tables: sheetTables(entries, s.path) }, ctx, limits));
  return { model, grids };
}

function elementsByLocalName(e: XmlElement, name: string): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (x: XmlElement) => {
    for (const c of x.children) {
      if (c.type !== 'element') continue;
      if (c.name.replace(/^.*:/, '') === name) out.push(c);
      visit(c);
    }
  };
  visit(e);
  return out;
}

/**
 * Feuilles d'un classeur reçu (grille des cellules, verrouillages avec motif ; feuille non modifiable ici dite avec son motif)
 * et pertes dites avant toute saisie : règles communes (`SHEET_LOSSES`), puis les feuilles gardées telles quelles.
 */
export function readNativeWorkbook(entries: Entry[]): { sheets: NativeSheet[]; losses: string[] } {
  const { grids } = nativeWorkbook(entries);
  const losses = [...SHEET_LOSSES];
  const locked = grids.filter((g) => g.locked !== null).length;
  // Contenu calculé hors des cellules : non rafraîchi par le recalcul à l'ouverture (relecture de Doc-G).
  const pivots = entries.filter((e) => /^xl\/pivotTables\/[^/]+\.xml$/i.test(e.name)).length;
  const charts = entries.filter((e) => /^xl\/charts\/chart[^/]*\.xml$/i.test(e.name)).length;
  if (pivots) losses.push(`${plural(pivots, 'tableau croisé dynamique', 'tableaux croisés dynamiques')} : ${pivots > 1 ? 'gardés' : 'gardé'} tel${pivots > 1 ? 's' : ''} quel${pivots > 1 ? 's' : ''}, non ${pivots > 1 ? 'actualisés' : 'actualisé'} ici ni par le recalcul à l’ouverture (à actualiser dans le tableur).`);
  if (charts) losses.push(`${plural(charts, 'graphique', 'graphiques')} : valeurs affichées mises à jour seulement par le tableur.`);
  if (locked) losses.push(locked > 1 ? `${locked} feuilles ne sont pas modifiables ici (protégées, masquées ou trop grandes) : gardées à l’identique.` : '1 feuille n’est pas modifiable ici (protégée, masquée ou trop grande) : gardée à l’identique.');
  return { sheets: grids, losses };
}

/**
 * Écrit les valeurs saisies dans un classeur reçu, par l'écrivain des connecteurs (`editSheetXml`), sur le modèle de
 * `connectors/files.ts` : seules les feuilles touchées sont réécrites, puis le recalcul à l'ouverture est demandé
 * (`requestRecalcOnLoad`) si le classeur contient une formule. Feuille inconnue ou non modifiable, cellule verrouillée ou hors de
 * la feuille, valeur illisible, cellule calculée signalée par l'écrivain (`blocked`), demande vide : `VALIDATION`, rien n'est écrit.
 */
export function editNativeWorkbook(entries: Entry[], edits: readonly { sheet: string; ref: string; value: string }[]): Entry[] {
  const refuse = (why: string) => new PosError('VALIDATION', `${why.replace(/\.$/, '')} : rien n’a été enregistré.`);
  if (edits.length === 0) throw new PosError('VALIDATION', 'Aucune modification à enregistrer.');
  const { model, grids } = nativeWorkbook(entries);
  const bySheet = new Map<string, { ref: string; value: string }[]>();
  for (const e of edits) {
    if (!grids.some((g) => g.name === e.sheet)) throw refuse(`La feuille « ${e.sheet} » n’existe pas dans ce classeur`);
    pushTo(bySheet, e.sheet, { ref: e.ref, value: e.value });
  }
  const rewritten = new Map<string, string>();
  for (const [name, list] of bySheet) {
    const grid = grids.find((g) => g.name === name)!;
    const sheet = model.sheets.find((s) => s.name === name)!;
    let cells: ReturnType<typeof cellValues>;
    try {
      cells = cellValues(grid, list, model.ctx.date1904);
    } catch (e) {
      if (e instanceof SheetCellError) throw refuse(`Feuille « ${name} », ${e.message.replace(/^Feuille « [^»]* » : /, '')}`);
      throw e;
    }
    let result: ReturnType<typeof editSheetXml>;
    try {
      result = editSheetXml(sheet.xml, { cells, appended: [], cleared: [] }, { dates: model.ctx.dates, date1904: model.ctx.date1904 });
    } catch (e) {
      throw nativeInvalid(e instanceof Error ? e.message : String(e));
    }
    // Règle unique des cellules calculées : la liste de l'écrivain ; rien n'est écrit si elle n'est pas vide.
    if (result.blocked.length) throw refuse(`Feuille « ${name} » : ${result.blocked.length > 1 ? 'cellules calculées' : 'cellule calculée'} ${result.blocked.join(', ')}`);
    if (result.xml !== sheet.xml) rewritten.set(sheet.path, result.xml);
  }
  if (rewritten.size === 0) throw new PosError('VALIDATION', 'Aucune modification à enregistrer : les valeurs envoyées sont celles de la version de départ.');
  // Formules du classeur qui peuvent dépendre des cellules écrites : recalcul demandé à l'ouverture (modèle de `files.ts`).
  const formulas = model.sheets.some((s) => sheetHasFormula(rewritten.get(s.path) ?? s.xml));
  let workbook: string | null = null;
  if (formulas) {
    try {
      const asked = requestRecalcOnLoad(model.workbookXml);
      if (asked !== model.workbookXml) workbook = asked;
    } catch (e) {
      throw nativeInvalid(e instanceof Error ? e.message : String(e));
    }
  }
  return entries.map((e) => {
    const sheet = rewritten.get(e.name);
    if (sheet !== undefined) return { name: e.name, data: encodeLike(e, sheet) };
    if (workbook !== null && e.name === entryByPartName(entries, WORKBOOK)!.name) return { name: e.name, data: encodeLike(e, workbook) };
    return e;
  });
}
