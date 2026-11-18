/**
 * Impression de la frise du projet (PLAN-PDF, UC-16) : `documents.exportTimelinePdf`. Lecture seule : aucune écriture dans une table, aucun
 * événement. Le document vient de la règle pure `core/documents/timeline-print.ts` ; il est imprimé par le port d'impression du processus
 * principal (`ctx.print.htmlToPdf`, A4 paysage, comme `documents.exportBoardPdf`) ; le PDF est contrôlé (`%PDF-`) avant toute écriture.
 *
 * Les éléments viennent de `items.list` sous contrôle d'accès (`ctx.app.call`) : l'écran envoie des identifiants, le serveur ne garde que ceux
 * que le compte lit, du type de la vue, non supprimés ; **les dates sont celles du serveur** (`planningSpan`, la règle du Planning), jamais celles
 * de l'écran. Aucun titre d'un élément non lu n'atteint le document. Destination : mêmes refus que l'impression d'un tableau (règle reprise de
 * `export-board.ts`).
 */
import { existsSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { isWindowsReservedName } from '../../../core/domain/archive-paths';
import { isProgramFile } from '../../../core/documents/program-files';
import { planningSpan } from '../../../core/domain/workday-spans';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { timelinePrintCounts, timelinePrintDocument, withRunningHeads, type TimelinePrintGroup } from '../../../core/documents/timeline-print';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';

/** Nom de fichier utilisable : même règle que `export-board.ts` (non exportée par ce fichier d'un autre chantier : voir « Demandes au coordinateur » de la fiche). */
function checkFileName(path: string): void {
  const name = basename(path);
  const stem = extname(name).toLowerCase() === '.pdf' ? name.slice(0, -4) : name;
  if (/:/.test(name) || isWindowsReservedName(name) || isWindowsReservedName(stem) || isProgramFile(stem) || isProgramFile(name))
    throw new PosError('VALIDATION', 'Ce nom de fichier n’est pas utilisable : évitez les « : », les noms réservés de Windows et les noms de programmes.');
}

export async function exportTimeline(ctx: ModuleContext, p: ApiParams<'documents.exportTimelinePdf'>): Promise<ApiResult<'documents.exportTimelinePdf'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu ni imprimé si elle est refusée.
  checkFileName(p.targetPath);
  if (existsSync(p.targetPath) && statSync(p.targetPath).isDirectory()) throw new PosError('VALIDATION', 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.', { path: p.targetPath });
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le PDF de la frise', example: 'C:\\Users\\vous\\Documents\\planning.pdf', extension: '.pdf' });
  checkFileName(target.path);

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const def = detail.method.definition;
  const view = def.views.find((v) => v.key === p.viewKey);
  if (!view) throw new PosError('NOT_FOUND', `La vue « ${p.viewKey} » n’existe pas dans la méthode du projet.`, { viewKey: p.viewKey });
  const listed = await ctx.app.call('items.list', { projectId: p.projectId, typeKeys: view.typeKeys });
  const readable = new Map(listed.filter((i) => !i.deletedAt).map((i) => [i.id, i]));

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
      const span = planningSpan(def, item);
      // Un élément sans période n'est jamais dessiné : il rejoint « Non planifiés » (une fois).
      if (span) rows.push({ ref: item.ref, title: item.title, start: span.start, end: span.end });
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
    if (planningSpan(def, item)) continue;
    seenUnplanned.add(id);
    unplanned.push({ ref: item.ref, title: item.title });
  }
  const counts = timelinePrintCounts(groups, unplanned);
  if (counts.items + counts.unplanned === 0) throw new PosError('VALIDATION', 'Aucun élément à imprimer.');

  const footer = printedBy(new Date());
  const doc = timelinePrintDocument({ projectName: detail.project.name, viewLabel: view.label, level: p.scale, groupBy: p.groupBy, groups, unplanned, footer });
  const pdf = Buffer.from(await ctx.print.htmlToPdf(withRunningHeads(printHtml(doc), detail.project.name, footer), { orientation: 'landscape', pageSize: 'A4' }));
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
