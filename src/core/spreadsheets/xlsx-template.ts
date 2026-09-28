/**
 * Classeurs XLSX comme MODÈLES (mission 2 du chantier L, FMT-2 partie modèles) — logique pure, sans second lecteur ni
 * second écrivain : lecture des cellules par `core/imports/xlsx.ts` (`readSheet`, coordination, lecture seule),
 * écriture des cellules par `core/connectors/xlsx-sheet.ts` (`editSheetXml`, `TECH.xlsx-ecriture`, chantier M,
 * lecture seule). Même syntaxe d'emplacements que les documents (`{{nom}}`, `{{liste.colonne}}`, `wordml.ts`).
 *
 * Règles :
 * - un emplacement est reconnu dans le texte d'une cellule (texte partagé ou en ligne) ; la cellule reçoit le texte de
 *   la cellule où chaque emplacement est remplacé par sa valeur ; toute valeur est écrite comme du TEXTE (`inlineStr`),
 *   jamais comme une formule : une valeur qui commence par `=`, `+`, `-` ou `@` reste un texte (injection de
 *   formules) ; seule exception, celle de l'écriture commune : une date dans une cellule déjà au format date ;
 * - une liste (`{{liste.colonne}}`) occupe une ligne, qui doit être la DERNIÈRE ligne remplie de sa feuille (les lignes
 *   ajoutées suivent, sans décaler de ligne ni de formule) et ne pas contenir de formule ; une seule liste par ligne ;
 * - chaque valeur générée est repérée par un nom défini du classeur (`_pos.<étiquette en hexadécimal>.<n>`), que les
 *   tableurs conservent et déplacent avec la cellule : la relecture (divergences, UC-28) lit la cellule nommée et
 *   retrouve la valeur grâce au texte d'origine de la cellule (commentaire du nom) ;
 * - une valeur absente est écrite comme le marqueur visible `[Valeur absente : …]` (sans surlignage), jamais inventée.
 */
import { decodeXml, el, elements, escapeXml, parseXml, rootElement, serializeXml, type XmlElement } from '../documents/xml';
import {
  cellTag,
  emptyListTag,
  EMPTY_LIST_TEXT,
  MISSING_MARKER_RE,
  missingMarker,
  parsePlaceholder,
  parseTag,
  PLACEHOLDER_RE,
  scalarTag,
  type PartInspection,
  type ReadControl,
  type RenderModel,
  type RenderReport,
} from '../documents/wordml';
import { columnLetters, editSheetXml, type XlsxCellEdit } from '../connectors/xlsx-sheet';
import { readSheet } from '../imports/xlsx';
import type { CsvParseResult } from '../imports/csv';

export interface TemplateSheet {
  name: string;
  path: string;
  xml: string;
}

export interface SheetContext {
  strings: string[];
  dates: Set<number>;
  date1904: boolean;
}

/** Préfixe des noms définis posés à la génération. */
export const NAME_PREFIX = '_pos.';

const hex = (s: string) => Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h: string) => new TextDecoder().decode(new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16))));

/** Nom défini d'une valeur générée : caractères permis par les tableurs, étiquette réversible. */
export function definedNameOf(tag: string, n: number): string {
  return `${NAME_PREFIX}${hex(tag)}.${n}`;
}

/** Étiquette `pos:…` d'un nom défini généré ; `null` sinon. */
export function tagOfDefinedName(name: string): string | null {
  const m = /^_pos\.([0-9a-f]+)\.\d+$/i.exec(name);
  return m ? unhex(m[1]!) : null;
}

interface CellPlaceholder {
  sheet: string;
  line: number;
  col: number;
  text: string;
}

function cellsWithPlaceholders(sheet: TemplateSheet, parsed: CsvParseResult): CellPlaceholder[] {
  const out: CellPlaceholder[] = [];
  for (const r of parsed.records) r.cells.forEach((text, col) => text.includes('{{') && out.push({ sheet: sheet.name, line: r.line, col, text }));
  return out;
}

const listSlotsOf = (text: string) => [...text.matchAll(PLACEHOLDER_RE)].map((m) => parsePlaceholder(m[1]!)).filter((p) => p?.column).map((p) => p!.slot);

/** Vrai si la feuille a une formule (`<f>`) dans une cellule de la ligne donnée. */
function rowHasFormula(sheetXml: string, line: number): boolean {
  const local = (e: XmlElement) => e.name.replace(/^.*:/, '');
  let expected = 1;
  const visit = (e: XmlElement): boolean => {
    for (const c of elements(e)) {
      if (local(c) === 'row') {
        const r = Number(decodeXml(c.attrs.find((a) => a.name === 'r')?.raw ?? String(expected)));
        expected = r + 1;
        if (r === line && elements(c).some((cell) => local(cell) === 'c' && elements(cell).some((x) => local(x) === 'f'))) return true;
      } else if (visit(c)) return true;
    }
    return false;
  };
  return visit(rootElement(parseXml(sheetXml)));
}

/** Lecture des feuilles d'un modèle (cellules en texte), pour l'inspection, l'aperçu et la relecture. */
export function readTemplateSheets(sheets: TemplateSheet[], ctx: SheetContext): { sheet: TemplateSheet; parsed: CsvParseResult }[] {
  return sheets.map((sheet) => ({ sheet, parsed: readSheet(sheet.xml, ctx.strings, ctx.dates, ctx.date1904) }));
}

/** Recense les emplacements d'un modèle de classeur dans la synthèse commune ; problèmes propres aux classeurs rendus. */
export function inspectXlsxTemplate(sheets: TemplateSheet[], ctx: SheetContext, into: PartInspection): string[] {
  const problems: string[] = [];
  for (const { sheet, parsed } of readTemplateSheets(sheets, ctx)) {
    const lastFilled = Math.max(0, ...parsed.records.filter((r) => r.cells.some((c) => c !== '')).map((r) => r.line));
    const listRows = new Map<number, Set<string>>();
    for (const cell of cellsWithPlaceholders(sheet, parsed)) {
      for (const m of cell.text.matchAll(PLACEHOLDER_RE)) {
        const name = parsePlaceholder(m[1]!);
        if (!name) {
          if (!into.malformed.includes(m[1]!)) into.malformed.push(m[1]!);
          continue;
        }
        let e = into.slots.get(name.slot);
        if (!e) {
          e = { scalar: 0, list: 0, columns: new Set(), outsideRow: 0, rowsWithOtherList: 0 };
          into.slots.set(name.slot, e);
        }
        if (name.column) {
          e.list++;
          e.columns.add(name.column);
          if (!listRows.has(cell.line)) listRows.set(cell.line, new Set());
          listRows.get(cell.line)!.add(name.slot);
        } else e.scalar++;
      }
    }
    for (const [line, slots] of listRows) {
      if (slots.size > 1) for (const s of [...slots].slice(1)) into.slots.get(s)!.rowsWithOtherList++;
      if (line !== lastFilled) {
        problems.push(`Dans la feuille « ${sheet.name} », la ligne de liste (ligne ${line}) doit être la dernière ligne remplie : les lignes ajoutées décaleraient les lignes suivantes (et les formules qui les désignent). Déplacez la liste en bas de la feuille, puis importez une nouvelle version.`);
      }
      if (rowHasFormula(sheet.xml, line)) problems.push(`Dans la feuille « ${sheet.name} », la ligne de liste (ligne ${line}) contient une formule : elle ne peut pas être répétée à l’identique. Retirez la formule de cette ligne.`);
    }
  }
  return problems;
}

interface NamedValue {
  tag: string;
  sheet: string;
  line: number;
  col: number;
  /** Texte de la cellule du modèle (pour retrouver la valeur dans une cellule qui contient aussi du texte fixe). */
  template: string;
  /** Rang de l'emplacement dans ce texte. */
  index: number;
}

export interface XlsxRenderResult {
  /** Feuilles réécrites (chemin → XML). */
  sheets: Map<string, string>;
  /** Classeur (`xl/workbook.xml`) avec les noms définis des valeurs générées. */
  workbookXml: string;
  report: RenderReport;
}

/** Génère un classeur depuis un modèle : cellules à emplacements réécrites, lignes de liste ajoutées, noms définis. */
export function renderXlsxTemplate(sheets: TemplateSheet[], ctx: SheetContext, workbookXml: string, model: RenderModel): XlsxRenderResult {
  const report: RenderReport = { filled: [], missing: [], unbound: [], leftover: [] };
  const names: NamedValue[] = [];
  const out = new Map<string, string>();
  const filled = (slot: string) => {
    if (!report.filled.includes(slot)) report.filled.push(slot);
  };

  for (const { sheet, parsed } of readTemplateSheets(sheets, ctx)) {
    const cells = cellsWithPlaceholders(sheet, parsed);
    if (cells.length === 0) continue;
    const edits: XlsxCellEdit[] = [];
    const appended: (string | number)[][] = [];

    /** Texte d'une cellule, emplacements remplacés ; `list` : valeurs de la ligne de liste en cours. */
    const fill = (cell: CellPlaceholder, line: number, list?: { slot: string; row: RenderModel['lists'][string]['rows'][number] | null; label: string }): string => {
      let index = 0;
      return cell.text.replace(PLACEHOLDER_RE, (whole, inner: string) => {
        const i = index++;
        const p = parsePlaceholder(inner);
        if (!p) return whole;
        let tag: string;
        let text: string;
        if (p.column) {
          if (list && list.slot === p.slot) {
            if (list.row === null) {
              // Liste vide : « Aucun élément » dans la première colonne de liste, les autres vides.
              const first = cells.filter((c) => c.line === cell.line && listSlotsOf(c.text).includes(p.slot)).sort((a, b) => a.col - b.col)[0];
              if (first !== cell || i !== 0) return '';
              names.push({ tag: emptyListTag(p.slot), sheet: sheet.name, line, col: cell.col, template: cell.text, index: i });
              filled(p.slot);
              return EMPTY_LIST_TEXT;
            }
            const v = list.row.cells[p.column] ?? { text: null, label: `${list.label} — ${p.column}` };
            tag = cellTag(p.slot, list.row.key, p.column);
            if (v.text === null) {
              report.missing.push({ slot: p.slot, rowKey: list.row.key, column: p.column, label: v.label });
              text = missingMarker(v.label);
            } else {
              filled(p.slot);
              text = v.text;
            }
          } else {
            const known = model.lists[p.slot];
            const label = known ? `${known.label} — ${p.column}` : `${p.slot}.${p.column}`;
            if (!known && !report.unbound.includes(p.slot)) report.unbound.push(p.slot);
            tag = known ? `pos:${p.slot}.${p.column}` : cellTag(p.slot, '?', p.column);
            report.missing.push({ slot: p.slot, rowKey: null, column: p.column, label });
            text = missingMarker(label);
          }
        } else {
          const v = model.scalars[p.slot];
          tag = scalarTag(p.slot);
          if (!v) {
            if (!report.unbound.includes(p.slot)) report.unbound.push(p.slot);
            report.missing.push({ slot: p.slot, rowKey: null, column: null, label: p.slot });
            text = missingMarker(p.slot);
          } else if (v.text === null) {
            report.missing.push({ slot: p.slot, rowKey: null, column: null, label: v.label });
            text = missingMarker(v.label);
          } else {
            filled(p.slot);
            text = v.text;
          }
        }
        names.push({ tag, sheet: sheet.name, line, col: cell.col, template: cell.text, index: i });
        return text;
      });
    };

    const listLines = new Map<number, string>();
    for (const c of cells) for (const s of listSlotsOf(c.text)) if (!listLines.has(c.line)) listLines.set(c.line, s);

    for (const c of cells) if (!listLines.has(c.line)) edits.push({ line: c.line, col: c.col, value: fill(c, c.line) });

    let styleFrom: number | undefined;
    for (const [line, slot] of listLines) {
      const list = model.lists[slot];
      const rowCells = cells.filter((c) => c.line === line);
      const template = parsed.records.find((r) => r.line === line)!;
      const rows = list ? (list.rows.length ? list.rows : [null]) : [null];
      if (!list && !report.unbound.includes(slot)) report.unbound.push(slot);
      rows.forEach((row, k) => {
        const target = line + k;
        const ctxList = list ? { slot, row, label: list.label } : undefined;
        if (k === 0) {
          for (const c of rowCells) edits.push({ line, col: c.col, value: fill(c, target, ctxList) });
        } else {
          // Ligne ajoutée : texte fixe de la ligne modèle repris, emplacements remplacés.
          appended.push(template.cells.map((text, col) => {
            const c = rowCells.find((x) => x.col === col);
            return c ? fill(c, target, ctxList) : text;
          }));
        }
      });
      styleFrom = line;
    }

    const result = editSheetXml(sheet.xml, { cells: edits, appended, cleared: [], ...(styleFrom !== undefined ? { styleFrom } : {}) }, { dates: ctx.dates, date1904: ctx.date1904 });
    if (result.blocked.length) {
      throw new Error(`cellules calculées visées par un emplacement (${result.blocked.join(', ')}) dans la feuille « ${sheet.name} »`);
    }
    out.set(sheet.path, result.xml);
  }

  // Emplacements restés tels quels (mal formés) : signalés.
  for (const { sheet, parsed } of readTemplateSheets(sheets.map((s) => ({ ...s, xml: out.get(s.path) ?? s.xml })), ctx)) {
    void sheet;
    for (const r of parsed.records) for (const c of r.cells) for (const m of c.matchAll(PLACEHOLDER_RE)) if (!report.leftover.includes(m[0])) report.leftover.push(m[0]);
  }
  return { sheets: out, workbookXml: withDefinedNames(workbookXml, names), report };
}

const quoteSheet = (name: string) => `'${name.replace(/'/g, "''")}'`;

/** Ajoute (ou remplace) les noms définis des valeurs générées, à la place prévue par le schéma. */
function withDefinedNames(workbookXml: string, names: NamedValue[]): string {
  const doc = parseXml(workbookXml);
  const root = rootElement(doc);
  const p = root.name.includes(':') ? root.name.slice(0, root.name.indexOf(':') + 1) : '';
  const local = (e: XmlElement) => e.name.replace(/^.*:/, '');
  let defined = elements(root).find((e) => local(e) === 'definedNames');
  if (!defined) {
    defined = el(`${p}definedNames`);
    // Ordre du schéma : … sheets, functionGroups, externalReferences, definedNames, calcPr …
    const after = ['externalReferences', 'functionGroups', 'sheets'].map((n) => elements(root).find((e) => local(e) === n)).find(Boolean);
    const at = after ? root.children.indexOf(after) + 1 : root.children.length;
    root.children.splice(at, 0, defined);
  }
  defined.children = defined.children.filter((c) => !(c.type === 'element' && (c.attrs.find((a) => a.name === 'name')?.raw ?? '').startsWith(NAME_PREFIX)));
  const counts = new Map<string, number>();
  for (const n of names) {
    const k = (counts.get(n.tag) ?? 0) + 1;
    counts.set(n.tag, k);
    const ref = `${quoteSheet(n.sheet)}!$${columnLetters(n.col)}$${n.line}`;
    defined.children.push(el(`${p}definedName`, { name: definedNameOf(n.tag, k), comment: JSON.stringify({ t: n.template, i: n.index }), hidden: '1' }, [{ type: 'text', raw: escapeXml(ref) }]));
  }
  return serializeXml(doc);
}

/** Motif qui retrouve les valeurs dans le texte d'une cellule générée à partir du texte du modèle. */
function valuePattern(template: string): RegExp {
  let src = '';
  let last = 0;
  for (const m of template.matchAll(PLACEHOLDER_RE)) {
    src += template.slice(last, m.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([\\s\\S]*?)';
    last = m.index + m[0].length;
  }
  src += template.slice(last).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${src}$`);
}

/** Référence `'Feuille'!$C$5` → feuille, ligne, colonne ; `null` si ce n'est pas une cellule unique. */
function parseRef(ref: string): { sheet: string; line: number; col: number } | null {
  const m = /^(?:'((?:[^']|'')+)'|([^!]+))!\$?([A-Z]{1,3})\$?(\d+)$/.exec(ref.trim());
  if (!m) return null;
  let col = 0;
  for (const ch of m[3]!) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { sheet: (m[1] ?? m[2]!).replace(/''/g, "'"), line: Number(m[4]), col: col - 1 };
}

/** Valeurs générées relues dans un classeur (noms définis `_pos.…`), dans l'ordre des noms. */
export function readXlsxControls(workbookXml: string, sheets: { name: string; parsed: CsvParseResult }[]): ReadControl[] {
  const out: ReadControl[] = [];
  const root = rootElement(parseXml(workbookXml));
  const defined = elements(root).find((e) => e.name.replace(/^.*:/, '') === 'definedNames');
  if (!defined) return out;
  for (const d of elements(defined)) {
    const name = decodeXml(d.attrs.find((a) => a.name === 'name')?.raw ?? '');
    const tag = tagOfDefinedName(name);
    const parsed = tag ? parseTag(tag) : null;
    if (!tag || !parsed) continue;
    const ref = parseRef(d.children.map((c) => (c.type === 'text' ? decodeXml(c.raw) : '')).join(''));
    if (!ref) continue;
    const sheet = sheets.find((s) => s.name === ref.sheet);
    const cell = sheet?.parsed.records.find((r) => r.line === ref.line)?.cells[ref.col] ?? '';
    let raw = cell;
    try {
      const meta = JSON.parse(decodeXml(d.attrs.find((a) => a.name === 'comment')?.raw ?? '{}')) as { t?: string; i?: number };
      if (meta.t) {
        const m = valuePattern(meta.t).exec(cell);
        if (m) raw = m[(meta.i ?? 0) + 1] ?? cell;
      }
    } catch {
      // Commentaire illisible : la cellule entière est relue.
    }
    out.push({ tag, parsed, raw, text: MISSING_MARKER_RE.test(raw.trim()) ? null : raw });
  }
  return out;
}
