/**
 * Impression du Gantt (D-943, UC-16, UC-21) : `documents.exportGanttPdf`. Lecture seule. Les pages viennent de la règle pure
 * `core/documents/gantt-print.ts` ; destination, port d'impression et contrôle `%PDF-` comme la frise (`timeline-pdf.ts`).
 *
 * L'écran envoie des identifiants, jamais du texte ni des dates : éléments (`items.list`), jalons d'étape (`phases.overview`), dépendances
 * (`links.list`) et référence (`baselines.compare`) sont relus sous les droits du compte. Seul le chemin critique vient du calcul de l'écran, qui
 * connaît les jours de travail de chaque personne.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { shownPercent } from '../../../core/domain/actual-progress';
import { isIsoDate } from '../../../core/domain/dates';
import { effectiveTiming, isPointMilestone } from '../../../core/domain/link-timing';
import { stateCategory } from '../../../core/domain/method-model';
import { referenceSpans } from '../../../core/domain/reference-spans';
import { shownPauses } from '../../../core/domain/task-pauses';
import { shownSpans } from '../../../core/domain/wbs-rollup';
import { MAX_DATE, MIN_DATE } from '../../../core/domain/workdays';
import { MARGIN } from '../../../core/documents/charter';
import { GANTT_PRINT_HEIGHT, ganttPrintHtml, type GanttPrintRow } from '../../../core/documents/gantt-print';
import { printedBy } from '../../../core/documents/print-html';
import { LEVEL_WORDS } from '../../../core/documents/timeline-print';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { charterHeads, charterPrint } from './charter';
import { checkFileName } from './export-board';

const FAILURE = 'Le PDF du Gantt n’a pas pu être écrit à cet emplacement.';
const PHASE = 'phase:';

export async function exportGantt(ctx: ModuleContext, p: ApiParams<'documents.exportGanttPdf'>): Promise<ApiResult<'documents.exportGanttPdf'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu ni imprimé si elle est refusée.
  checkFileName(p.targetPath);
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le PDF du Gantt', example: 'C:\\Users\\vous\\Documents\\gantt.pdf', extension: '.pdf', refuseTypedDirectory: true });
  checkFileName(target.path);

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const view = def.views.find((v) => v.key === p.viewKey);
  if (!view) throw new PosError('NOT_FOUND', `La vue « ${p.viewKey} » n’existe pas dans la méthode du projet.`, { viewKey: p.viewKey });
  session.items.requireWhole(p.projectId);
  const listed = (await ctx.app.call('items.list', { projectId: p.projectId })).filter((i) => !i.deletedAt);
  const readable = new Map(listed.filter((i) => view.typeKeys.includes(i.typeKey)).map((i) => [i.id, i]));
  const spans = shownSpans(def, listed, view.typeKeys);
  const pausesOf = shownPauses([...readable.values()]);
  const ids = [...new Set(p.rowIds)];
  const phases = ids.some((id) => id.startsWith(PHASE)) ? new Map((await ctx.app.call('phases.overview', { projectId: p.projectId })).phases.map((x) => [`${PHASE}${x.key}`, x])) : null;

  const baseline = p.baselineId === undefined ? undefined : (await ctx.app.call('baselines.list', { projectId: p.projectId })).find((b) => b.id === p.baselineId);
  if (p.baselineId !== undefined && !baseline) throw new PosError('NOT_FOUND', 'Cette référence n’existe plus. Choisissez-en une autre dans le planning.');
  const reference = baseline ? referenceSpans(await ctx.app.call('baselines.compare', { projectId: p.projectId, baselineId: baseline.id, typeKeys: view.typeKeys }), listed) : null;

  const critical = new Set(p.criticalIds ?? []);
  const wanted = new Set(ids);
  const depthOf = (id: string): number => {
    let depth = 0;
    const seen = new Set([id]);
    for (let up = readable.get(id)?.parentId; up && !seen.has(up); up = readable.get(up)?.parentId) {
      seen.add(up);
      if (wanted.has(up)) depth += 1;
    }
    return depth;
  };
  const rows = ids.flatMap((id): GanttPrintRow[] => {
    const phase = phases?.get(id);
    if (phase) {
      const end = phase.plannedEnd;
      return isIsoDate(end) ? [{ id, ref: phase.label, title: '', start: end, end, milestone: true, depth: 0, parent: false, critical: false, percent: 0, reference: null }] : [];
    }
    const item = readable.get(id);
    const span = item && spans.of(item);
    if (!item || !span) return [];
    const parent = spans.parentIds.has(id);
    const milestone = !parent && isPointMilestone(def, item.typeKey);
    const was = reference?.get(id);
    return [
      {
        id,
        ref: item.ref,
        title: item.title,
        start: milestone ? span.end : span.start,
        end: span.end,
        milestone,
        pauses: milestone ? [] : pausesOf(id, span),
        depth: depthOf(id),
        parent,
        // Un élément annulé est hors du calcul, même si l'écran l'envoyait.
        critical: critical.has(id) && stateCategory(def, item.typeKey, item.state) !== 'cancelled',
        percent: parent ? 0 : shownPercent(def, item),
        reference: was && was !== 'absent' && was.start >= MIN_DATE && was.end <= MAX_DATE ? was : null,
      },
    ];
  });
  const links = p.links ? (await ctx.app.call('links.list', { projectId: p.projectId, kind: 'depends_on' })).map((l) => ({ pred: l.toId, succ: l.fromId, ...effectiveTiming({ type: l.dependencyType, lag: l.lagDays }) })) : [];

  const heads = charterHeads(session);
  const subtitle = [view.label, p.fit === 'page' ? 'toute la période sur la largeur d’une page' : LEVEL_WORDS[p.scale], ...(baseline ? [`comparé à la référence n° ${baseline.number} « ${baseline.label} »`] : [])].join(', ');
  const { html, pages } = ganttPrintHtml({
    projectName: detail.project.name,
    subtitle,
    footer: printedBy(new Date()),
    level: p.scale,
    fit: p.fit,
    rows,
    links,
    showCritical: p.criticalIds !== undefined,
    // L'en-tête et le pied de la charte prennent leur place sur chaque page.
    height: heads ? 210 - 2 * MARGIN.logo - 1 : GANTT_PRINT_HEIGHT,
  });
  const pdf = Buffer.from(await ctx.print.htmlToPdf(charterPrint(session, html, detail.project), { orientation: 'landscape', pageSize: 'A4' }));
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression n’a pas produit un PDF ; rien n’a été écrit.');
  let written;
  try {
    written = writeExportFile(target, pdf, FAILURE);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', FAILURE, { message: e instanceof Error ? e.message : String(e) });
  }
  return { path: written.path, rows: rows.length, pages, sha256: written.sha256, replaced: written.replaced };
}
