/**
 * Export d'une vue de la méthode en `.xlsx`, `.ods` ou `.csv` (mission 3 de L, point 4 ; UC-16, fin de FMT-2 ; D3-5).
 * La table est lue par `view-data.ts`. Écrivains réutilisés : primitives des classeurs des connecteurs (`core/connectors/xlsx-sheet.ts`,
 * chantier M, lecture seule), écrivain ODF de L (`core/spreadsheets/ods-write.ts`), écrivain CSV commun
 * (`core/domain/csv.ts`). Dans un classeur, un nombre et une date sont de vraies valeurs (D-1402) ; tout le reste est du texte, jamais une formule.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { markAiFile } from '../../workspace/ai-mark';
import { PosError } from '../../../core/contracts/errors';
import { columnLetters, dateToSerial, editSheetXml, minimalWorkbook } from '../../../core/connectors/xlsx-sheet';
import { csvVerbatim, toCsv } from '../../../core/domain/csv';
import type { FieldValues } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { rowTints } from '../../../core/documents/tints';
import { totalField, totalText } from '../../../core/domain/list-totals';
import { totalReader, vatOf } from '../../../core/vat';
import { DEFAULT_VIEW_TABLE_OPTIONS, type ViewTable } from '../../../core/domain/view-table';
import { MAX_CELL_CHARS } from '../../../core/spreadsheets/ods';
import { odsTablePackage } from '../../../core/spreadsheets/ods-write';
import { printedBy, printHtml, viewPrintDocument } from '../../../core/documents/print-html';
import { dressRows, type RowDress } from '../../../core/spreadsheets/dress-rows';
import { charteredList } from '../../../core/spreadsheets/charter-list';
import { columnWidths, cutAt, sheetNameOf } from '../../../core/documents/print-workbook';
import { dateCells } from '../../../core/spreadsheets/date-cells';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { ODF_WRITE } from './odt';
import { packageBytes } from './package';
import { charterOf, charterPrint } from './charter';
import { projectDefinition, readViewTable, viewOf } from './view-data';

// BAO-16 (D2) : `sheetNameOf` et `cutAt` déplacés dans la brique commune du noyau ; réexportés pour les appelants.
export { sheetNameOf, cutAt } from '../../../core/documents/print-workbook';

/**
 * Cellules au plus dans un export (lignes × colonnes, en-tête compris ; relance 1 de la mission 3, M3-L-4) : au-delà,
 * refus expliqué (filtrer la vue). Une cellule de classeur (`.xlsx`, `.ods`) est bornée à 32 767 caractères (limite
 * d'Excel, borne de lecture des classeurs du produit) : raccourcie, et le nombre de cellules raccourcies est rendu.
 */
export const MAX_EXPORT_CELLS = 1_000_000;

/**
 * Borne appliquée par `exportView` (relance 3 de la mission 3, LL3-1) : modifiable par un essai seulement, pour prouver
 * que l'API applique le contrôle sans écrire un million de cellules. Le produit ne la change jamais.
 */
export const exportViewLimits = { maxCells: MAX_EXPORT_CELLS };

/**
 * Borne de l'export, contrôle pur (R1-L-9) : au plus `MAX_EXPORT_CELLS` cellules (lignes × colonnes, en-tête compris) ;
 * au-delà, refus expliqué.
 */
export function checkExportCells(rows: number, columns: number, max = MAX_EXPORT_CELLS): void {
  const total = (rows + 1) * columns;
  if (total > max) {
    throw new PosError(
      'VALIDATION',
      `Export impossible : la vue compte ${total.toLocaleString('fr-FR')} cellules (${rows.toLocaleString('fr-FR')} lignes × ${columns} colonnes), au-delà de ${max.toLocaleString('fr-FR')}. Réduisez la vue (recherche, éléments terminés masqués), puis exportez de nouveau.`,
      { cells: total, maxCells: max },
    );
  }
}

/** Nombre négatif, déjà en texte dans la table : sans l'apostrophe des formules, le tableur l'additionne avec les autres. */
const NEGATIVE_NUMBER = /^-\d+(?:,\d+)?$/;

/** Ligne des totaux, une case par colonne ; `null` : aucun total à écrire. Refaits ici, sur les lignes du fichier. */
async function viewTotals(ctx: ModuleContext, p: ApiParams<'documents.exportView'>, projectFields: FieldValues, def: MethodDefinition, view: ViewDef, table: ViewTable): Promise<string[] | null> {
  const wanted = table.columns.map((c) => (p.totals![c.key] && totalField(def, view, c.key) ? p.totals![c.key]! : null));
  if (wanted.every((op) => op === null)) return null;
  // Tout le projet : un avenant ou une ligne de commande reprend la TVA d'une fiche d'un autre type.
  const items = await ctx.app.call('items.list', { projectId: p.projectId });
  const byId = new Map(items.map((i) => [i.id, i]));
  const kept = table.rows.flatMap((r) => byId.get(r.itemId) ?? []);
  const read = totalReader(def, vatOf(projectFields), items);
  const cells = table.columns.map((c, i) => totalText(wanted[i] ?? null, kept.map((item) => read(item, c.key))));
  return cells.some((c) => c !== '') ? cells : null;
}

export async function exportView(ctx: ModuleContext, p: ApiParams<'documents.exportView'>): Promise<ApiResult<'documents.exportView'>> {
  const session = ctx.requireSession();
  // Destination : aide commune R-41 (jamais dans l'espace ; remplacement seulement s'il est confirmé ; dossier existant).
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le fichier de la vue exportée', example: `C:\\Users\\vous\\Documents\\vue.${p.format}` });

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = projectDefinition(detail);
  const view = viewOf(def, p.viewKey);
  // Un PDF se lit : mêmes textes qu'à l'écran. Un classeur ou un CSV garde les nombres exacts (D-595).
  const table = await readViewTable(ctx, p.projectId, def, view, p.options ?? DEFAULT_VIEW_TABLE_OPTIONS, { itemIds: p.itemIds, exact: p.format !== 'pdf' });
  const header = table.columns.map((c) => c.label);
  let rows = table.rows.map((r) => r.cells);
  checkExportCells(rows.length, header.length, exportViewLimits.maxCells);
  let truncated = 0;
  // Classeurs (.xlsx, .ods) et PDF : 32 767 caractères au plus par cellule (limite d'Excel ; borne de lecture des
  // classeurs du produit, `MAX_CELL_CHARS` ; borne d'une cellule imprimée) ; le CSV garde le texte entier.
  if (p.format !== 'csv') {
    rows = rows.map((r) =>
      r.map((c) => {
        if (c.length <= MAX_CELL_CHARS) return c;
        truncated++;
        return cutAt(c, MAX_CELL_CHARS);
      }),
    );
  }

  // Couleurs et totaux de l'écran (D-1168). Un `.csv` n'en a pas : il se relit ligne à ligne, et n'a pas de couleur.
  const looks = p.format !== 'csv';
  const tints = looks ? rowTints(table.rows.map((r) => r.itemId), p.colors) : null;
  const foot = looks && p.totals ? await viewTotals(ctx, p, detail.project.fields, def, view, table) : null;
  // Dans un classeur, sous le tableau et après une ligne vide : la première ligne reste l'en-tête, et un tri ne les prend pas.
  const sheetRows = [...rows, ...(foot ? [[], foot] : []), ...(tints ? [[], ...tints.legend.map((l) => [l.text])] : [])];
  const dress = new Map<number, RowDress>();
  tints?.tints.forEach((tint, i) => tint && dress.set(i + 2, { tint }));
  if (foot) dress.set(rows.length + 3, { bold: true });
  tints?.legend.forEach((l, i) => dress.set(sheetRows.length - tints.legend.length + 2 + i, { tint: l.color }));

  // PDF (décision Q-23, demande L-17) : document imprimable de Project OS, imprimé par le port du processus principal ;
  // bornes du document (20 000 lignes, taille) contrôlées avant l'impression ; le résultat n'est jamais cru.
  let pdf: Buffer | null = null;
  if (p.format === 'pdf') {
    const html = printHtml(viewPrintDocument(detail.project.name, view.label, header, rows, printedBy(new Date()), { tints, foot }));
    pdf = Buffer.from(await ctx.print.htmlToPdf(charterPrint(session, html, detail.project), { orientation: 'landscape', pageSize: 'A4' }));
    if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'Export de la vue en PDF : l’impression n’a pas produit un PDF ; rien n’a été écrit.');
  }

  let written;
  try {
    let content: string | Buffer;
    if (pdf) content = pdf;
    else if (p.format === 'csv') content = toCsv(header, rows.map((r) => r.map((c) => (NEGATIVE_NUMBER.test(c) ? csvVerbatim(c) : c))));
    else if (p.format === 'xlsx') {
      const parts = minimalWorkbook(sheetNameOf(view.label));
      const dated = new Set<string>();
      const typed = sheetRows.map((r, line) =>
        r.map((text, col) => {
          const value = table.rows[line]?.values?.[col];
          if (value?.kind !== 'date') return value?.value ?? text;
          // Un tableur ne connaît pas les dates d'avant mars 1900 : elles restent en texte.
          const serial = dateToSerial(value.value, false);
          if (serial === null) return text;
          dated.add(`${columnLetters(col)}${line + 2}`);
          return serial;
        }),
      );
      const start = parts['xl/worksheets/sheet1.xml']!.replace('<sheetData/>', `${columnWidths([{ columns: header, rows }])}<sheetData/>`);
      const sheet = editSheetXml(start, { cells: [], appended: [header, ...typed], cleared: [] }, { dates: new Set(), date1904: false });
      parts['xl/worksheets/sheet1.xml'] = sheet.xml;
      const look = charterOf(session)?.charter;
      content = packageBytes(Object.entries(dressRows(dateCells(look ? charteredList(parts, look) : parts, dated), dress, header.length)).map(([name, text]) => ({ name, data: Buffer.from(text, 'utf8') })), ['[Content_Types].xml']);
    } else {
      const parts = odsTablePackage(sheetNameOf(view.label), header, sheetRows, dress, table.rows.map((r) => r.values));
      content = packageBytes(parts.map((x) => ({ name: x.name, data: Buffer.from(x.text, 'utf8') })), ODF_WRITE.first, ODF_WRITE.stored);
    }
    if (typeof content !== 'string') content = markAiFile(session, content);
    written = writeExportFile(target, content, 'Le fichier de la vue n’a pas pu être écrit à cet emplacement.');
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', 'Le fichier de la vue n’a pas pu être écrit à cet emplacement.', { message: e instanceof Error ? e.message : String(e) });
  }
  return { path: written.path, format: p.format, columns: header.length, rows: rows.length, truncated, sha256: written.sha256, replaced: written.replaced };
}
