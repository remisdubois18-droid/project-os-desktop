// FIGÉ, NE PAS MODIFIER ; référence de CH-160 (BAO-8, D-268). Copie exacte de `3e10b079:src/core/documents/print-workbook.ts`
// (dernier état avant l'option des cellules typées, `5bcf610c`), imports seuls réécrits vers `src/`. Importé seulement par
// `tests/unit/bao8-classeur-egalite.test.ts` : ce n'est pas une seconde implémentation (CH-12).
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
 */
import { editSheetXml, minimalWorkbook } from '../../../src/core/connectors/xlsx-sheet';
import { PosError } from '../../../src/core/contracts/errors';
import { MAX_CELL_CHARS } from '../../../src/core/spreadsheets/ods';
import { chartTable, checkChartModel } from '../../../src/core/documents/chart-svg';
import { PRINT_HTML_LIMITS, type PrintDocument, type PrintTable } from '../../../src/core/documents/print-html';
import { xmlSafeText } from '../../../src/core/documents/xml';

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

/** Tableaux des figures « graphique » (valeurs du graphique ; modèle revalidé). Les schémas n'en donnent aucun. */
function chartFigureTables(doc: PrintDocument): PrintTable[] {
  if (!Array.isArray(doc.figures)) return [];
  return doc.figures.flatMap((f) => {
    if (typeof f !== 'object' || f === null || f.kind !== 'chart') return [];
    const chart = checkChartModel(f.chart);
    return [{ heading: f.heading !== undefined ? String(f.heading) : chart.title, ...chartTable(chart) }];
  });
}

/** Lignes de la feuille pour `doc` (fonction pure ; cellules non raccourcies). */
export function printWorkbookRows(doc: PrintDocument): string[][] {
  const lines: string[][] = [[doc.title]];
  if (doc.subtitle) lines.push([doc.subtitle]);
  for (const t of [...doc.tables, ...chartFigureTables(doc)]) {
    lines.push([]);
    if (t.heading) lines.push([t.heading]);
    if (t.rows.length === 0) {
      lines.push([PRINT_WORKBOOK_EMPTY]);
      continue;
    }
    lines.push([...t.columns]);
    for (const r of t.rows) lines.push(t.columns.map((_, i) => r[i] ?? ''));
  }
  lines.push([], [doc.footer]);
  return lines;
}

/** Classeur `.xlsx` d'une feuille pour `doc` ; `sheetName` : nom de la feuille (par défaut le titre du document). */
export function printWorkbook(doc: PrintDocument, sheetName?: string): PrintWorkbook {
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
  const rows = printWorkbookRows(doc).map((r) =>
    r.map((c) => {
      if (c.length <= MAX_CELL_CHARS) return c;
      truncated++;
      return cutAt(c, MAX_CELL_CHARS);
    }),
  );
  const parts = minimalWorkbook(sheetNameOf(sheetName ?? doc.title));
  const sheet = editSheetXml(parts['xl/worksheets/sheet1.xml']!, { cells: [], appended: rows, cleared: [] }, { dates: new Set(), date1904: false });
  parts['xl/worksheets/sheet1.xml'] = sheet.xml;
  const ordered = Object.entries(parts).map(([name, text]) => ({ name, text }));
  ordered.sort((a, b) => (a.name === '[Content_Types].xml' ? -1 : b.name === '[Content_Types].xml' ? 1 : 0));
  return { parts: ordered, rows: rows.length, truncated, ignoredFigures: Array.isArray(doc.figures) ? doc.figures.length - charts.length : 0 };
}
