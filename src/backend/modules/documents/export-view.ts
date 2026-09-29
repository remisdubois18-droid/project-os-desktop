/**
 * Export d'une vue de la méthode en `.xlsx`, `.ods` ou `.csv` (mission 3 de L, point 4 ; UC-16, fin de FMT-2 ; D3-5).
 * Aucune seconde logique de vue : la table vient de la règle unique du noyau (`core/domain/view-table.ts`, celle que
 * consomme l'écran), sur les objets et les valeurs des colonnes calculées obtenus par le dispatcher (`ctx.app.call`,
 * sous le contrôle d'accès). Écrivains réutilisés : primitives des classeurs des connecteurs (`core/connectors/xlsx-sheet.ts`,
 * chantier M, lecture seule), écrivain ODF de L (`core/spreadsheets/ods-write.ts`), écrivain CSV commun
 * (`core/domain/csv.ts`). Toute valeur est écrite comme du texte (jamais une formule).
 */
import { existsSync, readFileSync } from 'node:fs';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { ModuleColumnValues } from '../../../core/contracts/entities';
import { editSheetXml, minimalWorkbook } from '../../../core/connectors/xlsx-sheet';
import { toCsv } from '../../../core/domain/csv';
import { isModuleColumn } from '../../../core/domain/view-columns';
import { DEFAULT_VIEW_TABLE_OPTIONS, viewColumnKeys, viewTable } from '../../../core/domain/view-table';
import { MAX_CELL_CHARS } from '../../../core/spreadsheets/ods';
import { odsTablePackage } from '../../../core/spreadsheets/ods-write';
import { writeFileAtomic } from '../../util/files';
import { sha256 } from '../../util/hash';
import { refuseInsideDirectory } from '../../util/paths';
import type { ModuleContext } from '../types';
import { ODF_WRITE } from './odt';
import { writeEntries } from './package';

/**
 * Cellules au plus dans un export (lignes × colonnes, en-tête compris ; relance 1 de la mission 3, M3-L-4) : au-delà,
 * refus expliqué (filtrer la vue). Une cellule de classeur (`.xlsx`, `.ods`) est bornée à 32 767 caractères (limite
 * d'Excel, borne de lecture des classeurs du produit) : raccourcie, et le nombre de cellules raccourcies est rendu.
 */
export const MAX_EXPORT_CELLS = 1_000_000;

/** Colonnes calculées demandées par appel (`projects.columnValues` en accepte 20). */
const COLUMN_BATCH = 20;

/** Nom de feuille accepté par les tableurs : 31 caractères au plus, sans `[ ] : * ? / \`, jamais vide. */
export function sheetNameOf(label: string): string {
  const name = label.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31).trim();
  return name || 'Vue';
}

export async function exportView(ctx: ModuleContext, p: ApiParams<'documents.exportView'>): Promise<ApiResult<'documents.exportView'>> {
  const session = ctx.requireSession();
  // Jamais dans le dossier de l'espace ; un fichier existant n'est jamais remplacé (mêmes règles que l'export d'un modèle).
  refuseInsideDirectory(session.info.directory, p.targetPath, 'Le fichier de la vue exportée');
  if (existsSync(p.targetPath)) throw new PosError('CONFLICT', 'Un fichier porte déjà ce nom à cet emplacement : choisissez un autre nom.', { path: p.targetPath });

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const view = def.views.find((v) => v.key === p.viewKey);
  if (!view) throw new PosError('NOT_FOUND', `La vue « ${p.viewKey} » n’existe pas dans la méthode du projet.`, { viewKey: p.viewKey });
  const options = p.options ?? DEFAULT_VIEW_TABLE_OPTIONS;
  const items = await ctx.app.call('items.list', { projectId: p.projectId, typeKeys: view.typeKeys });
  // Valeurs des colonnes calculées affichées, et de la colonne de tri si elle est calculée.
  const keys = [...new Set([...viewColumnKeys(def, view), options.sort.key].filter(isModuleColumn))];
  const cells: ModuleColumnValues = {};
  for (let i = 0; i < keys.length; i += COLUMN_BATCH) {
    Object.assign(cells, await ctx.app.call('projects.columnValues', { projectId: p.projectId, keys: keys.slice(i, i + COLUMN_BATCH) }));
  }
  const table = viewTable(def, view, items, options, cells);
  const header = table.columns.map((c) => c.label);
  let rows = table.rows.map((r) => r.cells);
  const total = (rows.length + 1) * header.length;
  if (total > MAX_EXPORT_CELLS) {
    throw new PosError(
      'VALIDATION',
      `Export impossible : la vue compte ${total.toLocaleString('fr-FR')} cellules (${rows.length.toLocaleString('fr-FR')} lignes × ${header.length} colonnes), au-delà de ${MAX_EXPORT_CELLS.toLocaleString('fr-FR')}. Réduisez la vue (recherche, éléments terminés masqués), puis exportez de nouveau.`,
      { cells: total, maxCells: MAX_EXPORT_CELLS },
    );
  }
  let truncated = 0;
  // Classeurs (.xlsx, .ods) : 32 767 caractères au plus par cellule (limite d'Excel ; borne de lecture des classeurs du
  // produit, `MAX_CELL_CHARS`) ; le CSV garde le texte entier.
  if (p.format !== 'csv') {
    rows = rows.map((r) =>
      r.map((c) => {
        if (c.length <= MAX_CELL_CHARS) return c;
        truncated++;
        return c.slice(0, MAX_CELL_CHARS);
      }),
    );
  }

  try {
    if (p.format === 'csv') {
      writeFileAtomic(p.targetPath, toCsv(header, rows), { failure: 'Le fichier de la vue n’a pas pu être écrit à cet emplacement.' });
    } else if (p.format === 'xlsx') {
      const parts = minimalWorkbook(sheetNameOf(view.label));
      const sheet = editSheetXml(parts['xl/worksheets/sheet1.xml']!, { cells: [], appended: [header, ...rows], cleared: [] }, { dates: new Set(), date1904: false });
      parts['xl/worksheets/sheet1.xml'] = sheet.xml;
      writeEntries(p.targetPath, Object.entries(parts).map(([name, text]) => ({ name, data: Buffer.from(text, 'utf8') })), ['[Content_Types].xml']);
    } else {
      const parts = odsTablePackage(sheetNameOf(view.label), header, rows);
      writeEntries(p.targetPath, parts.map((x) => ({ name: x.name, data: Buffer.from(x.text, 'utf8') })), ODF_WRITE.first, ODF_WRITE.stored);
    }
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', 'Le fichier de la vue n’a pas pu être écrit à cet emplacement.', { message: e instanceof Error ? e.message : String(e) });
  }
  return { path: p.targetPath, format: p.format, columns: header.length, rows: rows.length, truncated, sha256: sha256(readFileSync(p.targetPath)) };
}
