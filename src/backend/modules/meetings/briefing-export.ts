/** Page à lire avant la réunion, écrite en PDF à l'emplacement choisi (D-1072). Lectures par l'API : leurs refus et leurs droits valent ici. */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { typesWithTrait } from '../../../core/domain/method-model';
import { briefingOf, briefingPrintDocument } from '../../../core/meetings/briefing';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { charterPrint } from '../documents/charter';
import type { ModuleContext } from '../types';

export async function exportBriefing(ctx: ModuleContext, p: ApiParams<'meetings.exportBriefing'>): Promise<ApiResult<'meetings.exportBriefing'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu ni imprimé si elle est refusée.
  const target = prepareExportTarget(p.targetPath, {
    workspaceDir: session.info.directory,
    overwrite: p.overwrite,
    what: 'La page à lire avant la réunion',
    example: 'C:\\Users\\vous\\Documents\\A-lire-avant.pdf',
    extension: '.pdf',
    refuseTypedDirectory: true,
  });
  const detail = await ctx.app.call('meetings.get', { meetingId: p.meetingId });
  const prep = await ctx.app.call('meetings.preparation', { meetingId: p.meetingId });
  const project = session.projects.get(detail.meeting.projectId);
  const def = session.projects.methodOf(project);
  const decisionTypes = new Set(typesWithTrait(def, 'decision').map((t) => t.key));
  const linked = detail.agenda.flatMap((a) => (a.itemId ? [a.itemId] : []));
  const decisions = new Set((linked.length ? session.items.listReadable({ projectId: project.id, ids: linked }) : []).filter((i) => decisionTypes.has(i.typeKey)).map((i) => i.id));
  const doc = briefingPrintDocument(briefingOf(def, detail, prep, decisions, Intl.DateTimeFormat().resolvedOptions().timeZone), project.name, printedBy(new Date()));
  const pdf = Buffer.from(await ctx.print.htmlToPdf(charterPrint(session, printHtml(doc), project), { orientation: 'portrait', pageSize: 'A4' }));
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression de la page n’a pas produit un PDF ; rien n’a été écrit.');
  const written = writeExportFile(target, pdf, 'La page n’a pas pu être écrite à cet emplacement.');
  return { path: written.path, sha256: written.sha256, replaced: written.replaced };
}
