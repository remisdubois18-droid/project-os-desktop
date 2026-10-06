/**
 * Export en XML de projet (MSPDI) d'une version de planning importée comme pièce (mission 4 de L, part de L dans FMT-6,
 * réponse L-13 (3)) : lecture unique de R (`readers.ts`, `planningOf`), écriture pure `core/formats/mspdi-writer.ts`,
 * fichier dérivé écrit par l'aide commune des exports (R-41, `util/export-target.ts`), jamais une nouvelle version.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { planningPrintDocument, printedBy, printHtml } from '../../../core/documents/print-html';
import { mspdiXml } from '../../../core/formats/mspdi-writer';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { planningOf } from './readers';
import type { DocumentService } from './service';

const WHAT = 'Export en XML de projet';

export function exportProjectXml(ctx: ModuleContext, d: DocumentService, p: ApiParams<'documents.exportProjectXml'>): ApiResult<'documents.exportProjectXml'> {
  const session = ctx.requireSession();
  // Destination : aide commune R-41 (jamais dans l'espace ; remplacement seulement s'il est confirmé ; dossier existant).
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le fichier XML de projet exporté', example: 'C:\\Users\\vous\\Documents\\planning.xml' });
  const v = d.versionFile(p.documentId, p.versionId);
  const model = planningOf(v.path, v.fileName, WHAT);
  const w = writeExportFile(target, mspdiXml(model), 'Le fichier XML de projet n’a pas pu être écrit à cet emplacement.');
  return { path: w.path, sha256: w.sha256, size: w.size, version: v.version, tasks: model.tasks.length, resources: model.resources.length, replaced: w.replaced };
}

/**
 * Export en PDF d'une version de planning (décision Q-23, demande L-17) : même lecture que l'export en XML de projet,
 * document imprimable de Project OS (`planningPrintDocument`), impression par le port du processus principal
 * (`ctx.print`), bornes contrôlées avant l'impression, PDF jamais cru, écriture par l'aide commune R-41.
 */
export async function exportPlanningPdf(ctx: ModuleContext, d: DocumentService, p: ApiParams<'documents.exportPlanningPdf'>): Promise<ApiResult<'documents.exportPlanningPdf'>> {
  const what = 'Export du planning en PDF';
  const session = ctx.requireSession();
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what: 'Le fichier PDF du planning', example: 'C:\\Users\\vous\\Documents\\planning.pdf' });
  const v = d.versionFile(p.documentId, p.versionId);
  const model = planningOf(v.path, v.fileName, what);
  const html = printHtml(planningPrintDocument(model, printedBy(new Date())));
  const pdf = Buffer.from(await ctx.print.htmlToPdf(html, { orientation: 'landscape', pageSize: 'A4' }));
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', `${what} : l’impression n’a pas produit un PDF ; rien n’a été écrit.`);
  const w = writeExportFile(target, pdf, 'Le fichier PDF du planning n’a pas pu être écrit à cet emplacement.');
  return { path: w.path, sha256: w.sha256, size: w.size, version: v.version, tasks: model.tasks.length, resources: model.resources.length, replaced: w.replaced };
}
