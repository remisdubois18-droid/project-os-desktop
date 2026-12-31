/**
 * Lecture des feuilles d'un classeur ODF (`content.xml` d'un `.ods`, `.ots`) — mission 2 du chantier L. Rend la même
 * forme que la lecture CSV et XLSX de l'import (`CsvParseResult` de `core/imports/csv.ts`, lecture seule) : une ligne
 * par ligne du tableur non vide, numérotée comme dans le tableur, cellules en texte, avec les mêmes règles que la
 * lecture XLSX (`core/imports/xlsx.ts`) :
 * - texte → texte des paragraphes de la cellule (espaces `text:s`, tabulations, sauts de ligne) ;
 * - nombre, pourcentage, monnaie → valeur enregistrée (`office:value`, point décimal) ;
 * - date → `AAAA-MM-JJ`, suivie de l'heure si elle n'est pas minuit ; booléen → « VRAI » / « FAUX » ;
 * - lignes et colonnes répétées (`number-rows-repeated`, `number-columns-repeated`) développées seulement quand elles
 *   portent une valeur (les répétitions vides de fin de feuille ne produisent rien).
 * Fonctions pures, sur le XML analysé par `core/documents/xml.ts`.
 */
import { PosError } from '../contracts/errors';
import type { CsvIssue, CsvParseResult, CsvRecord } from '../imports/csv';
import { odfBlockText } from '../documents/odf';
import { SLOT_NAME_PATTERN } from '../documents/wordml';
import { attr, elements, rootElement, type XmlDocument, type XmlElement } from '../documents/xml';
import { shownIsoDate, shownWithCode } from './shown-cell';

export interface OdsSheet {
  name: string;
  result: CsvParseResult;
}

/** Au-delà, une répétition de cellules ou de lignes non vides est signalée et tronquée (fichier piégé ou anormal). */
export const MAX_REPEAT = 10_000;
/**
 * Nombre maximal de cellules lues pour tout le classeur, répétitions développées comprises (relance 1, M2-L-2) : même
 * ordre de grandeur que la borne de la lecture XLSX (`MAX_SHEET_CELLS` de `core/imports/xlsx.ts`).
 */
export const MAX_ODS_CELLS = 2_000_000;
/**
 * Caractères : au plus `MAX_CELL_CHARS` par cellule (limite des tableurs) et `MAX_SHEET_CHARS` pour le classeur,
 * répétitions développées comprises (relance 2, M2R1-L-1 : la borne en cellules ne suffit pas).
 */
export const MAX_CELL_CHARS = 32_767;
export const MAX_SHEET_CHARS = 20_000_000;

function cellTooLong(sheet: string, line: number, length: number): PosError {
  return new PosError(
    'VALIDATION',
    `Cellule trop longue dans la feuille « ${sheet} », ligne ${line} : ${length.toLocaleString('fr-FR')} caractères (au plus ${MAX_CELL_CHARS.toLocaleString('fr-FR')} par cellule). Raccourcissez le texte de la cellule.`,
    { sheet, line, maxChars: MAX_CELL_CHARS },
  );
}

function tooManyChars(sheet: string, line: number): PosError {
  return new PosError(
    'VALIDATION',
    `Classeur trop grand : plus de ${MAX_SHEET_CHARS.toLocaleString('fr-FR')} caractères à lire (atteint dans la feuille « ${sheet} », ligne ${line}, lignes et cellules répétées comprises). Réduisez le texte du classeur ou découpez-le.`,
    { sheet, line, maxChars: MAX_SHEET_CHARS },
  );
}

function tooLarge(sheet: string, line: number, max: number, column?: number): PosError {
  const where = column === undefined ? `ligne ${line}` : `ligne ${line}, colonne ${column}`;
  return new PosError(
    'VALIDATION',
    `Classeur trop grand : plus de ${max.toLocaleString('fr-FR')} cellules à lire (atteint dans la feuille « ${sheet} », ${where}, lignes et cellules répétées comprises). Réduisez la zone utilisée du classeur ou découpez-le.`,
    { sheet, line, ...(column === undefined ? {} : { column }), maxCells: max },
  );
}

function cellText(c: XmlElement): string {
  const type = attr(c, 'office:value-type') ?? attr(c, 'calcext:value-type') ?? '';
  if (type === 'float' || type === 'percentage' || type === 'currency') return attr(c, 'office:value') ?? odfBlockText(c);
  if (type === 'boolean') {
    const v = attr(c, 'office:boolean-value');
    return v === 'true' ? 'VRAI' : v === 'false' ? 'FAUX' : odfBlockText(c);
  }
  if (type === 'date') {
    const v = attr(c, 'office:date-value') ?? '';
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2})(?:\.\d+)?)?$/.exec(v);
    return m ? (m[2] && m[2] !== '00:00:00' ? `${m[1]} ${m[2]}` : m[1]!) : odfBlockText(c);
  }
  if (type === 'time') return attr(c, 'office:time-value') ?? odfBlockText(c);
  return odfBlockText(c);
}

/** Texte affiché par le tableur (D-1490) ; un fichier qui ne l'a pas enregistré : sa valeur, écrite à la française. */
function shownText(c: XmlElement): string {
  const type = attr(c, 'office:value-type') ?? attr(c, 'calcext:value-type') ?? '';
  const written = odfBlockText(c);
  if (written.trim() !== '' || type === '' || type === 'string') return written;
  if (type === 'float' || type === 'percentage' || type === 'currency') {
    const raw = attr(c, 'office:value');
    const value = Number(raw ?? NaN);
    if (!raw || !Number.isFinite(value)) return written;
    if (type === 'percentage') return shownWithCode(value, '0.##\\ %');
    if (type === 'float') return shownWithCode(value, '');
    const unit = (attr(c, 'office:currency') ?? '').replace(/"/g, '');
    return shownWithCode(value, unit === '' ? '#,##0.00' : `#,##0.00\\ "${unit === 'EUR' ? '€' : unit}"`);
  }
  if (type === 'date') {
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2})(?:\.\d+)?)?$/.exec(attr(c, 'office:date-value') ?? '');
    return m ? shownIsoDate(m[1]!, m[2] ?? null) : written;
  }
  if (type === 'time') {
    const m = /^PT(\d+)H(\d+)M(\d+)(?:[.,]\d+)?S$/.exec(attr(c, 'office:time-value') ?? '');
    return m ? [m[1]!, m[2]!, ...(Number(m[3]) ? [m[3]!] : [])].map((x) => x.padStart(2, '0')).join(':') : written;
  }
  return cellText(c);
}

const repeat = (e: XmlElement, name: string) => Math.max(1, Number(attr(e, name) ?? '1') || 1);

/** Lignes d'une feuille (`table:table`), y compris celles des groupes et des lignes d'en-tête. */
function sheetRows(table: XmlElement): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'table:table-row') out.push(c);
      else if (c.name === 'table:table-header-rows' || c.name === 'table:table-rows' || c.name === 'table:table-row-group') visit(c);
    }
  };
  visit(table);
  return out;
}

/** Feuilles d'un classeur ODF, dans l'ordre des onglets. `shown` : chaque case comme le tableur l'affiche, pour un texte lu par une personne. */
export function readOdsSheets(content: XmlDocument, opts: { shown?: boolean } = {}): OdsSheet[] {
  const sheets: OdsSheet[] = [];
  const budget = { left: MAX_ODS_CELLS, max: MAX_ODS_CELLS, chars: MAX_SHEET_CHARS };
  const textOf = opts.shown ? shownText : cellText;
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'table:table') {
        const name = attr(c, 'table:name') ?? `Feuille ${sheets.length + 1}`;
        sheets.push({ name, result: readTable(c, name, budget, textOf) });
      }
      else if (c.name !== 'table:table-row') visit(c);
    }
  };
  visit(rootElement(content));
  return sheets;
}

function readTable(table: XmlElement, name: string, budget: { left: number; max: number; chars: number }, textOf: (c: XmlElement) => string): CsvParseResult {
  const records: CsvRecord[] = [];
  const issues: CsvIssue[] = [];
  let line = 1;
  for (const row of sheetRows(table)) {
    const cells: string[] = [];
    let col = 0;
    for (const c of elements(row)) {
      if (c.name !== 'table:table-cell' && c.name !== 'table:covered-table-cell') continue;
      const n = repeat(c, 'table:number-columns-repeated');
      const text = c.name === 'table:covered-table-cell' ? '' : textOf(c);
      if (text.length > MAX_CELL_CHARS) throw cellTooLong(name, line, text.length);
      if (text !== '') {
        if (n > MAX_REPEAT) issues.push({ line, message: `Ligne ${line} : cellule répétée ${n} fois (limite ${MAX_REPEAT}).` });
        if (col + Math.min(n, MAX_REPEAT) > budget.left) throw tooLarge(name, line, budget.max, col + 1);
        for (let k = 0; k < Math.min(n, MAX_REPEAT); k++) {
          while (cells.length < col + k) cells.push('');
          cells[col + k] = text;
        }
      }
      col += n;
    }
    const rows = repeat(row, 'table:number-rows-repeated');
    if (cells.length > 0) {
      if (rows > MAX_REPEAT) issues.push({ line, message: `Ligne ${line} : ligne répétée ${rows} fois (limite ${MAX_REPEAT}).` });
      const copies = Math.min(rows, MAX_REPEAT);
      if (cells.length * copies > budget.left) throw tooLarge(name, line, budget.max);
      budget.left -= cells.length * copies;
      let chars = 0;
      for (const t of cells) chars += t.length;
      if (chars * copies > budget.chars) throw tooManyChars(name, line);
      budget.chars -= chars * copies;
      for (let k = 0; k < copies; k++) records.push({ line: line + k, cells: [...cells] });
    }
    line += rows;
  }
  return { records, issues };
}

/** Lignes d'aperçu d'un classeur : une ligne par ligne de feuille, cellules séparées par « | ». */
export function sheetPreviewLines(sheets: { name: string; result: CsvParseResult }[]): string[] {
  const lines: string[] = [];
  for (const s of sheets) {
    lines.push(`Feuille « ${s.name} »`);
    for (const r of s.result.records) {
      // Cellules vides de fin retirées avant de joindre (sans motif à retour arrière : M2R2-L-2).
      let end = r.cells.length;
      while (end > 0 && r.cells[end - 1]!.trim() === '') end--;
      lines.push(r.cells.slice(0, end).join(' | '));
    }
  }
  return lines;
}

/** Nombre maximal de lignes d'une feuille (LibreOffice Calc, Excel). */
export const MAX_SHEET_ROWS = 1_048_576;

const LIST_PLACEHOLDER_RE = new RegExp(`\\{\\{\\s*${SLOT_NAME_PATTERN}\\.${SLOT_NAME_PATTERN}\\s*\\}\\}`, 'u');

/** Cellule remplie au sens du tableur : texte, valeur enregistrée (`office:*value`) ou formule. */
const VALUE_ATTRS = ['office:value', 'office:date-value', 'office:time-value', 'office:boolean-value', 'office:string-value', 'table:formula'];
const cellsOf = (row: XmlElement) => elements(row).filter((c) => c.name === 'table:table-cell');
function rowFilled(row: XmlElement): boolean {
  return rowText(row).replace(/\t/g, '').trim() !== '' || cellsOf(row).some((c) => VALUE_ATTRS.some((a) => attr(c, a) !== undefined));
}
const rowHasFormula = (row: XmlElement) => cellsOf(row).some((c) => attr(c, 'table:formula') !== undefined);

function rowText(row: XmlElement): string {
  return elements(row)
    .filter((c) => c.name === 'table:table-cell')
    .map((c) => odfBlockText(c))
    .join('\t');
}

/**
 * Règle des listes dans un classeur (mission 2) : la ligne qui porte une liste (`{{liste.colonne}}`) est répétée vers le
 * bas ; elle doit être la dernière ligne remplie de sa feuille, sinon les lignes suivantes seraient décalées et les
 * formules qui les désignent fausses ; elle ne porte aucune formule (même règle que les classeurs Excel). Rend les
 * problèmes des feuilles fautives (lecture seule).
 */
export function odsListRowProblems(content: XmlDocument): string[] {
  const problems: string[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name !== 'table:table') {
        visit(c);
        continue;
      }
      const rows = sheetRows(c);
      const listAt = rows.findIndex((r) => LIST_PLACEHOLDER_RE.test(rowText(r)));
      if (listAt < 0) continue;
      const sheet = attr(c, 'table:name') ?? '?';
      // Numéro de la ligne de liste (répétitions comprises) : à la dernière ligne du tableur, rien ne peut être ajouté.
      let line = 1;
      for (const r of rows.slice(0, listAt)) line += repeat(r, 'table:number-rows-repeated');
      if (line >= MAX_SHEET_ROWS) {
        problems.push(`Dans la feuille « ${sheet} », la ligne de liste (ligne ${line}) est la dernière ligne du tableur : aucune ligne ne peut y être ajoutée. Remontez la liste, puis importez une nouvelle version.`);
      }
      // Remplie au sens du tableur (M2-L-5) : une formule sans texte affiché, une valeur enregistrée comptent.
      if (rows.slice(listAt + 1).some(rowFilled)) {
        problems.push(`Dans la feuille « ${sheet} », la ligne de liste doit être la dernière ligne remplie : les lignes ajoutées décaleraient les lignes suivantes (et les formules qui les désignent). Déplacez la liste en bas de la feuille, puis importez une nouvelle version.`);
      }
      if (rowHasFormula(rows[listAt]!)) {
        problems.push(`Dans la feuille « ${sheet} », la ligne de liste contient une formule : elle ne peut pas être répétée à l’identique. Retirez la formule de cette ligne.`);
      }
    }
  };
  visit(rootElement(content));
  return problems;
}

/**
 * Après l'ajout des lignes d'une liste : la dernière ligne vide répétée de chaque feuille est raccourcie d'autant, pour
 * que la feuille garde au plus `MAX_SHEET_ROWS` lignes (comme l'écrit LibreOffice). Modifie le document en place ;
 * rend les feuilles qui dépasseraient encore la limite (la génération est alors refusée).
 */
export function capSheetRows(content: XmlDocument, max = MAX_SHEET_ROWS): string[] {
  const over: string[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name !== 'table:table') {
        visit(c);
        continue;
      }
      const rows = sheetRows(c);
      const total = rows.reduce((n, r) => n + repeat(r, 'table:number-rows-repeated'), 0);
      if (total <= max) continue;
      const last = rows[rows.length - 1];
      let excess = total - max;
      if (last && rowText(last).replace(/\t/g, '').trim() === '') {
        const n = repeat(last, 'table:number-rows-repeated');
        if (n <= excess && rows.length > 1 && c.children.includes(last)) {
          // Ligne vide finale entièrement absorbée : retirée (M2R2-L-7).
          c.children = c.children.filter((x) => x !== last);
          excess -= n;
        } else {
          const next = Math.max(1, n - excess);
          const a = last.attrs.find((x) => x.name === 'table:number-rows-repeated');
          if (a) a.raw = String(next);
          else if (next !== n) last.attrs.push({ name: 'table:number-rows-repeated', raw: String(next) });
          excess -= n - next;
        }
      }
      // Rien à raccourcir (liste en fin de feuille, ligne vide unique) : la feuille dépasserait la limite (M2R2-L-7).
      if (excess > 0) over.push(attr(c, 'table:name') ?? '?');
    }
  };
  visit(rootElement(content));
  return over;
}
