/**
 * Adaptateur des classeurs Excel comme MODÈLES (`.xlsx`, modèle `.xltx` qui produit un `.xlsx`) — mission 2 du
 * chantier L (FMT-2, partie modèles). Lecture des cellules par l'import (`core/imports/xlsx.ts`), écriture par les
 * primitives des connecteurs (`core/connectors/xlsx-sheet.ts`) : aucun second lecteur ni écrivain ; logique des modèles
 * dans `core/spreadsheets/xlsx-template.ts`. Mêmes garanties que les documents : contenu actif signalé (macros,
 * liaisons, DDE, connexions de données, formules externes), métadonnées identifiantes retirées au choix, aide à la
 * relecture, génération qui ne change que les cellules à emplacement (et ajoute les lignes des listes et les noms
 * définis de relecture). Toute valeur est écrite comme du texte : jamais une formule.
 */
import type { ContentReview } from '../../../core/contracts/api/documents';
import { depthError, findActiveContent, sizeError } from '../../../core/documents/active-content';
import { decodeXml, depthExceeds, parseXml, rawDepthExceeds, rawElementsExceed, rootElement, type XmlElement, type XmlNode } from '../../../core/documents/xml';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { summarizeInspection, type PartInspection, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import { dateStyles, sharedStrings, workbookSheets } from '../../../core/imports/xlsx';
import { sheetPreviewLines } from '../../../core/spreadsheets/ods';
import { inspectXlsxTemplate, readTemplateSheets, readXlsxControls, renderXlsxTemplate, headerFooterPlaceholders, reservedDefinedNames, type SheetContext, type TemplateSheet } from '../../../core/spreadsheets/xlsx-template';
import { PosError } from '../../../core/contracts/errors';
import { PLACEHOLDER_RE } from '../../../core/documents/wordml';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, entryByPartName, ooxmlMetadataParts, encodeLike, identifyingOf, invalidPackage, ooxmlXmlParts, packageParts, packageRemarks, partText, readEntries as readPackage, replaceInPart, unreadableParts, writeEntries as writePackage, type Entry } from './package';

const CONTENT_TYPES = '[Content_Types].xml';
const WORKBOOK = 'xl/workbook.xml';
const WORKBOOK_RELS = 'xl/_rels/workbook.xml.rels';
const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml';
const SHEET_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
/** Dessins (zones de texte, formes) : leur texte n'est pas traité par la génération. */
const DRAWING_PART = /^xl\/drawings\/[^/]+\.xml$/i;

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
    const styles = text('xl/styles.xml');
    return {
      // Chemin de la feuille = nom réel de l'entrée (une relation peut différer par la casse) ; feuille absente : refus.
      sheets: sheets.map((s) => {
        const entry = entryByPartName(entries, s.path);
        if (!entry) throw new Error(`la feuille « ${s.name} » désigne une partie absente du paquet (${s.path})`);
        return { name: s.name, path: entry.name, xml: text(entry.name) ?? '' };
      }).filter((s) => s.xml !== ''),
      ctx: { strings: strings ? sharedStrings(strings) : [], dates: styles ? dateStyles(styles) : new Set(), date1904 },
      workbookXml,
    };
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw invalid(e instanceof Error ? e.message : String(e));
  }
}

function render(entries: Entry[], model: RenderModel, v: SheetVariant, invalid: Invalid): { entries: Entry[]; report: RenderReport; sheets: TemplateSheet[]; ctx: SheetContext } {
  const m = modelOf(entries, invalid);
  let result: ReturnType<typeof renderXlsxTemplate>;
  try {
    result = renderXlsxTemplate(m.sheets, m.ctx, m.workbookXml, model);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw invalid(e instanceof Error ? e.message : String(e));
  }
  // Emplacements hors des cellules (dessins, en-têtes et pieds de page) : non remplacés, signalés comme restés tels quels.
  const rendered = m.sheets.map((s) => ({ ...s, xml: result.sheets.get(s.path) ?? s.xml }));
  for (const x of outsideCells(entries, rendered)) if (!result.report.leftover.includes(x)) result.report.leftover.push(x);
  const out = entries.map((e) => {
    const sheet = result.sheets.get(e.name);
    if (sheet !== undefined) return { name: e.name, data: encodeLike(e, sheet) };
    if (e.name === WORKBOOK) return { name: e.name, data: encodeLike(e, result.workbookXml) };
    // Un modèle produit un classeur de la même variante (.xltx → .xlsx, .xltm → .xlsm).
    if (e.name === CONTENT_TYPES) return v.conversions.reduce((x, [from, to]) => replaceInPart(x, from, to), e);
    return e;
  });
  return { entries: out, report: result.report, sheets: rendered, ctx: m.ctx };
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

function reviewOf(entries: Entry[], read?: ReturnType<typeof readTemplateSheets>): ContentReview {
  const sheets = read ?? (() => {
    const m = modelOf(entries);
    return readTemplateSheets(m.sheets, m.ctx);
  })();
  const groups = sheets.map(({ sheet, parsed }) => ({ label: `Feuille « ${sheet.name} »`, paragraphs: parsed.records.flatMap((r) => r.cells.filter((c) => c.trim() !== '')) }));
  const images = entries.filter((e) => isImage(e.name)).map((e) => ({ name: e.name.slice('xl/media/'.length), bytes: e.data.length }));
  return reviewParagraphs(groups, images);
}

const previewOf = (sheets: TemplateSheet[], ctx: SheetContext) => sheetPreviewLines(readTemplateSheets(sheets, ctx).map(({ sheet, parsed }) => ({ name: sheet.name, result: parsed })));

function sheetAdapter(v: SheetVariant): DocumentFormatAdapter {
  const invalid = invalidPackage(v.what);
  const readEntries = (file: string): Entry[] => {
    const entries = readPackage(file, invalid, [CONTENT_TYPES, WORKBOOK, WORKBOOK_RELS]);
    const types = partText(entries.find((e) => e.name === CONTENT_TYPES)!) ?? '';
    if (!v.types.some((t) => types.includes(t))) throw invalid(`type de classeur non reconnu (${v.expected} attendu)`);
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
      writeEntries(out, r.entries);
      return r.report;
    },

    read(file) {
      const m = modelOf(readEntries(file), invalid);
      const sheets = readTemplateSheets(m.sheets, m.ctx).map(({ sheet, parsed }) => ({ name: sheet.name, parsed }));
      const text = sheets.flatMap((s) => s.parsed.records.map((r) => r.cells.filter((c) => c.trim() !== '').join(' '))).filter((t) => t !== '').join('\n');
      return { controls: readXlsxControls(m.workbookXml, sheets), text };
    },

    anonymizedCopy(source, out) {
      const entries = readEntries(source);
      return anonymizedCopy(source, out, entries, writeEntries, undefined, ooxmlMetadataParts(entries));
    },

    preview(template, model) {
      const r = render(readEntries(template), model, v, invalid);
      return { paragraphs: previewOf(r.sheets, r.ctx), report: r.report };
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
