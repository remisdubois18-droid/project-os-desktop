/**
 * `documents.exportSheet` (D-575) : une page du portefeuille en PDF ou en Excel. Lecture seule. L'écran n'envoie que des choix et des
 * identifiants ; les valeurs sont relues ici, par les mêmes méthodes que l'écran. Une page de plus = une entrée dans `SHEETS`.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { REPORT_DIM_LABELS } from '../../../core/contracts/api/portfolio-reports';
import type { ExportSheet } from '../../../core/contracts/api/documents-exports';
import { PosError } from '../../../core/contracts/errors';
import { printedBy, type PrintDocument } from '../../../core/documents/print-html';
import { withUncounted } from '../../../core/documents/portfolio-print';
import { programPrintDocument } from '../../../core/documents/program-print';
import { reportPrintDocument } from '../../../core/documents/report-print';
import { requestsPrintDocument } from '../../../core/documents/requests-print';
import { selectionPrintDocument } from '../../../core/documents/selection-print';
import { filterLabel } from '../../../core/portfolio/reporting';
import { solveSelection, uncountedProjects } from '../../../core/portfolio/selection';
import type { ModuleContext } from '../types';
import { lateCounterOf, portfolioSharingOf, screenExportTarget, writeScreenExport } from './bao16-common';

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
      return { doc: requestsPrintDocument({ requests: shown, total: requests.length, today, count: await lateCounterOf(ctx, today), footer: printedBy(new Date()) }), count: shown.length };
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
      // Mêmes projets que les candidats (`selection.ts`) : coûts et charges viennent de leur synthèse.
      const { unreadable } = await ctx.app.call('portfolio.overview', { today, includeClosed: false });
      return { doc: withUncounted(selectionPrintDocument({ selection, outcome, uncounted: portfolioSharingOf(ctx) === 'none' ? 0 : uncountedProjects(selection.entries, candidates), today, footer: printedBy(new Date()) }), unreadable), count: outcome.rows.length };
    },
  },
  program: {
    stem: 'programme',
    name: 'Programme',
    async build(ctx, sheet, today) {
      const program = (await ctx.app.call('portfolio.programs', undefined)).programs.find((p) => p.id === sheet.id);
      if (!program) throw new PosError('NOT_FOUND', 'Programme introuvable.');
      const { rows, unreadable } = await ctx.app.call('portfolio.overview', { today, includeClosed: true });
      const roadmap = await ctx.app.call('portfolio.roadmap', { today, includeClosed: true });
      const goals = await ctx.app.call('portfolio.goals', undefined);
      const mine = new Set(rows.filter((r) => r.program?.id === program.id).map((r) => r.projectId));
      const lost = unreadable?.filter((u) => mine.has(u.projectId));
      return { doc: withUncounted(programPrintDocument({ program, rows, roadmap, goals, today, count: await lateCounterOf(ctx, today), footer: printedBy(new Date()) }), lost), count: mine.size };
    },
  },
  report: {
    stem: 'rapport',
    name: 'Rapport',
    async build(ctx, sheet, today) {
      const report = (await ctx.app.call('portfolio.reports', undefined)).find((r) => r.id === sheet.id);
      if (!report) throw new PosError('NOT_FOUND', 'Rapport introuvable.');
      const { name, definition } = report;
      const run = await ctx.app.call('portfolio.runReport', { today, definition, reading: sheet.reading });
      if (run.widgets.length === 0) throw new PosError('VALIDATION', 'Ce rapport est vide : ajoutez-y un cadre avant de l’exporter.');
      // Les filtres sont dits avec le nom de leurs valeurs : un document sans eux ferait croire à l'ensemble des projets.
      const filters = [...definition.filters, ...sheet.reading].map((f) => `${REPORT_DIM_LABELS[f.dim]} : ${f.keys.map((k) => filterLabel(run, f.dim, k)).join(', ')}`);
      return { doc: withUncounted(reportPrintDocument({ name, definition, run, filters, today, footer: printedBy(new Date()) }), run.unreadable), count: run.widgets.length };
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
