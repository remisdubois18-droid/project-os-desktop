/**
 * Impression de la frise du projet (PLAN-PDF, UC-16) : `documents.exportTimelinePdf`. Lecture seule : aucune écriture dans une table, aucun
 * événement. Le document vient de la règle pure `core/documents/timeline-print.ts` ; il est imprimé par le port d'impression du processus
 * principal (`ctx.print.htmlToPdf`, A4 paysage, comme `documents.exportBoardPdf`) ; le PDF est contrôlé (`%PDF-`) avant toute écriture.
 *
 * Les éléments viennent de `items.list` sous contrôle d'accès (`ctx.app.call`) : l'écran envoie des identifiants, le serveur ne garde que ceux
 * que le compte lit, du type de la vue, non supprimés ; **les dates sont celles du serveur** (`shownSpans`, la règle du Planning : un parent
 * couvre ses sous-éléments, envoyés ou non), jamais celles de l'écran. Aucun titre d'un élément non lu n'atteint le document. Destination :
 * mêmes refus que l'impression d'un tableau (règle reprise de `export-board.ts`).
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { isPointMilestone } from '../../../core/domain/link-timing';
import { isPeopleGroup, peopleGroupFields } from '../../../core/domain/people-groups';
import { shownPauses } from '../../../core/domain/task-pauses';
import { shownSpans } from '../../../core/domain/wbs-rollup';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { timelinePrintCounts, timelinePrintDocument, withRunningHeads, type TimelinePrintGroup } from '../../../core/documents/timeline-print';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { checkFileName } from './export-board';
import type { ModuleContext } from '../types';
import { charterHeads, charterPrint } from './charter';

export async function exportTimeline(ctx: ModuleContext, p: ApiParams<'documents.exportTimelinePdf'>): Promise<ApiResult<'documents.exportTimelinePdf'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu ni imprimé si elle est refusée.
  checkFileName(p.targetPath);
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le PDF de la frise', example: 'C:\\Users\\vous\\Documents\\planning.pdf', extension: '.pdf', refuseTypedDirectory: true });
  checkFileName(target.path);

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const view = def.views.find((v) => v.key === p.viewKey);
  if (!view) throw new PosError('NOT_FOUND', `La vue « ${p.viewKey} » n’existe pas dans la méthode du projet.`, { viewKey: p.viewKey });
  // Regroupement par un champ (D-613) : son libellé vient de la méthode, jamais de l'écran.
  const field = isPeopleGroup(p.groupBy) ? peopleGroupFields(def, view.typeKeys).find((f) => f.key === p.groupBy) : undefined;
  if (isPeopleGroup(p.groupBy) && !field) throw new PosError('VALIDATION', 'Le champ de ce regroupement n’existe plus dans la méthode du projet.');
  session.items.requireWhole(p.projectId);
  const listed = await ctx.app.call('items.list', { projectId: p.projectId, typeKeys: view.typeKeys });
  const readable = new Map(listed.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const spans = shownSpans(def, listed, view.typeKeys);
  const pausesOf = shownPauses(listed);

  const groups: TimelinePrintGroup[] = [];
  const unplanned: { ref: string; title: string }[] = [];
  const seenUnplanned = new Set<string>();
  for (const g of p.groups) {
    const seen = new Set<string>();
    const rows: TimelinePrintGroup['rows'][number][] = [];
    for (const id of g.itemIds) {
      const item = readable.get(id);
      if (!item || seen.has(id)) continue;
      seen.add(id);
      const span = spans.of(item);
      // Un élément sans période n'est jamais dessiné : il rejoint « Non planifiés » (une fois).
      const milestone = isPointMilestone(def, item.typeKey) && !spans.parentIds.has(id);
      if (span) rows.push({ ref: item.ref, title: item.title, start: milestone ? span.end : span.start, end: span.end, milestone, pauses: milestone ? [] : pausesOf(id, span) });
      else if (!seenUnplanned.has(id)) {
        seenUnplanned.add(id);
        unplanned.push({ ref: item.ref, title: item.title });
      }
    }
    if (rows.length > 0) groups.push({ label: g.label, rows });
  }
  for (const id of p.unplannedIds) {
    const item = readable.get(id);
    if (!item || seenUnplanned.has(id)) continue;
    // Un élément daté envoyé comme non planifié n'est pas imprimé deux fois : s'il a une période, c'est à l'écran de le dessiner.
    if (spans.of(item)) continue;
    seenUnplanned.add(id);
    unplanned.push({ ref: item.ref, title: item.title });
  }
  const counts = timelinePrintCounts(groups, unplanned);
  if (counts.items + counts.unplanned === 0) throw new PosError('VALIDATION', 'Aucun élément à imprimer.');

  const footer = printedBy(new Date());
  const doc = timelinePrintDocument({ projectName: detail.project.name, viewLabel: view.label, level: p.scale, groupBy: p.groupBy, groupField: field?.label, groups, unplanned, footer });
  const pdf = Buffer.from(await ctx.print.htmlToPdf(charterPrint(session, charterHeads(session) ? printHtml(doc) : withRunningHeads(printHtml(doc), detail.project.name, footer), detail.project), { orientation: 'landscape', pageSize: 'A4' }));
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression n’a pas produit un PDF ; rien n’a été écrit.');

  let written;
  try {
    written = writeExportFile(target, pdf, 'Le PDF de la frise n’a pas pu être écrit à cet emplacement.');
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', 'Le PDF de la frise n’a pas pu être écrit à cet emplacement.', { message: e instanceof Error ? e.message : String(e) });
  }
  return { path: written.path, items: counts.items, unplanned: counts.unplanned, tables: doc.tables.length, sha256: written.sha256, replaced: written.replaced };
}
