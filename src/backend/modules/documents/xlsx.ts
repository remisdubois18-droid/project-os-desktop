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
import { findActiveContent } from '../../../core/documents/active-content';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { summarizeInspection, type PartInspection, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import { dateStyles, sharedStrings, workbookSheets } from '../../../core/imports/xlsx';
import { sheetPreviewLines } from '../../../core/spreadsheets/ods';
import { inspectXlsxTemplate, readTemplateSheets, readXlsxControls, renderXlsxTemplate, reservedDefinedNames, type SheetContext, type TemplateSheet } from '../../../core/spreadsheets/xlsx-template';
import { PosError } from '../../../core/contracts/errors';
import { PLACEHOLDER_RE } from '../../../core/documents/wordml';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, encodeLike, identifyingOf, invalidPackage, packageParts, packageRemarks, partText, readEntries as readPackage, replaceInPart, unreadableParts, writeEntries as writePackage, type Entry } from './package';

const CONTENT_TYPES = '[Content_Types].xml';
const WORKBOOK = 'xl/workbook.xml';
const WORKBOOK_RELS = 'xl/_rels/workbook.xml.rels';
const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml';
const SHEET_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
/**
 * Parties lues par la détection du contenu actif : relations, types et TOUTES les parties XML (une feuille, une liaison
 * ou une connexion est reconnue à son contenu, quel que soit son nom : relance 1, M2-L-4).
 */
const ACTIVE_PARTS = /\.rels$|\.xml$/i;
/** Dessins (zones de texte, formes) : leur texte n'est pas traité par la génération. */
const DRAWING_PART = /^xl\/drawings\/[^/]+\.xml$/i;

const invalid = invalidPackage('un classeur Excel (.xlsx, .xltx)');

const readEntries = (file: string): Entry[] => {
  const entries = readPackage(file, invalid, [CONTENT_TYPES, WORKBOOK, WORKBOOK_RELS]);
  const types = partText(entries.find((e) => e.name === CONTENT_TYPES)!) ?? '';
  if (!types.includes(SHEET_MAIN) && !types.includes(TEMPLATE_MAIN)) throw invalid('type de classeur non reconnu (classeur ou modèle Excel sans macros attendu)');
  return entries;
};
const writeEntries = (out: string, entries: Entry[]): void => writePackage(out, entries, [CONTENT_TYPES]);

interface Model {
  sheets: TemplateSheet[];
  ctx: SheetContext;
  workbookXml: string;
}

/** Feuilles, textes partagés, styles de date et système de dates du classeur. */
function modelOf(entries: Entry[]): Model {
  const text = (name: string) => {
    const e = entries.find((x) => x.name === name);
    return e ? partText(e) : undefined;
  };
  try {
    const workbookXml = text(WORKBOOK) ?? '';
    const { sheets, date1904 } = workbookSheets(workbookXml, text(WORKBOOK_RELS) ?? '');
    const strings = text('xl/sharedStrings.xml');
    const styles = text('xl/styles.xml');
    return {
      sheets: sheets.map((s) => ({ name: s.name, path: s.path, xml: text(s.path) ?? '' })).filter((s) => s.xml !== ''),
      ctx: { strings: strings ? sharedStrings(strings) : [], dates: styles ? dateStyles(styles) : new Set(), date1904 },
      workbookXml,
    };
  } catch (e) {
    throw invalid(e instanceof Error ? e.message : String(e));
  }
}

function render(entries: Entry[], model: RenderModel): { entries: Entry[]; report: RenderReport; sheets: TemplateSheet[]; ctx: SheetContext } {
  const m = modelOf(entries);
  let result: ReturnType<typeof renderXlsxTemplate>;
  try {
    result = renderXlsxTemplate(m.sheets, m.ctx, m.workbookXml, model);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw invalid(e instanceof Error ? e.message : String(e));
  }
  // Emplacements hors des cellules (dessins, en-têtes et pieds de page) : non remplacés, signalés comme restés tels quels.
  for (const x of outsideCells(entries, result.sheets)) if (!result.report.leftover.includes(x)) result.report.leftover.push(x);
  const out = entries.map((e) => {
    const sheet = result.sheets.get(e.name);
    if (sheet !== undefined) return { name: e.name, data: encodeLike(e, sheet) };
    if (e.name === WORKBOOK) return { name: e.name, data: encodeLike(e, result.workbookXml) };
    // Un modèle (.xltx) produit un classeur (.xlsx).
    if (e.name === CONTENT_TYPES) return replaceInPart(e, TEMPLATE_MAIN, SHEET_MAIN);
    return e;
  });
  return { entries: out, report: result.report, sheets: m.sheets.map((s) => ({ ...s, xml: result.sheets.get(s.path) ?? s.xml })), ctx: m.ctx };
}

const isImage = (name: string) => /^xl\/media\//.test(name);

/** Emplacements dans le texte des dessins et des en-têtes ou pieds de page des feuilles (non traités : M2-L-10). */
function outsideCells(entries: Entry[], sheets?: Map<string, string>): string[] {
  const found: string[] = [];
  for (const e of entries) {
    const drawing = DRAWING_PART.test(e.name);
    const text = drawing ? partText(e) : (sheets?.get(e.name) ?? (/^xl\/worksheets\//.test(e.name) ? partText(e) : undefined));
    if (!text || !text.includes('{{')) continue;
    const scope = drawing ? text.replace(/<[^>]*>/g, '') : [...text.matchAll(/<(?:\w+:)?(?:odd|even|first)(?:Header|Footer)>([\s\S]*?)<\//g)].map((m) => m[1]!).join(' ');
    for (const m of scope.matchAll(PLACEHOLDER_RE)) if (!found.includes(m[0])) found.push(m[0]);
  }
  return found;
}

function reviewOf(entries: Entry[]): ContentReview {
  const m = modelOf(entries);
  const groups = readTemplateSheets(m.sheets, m.ctx).map(({ sheet, parsed }) => ({ label: `Feuille « ${sheet.name} »`, paragraphs: parsed.records.flatMap((r) => r.cells.filter((c) => c.trim() !== '')) }));
  const images = entries.filter((e) => isImage(e.name)).map((e) => ({ name: e.name.slice('xl/media/'.length), bytes: e.data.length }));
  return reviewParagraphs(groups, images);
}

const previewOf = (sheets: TemplateSheet[], ctx: SheetContext) => sheetPreviewLines(readTemplateSheets(sheets, ctx).map(({ sheet, parsed }) => ({ name: sheet.name, result: parsed })));

export const xlsxAdapter: DocumentFormatAdapter = {
  format: 'xlsx',
  label: 'classeurs Excel',
  extensions: ['.xlsx', '.xltx'],
  outputExtension: '.xlsx',
  readsBack: true,
  declarations: DOCUMENTS_FORMATS.filter((d) => d.format === 'xlsx' || d.format === 'xltx'),

  inspect(file) {
    const entries = readEntries(file);
    const m = modelOf(entries);
    const acc: PartInspection = { slots: new Map(), malformed: [] };
    let extra: string[];
    try {
      extra = inspectXlsxTemplate(m.sheets, m.ctx, acc);
    } catch (e) {
      if (PosError.is(e)) throw e;
      throw invalid(e instanceof Error ? e.message : String(e));
    }
    const drawings = entries.filter((e) => DRAWING_PART.test(e.name)).flatMap((e) => [...(partText(e) ?? '').replace(/<[^>]*>/g, '').matchAll(PLACEHOLDER_RE)].map((x) => x[0]));
    if (drawings.length) extra.push(`Emplacements dans une zone de texte ou une forme (${[...new Set(drawings)].join(', ')}) : ils ne sont pas remplacés dans un classeur. Placez-les dans des cellules, puis importez une nouvelle version.`);
    const { slots, problems } = summarizeInspection(acc);
    const activeContent = findActiveContent(packageParts(entries, ACTIVE_PARTS));
    const identifying = identifyingOf(entries);
    const unreadable = unreadableParts(entries);
    const remarks = packageRemarks(activeContent, identifying, entries.filter((e) => isImage(e.name)).length, unreadable);
    // Noms réservés à la relecture déjà présents dans le modèle : retirés à chaque génération (M2-L-1).
    const reserved = reservedDefinedNames(m.workbookXml);
    const notices = remarks.map((r) => r.message);
    if (reserved.length) notices.push(`Noms définis réservés à la relecture présents dans le classeur (${reserved.length}, préfixe « _pos. ») : ils sont retirés de chaque classeur produit et ne sont jamais relus.`);
    return { slots, problems: [...problems.map((p) => p.message), ...extra], notices, remarks, identifying, activeContent, unreadable, review: reviewOf(entries) };
  },

  review(file) {
    return reviewOf(readEntries(file));
  },

  render(template, model, out) {
    const r = render(readEntries(template), model);
    writeEntries(out, r.entries);
    return r.report;
  },

  read(file) {
    const m = modelOf(readEntries(file));
    const sheets = readTemplateSheets(m.sheets, m.ctx).map(({ sheet, parsed }) => ({ name: sheet.name, parsed }));
    const text = sheets.flatMap((s) => s.parsed.records.map((r) => r.cells.filter((c) => c.trim() !== '').join(' '))).filter((t) => t !== '').join('\n');
    return { controls: readXlsxControls(m.workbookXml, sheets), text };
  },

  anonymizedCopy(source, out) {
    return anonymizedCopy(source, out, readEntries(source), writeEntries);
  },

  preview(template, model) {
    const r = render(readEntries(template), model);
    return { paragraphs: previewOf(r.sheets, r.ctx), report: r.report };
  },
};
