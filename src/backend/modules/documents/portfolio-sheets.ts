/**
 * `documents.exportSheet` (D-575) : une page du portefeuille en PDF ou en Excel. Lecture seule. L'écran n'envoie que des choix et des
 * identifiants ; les valeurs sont relues ici, par les mêmes méthodes que l'écran. Une page de plus = une entrée dans `SHEETS`.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { dimLabel } from '../../../core/contracts/api/portfolio-reports';
import type { ExportSheet, ScreenExportFormat } from '../../../core/contracts/api/documents-exports';
import { PosError } from '../../../core/contracts/errors';
import { printedBy, type PrintDocument } from '../../../core/documents/print-html';
import type { PrintWorkbookTyped } from '../../../core/documents/print-workbook';
import { decisionsTables } from '../../../core/documents/register-print';
import { tasksPrintDocument, type TasksPrintProject } from '../../../core/documents/tasks-print';
import { formatDateFr } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import { plural } from '../../../core/domain/text';
import { risksPrintDocument, type RisksPrintLine } from '../../../core/documents/risks-print';
import { marketsPrintDocument, type MarketsPrintLine } from '../../../core/documents/markets-print';
import { budgetYearsPrintDocument } from '../../../core/documents/budget-years-print';
import { SupplierDirectory } from '../../../core/suppliers';
import { projectMarkets } from '../../../core/suppliers/markets';
import { riskLines } from '../../../core/raid';
import { withUncounted } from '../../../core/documents/portfolio-print';
import { programPrintDocument } from '../../../core/documents/program-print';
import { reportPrintDocument } from '../../../core/documents/report-print';
import { requestsPrintDocument } from '../../../core/documents/requests-print';
import { selectionPrintDocument } from '../../../core/documents/selection-print';
import { filterLabel } from '../../../core/portfolio/reporting';
import { withProjectProgress } from '../../../core/portfolio/goals';
import { solveSelection, uncountedProjects } from '../../../core/portfolio/selection';
import type { ModuleContext } from '../types';
import { lateCounterOf, portfolioSharingOf, riskRegisters, screenExportTarget, writeScreenExport } from './bao16-common';

interface SheetContent {
  doc: PrintDocument;
  /** Nombre de lignes de la page (demandes, projets…), dit à la personne. */
  count: number;
  /** Dates et nombres du classeur. */
  typed?: PrintWorkbookTyped;
}
type SheetOf<K extends ExportSheet['kind']> = Extract<ExportSheet, { kind: K }>;

const SHEETS: { [K in ExportSheet['kind']]: { stem: string; name: string; build: (ctx: ModuleContext, sheet: SheetOf<K>, today: string, format: ScreenExportFormat) => Promise<SheetContent> } } = {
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
      const goals = withProjectProgress(await ctx.app.call('portfolio.goals', undefined), rows, today);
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
      const filters = [...definition.filters, ...sheet.reading].map((f) => `${dimLabel(f.dim, run.fields)} : ${f.keys.map((k) => filterLabel(run, f.dim, k)).join(', ')}`);
      return { doc: withUncounted(reportPrintDocument({ name, definition, run, filters, today, footer: printedBy(new Date()) }), run.unreadable), count: run.widgets.length };
    },
  },
  'budget-years': {
    stem: 'budget-par-annee',
    name: 'Budget par année',
    async build(ctx, sheet, today) {
      const { projects, unreadable } = await ctx.app.call('portfolio.budgetYears', { today, includeClosed: sheet.includeClosed });
      const mine = sheet.programId === undefined ? projects : projects.filter((p) => p.program?.id === sheet.programId);
      if (mine.every((p) => p.rows.length === 0)) throw new PosError('VALIDATION', 'Aucun montant à exporter.');
      const { doc, typed } = budgetYearsPrintDocument({ projects: mine, program: sheet.programId === undefined ? null : mine[0]!.program!.name, includeClosed: sheet.includeClosed, today, footer: printedBy(new Date()) });
      const shown = new Set(mine.map((p) => p.projectId));
      const whole = withUncounted(doc, unreadable?.filter((u) => shown.has(u.projectId)));
      // Les valeurs typées suivent leur tableau par son rang : la mention ajoutée en tête les décale.
      const added = whole.tables.slice(doc.tables.length).map(() => []);
      return { doc: whole, typed: { ...typed, tables: [...added, ...typed.tables] }, count: mine.filter((p) => p.rows.length > 0).length };
    },
  },
  decisions: {
    stem: 'decisions',
    name: 'Décisions de tous les projets',
    async build(ctx, sheet, today) {
      const { entries, projects } = await ctx.app.call('decisions.register', {});
      const byKey = new Map(entries.map((e) => [e.key, e]));
      const shown = [...new Set(sheet.keys)].flatMap((k) => byKey.get(k) ?? []);
      if (shown.length === 0) throw new PosError('VALIDATION', 'Aucune décision à exporter.');
      const names = new Map(projects.map((p) => [p.id, p.name]));
      const { tables, typed } = decisionsTables(shown, today, await lateCounterOf(ctx, today), (e) => (e.projectIds.length === 0 ? 'Portefeuille' : e.projectIds.map((id) => names.get(id) ?? 'Projet').join(', ')));
      return {
        doc: { title: 'Décisions de tous les projets', subtitle: `Situation au ${formatDateFr(today)} — ${plural(shown.length, 'décision affichée', 'décisions affichées')} sur ${entries.length}`, orientation: 'landscape', footer: printedBy(new Date()), tables },
        typed: { currency: '', tables: typed },
        count: shown.length,
      };
    },
  },
  tasks: {
    stem: 'taches',
    name: 'Tâches de tous les projets',
    async build(ctx, sheet, today, format) {
      const active = new Map((await ctx.app.call('projects.list', { status: ['active'] })).map((p) => [p.id, p]));
      const count = await lateCounterOf(ctx, today);
      const projects: TasksPrintProject[] = [];
      for (const { projectId, ids } of sheet.projects) {
        const project = active.get(projectId);
        if (!project || ids.length === 0) continue;
        const def = (await ctx.app.call('projects.get', { id: projectId })).method.definition;
        const byId = new Map((await ctx.app.call('items.list', { projectId })).map((i) => [i.id, i]));
        const items = [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
        // Carte d'un tableau libre : sa case « Terminé » lui tient lieu de statut.
        const boxed = items.some((i) => !findWorkflow(def, i.typeKey));
        projects.push({ project, def, items, all: [...byId.values()], done: new Set(boxed ? (await ctx.app.call('board.getDone', { projectId })).done.map((r) => r.itemId) : []) });
      }
      const total = projects.reduce((n, p) => n + p.items.length, 0);
      if (total === 0) throw new PosError('VALIDATION', 'Aucune tâche à exporter.');
      const { doc, typed } = tasksPrintDocument({ projects, today, count, footer: printedBy(new Date()), colors: sheet.colors, list: sheet.list, sheet: format === 'xlsx' });
      return { doc, typed, count: total };
    },
  },
  risks: {
    stem: 'risques',
    name: 'Risques et problèmes',
    async build(ctx, sheet, today) {
      const active = new Map((await ctx.app.call('projects.list', { status: ['active'] })).map((p) => [p.id, p]));
      const known = new Map<string, RisksPrintLine>();
      for (const projectId of new Set(sheet.rows.map((r) => r.projectId))) {
        const project = active.get(projectId);
        if (!project) continue;
        const def = (await ctx.app.call('projects.get', { id: projectId })).method.definition;
        const items = await ctx.app.call('items.list', { projectId });
        for (const line of riskLines(def, items, await riskRegisters(ctx, projectId))) known.set(line.id, { project, line });
      }
      const lines = [...new Set(sheet.rows.map((r) => r.id))].flatMap((id) => known.get(id) ?? []);
      if (lines.length === 0) throw new PosError('VALIDATION', 'Aucun risque ni problème à exporter.');
      return { ...risksPrintDocument({ lines, today, count: await lateCounterOf(ctx, today), footer: printedBy(new Date()) }), count: lines.length };
    },
  },
  markets: {
    stem: 'marches',
    name: 'Marchés',
    async build(ctx, sheet, today) {
      const active = new Map((await ctx.app.call('projects.list', { status: ['active'] })).map((p) => [p.id, p]));
      const known = new Map<string, MarketsPrintLine>();
      for (const projectId of new Set(sheet.rows.map((r) => r.projectId))) {
        const project = active.get(projectId);
        if (!project) continue;
        const { currency, contracts } = projectMarkets(await ctx.app.call('procurement.summary', { projectId }));
        for (const contract of contracts) known.set(contract.id, { project, currency, contract });
      }
      const lines = [...new Set(sheet.rows.map((r) => r.id))].flatMap((id) => known.get(id) ?? []);
      if (lines.length === 0) throw new PosError('VALIDATION', 'Aucun marché à exporter.');
      const directory = new SupplierDirectory((await ctx.app.call('suppliers.list', {})).suppliers);
      return { ...marketsPrintDocument({ lines, directory, today, footer: printedBy(new Date()) }), count: lines.length };
    },
  },
};

export async function exportSheet(ctx: ModuleContext, p: ApiParams<'documents.exportSheet'>): Promise<ApiResult<'documents.exportSheet'>> {
  const sheet = SHEETS[p.sheet.kind];
  const target = screenExportTarget(ctx, p, `Le fichier « ${sheet.name} »`, sheet.stem);
  const { doc, count, typed } = await (sheet.build as (ctx: ModuleContext, sheet: ExportSheet, today: string, format: ScreenExportFormat) => Promise<SheetContent>)(ctx, p.sheet, p.today, p.format);
  const written = await writeScreenExport(ctx, target, doc, p.format, {
    sheetName: sheet.name,
    typed,
    failure: `Le fichier « ${sheet.name} » n’a pas pu être écrit à cet emplacement.`,
    notPdf: 'L’impression n’a pas produit un PDF ; rien n’a été écrit.',
  });
  return { ...written, count };
}
