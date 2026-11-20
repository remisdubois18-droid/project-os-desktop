/**
 * BAO-16, étape 1 (UC-15) — `documents.exportDashboard` : tableau de bord d'un projet en PDF (A4 portrait) ou en `.xlsx`.
 * Lecture seule : aucune écriture dans une table, aucun événement.
 *
 * **Le serveur ne croit pas l'écran** : il relit le projet (`projects.get`) et ses éléments (`items.list`) sous les
 * droits du compte (`ctx.app.call`) et recalcule le tableau de bord par la règle unique (`computeCockpit`) ; un élément
 * que le compte ne lit pas n'atteint jamais le fichier. **Aucun refus inscrit pour voir** (piège D-257) : le jalon
 * d'étape, le budget et les risques ne sont lus que s'ils sont demandés dans `sections` (l'écran ne les demande que si
 * le compte a le droit) ; un refus d'une section demandée est une erreur claire (`FORBIDDEN`), rien n'est écrit.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { computeCockpit } from '../../../core/domain/cockpit';
import { dashboardPrintDocument, type DashboardPhaseMilestone } from '../../../core/documents/dashboard-print';
import { printedBy } from '../../../core/documents/print-html';
import type { ModuleContext } from '../types';
import { screenExportTarget, writeScreenExport } from './bao16-common';

export async function exportDashboard(ctx: ModuleContext, p: ApiParams<'documents.exportDashboard'>): Promise<ApiResult<'documents.exportDashboard'>> {
  const target = screenExportTarget(ctx, p, 'Le fichier du tableau de bord', 'tableau-de-bord');
  const sections = new Set(p.sections);

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const items = await ctx.app.call('items.list', { projectId: p.projectId });
  const cockpit = computeCockpit(def, items, p.today);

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
  const budget = sections.has('budget') ? await ctx.app.call('finance.budget', { projectId: p.projectId }) : undefined;
  const risks = sections.has('risks') ? await ctx.app.call('risks.register', { projectId: p.projectId, scope: 'open' }) : undefined;

  const doc = dashboardPrintDocument({
    projectName: detail.project.name,
    projectCode: detail.project.code ?? null,
    today: p.today,
    projectActive: detail.project.status === 'active',
    cockpit,
    ...(phase ? { phase } : {}),
    ...(budget ? { budget } : {}),
    ...(risks ? { risks } : {}),
    footer: printedBy(new Date()),
  });
  return writeScreenExport(ctx, target, doc, p.format, {
    sheetName: 'Tableau de bord',
    failure: 'Le fichier du tableau de bord n’a pas pu être écrit à cet emplacement.',
    notPdf: 'L’impression du tableau de bord n’a pas produit un PDF ; rien n’a été écrit.',
  });
}
