/**
 * `documents.exportSheet` (D-575) : une page du portefeuille en PDF ou en Excel. Lecture seule. L'écran n'envoie que des choix et des
 * identifiants ; les valeurs sont relues ici, par les mêmes méthodes que l'écran. Une page de plus = une entrée dans `SHEETS`.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import type { ExportSheet } from '../../../core/contracts/api/documents-exports';
import { PosError } from '../../../core/contracts/errors';
import { printedBy, type PrintDocument } from '../../../core/documents/print-html';
import { requestsPrintDocument } from '../../../core/documents/requests-print';
import { selectionPrintDocument } from '../../../core/documents/selection-print';
import { solveSelection } from '../../../core/portfolio/selection';
import type { ModuleContext } from '../types';
import { screenExportTarget, writeScreenExport } from './bao16-common';

interface SheetContent {
  doc: PrintDocument;
  /** Nombre de lignes de la page (demandes, projets…), dit à la personne. */
  count: number;
}
type SheetOf<K extends ExportSheet['kind']> = Extract<ExportSheet, { kind: K }>;

const SHEETS: { [K in ExportSheet['kind']]: { stem: string; name: string; build: (ctx: ModuleContext, sheet: SheetOf<K>, today: string) => Promise<SheetContent> } } = {
  requests: {
    stem: 'demandes',
    name: 'Demandes',
    async build(ctx, sheet, today) {
      const { requests } = await ctx.app.call('portfolio.requests', undefined);
      const byId = new Map(requests.map((r) => [r.id, r]));
      // Ordre de l'écran ; un identifiant inconnu ou en double est ignoré.
      const shown = [...new Set(sheet.ids)].flatMap((id) => byId.get(id) ?? []);
      if (shown.length === 0) throw new PosError('VALIDATION', 'Aucune demande à exporter.');
      return { doc: requestsPrintDocument({ requests: shown, total: requests.length, today, footer: printedBy(new Date()) }), count: shown.length };
    },
  },
  selection: {
    stem: 'choix-des-projets',
    name: 'Choix des projets',
    async build(ctx, sheet, today) {
      const { selections, candidates } = await ctx.app.call('portfolio.selections', { today });
      const selection = selections.find((x) => x.id === sheet.id);
      if (!selection) throw new PosError('NOT_FOUND', 'Essai introuvable.');
      const outcome = solveSelection(selection, candidates);
      return { doc: selectionPrintDocument({ selection, outcome, today, footer: printedBy(new Date()) }), count: outcome.rows.length };
    },
  },
};

export async function exportSheet(ctx: ModuleContext, p: ApiParams<'documents.exportSheet'>): Promise<ApiResult<'documents.exportSheet'>> {
  const sheet = SHEETS[p.sheet.kind];
  const target = screenExportTarget(ctx, p, `Le fichier « ${sheet.name} »`, sheet.stem);
  const { doc, count } = await (sheet.build as (ctx: ModuleContext, sheet: ExportSheet, today: string) => Promise<SheetContent>)(ctx, p.sheet, p.today);
  const written = await writeScreenExport(ctx, target, doc, p.format, {
    sheetName: sheet.name,
    failure: `Le fichier « ${sheet.name} » n’a pas pu être écrit à cet emplacement.`,
    notPdf: 'L’impression n’a pas produit un PDF ; rien n’a été écrit.',
  });
  return { ...written, count };
}
