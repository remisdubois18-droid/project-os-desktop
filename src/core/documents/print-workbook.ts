/**
 * Brique commune « document imprimable → classeur Excel » (BAO-16, UC-15, UC-21 ; décision de la coordination, Demande
 * BAO-16-D2) : **une seule** fonction écrit un classeur `.xlsx` à partir d'un `PrintDocument` (le même document que celui
 * qu'imprime `printHtml`). Aide pure, importable par tout module : elle rend les **parties** du classeur (nom, texte) ;
 * l'appelant les met en archive (`packageBytes` dans le module `documents`, `ZipWriter` ailleurs).
 *
 * Disposition : une seule feuille (`minimalWorkbook` n'en fait qu'une ; aucun second écrivain) ; titre, sous-titre, puis
 * les tableaux l'un sous l'autre — une ligne d'intitulé (si le tableau en a un), la ligne des colonnes, les lignes ; une
 * ligne vide entre deux tableaux ; la mention de production en dernier. Toute valeur est écrite comme du **texte**
 * (cellule `inlineStr` de `editSheetXml`, jamais une formule : `=1+1` reste le texte « =1+1 ») ; une cellule de plus de
 * 32 767 caractères (limite d'Excel, `MAX_CELL_CHARS`) est raccourcie et comptée. Borne en lignes : la même que le PDF
 * (`PRINT_HTML_LIMITS.maxRows`, 20 000 lignes de tableaux) ; au-delà, refus expliqué avant que la moindre partie ne soit
 * écrite (BAO-16, relance 1).
 *
 * Les figures « schéma » (`PrintDocument.figures`, ajout de SCHEMAS) ne sont pas écrites dans le classeur : elles sont
 * **comptées** (`ignoredFigures`) et le classeur est le même qu'avec le document sans elles. Une figure « graphique »
 * (BAO-16, étape E5) est écrite par **ses valeurs en tableau** (`chartTable`, le tableau équivalent que suit la figure dans
 * le PDF), après les tableaux, dans l'ordre des figures : jamais une image (une feuille, `minimalWorkbook`), jamais une
 * formule ; le modèle est revalidé (`checkChartModel`) comme à l'impression.
 *
 * `sheetNameOf` et `cutAt` vivent ici (déplacés d'`export-view.ts`, qui les réexporte : le noyau ne peut pas importer le
 * backend).
 *
 * Cellules typées (BAO-8, CH-160, D-267 réponse 2 ; option **additive**) : l'appelant peut donner, à côté du document, la
 * valeur typée de certaines cellules de ses tableaux (`PrintWorkbookTyped`) : un montant est écrit comme un **nombre** au
 * format de la devise donnée, une date comme une **date** (numéro de série, format `jj/mm/aaaa`), un pourcentage comme un
 * **pourcentage** (fraction, format `0,00 %`), un nombre (nombre de lignes, année, criticité : relance 1 de l'étape 2,
 * m2) comme un **nombre** au style général ; toute autre cellule reste le texte du document. Le PDF garde le texte mis
 * en forme de la même cellule (un seul `PrintDocument`). Les styles sont écrits ici (`xl/styles.xml` propre à l'option) ;
 * la valeur est écrite par `editSheetXml` (zone CF, inchangée), qui garde le style d'une cellule déjà présente : la feuille
 * de départ porte donc des cellules vides stylées aux places typées. **Sans l'option, le classeur est le même à l'octet**
 * qu'avant elle (`tests/unit/bao8-classeur-egalite.test.ts`). Une date invalide reste du texte ; un nombre non fini est
 * refusé (`VALIDATION`).
 */
import { dateToSerial, editSheetXml, minimalWorkbook } from '../connectors/xlsx-sheet';
import { PosError } from '../contracts/errors';
import { dressRows, type RowDress } from '../spreadsheets/dress-rows';
import { MAX_CELL_CHARS } from '../spreadsheets/ods';
import { chartTable, checkChartModel } from './chart-svg';
import { PRINT_HTML_LIMITS, type PrintDocument, type PrintTable } from './print-html';
import { escapeXml, xmlSafeText } from './xml';

/**
 * Nom de feuille accepté par les tableurs : 31 caractères au plus, sans `[ ] : * ? / \` ni caractère interdit par XML 1.0
 * (R1-L-1 : règle de `xml.ts`, U+000B et U+000C en espace), sans moitié de paire coupée, jamais vide.
 */
export function sheetNameOf(label: string): string {
  const name = cutAt(xmlSafeText(label).replace(/[[\]:*?/\\]/g, ' ').trim(), 31).trim();
  return name || 'Vue';
}

/** Coupe un texte à `max` unités UTF-16 sans séparer une paire de substitution (R1-L-4). */
export function cutAt(text: string, max: number): string {
  if (text.length <= max) return text;
  const code = text.charCodeAt(max - 1);
  return text.slice(0, code >= 0xd800 && code <= 0xdbff ? max - 1 : max);
}

/** Lignes de tableaux au plus par classeur : la borne du document imprimé en PDF (20 000). */
export const PRINT_WORKBOOK_MAX_ROWS = PRINT_HTML_LIMITS.maxRows;

/** Texte écrit pour un tableau sans ligne (même phrase que le document imprimé). */
export const PRINT_WORKBOOK_EMPTY = 'Aucune ligne.';

export interface PrintWorkbook {
  /** Parties du classeur, `[Content_Types].xml` en premier (à mettre en archive par l'appelant). */
  parts: { name: string; text: string }[];
  /** Lignes écrites dans la feuille (lignes vides comprises). */
  rows: number;
  /** Cellules raccourcies à 32 767 caractères. */
  truncated: number;
  /** Figures du document non écrites dans le classeur. */
  ignoredFigures: number;
}

/**
 * Valeur typée d'une cellule (option CH-160) : montant, pourcentage (fraction : 0,25 = 25 %), date `AAAA-MM-JJ`, nombre
 * (style général, sans format : un nombre de lignes, une année, une criticité). `currency` : devise de ce montant quand elle
 * n'est pas celle du classeur (un reste à payer en TTC dans des achats suivis en HT, AR-05).
 */
export type PrintWorkbookCell = { kind: 'amount'; value: number; currency?: string } | { kind: 'percent'; value: number } | { kind: 'date'; value: string } | { kind: 'number'; value: number };

/**
 * Option des cellules typées : pour chaque tableau de `doc.tables` (même rang), chaque ligne et chaque colonne, la valeur
 * typée ou `null` / absent (le texte du document). Les tableaux des figures ne sont jamais typés.
 */
export interface PrintWorkbookTyped {
  /** Devise des montants (symbole ou code : « € », « EUR », « CHF »), écrite dans leur format. */
  currency: string;
  tables: ReadonlyArray<ReadonlyArray<ReadonlyArray<PrintWorkbookCell | null | undefined> | undefined> | undefined>;
}

/**
 * Format Excel d'un montant dans la devise donnée : `#,##0.00\ "€"` (séparateurs selon la langue du tableur). Guillemets,
 * barres obliques inverses et caractères de contrôle retirés de la devise (jamais un format cassé) ; sans devise : nombre seul.
 */
export function amountFormatCode(currency: string): string {
  const unit = currency.replace(/["\\\u0000-\u001F\u007F]/g, '').trim().slice(0, 20);
  return unit ? `#,##0.00\\ "${unit}"` : '#,##0.00';
}

/** Index des styles de l'option (`cellXfs`) : 0 sans format (style général, celui d'un nombre), puis montant, date, pourcentage. */
const TYPED_STYLE = { number: 0, amount: 1, date: 2, percent: 3 } as const;

/** Style d'un montant : celui du classeur, ou un style ajouté après les autres quand sa devise est la sienne. */
const amountStyle = (cell: { currency?: string }, typed: PrintWorkbookTyped, others: string[]): number => {
  if (cell.currency === undefined || amountFormatCode(cell.currency) === amountFormatCode(typed.currency)) return TYPED_STYLE.amount;
  const known = others.indexOf(cell.currency);
  return Object.keys(TYPED_STYLE).length + (known >= 0 ? known : others.push(cell.currency) - 1);
};

/** `xl/styles.xml` de l'option : les trois formats (montant dans la devise, date, pourcentage) après le style de base, puis un par autre devise. */
function typedStylesXml(currency: string, others: readonly string[]): string {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const xf = (numFmtId: number) => `<xf numFmtId="${numFmtId}" fontId="0" fillId="0" borderId="0" xfId="0"${numFmtId ? ' applyNumberFormat="1"' : ''}/>`;
  return `${head}<styleSheet xmlns="${main}"><numFmts count="${2 + others.length}"><numFmt numFmtId="164" formatCode="${escapeXml(amountFormatCode(currency))}"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/>${others.map((c, i) => `<numFmt numFmtId="${166 + i}" formatCode="${escapeXml(amountFormatCode(c))}"/>`).join('')}</numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${4 + others.length}">${xf(0)}${xf(164)}${xf(165)}${xf(10)}${others.map((_, i) => xf(166 + i)).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

/** Lettres d'une colonne (0 → A, 26 → AA). */
function columnName(col: number): string {
  let n = col + 1;
  let out = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    out = String.fromCharCode(65 + m) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Tableaux des figures « graphique » (valeurs du graphique ; modèle revalidé). Les schémas n'en donnent aucun. */
function chartFigureTables(doc: PrintDocument): PrintTable[] {
  if (!Array.isArray(doc.figures)) return [];
  return doc.figures.flatMap((f) => {
    if (typeof f !== 'object' || f === null || f.kind !== 'chart') return [];
    const chart = checkChartModel(f.chart);
    return [{ heading: f.heading !== undefined ? String(f.heading) : chart.title, ...chartTable(chart) }];
  });
}

/**
 * Lignes de la feuille et, pour chaque ligne d'un tableau de `doc.tables`, son rang dans la feuille (`at[tableau][ligne]`,
 * à partir de 0) ; `dress` : lignes colorées ou en gras, comptées depuis 1 (D-1168). Disposition unique, partagée par le texte et l'option typée.
 */
function layoutRows(doc: PrintDocument): { lines: string[][]; at: number[][]; dress: Map<number, RowDress> } {
  const lines: string[][] = [[doc.title]];
  const at: number[][] = [];
  const dress = new Map<number, RowDress>();
  if (doc.subtitle) lines.push([doc.subtitle]);
  [...doc.tables, ...chartFigureTables(doc)].forEach((t, ti) => {
    const here: number[] = [];
    if (ti < doc.tables.length) at.push(here);
    lines.push([]);
    if (t.heading) lines.push([t.heading]);
    if (t.rows.length === 0) {
      lines.push([PRINT_WORKBOOK_EMPTY]);
      return;
    }
    lines.push([...t.columns]);
    for (const r of t.rows) {
      const tint = t.tints?.[here.length];
      here.push(lines.length);
      lines.push(t.columns.map((_, i) => r[i] ?? ''));
      if (tint) dress.set(lines.length, { tint });
    }
    // Une ligne vide avant les totaux : trier ou filtrer le tableau ne les prend pas.
    if (t.foot) dress.set(lines.push([], t.columns.map((_, i) => t.foot![i] ?? '')), { bold: true });
  });
  if (doc.legend?.length) lines.push([]);
  for (const l of doc.legend ?? []) dress.set(lines.push([l.text]), { tint: l.color });
  lines.push([], [doc.footer]);
  return { lines, at, dress };
}

/** Lignes de la feuille pour `doc` (fonction pure ; cellules non raccourcies). */
export function printWorkbookRows(doc: PrintDocument): string[][] {
  return layoutRows(doc).lines;
}

/**
 * Valeurs typées placées dans la feuille (option CH-160) : rang de ligne → colonne → valeur écrite (nombre, ou date en
 * texte `AAAA-MM-JJ` que `editSheetXml` écrit en numéro de série grâce au style de date) et style. Date invalide : rien
 * (la cellule reste le texte du document). Nombre non fini : refus.
 */
function typedPlacements(doc: PrintDocument, at: number[][], typed: PrintWorkbookTyped, others: string[]): Map<number, Map<number, { value: number | string; style: number }>> {
  const out = new Map<number, Map<number, { value: number | string; style: number }>>();
  doc.tables.forEach((t, ti) => {
    const table = typed.tables[ti];
    if (!table) return;
    t.rows.forEach((_, ri) => {
      const row = table[ri];
      if (!row) return;
      t.columns.forEach((__, ci) => {
        const cell = row[ci];
        if (!cell) return;
        let value: number | string;
        if (cell.kind === 'date') {
          if (typeof cell.value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(cell.value) || dateToSerial(cell.value, false) === null) return;
          value = cell.value;
        } else {
          if (typeof cell.value !== 'number' || !Number.isFinite(cell.value)) {
            throw new PosError('VALIDATION', `Export Excel impossible : un montant, un pourcentage ou un nombre n’est pas un nombre fini (tableau ${ti + 1}, ligne ${ri + 1}).`);
          }
          value = cell.value;
        }
        const line = at[ti]![ri]!;
        if (!out.has(line)) out.set(line, new Map());
        out.get(line)!.set(ci, { value, style: cell.kind === 'amount' ? amountStyle(cell, typed, others) : TYPED_STYLE[cell.kind] });
      });
    });
  });
  return out;
}

/** Largeur des colonnes selon leur plus long texte, de 10 à 50 signes : sans elle, une vraie date s'affiche « ##### ». */
export function columnWidths(tables: readonly Pick<PrintTable, 'columns' | 'rows' | 'foot'>[], typed?: PrintWorkbookTyped): string {
  const widths: number[] = [];
  const fit = (i: number, length: number) => (widths[i] = Math.min(50, Math.max(widths[i] ?? 10, length + 2)));
  tables.forEach((t, ti) => {
    for (const r of [t.columns, ...t.rows, ...(t.foot ? [t.foot] : [])]) t.columns.forEach((_, i) => fit(i, (r[i] ?? '').length));
    // Un montant dont la devise n'est écrite que dans son format prend sa place en plus.
    typed?.tables[ti]?.forEach((row, ri) =>
      row?.forEach((cell, i) => {
        const text = t.rows[ri]?.[i] ?? '';
        if (cell?.kind === 'amount' && cell.currency && !text.endsWith(cell.currency)) fit(i, text.length + 1 + cell.currency.length);
      }),
    );
  });
  return widths.length === 0 ? '' : `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
}

/**
 * Classeur `.xlsx` d'une feuille pour `doc` ; `sheetName` : nom de la feuille (par défaut le titre du document) ; `typed` :
 * option des cellules typées (CH-160) — absente, le classeur est celui d'avant l'option, à l'octet.
 */
export function printWorkbook(doc: PrintDocument, sheetName?: string, typed?: PrintWorkbookTyped): PrintWorkbook {
  const charts = chartFigureTables(doc);
  const count = [...doc.tables, ...charts].reduce((n, t) => n + t.rows.length, 0);
  if (count > PRINT_WORKBOOK_MAX_ROWS) {
    throw new PosError(
      'VALIDATION',
      `Export Excel impossible : ${count.toLocaleString('fr-FR')} lignes, au-delà de ${PRINT_WORKBOOK_MAX_ROWS.toLocaleString('fr-FR')} lignes par classeur. Réduisez le contenu (recherche, filtre), puis recommencez.`,
      { rows: count, maxRows: PRINT_WORKBOOK_MAX_ROWS },
    );
  }
  let truncated = 0;
  const layout = layoutRows(doc);
  const others: string[] = [];
  const placed = typed ? typedPlacements(doc, layout.at, typed, others) : null;
  const rows: (string | number)[][] = layout.lines.map((r, li) =>
    r.map((c, ci) => {
      const v = placed?.get(li)?.get(ci);
      if (v) return v.value;
      if (c.length <= MAX_CELL_CHARS) return c;
      truncated++;
      return cutAt(c, MAX_CELL_CHARS);
    }),
  );
  const parts = minimalWorkbook(sheetNameOf(sheetName ?? doc.title));
  let start = parts['xl/worksheets/sheet1.xml']!;
  if (typed && placed) {
    parts['xl/styles.xml'] = typedStylesXml(typed.currency, others);
    // Cellules vides stylées aux places typées : `editSheetXml` y écrit la valeur en gardant le style (aucune valeur avant :
    // les lignes ajoutées commencent toujours en ligne 1).
    const seeded = [...placed.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([li, cols]) => `<row r="${li + 1}">${[...cols.entries()].sort((a, b) => a[0] - b[0]).map(([ci, v]) => `<c r="${columnName(ci)}${li + 1}" s="${v.style}"/>`).join('')}</row>`)
      .join('');
    start = start.replace('<sheetData/>', `${columnWidths(doc.tables, typed)}<sheetData>${seeded}</sheetData>`);
  }
  const sheet = editSheetXml(start, { cells: [], appended: rows, cleared: [] }, { dates: typed ? new Set([TYPED_STYLE.date]) : new Set(), date1904: false });
  parts['xl/worksheets/sheet1.xml'] = sheet.xml;
  const width = Math.max(1, ...doc.tables.map((t) => t.columns.length));
  const ordered = Object.entries(dressRows(parts, layout.dress, width)).map(([name, text]) => ({ name, text }));
  ordered.sort((a, b) => (a.name === '[Content_Types].xml' ? -1 : b.name === '[Content_Types].xml' ? 1 : 0));
  return { parts: ordered, rows: rows.length, truncated, ignoredFigures: Array.isArray(doc.figures) ? doc.figures.length - charts.length : 0 };
}
