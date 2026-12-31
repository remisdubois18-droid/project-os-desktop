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
 *   formules) ; exceptions : une date dans une cellule déjà au format date, et une donnée du projet seule dans sa cellule,
 *   nombre ou date, écrite comme telle avec son format (`typed-cells.ts`, D-670) ;
 * - une liste (`{{liste.colonne}}`) occupe une ligne, qui doit être la DERNIÈRE ligne remplie de sa feuille (les lignes
 *   ajoutées suivent, sans décaler de ligne ni de formule) ;
 *   une formule simple de cette ligne se recopie sur les lignes ajoutées (D-711) ; une seule liste par ligne ;
 * - chaque valeur générée est repérée par un nom défini du classeur (`_pos.<étiquette en hexadécimal>.<n>`), que les
 *   tableurs conservent et déplacent avec la cellule : la relecture (divergences, UC-28) lit la cellule nommée et
 *   retrouve la valeur grâce au texte d'origine de la cellule (commentaire du nom) ;
 * - une valeur absente est écrite comme le repère visible « À compléter : … » (sans surlignage), jamais inventée.
 *
 * Relance 1 de la mission 2 (revue du moment C) :
 * - un nom défini réservé (`_pos.…`, toute casse, entités décodées) présent dans le MODÈLE est retiré à la génération et
 *   signalé à l'inspection (M2-L-1) ; la relecture extrait la valeur en temps linéaire (découpe sur les textes fixes) ;
 * - lecture bornée : au plus `TEMPLATE_MAX_CELLS` cellules lues pour tout le classeur (M2-L-2, borne de `readSheet`) ;
 * - ligne « remplie » au sens de l'écrivain (`<f>`, `<is>` ou `<v>` non vide, M2-L-5) ; cellule à formule visée par un
 *   emplacement, liste dans une feuille à tableau Excel, liste à la dernière ligne du tableur, emplacement dans l'en-tête
 *   ou le pied de page : problèmes du fichier dès l'inspection (M2-L-9, M2-L-10).
 */
import { decodeXml, el, elements, escapeXml, innerText, parseXml, rootElement, serializeXml, type XmlElement, type XmlNode } from '../documents/xml';
import {
  cellTag,
  emptyListTag,
  EMPTY_LIST_TEXT,
  parsePlaceholder,
  parseTag,
  PLACEHOLDER_RE,
  RenderBudget,
  scalarTag,
  type PartInspection,
  type ReadControl,
  type RenderCell,
  type RenderModel,
  type RenderReport,
} from '../documents/wordml';
import { emptyText, readValue, sheetMissingMarker } from '../documents/missing-marker';
import { columnLetters, editSheetXml, type XlsxCellEdit, type XlsxSheetEdits } from '../connectors/xlsx-sheet';
import { PosError } from '../contracts/errors';
import { readSheet, type CellWriter } from '../imports/xlsx';
import { MAX_CELL_CHARS } from './ods';
import { copiedDown, fileText, readFileCalc, type CalcNode } from './calc';
import { withResults } from './calc-results';
import { fitToWidth, withPrintTitles } from './print-setup';
import { cellNumber, type CellStyles, type TypedCell } from './typed-cells';
import { formatDateFr, isIsoDate } from '../domain/dates';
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

/** Étiquette `pos:…` d'un nom défini généré ; `null` sinon. Les noms des tableurs ne distinguent pas la casse. */
export function tagOfDefinedName(name: string): string | null {
  const m = /^_pos\.([0-9a-f]+)\.\d+$/i.exec(name);
  return m ? unhex(m[1]!) : null;
}

/** Nom réservé à la relecture (préfixe `_pos.`, toute casse) : jamais repris d'un modèle. */
const isReservedName = (name: string) => name.toLowerCase().startsWith(NAME_PREFIX);

/** Nombre maximal de cellules lues pour un modèle de classeur, toutes feuilles comprises (relance 1, M2-L-2). */
export const TEMPLATE_MAX_CELLS = 1_000_000;
/** Caractères : au plus `MAX_CELL_CHARS` (32 767, `ods.ts`) par cellule et 20 000 000 pour le classeur (M2R1-L-1). */
export const TEMPLATE_MAX_CHARS = 20_000_000;
/** Nombre maximal de lignes d'une feuille (Excel, LibreOffice Calc). */
export const MAX_SHEET_LINES = 1_048_576;

const localName = (e: XmlElement) => e.name.replace(/^.*:/, '');
const attrOf = (e: XmlElement, name: string) => {
  const a = e.attrs.find((x) => x.name === name);
  return a ? decodeXml(a.raw) : undefined;
};

/** Noms définis réservés (`_pos.…`) présents dans un classeur : signalés à l'inspection d'un modèle. */
export function reservedDefinedNames(workbookXml: string): string[] {
  const root = rootElement(parseXml(workbookXml));
  const defined = elements(root).find((e) => localName(e) === 'definedNames');
  return defined ? elements(defined).map((d) => attrOf(d, 'name') ?? '').filter(isReservedName) : [];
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

const colIndex = (ref: string): number | null => {
  const m = /^([A-Z]{1,3})\d*$/i.exec(ref.trim());
  if (!m) return null;
  let col = 0;
  for (const ch of m[1]!.toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
  return col - 1;
};

/** Faits d'une feuille lus sur son XML (un seul parcours, sans récursion ni décompte par étalement). */
interface SheetFacts {
  /** Dernière ligne remplie au sens de l'écrivain (`xlsx-sheet.ts`) : une cellule avec `<f>`, `<is>` ou `<v>` non vide. */
  lastFilled: number;
  /** Cellules à formule (`ligne:colonne`) ; lignes dont une formule ne sait pas se répéter (D-711). */
  formulaCells: Set<string>;
  formulaRows: Set<number>;
  /** Plages calculées par une formule matricielle ou une table de données (`t="array"`, `t="dataTable"`), comme l'écrivain. */
  computedRanges: { r1: number; c1: number; r2: number; c2: number }[];
  /** La feuille porte des tableaux Excel (objets « Tableau », `tableParts`). */
  tables: boolean;
  /** Texte des en-têtes et pieds de page. */
  headerFooter: string;
}

/** Plage `A1:B3` (ou cellule `A1`) → lignes et colonnes (indices de colonne à partir de 0). */
function parseRange(ref: string): { r1: number; c1: number; r2: number; c2: number } | null {
  const m = /^([A-Z]{1,3})(\d+)(?::([A-Z]{1,3})(\d+))?$/i.exec(ref.trim());
  if (!m) return null;
  const c1 = colIndex(m[1]!)!;
  const c2 = m[3] ? colIndex(m[3])! : c1;
  const r1 = Number(m[2]);
  const r2 = m[4] ? Number(m[4]) : r1;
  return { r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) };
}
/** Nombre de colonnes d'une feuille (Excel : XFD). */
const MAX_COLUMNS = 16_384;

/**
 * Cellules ou lignes couvertes par une plage calculée, pour un lot de requêtes (M2R2-L-4) : balayage des lignes dans
 * l'ordre, plages actives tenues dans un arbre de Fenwick sur les colonnes (ajout sur un intervalle, lecture en un
 * point) ; `O((plages + requêtes) × log colonnes)` au lieu de plages × requêtes. `col` absente : ligne entière.
 */
export function coveredByRanges(ranges: { r1: number; c1: number; r2: number; c2: number }[], queries: { line: number; col?: number }[]): boolean[] {
  const out = new Array<boolean>(queries.length).fill(false);
  if (ranges.length === 0) return out;
  const tree = new Int32Array(MAX_COLUMNS + 2);
  const add = (i: number, v: number) => {
    for (let k = i + 1; k <= MAX_COLUMNS + 1; k += k & -k) tree[k]! += v;
  };
  const at = (i: number) => {
    let sum = 0;
    for (let k = i + 1; k > 0; k -= k & -k) sum += tree[k]!;
    return sum;
  };
  const clamp = (c: number) => Math.min(MAX_COLUMNS - 1, Math.max(0, c));
  const toggle = (g: { c1: number; c2: number }, v: number) => {
    add(clamp(g.c1), v);
    add(clamp(g.c2) + 1, -v);
  };
  const byStart = [...ranges].sort((a, b) => a.r1 - b.r1);
  const byEnd = [...ranges].sort((a, b) => a.r2 - b.r2);
  const order = queries.map((_, i) => i).sort((a, b) => queries[a]!.line - queries[b]!.line);
  let i = 0;
  let j = 0;
  let active = 0;
  for (const q of order) {
    const { line, col } = queries[q]!;
    while (i < byStart.length && byStart[i]!.r1 <= line) {
      toggle(byStart[i++]!, 1);
      active++;
    }
    // Une plage terminée avant cette ligne a commencé avant elle : elle est déjà active.
    while (j < byEnd.length && byEnd[j]!.r2 < line) {
      toggle(byEnd[j++]!, -1);
      active--;
    }
    out[q] = col === undefined ? active > 0 : at(clamp(col)) > 0;
  }
  return out;
}

/** Emplacements des en-têtes et pieds de page d'une feuille (non remplacés dans un classeur : M2-L-10). */
export function headerFooterPlaceholders(sheetXml: string): string[] {
  return [...sheetFacts(sheetXml).headerFooter.matchAll(PLACEHOLDER_RE)].map((m) => m[0]);
}

/** Formule d'une ligne de liste, si elle sait se recopier sur les lignes ajoutées : simple, et dans la grammaire commune (`calc.ts`). */
const repeatedCalc = (f: XmlElement): CalcNode | null => (f.attrs.length === 0 ? readFileCalc(innerText(f)) : null);

function sheetFacts(sheetXml: string): SheetFacts {
  const root = rootElement(parseXml(sheetXml));
  const facts: SheetFacts = { lastFilled: 0, formulaCells: new Set(), formulaRows: new Set(), computedRanges: [], tables: false, headerFooter: '' };
  // Texte des descendants, parcours itératif (M2R3-L-5 : jamais une erreur de pile).
  const text = (e: XmlElement): string => {
    const parts: string[] = [];
    const stack: XmlNode[] = [e];
    while (stack.length) {
      const n = stack.pop()!;
      if (n.type === 'text') parts.push(decodeXml(n.raw));
      else if (n.type === 'element') for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i]!);
    }
    return parts.join('');
  };
  for (const part of elements(root)) {
    const kind = localName(part);
    if (kind === 'tableParts' && elements(part).length) facts.tables = true;
    if (kind === 'headerFooter') facts.headerFooter += text(part);
    if (kind !== 'sheetData') continue;
    let expected = 1;
    for (const row of elements(part)) {
      if (localName(row) !== 'row') continue;
      const line = Number(attrOf(row, 'r') ?? expected);
      expected = line + 1;
      let next = 0;
      for (const c of elements(row)) {
        if (localName(c) !== 'c') continue;
        const ref = attrOf(c, 'r');
        const col = ref ? colIndex(ref) : next;
        if (col === null) continue;
        next = col + 1;
        const kids = elements(c);
        const filled = kids.some((x) => ['is', 'f'].includes(localName(x)) || (localName(x) === 'v' && x.children.some((t) => t.type !== 'text' || t.raw !== '')));
        if (filled && line > facts.lastFilled) facts.lastFilled = line;
        for (const f of kids.filter((x) => localName(x) === 'f')) {
          facts.formulaCells.add(`${line}:${col}`);
          if (!repeatedCalc(f)) facts.formulaRows.add(line);
          const kind = attrOf(f, 't');
          const range = kind === 'array' || kind === 'dataTable' ? parseRange(attrOf(f, 'ref') ?? '') : null;
          if (range) facts.computedRanges.push(range);
        }
      }
    }
  }
  return facts;
}

/** Lecture des feuilles d'un modèle (cellules en texte), pour l'inspection, l'aperçu (`show` : comme le tableur les affiche) et la relecture. */
export function readTemplateSheets(sheets: TemplateSheet[], ctx: SheetContext, maxCells = TEMPLATE_MAX_CELLS, show?: CellWriter): { sheet: TemplateSheet; parsed: CsvParseResult }[] {
  let total = 0;
  let chars = 0;
  return sheets.map((sheet) => {
    // Borne de la lecture commune (`readSheet`, coordination) par feuille, puis borne du classeur entier.
    const parsed = readSheet(sheet.xml, ctx.strings, ctx.dates, ctx.date1904, { maxCells, ...(show ? { show } : {}) });
    for (const r of parsed.records) {
      total += r.cells.length;
      for (const c of r.cells) {
        // Un texte partagé peut être désigné par chaque cellule : les caractères sont comptés, pas seulement les cellules.
        if (c.length > MAX_CELL_CHARS) {
          throw new PosError(
            'VALIDATION',
            `Cellule trop longue dans la feuille « ${sheet.name} », ligne ${r.line} : ${c.length.toLocaleString('fr-FR')} caractères (au plus ${MAX_CELL_CHARS.toLocaleString('fr-FR')} par cellule). Raccourcissez le texte de la cellule.`,
            { sheet: sheet.name, line: r.line, maxChars: MAX_CELL_CHARS },
          );
        }
        chars += c.length;
      }
      if (chars > TEMPLATE_MAX_CHARS) {
        throw new PosError(
          'VALIDATION',
          `Classeur trop grand pour un modèle : plus de ${TEMPLATE_MAX_CHARS.toLocaleString('fr-FR')} caractères à lire (atteint dans la feuille « ${sheet.name} », ligne ${r.line}). Réduisez le texte du classeur ou découpez-le.`,
          { sheet: sheet.name, line: r.line, maxChars: TEMPLATE_MAX_CHARS },
        );
      }
    }
    if (total > maxCells) {
      throw new PosError(
        'VALIDATION',
        `Classeur trop grand pour un modèle : plus de ${maxCells.toLocaleString('fr-FR')} cellules à lire (atteint dans la feuille « ${sheet.name} »). Réduisez la zone utilisée du classeur (lignes ou colonnes vides mises en forme) ou découpez-le.`,
        { sheet: sheet.name, maxCells },
      );
    }
    return { sheet, parsed };
  });
}

/** Recense les emplacements d'un modèle de classeur dans la synthèse commune ; problèmes propres aux classeurs rendus. */
export function inspectXlsxTemplate(
  sheets: TemplateSheet[],
  ctx: SheetContext,
  into: PartInspection,
  /** Feuilles déjà lues (une seule lecture par inspection : M2R2-L-4). */
  read: { sheet: TemplateSheet; parsed: CsvParseResult }[] = readTemplateSheets(sheets, ctx),
): string[] {
  const problems: string[] = [];
  for (const { sheet, parsed } of read) {
    const facts = sheetFacts(sheet.xml);
    const listRows = new Map<number, Set<string>>();
    const calculated: string[] = [];
    for (const out of facts.headerFooter.matchAll(PLACEHOLDER_RE)) {
      problems.push(`Dans la feuille « ${sheet.name} », l’emplacement ${out[0]} est dans l’en-tête ou le pied de page : il n’est pas remplacé dans un classeur. Placez-le dans une cellule, puis importez une nouvelle version.`);
    }
    const placeholderCells = cellsWithPlaceholders(sheet, parsed);
    const inRange = coveredByRanges(facts.computedRanges, placeholderCells);
    placeholderCells.forEach((cell, k) => {
      if (facts.formulaCells.has(`${cell.line}:${cell.col}`) || inRange[k]) calculated.push(`${columnLetters(cell.col)}${cell.line}`);
    });
    for (const cell of placeholderCells) {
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
    if (calculated.length) {
      problems.push(`Dans la feuille « ${sheet.name} », des cellules calculées (formule) portent un emplacement (${calculated.join(', ')}) : leur valeur est recalculée par le tableur et ne peut pas être remplacée. Écrivez l’emplacement dans une cellule sans formule, puis importez une nouvelle version.`);
    }
    const listLines = [...listRows.keys()];
    const covered = coveredByRanges(facts.computedRanges, listLines.map((line) => ({ line })));
    const lineInRange = new Map(listLines.map((line, k) => [line, covered[k]!]));
    for (const [line, slots] of listRows) {
      if (slots.size > 1) for (const s of [...slots].slice(1)) into.slots.get(s)!.rowsWithOtherList++;
      if (line !== facts.lastFilled) {
        problems.push(`Dans la feuille « ${sheet.name} », la ligne de liste (ligne ${line}) doit être la dernière ligne remplie : les lignes ajoutées décaleraient les lignes suivantes (et les formules qui les désignent). Déplacez la liste en bas de la feuille, puis importez une nouvelle version.`);
      }
      if (facts.formulaRows.has(line) || lineInRange.get(line)) problems.push(`Dans la feuille « ${sheet.name} », la ligne de liste (ligne ${line}) contient une formule que Project OS ne sait pas répéter. Retirez cette formule, ou remplacez-la par un calcul simple comme =B6-C6.`);
      if (line >= MAX_SHEET_LINES) problems.push(`Dans la feuille « ${sheet.name} », la ligne de liste (ligne ${line}) est la dernière ligne du tableur : aucune ligne ne peut y être ajoutée. Remontez la liste, puis importez une nouvelle version.`);
      if (facts.tables) problems.push(`Dans la feuille « ${sheet.name} », la ligne de liste (ligne ${line}) est dans une feuille qui contient un tableau Excel (objet « Tableau ») : les lignes ajoutées resteraient hors de sa plage. Convertissez le tableau en plage ou placez la liste dans une autre feuille, puis importez une nouvelle version.`);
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
  /** Nombre ou date rangés dans la cellule : ce qui s'y relit, et le texte qu'il dit. */
  typed?: { read: number | string; text: string };
}

export interface XlsxRenderResult {
  /** Feuilles réécrites (chemin → XML). */
  sheets: Map<string, string>;
  /** Classeur (`xl/workbook.xml`) avec les noms définis des valeurs générées. */
  workbookXml: string;
  report: RenderReport;
  /** Texte à montrer d'une cellule qui porte un nombre ou une date (chemin → « ligne:colonne »). */
  shown: Map<string, Map<string, string>>;
  /** Lignes de liste de chaque feuille : ligne du modèle → dernière ligne écrite. */
  grown: Map<string, Map<number, number>>;
}

/** Nœuds XML d'une cellule écrite au rendu (`<c r t><is><t>texte</t></is></c>`), pour le budget du rendu. */
const CELL_NODES = 6;

/** Génère un classeur depuis un modèle : cellules à emplacements réécrites, lignes de liste ajoutées, noms définis. */
export function renderXlsxTemplate(sheets: TemplateSheet[], ctx: SheetContext, workbookXml: string, model: RenderModel, budget = new RenderBudget(), styles: CellStyles | null = null): XlsxRenderResult {
  const report: RenderReport = { filled: [], missing: [], unbound: [], leftover: [] };
  const names: NamedValue[] = [];
  const out = new Map<string, string>();
  const shown: XlsxRenderResult['shown'] = new Map();
  const grown: XlsxRenderResult['grown'] = new Map();
  /** Ligne de titres de la liste d'une feuille, à répéter en haut de chaque page imprimée (D-883). */
  const titles = new Map<string, number>();
  const filled = (slot: string) => {
    if (!report.filled.includes(slot)) report.filled.push(slot);
  };

  for (const { sheet, parsed } of readTemplateSheets(sheets, ctx)) {
    const cells = cellsWithPlaceholders(sheet, parsed);
    if (cells.length === 0) continue;
    const edits: XlsxCellEdit[] = [];
    const appended: XlsxSheetEdits['appended'] = [];
    const looks = styles ? cellStyles(sheet.xml) : new Map<string, number>();
    const calcs = lineCalcs(sheet.xml, new Set(cells.filter((c) => listSlotsOf(c.text).length > 0).map((c) => c.line)));
    const copies: { line: number; lines: number; empty: boolean }[] = [];
    const said = new Map<string, string>();
    shown.set(sheet.path, said);
    /** Donnée qui vient d'être écrite, quand elle est un nombre ou une date. */
    let last: TypedCell | undefined;

    /** Texte d'une cellule, emplacements remplacés ; `list` : valeurs de la ligne de liste en cours. */
    // Texte réellement produit compté au fil du rendu (M2R5-L-3, L-4) : refus dès le dépassement de la borne commune ;
    // une cellule écrite compte `CELL_NODES` nœuds (élément, référence, type, texte en ligne).
    const fill = (cell: CellPlaceholder, line: number, list?: { slot: string; row: RenderModel['lists'][string]['rows'][number] | null; label: string }): Pick<XlsxCellEdit, 'value' | 'style'> => {
      last = undefined;
      const produced = fillText(cell, line, list);
      budget.spend(produced.length, CELL_NODES);
      const typed = last && styles && ONE_SLOT.test(cell.text) ? typedEdit(last, looks.get(`${cell.line}:${cell.col}`) ?? 0, styles, ctx) : null;
      if (!typed) return { value: produced };
      names.at(-1)!.typed = { read: typed.read, text: produced };
      said.set(`${line}:${cell.col}`, produced);
      return typed.edit;
    };
    const fillText = (cell: CellPlaceholder, line: number, list?: { slot: string; row: RenderModel['lists'][string]['rows'][number] | null; label: string }): string => {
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
            const v: RenderCell = list.row.cells[p.column] ?? { text: null, label: `${list.label} — ${p.column}` };
            tag = cellTag(p.slot, list.row.key, p.column);
            if (v.text === null) {
              report.missing.push({ slot: p.slot, rowKey: list.row.key, column: p.column, label: v.label });
              text = emptyText(v.label, v.empty ?? 'mark', true);
            } else {
              filled(p.slot);
              text = v.text;
              last = v.typed;
            }
          } else {
            const known = model.lists[p.slot];
            const label = known ? `${known.label} — ${p.column}` : `${p.slot}.${p.column}`;
            if (!known && !report.unbound.includes(p.slot)) report.unbound.push(p.slot);
            tag = known ? `pos:${p.slot}.${p.column}` : cellTag(p.slot, '?', p.column);
            report.missing.push({ slot: p.slot, rowKey: null, column: p.column, label });
            text = sheetMissingMarker(label);
          }
        } else {
          const v = model.scalars[p.slot];
          tag = scalarTag(p.slot);
          if (!v) {
            if (!report.unbound.includes(p.slot)) report.unbound.push(p.slot);
            report.missing.push({ slot: p.slot, rowKey: null, column: null, label: p.slot });
            text = sheetMissingMarker(p.slot);
          } else if (v.text === null) {
            report.missing.push({ slot: p.slot, rowKey: null, column: null, label: v.label });
            text = emptyText(v.label, v.empty ?? 'mark', true);
          } else {
            filled(p.slot);
            text = v.text;
            last = v.typed;
          }
        }
        names.push({ tag, sheet: sheet.name, line, col: cell.col, template: cell.text, index: i });
        return text;
      });
    };

    const listLines = new Map<number, string>();
    for (const c of cells) for (const s of listSlotsOf(c.text)) if (!listLines.has(c.line)) listLines.set(c.line, s);

    for (const c of cells) if (!listLines.has(c.line)) edits.push({ line: c.line, col: c.col, ...fill(c, c.line) });

    let styleFrom: number | undefined;
    for (const [line, slot] of listLines) {
      const list = model.lists[slot];
      const rowCells = cells.filter((c) => c.line === line);
      const template = parsed.records.find((r) => r.line === line)!;
      const rows = list ? (list.rows.length ? list.rows : [null]) : [null];
      if (!list && !report.unbound.includes(slot)) report.unbound.push(slot);
      if (line + rows.length - 1 > MAX_SHEET_LINES) {
        throw new Error(`la liste « ${slot} » (${rows.length} lignes à partir de la ligne ${line}) dépasserait la dernière ligne du tableur (${MAX_SHEET_LINES.toLocaleString('fr-FR')}) dans la feuille « ${sheet.name} »`);
      }
      copies.push({ line, lines: rows.length, empty: rows[0] === null });
      // Cases vides mises en forme après la dernière case remplie : elles se recopient aussi.
      const bare = [...cellStyles(sheet.xml).keys()].filter((k) => k.startsWith(`${line}:`) && Number(k.slice(k.indexOf(':') + 1)) >= template.cells.length).length;
      if (rows.length > 1) budget.spend(0, bare * CELL_NODES * (rows.length - 1));
      grown.set(sheet.path, (grown.get(sheet.path) ?? new Map<number, number>()).set(line, line + rows.length - 1));
      rows.forEach((row, k) => {
        const target = line + k;
        const ctxList = list ? { slot, row, label: list.label } : undefined;
        if (k === 0) {
          for (const c of rowCells) edits.push({ line, col: c.col, ...fill(c, target, ctxList) });
        } else {
          // Ligne ajoutée : texte fixe de la ligne modèle repris, emplacements remplacés.
          appended.push(template.cells.map((text, col) => {
            const c = rowCells.find((x) => x.col === col);
            if (c) return fill(c, target, ctxList);
            budget.spend(text.length, CELL_NODES);
            // Un calcul se recopie plus bas (`withLineCalcs`) : sa dernière valeur n'est pas un texte à répéter.
            return calcs.get(line)?.has(col) ? '' : text;
          }));
        }
      });
      styleFrom = line;
    }

    const result = editSheetXml(sheet.xml, { cells: edits, appended, cleared: [], ...(styleFrom !== undefined ? { styleFrom, styleEmpty: true } : {}) }, { dates: ctx.dates, date1904: ctx.date1904 });
    if (result.blocked.length) {
      throw new Error(`cellules calculées visées par un emplacement (${result.blocked.join(', ')}) dans la feuille « ${sheet.name} »`);
    }
    const xml = calcs.size ? withLineCalcs(result.xml, calcs, copies, budget) : result.xml;
    // Une seule liste : avec deux, les titres de l'une passeraient au-dessus des lignes de l'autre.
    const only = listLines.size === 1 ? [...listLines.keys()][0]! : null;
    const above = only === null ? undefined : parsed.records.find((r) => r.line === only - 1)?.cells;
    if (above?.some((t) => t.trim() !== '')) titles.set(sheet.name, only! - 1);
    out.set(sheet.path, only === null ? xml : fitToWidth(xml));
  }
  // Calculs tapés dans le modèle : leur résultat est écrit, avec les nombres de ce document.
  if (styles) {
    for (const s of sheets) {
      const done = withResults(out.get(s.path) ?? s.xml, styles, ctx.date1904, ctx.strings);
      if (done.shown.size === 0) continue;
      out.set(s.path, done.xml);
      shown.set(s.path, new Map([...(shown.get(s.path) ?? []), ...done.shown]));
    }
  }

  // Emplacements restés tels quels (mal formés) : signalés.
  for (const { sheet, parsed } of readTemplateSheets(sheets.map((s) => ({ ...s, xml: out.get(s.path) ?? s.xml })), ctx)) {
    void sheet;
    for (const r of parsed.records) for (const c of r.cells) for (const m of c.matchAll(PLACEHOLDER_RE)) if (!report.leftover.includes(m[0])) report.leftover.push(m[0]);
  }
  return { sheets: out, workbookXml: withPrintTitles(withDefinedNames(workbookXml, names), titles), report, shown, grown };
}

/** Une donnée seule dans sa cellule : elle seule devient un nombre ou une date. */
const ONE_SLOT = /^\s*\{\{[^{}]*\}\}\s*$/;

type LineCalcs = Map<number, Map<number, { node: CalcNode; style: string | undefined }>>;
/** Calculs des lignes de liste d'un modèle (ligne → colonne). */
function lineCalcs(sheetXml: string, lines: ReadonlySet<number>): LineCalcs {
  const out: LineCalcs = new Map();
  if (lines.size === 0) return out;
  for (const data of elements(rootElement(parseXml(sheetXml))).filter((e) => localName(e) === 'sheetData')) {
    for (const c of elements(data).flatMap((row) => elements(row))) {
      const at = parseRange(attrOf(c, 'r') ?? '');
      const f = at && lines.has(at.r1) ? elements(c).find((x) => localName(x) === 'f') : undefined;
      const node = f && repeatedCalc(f);
      if (at && node) out.set(at.r1, (out.get(at.r1) ?? new Map<number, { node: CalcNode; style: string | undefined }>()).set(at.c1, { node, style: attrOf(c, 's') }));
    }
  }
  return out;
}

/** Recopie les calculs d'une ligne de liste sur ses lignes ajoutées, comme le tableur ; une liste vide n'en garde aucun. */
function withLineCalcs(sheetXml: string, calcs: LineCalcs, copies: readonly { line: number; lines: number; empty: boolean }[], budget: RenderBudget): string {
  const doc = parseXml(sheetXml);
  const data = elements(rootElement(doc)).find((e) => localName(e) === 'sheetData')!;
  const prefix = data.name.slice(0, data.name.length - localName(data).length);
  const rows = new Map(elements(data).map((r) => [Number(attrOf(r, 'r')), r]));
  for (const { line, lines, empty } of copies) {
    for (const [col, { node, style }] of calcs.get(line) ?? []) {
      if (empty) {
        const cell = elements(rows.get(line)!).find((c) => attrOf(c, 'r') === `${columnLetters(col)}${line}`);
        if (cell) {
          cell.children = [];
          cell.attrs = cell.attrs.filter((a) => a.name !== 't');
        }
        continue;
      }
      for (let k = 1; k < lines; k++) {
        const copy = copiedDown(node, k);
        if (!copy) continue;
        const text = fileText(copy);
        budget.spend(text.length, CELL_NODES);
        let row = rows.get(line + k);
        if (!row) {
          row = el(`${prefix}row`, { r: String(line + k) });
          const after = [...rows].filter(([n]) => n > line + k).sort(([a], [b]) => a - b)[0];
          data.children.splice(after ? data.children.indexOf(after[1]) : data.children.length, 0, row);
          rows.set(line + k, row);
        }
        const made = el(`${prefix}c`, { r: `${columnLetters(col)}${line + k}`, ...(style === undefined ? {} : { s: style }) }, [el(`${prefix}f`, {}, [{ type: 'text', raw: escapeXml(text) }])]);
        const at = (c: XmlNode) => (c.type === 'element' ? (colIndex(attrOf(c, 'r') ?? '') ?? -1) : -1);
        row.children = row.children.filter((c) => at(c) !== col);
        const next = row.children.findIndex((c) => at(c) > col);
        row.children.splice(next < 0 ? row.children.length : next, 0, made);
        row.attrs = row.attrs.filter((a) => a.name !== 'spans');
      }
    }
  }
  return serializeXml(doc);
}

/** Aspect de chaque cellule d'une feuille (« ligne:colonne »). */
function cellStyles(sheetXml: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const data of elements(rootElement(parseXml(sheetXml))).filter((e) => localName(e) === 'sheetData')) {
    let line = 0;
    for (const row of elements(data).filter((e) => localName(e) === 'row')) {
      line = Number(attrOf(row, 'r') ?? line + 1);
      let col = -1;
      for (const c of elements(row).filter((e) => localName(e) === 'c')) {
        const ref = attrOf(c, 'r');
        col = (ref ? colIndex(ref) : null) ?? col + 1;
        out.set(`${line}:${col}`, Number(attrOf(c, 's') ?? 0) || 0);
      }
    }
  }
  return out;
}

/**
 * Nombre ou date à écrire dans une cellule ; `null` : le texte convient mieux. Le format choisi dans Excel par l'auteur du modèle passe
 * d'abord : une cellule « Texte » garde un texte, un pourcentage n'accueille qu'un pourcentage.
 */
function typedEdit(t: TypedCell, look: number, styles: CellStyles, ctx: SheetContext): { edit: Pick<XlsxCellEdit, 'value' | 'style'>; read: number | string } | null {
  const own = styles.formatId(look);
  if (t.kind === 'date') {
    const value = cellNumber(t, ctx.date1904);
    const style = own === 0 ? styles.withFormat(look, t.code) : ctx.dates.has(look) ? look : null;
    return value === null || style === null ? null : { edit: { value, style }, read: t.iso };
  }
  if (own === 0) {
    const style = t.code === null ? look : styles.withFormat(look, t.code);
    return style === null ? null : { edit: { value: cellNumber(t)!, style }, read: t.value };
  }
  if (ctx.dates.has(look) || !styles.takesNumber(look)) return null;
  if (styles.isPercent(look)) return t.kind === 'percent' ? { edit: { value: cellNumber(t)! }, read: t.value } : null;
  return { edit: { value: t.value }, read: t.value };
}

/** Commentaire d'un nom défini : de quoi retrouver la valeur. Excel le borne à 255 caractères : ce qui aide seulement s'en va d'abord. */
function nameComment(n: NamedValue): string {
  const base = { t: n.template, i: n.index };
  const full = JSON.stringify({ ...base, ...(n.typed ? { v: n.typed.read, s: n.typed.text } : {}) });
  return full.length <= 255 ? full : JSON.stringify({ ...base, ...(n.typed ? { n: 1 } : {}) });
}

/** Valeur relue dans une cellule écrite comme nombre ou date : inchangée, elle redit son texte ; une date nouvelle s'écrit à la française. */
function saidAgain(raw: string, read: unknown, text: unknown): string {
  if (typeof text !== 'string') return raw;
  if (typeof read === 'string') return raw === read ? text : isIsoDate(raw) ? formatDateFr(raw) : raw;
  const value = Number(raw.replace(/\s*%$/, '').replace(',', '.'));
  return raw.trim() !== '' && typeof read === 'number' && Math.abs(value - read) <= Math.abs(read) * 1e-12 ? text : raw;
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
  // Tout nom réservé du modèle est retiré (toute casse, entités décodées : M2-L-1) : seuls les noms posés ici sont relus.
  defined.children = defined.children.filter((c) => !(c.type === 'element' && isReservedName(attrOf(c, 'name') ?? '')));
  const counts = new Map<string, number>();
  for (const n of names) {
    const k = (counts.get(n.tag) ?? 0) + 1;
    counts.set(n.tag, k);
    const ref = `${quoteSheet(n.sheet)}!$${columnLetters(n.col)}$${n.line}`;
    defined.children.push(el(`${p}definedName`, { name: definedNameOf(n.tag, k), comment: nameComment(n), hidden: '1' }, [{ type: 'text', raw: escapeXml(ref) }]));
  }
  return serializeXml(doc);
}

/**
 * Valeur de l'emplacement de rang `index` dans le texte d'une cellule générée, retrouvée par les textes fixes du modèle
 * (découpe en temps linéaire, sans expression régulière construite : M2-L-1). Même résultat que la correspondance la
 * plus courte : chaque valeur s'arrête au premier texte fixe suivant ; la dernière va jusqu'au texte fixe final.
 * `null` si le texte ne suit plus le modèle.
 */
export function extractValue(template: string, index: number, cell: string): string | null {
  const fixed: string[] = [];
  let last = 0;
  for (const m of template.matchAll(PLACEHOLDER_RE)) {
    fixed.push(template.slice(last, m.index));
    last = m.index + m[0].length;
  }
  fixed.push(template.slice(last));
  const n = fixed.length - 1;
  if (n === 0 || index < 0 || index >= n) return null;
  const head = fixed[0]!;
  const tail = fixed[n]!;
  if (cell.length < head.length + tail.length || !cell.startsWith(head) || !cell.endsWith(tail)) return null;
  const end = cell.length - tail.length;
  let pos = head.length;
  for (let k = 0; k < n; k++) {
    if (k === n - 1) return k === index ? cell.slice(pos, end) : null;
    const sep = fixed[k + 1]!;
    const at = sep === '' ? pos : cell.indexOf(sep, pos);
    if (at < 0 || at + sep.length > end) return null;
    if (k === index) return cell.slice(pos, at);
    pos = at + sep.length;
  }
  return null;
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
    let bare = true;
    try {
      const meta = JSON.parse(decodeXml(d.attrs.find((a) => a.name === 'comment')?.raw ?? '{}')) as { t?: string; i?: number; v?: unknown; s?: unknown; n?: unknown };
      // Sans le texte d'origine (nom retiré par LibreOffice, ou trop long), la valeur se compare à celle du modèle rempli.
      bare = meta.t === undefined || meta.n === 1;
      if (typeof meta.t === 'string' && meta.t !== '') raw = extractValue(meta.t, meta.i ?? 0, cell) ?? cell;
      raw = saidAgain(raw, meta.v, meta.s);
    } catch {
      // Commentaire illisible : la cellule entière est relue.
    }
    out.push({ tag, parsed, raw, text: readValue(raw), ...(bare ? { bare: true as const } : {}) });
  }
  return out;
}
