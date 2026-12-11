/**
 * BAO-16, étape 1 (UC-15) — `documents.exportDashboard` : tableau de bord d'un projet en PDF (A4 portrait) ou en `.xlsx`.
 * Lecture seule : aucune écriture dans une table, aucun événement.
 *
 * **Le serveur ne croit pas l'écran** : il relit le projet (`projects.get`) et ses éléments (`items.list`) sous les
 * droits du compte (`ctx.app.call`) et recalcule le tableau de bord par la règle unique (`computeCockpit`) ; un élément
 * que le compte ne lit pas n'atteint jamais le fichier. **Disposition choisie** (relance D-264) : celle du compte qui
 * exporte, lue par `ui.getPreferences` (toujours permise, propre au compte, disposition du poste comprise), appliquée par
 * la règle unique `dashboardExportPlan`. **Aucun refus inscrit pour voir** (piège D-257) : une lecture facultative (jalon
 * d'étape, budget, risques, propositions, dernières modifications, documents à examiner, météo, marchés et achats, graphique
 * du budget) n'est faite que si elle est demandée dans `sections`
 * (l'écran ne la demande que si le compte a le droit) **et** que l'encart qui la montre est affiché ; un refus d'une
 * section demandée est une erreur claire (`FORBIDDEN`), rien n'est écrit.
 *
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288) : quatre mesures de l'avancement en indicateurs de comité sous l'encart « Avancement »
 * (`computeProgressMeasures` puis `committeeIndicators`, les règles de l'écran) ; le tableau « Temps » (`timesheets.summary`, lecture
 * toujours permise, réduite par le service aux éléments lus) n'est lu que si l'encart est repris **et** que la méthode suit la charge.
 * Tranche l3-5 (D-291 Q26) : éditions diffusées hors de la méthode retirées de l'avancement (`report.list`, aperçu des droits d'abord).
 * Tranche v4-suites (E) : le fichier le dit sous « Avancement », par la phrase de l'écran (ou la lecture en échec).
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { computeCockpit, computeProgressMeasures } from '../../../core/domain/cockpit';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { committeeIndicators } from '../../../core/reports/report-values';
import { editionIdsOf, editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { DASHBOARD_ACTIVITY_LIMIT, dashboardExportPlan, dashboardPrintDocument, type DashboardPhaseMilestone } from '../../../core/documents/dashboard-print';
import { printedBy } from '../../../core/documents/print-html';
import { PARTIAL_READ_DASHBOARD_NOTE, wholeProjectReadable } from '../../../core/finance/earned-value';
import type { DashboardOverlay } from '../../../core/ui/layout';
import type { ModuleContext } from '../types';
import { screenExportTarget, writeScreenExport } from './bao16-common';

export async function exportDashboard(ctx: ModuleContext, p: ApiParams<'documents.exportDashboard'>): Promise<ApiResult<'documents.exportDashboard'>> {
  const target = screenExportTarget(ctx, p, 'Le fichier du tableau de bord', 'tableau-de-bord');

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const prefs = await ctx.app.call('ui.getPreferences');
  const overlay = (prefs.entries.find((e) => e.scope === `dashboard:${detail.method.key}`)?.data as DashboardOverlay | undefined) ?? null;
  const plan = dashboardExportPlan({ def, moduleData: detail.moduleData, overlay, methodVersion: detail.method.version });
  // Lecture facultative : demandée par l'écran **et** utile à un encart affiché (un encart masqué n'est jamais lu).
  const wanted = new Set(plan.sections);
  const sections = new Set(p.sections.filter((s) => wanted.has(s)));
  const items = await ctx.app.call('items.list', { projectId: p.projectId });
  // EQUIPE-DROITS, relance 1 de 1b, décision (f) (demande 1b-D5) : `items.list` ne rend que les éléments lus ; pour un compte qui ne lit pas
  // chaque élément (aperçu des droits, sans trace ; prédicat unique `wholeProjectReadable`), le fichier le dit sous son titre.
  // Aperçu illisible : tenu pour partiel (au plus prudent : la mention est écrite plutôt qu'un total présenté comme complet).
  const mine = await ctx.app.call('access.myPermissions', { projectId: p.projectId }).catch(() => null);
  const partial = mine ? !wholeProjectReadable(mine) : true;
  const progressShown = plan.cards.some((c) => c.kind === 'builtin' && c.key === 'avancement');
  // Tranche l3-5 (D-291 Q26) : éditions diffusées des points hors de la méthode retirées de l'avancement, comme à l'écran — lues seulement
  // si l'encart est repris et que l'aperçu des droits permet `report.list` (aucun refus inscrit) ; sinon rien n'est retiré.
  // Relecture (constat 7) : une décision entière (`always`, `granted`) est exigée dans tous les cas, compte choisi ou non.
  const reportsReadable = !!mine && ['always', 'granted'].includes(mine.capabilities.find((c) => c.method === 'report.list')?.decision ?? '');
  // Tranche v4-suites (E, passage l3-5 P1) : une lecture en échec est dite dans le fichier, comme à l'écran (`EDITIONS_UNREAD_TEXT`).
  // Relance 1 : aperçu des droits illisible : `report.list` n'est pas lu (aucun refus inscrit), et le fichier le dit de même.
  let editionsUnread = progressShown && !mine;
  const editions = progressShown && reportsReadable
    ? await ctx.app.call('report.list', { projectId: p.projectId }).catch(() => {
        editionsUnread = true;
        return [];
      })
    : [];
  const excluded = editionsOutOfProgress(def, items, editionIdsOf(editions));
  const cockpit = computeCockpit(def, items, p.today, excluded);
  // Tranche l3-4b : quatre mesures en indicateurs de comité, arrêtées à la date de situation ; tableau « Temps » lu seulement si l'encart
  // « Avancement » est repris et la méthode suit la charge. Lecture en échec : réalisé et reste dits non lus (jamais 0).
  const tracksLoad = !!resolveFinanceConfig(def).config?.workload;
  const times = progressShown && tracksLoad ? await ctx.app.call('timesheets.summary', { projectId: p.projectId }).catch(() => null) : null;
  const indicators = progressShown && tracksLoad ? committeeIndicators({ asOf: p.today, progress: cockpit.progress, measures: computeProgressMeasures(def, items, times, excluded), readerPartial: partial }) : undefined;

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
  const proposals = sections.has('proposals') ? await ctx.app.call('proposals.list', { projectId: p.projectId, status: ['pending'] }) : undefined;
  const activity = sections.has('activity') ? await ctx.app.call('history.list', { projectId: p.projectId, limit: DASHBOARD_ACTIVITY_LIMIT }) : undefined;
  // Étape E2 : documents du projet lus sous les droits (même lecture que l'encart de l'écran, non archivés).
  const documents = sections.has('documents') ? await ctx.app.call('documents.list', { projectId: p.projectId }) : undefined;
  // Étape E3 : dernier point d'avancement (même lecture que l'encart, sans section de rapport) ; `null` : aucun point.
  const weather = sections.has('weather') ? ((await ctx.app.call('report.latest', { projectId: p.projectId }))?.report ?? null) : undefined;
  // Étape E4 : marchés et achats (même lecture que l'encart).
  const procurement = sections.has('procurement') ? await ctx.app.call('procurement.summary', { projectId: p.projectId }) : undefined;

  const doc = dashboardPrintDocument({
    projectName: detail.project.name,
    projectCode: detail.project.code ?? null,
    today: p.today,
    projectActive: detail.project.status === 'active',
    def,
    cockpit,
    items,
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
    ...(sections.has('budgetChart') ? { budgetChart: true } : {}),
    ...(indicators ? { indicators } : {}),
    // Tranche v4-suites (E) : éditions retirées de l'avancement, dites sous le tableau (nombre de l'écran : `excluded.size`).
    ...(progressShown ? { editionsExcluded: editionsUnread ? ('unread' as const) : excluded.size } : {}),
    footer: printedBy(new Date()),
  });
  if (partial) doc.subtitle = doc.subtitle ? `${doc.subtitle} — ${PARTIAL_READ_DASHBOARD_NOTE}` : PARTIAL_READ_DASHBOARD_NOTE;
  const written = await writeScreenExport(ctx, target, doc, p.format, {
    sheetName: 'Tableau de bord',
    failure: 'Le fichier du tableau de bord n’a pas pu être écrit à cet emplacement.',
    notPdf: 'L’impression du tableau de bord n’a pas produit un PDF ; rien n’a été écrit.',
  });
  return { ...written, omitted: plan.omitted };
}
