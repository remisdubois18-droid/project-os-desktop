/**
 * `documents.exportDashboard` (UC-15) : tableau de bord d’un projet en PDF (A4 portrait) ou en `.xlsx`, en lecture seule.
 * Le serveur relit tout (projet, éléments, disposition) et recalcule par les règles de l’écran.
 * Une lecture facultative n’est faite que si elle est demandée dans `sections` et que son encart est affiché.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { cardHasDoneBox } from '../../../core/domain/board-done';
import { computeCockpit, computeProgressMeasures } from '../../../core/domain/cockpit';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { committeeIndicators } from '../../../core/reports/report-values';
import { editionIdsOf, editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { DASHBOARD_ACTIVITY_LIMIT, dashboardExportPlan, dashboardPrintDocument, type DashboardPhaseMilestone } from '../../../core/documents/dashboard-print';
import { printedBy } from '../../../core/documents/print-html';
import { isPortfolioEvent } from '../../../core/journal/station-events';
import { dashboardOverlayOf } from '../../../core/ui/layout';
import { boardMarks } from '../../workspace/board-marks';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import type { ModuleContext } from '../types';
import { screenExportTarget, writeScreenExport } from './bao16-common';

/**
 * Dernières modifications du projet. D-543 : dans une équipe, sans celles du portefeuille, qui restent entre administrateurs ; ce fichier
 * peut aller à tout membre du projet.
 */
async function lastChanges(ctx: ModuleContext, projectId: string): Promise<ApiResult<'history.list'>> {
  const session = ctx.requireSession();
  const shared = (session.teamRightsOf?.(session, projectId) ?? null) !== null;
  const kept: ApiResult<'history.list'> = [];
  for (let beforeSeq: number | undefined; ; ) {
    const page = await ctx.app.call('history.list', { projectId, limit: DASHBOARD_ACTIVITY_LIMIT, ...(beforeSeq === undefined ? {} : { beforeSeq }) });
    kept.push(...page.filter((e) => !shared || !isPortfolioEvent(e.action)));
    if (kept.length >= DASHBOARD_ACTIVITY_LIMIT || page.length < DASHBOARD_ACTIVITY_LIMIT) return kept.slice(0, DASHBOARD_ACTIVITY_LIMIT);
    beforeSeq = page.at(-1)!.seq;
  }
}

export async function exportDashboard(ctx: ModuleContext, p: ApiParams<'documents.exportDashboard'>): Promise<ApiResult<'documents.exportDashboard'>> {
  const target = screenExportTarget(ctx, p, 'Le fichier du tableau de bord', 'tableau-de-bord');

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const prefs = await ctx.app.call('ui.getPreferences');
  const overlay = dashboardOverlayOf(prefs.entries, p.projectId, detail.method.key);
  const plan = dashboardExportPlan({ def, moduleData: detail.moduleData, overlay, methodVersion: detail.method.version });
  // Lecture facultative : demandée par l'écran **et** utile à un encart affiché (un encart masqué n'est jamais lu).
  const wanted = new Set(plan.sections);
  const sections = new Set(p.sections.filter((s) => wanted.has(s)));
  ctx.requireSession().items.requireWhole(p.projectId);
  const items = await ctx.app.call('items.list', { projectId: p.projectId });
  const progressShown = plan.cards.some((c) => c.kind === 'builtin' && c.key === 'avancement');
  // Éditions diffusées des points hors de la méthode retirées de l'avancement, comme à l'écran, si l'encart est repris (D-291).
  // Une lecture en échec est dite dans le fichier (`EDITIONS_UNREAD_TEXT`).
  let editionsUnread = false;
  const editions = progressShown
    ? await ctx.app.call('report.list', { projectId: p.projectId }).catch(() => {
        editionsUnread = true;
        return [];
      })
    : [];
  const excluded = editionsOutOfProgress(def, items, editionIdsOf(editions));
  // « Prochaine réunion » : heures lues si l'encart est repris, pour écrire la même réunion que l'écran.
  const nextMeetingShown = plan.cards.some((c) => c.kind === 'builtin' && c.key === 'prochaine-reunion');
  const hours = nextMeetingShown ? await ctx.app.call('meetings.hours', { projectId: p.projectId }) : {};
  const cockpit = computeCockpit(def, items, p.today, excluded, { hours: new Map(Object.entries(hours)), now: new Date() });
  // Tranche l3-4b : quatre mesures en indicateurs de comité, arrêtées à la date de situation ; tableau « Temps » lu seulement si l'encart
  // « Avancement » est repris et la méthode suit la charge. Lecture en échec : réalisé et reste dits non lus (jamais 0).
  const tracksLoad = !!resolveFinanceConfig(def).config?.workload;
  const times = progressShown && tracksLoad ? await ctx.app.call('timesheets.summary', { projectId: p.projectId }).catch(() => null) : null;
  const indicators = progressShown && tracksLoad ? committeeIndicators({ asOf: p.today, progress: cockpit.progress, measures: computeProgressMeasures(def, items, times, excluded) }) : undefined;

  let phase: DashboardPhaseMilestone | undefined;
  if (sections.has('milestone') && def.phases.length > 0) {
    const o = await ctx.app.call('phases.overview', { projectId: p.projectId });
    phase = {
      current: o.current,
      currentLabel: def.phases.find((x) => x.key === o.current)?.label ?? '',
      milestoneLabel: o.milestoneLabel,
      plannedEnd: o.phases.find((x) => x.key === o.current)?.plannedEnd ?? null,
      checksOk: o.checks.filter((c) => c.ok).length,
      checksTotal: o.checks.length,
    };
  }
  // Étape E5 : le graphique du budget lit le même budget (une seule lecture pour le tableau et la figure).
  const budget = sections.has('budget') || sections.has('budgetChart') ? await ctx.app.call('finance.budget', { projectId: p.projectId }) : undefined;
  const risks = sections.has('risks') ? await ctx.app.call('risks.register', { projectId: p.projectId, scope: 'open' }) : undefined;
  // Une proposition gardée sur ce poste (D-1141) n'est pas encore du projet.
  const proposals = sections.has('proposals') ? (await ctx.app.call('proposals.list', { projectId: p.projectId, status: ['pending'] })).filter((x) => !x.onlyHere) : undefined;
  const activity = sections.has('activity') ? await lastChanges(ctx, p.projectId) : undefined;
  // Étape E2 : documents du projet (même lecture que l'encart de l'écran, non archivés).
  const documents = sections.has('documents') ? await ctx.app.call('documents.list', { projectId: p.projectId }) : undefined;
  // Étape E3 : dernier point d'avancement (même lecture que l'encart, sans section de rapport) ; `null` : aucun point.
  const weather = sections.has('weather') ? ((await ctx.app.call('report.latest', { projectId: p.projectId }))?.report ?? null) : undefined;
  // Étape E4 : marchés et achats (même lecture que l'encart).
  const procurement = sections.has('procurement') ? await ctx.app.call('procurement.summary', { projectId: p.projectId }) : undefined;

  const bookings = sections.has('bookings') ? await ctx.app.call('bookings.list', { from: `${p.today}T00:00`, projectId: p.projectId }) : undefined;

  // Graphiques (D-699) : ceux que la page montre, calculés comme à l'écran.
  const drawn = plan.cards.flatMap((c) => (c.kind === 'chart' ? [c.chart] : []));
  const charts = drawn.length > 0 ? await ctx.app.call('portfolio.projectCharts', { projectId: p.projectId, today: p.today, charts: drawn }) : undefined;

  // Encart d'une vue à cartes sans statuts : leur case « Terminé » et leur archive, lues seulement pour lui, comme à l'écran.
  const cards = !detail.project.copy && plan.cards.some((c) => c.kind === 'view' && c.typeKeys.some((k) => cardHasDoneBox(def, k)));
  const marks = cards ? boardMarks(ctx.requireSession(), detail.project) : undefined;

  const doc = dashboardPrintDocument({
    projectName: detail.project.name,
    projectCode: detail.project.code ?? null,
    today: p.today,
    projectActive: detail.project.status === 'active',
    def,
    cockpit,
    items,
    ...(plan.cards.some((c) => c.kind === 'module' && c.key === 'visits') ? { links: await ctx.app.call('links.list', { projectId: p.projectId, kind: CHAIN_LINK_KIND }) } : {}),
    ...(marks ? { marks } : {}),
    cards: plan.cards,
    omitted: plan.omitted,
    ...(phase ? { phase } : {}),
    ...(budget ? { budget } : {}),
    ...(risks ? { risks } : {}),
    ...(proposals ? { proposals } : {}),
    ...(activity ? { activity } : {}),
    ...(documents ? { documents } : {}),
    ...(weather !== undefined ? { weather } : {}),
    ...(procurement ? { procurement } : {}),
    ...(bookings ? { bookings } : {}),
    ...(charts ? { charts } : {}),
    ...(sections.has('budgetChart') ? { budgetChart: true } : {}),
    ...(indicators ? { indicators } : {}),
    // Tranche v4-suites (E) : éditions retirées de l'avancement, dites sous le tableau (nombre de l'écran : `excluded.size`).
    ...(progressShown ? { editionsExcluded: editionsUnread ? ('unread' as const) : excluded.size } : {}),
    footer: printedBy(new Date()),
  });
  const written = await writeScreenExport(ctx, target, doc, p.format, {
    sheetName: 'Tableau de bord',
    project: detail.project,
    failure: 'Le fichier du tableau de bord n’a pas pu être écrit à cet emplacement.',
    notPdf: 'L’impression du tableau de bord n’a pas produit un PDF ; rien n’a été écrit.',
  });
  return { ...written, omitted: plan.omitted };
}
