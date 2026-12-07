/**
 * BAO-22, étape 3 — `analysis.exportPdf` : un dossier d'opportunité en PDF (A4 portrait), sur le modèle de
 * `finance/budget-export.ts` :
 * - destination contrôlée **avant toute lecture** (aide R-41 `prepareExportTarget` : jamais dans l'espace, remplacement
 *   seulement confirmé, dossier absent refusé, extension « .pdf » imposée) ;
 * - lectures **par l'API, sous les droits du compte** (`ctx.app.call`) : `projects.get`, `analysis.get` du dossier, et
 *   seulement si le dossier cite une matrice, `analysis.get` de cette matrice. **Aucun appel `finance.*`** : les montants du
 *   dossier sont ceux que la personne a tapés (D-274, aucune reprise du budget) ;
 * - sorte autre que `opportunity` refusée avec une phrase ; matrice citée absente ou archivée : une phrase dans le PDF ;
 *   dossier archivé : exporté, sous-titre « archivée » ;
 * - document par `opportunityPrintDocument` (noyau, pur), HTML par `printHtml` (texte échappé, bornes `PRINT_HTML_LIMITS`),
 *   PDF par le port d'impression du module (`analyses` admis, CH-238), contrôle `%PDF-`, écriture par `writeExportFile`.
 *   Rien n'est écrit dans l'espace ; aucun événement.
 * - mandat D-288, tranche suites-v2 (EXT-D4) : les **montants** d'un rapprochement figé sont imprimés par la règle unique de l'écran
 *   (`reconciliationAccess`) : seulement sur un poste en **mode individuel** (aucun compte : tout le budget est lu ; V1 = un poste seul,
 *   D-289 Q4) ; en équipe, même pour un lecteur de tout le budget, la mention seule (date et auteur). Le mode est lu par `access.status`
 *   (toujours permis, aucun refus inscrit) **après** le contrôle de la destination et **seulement** si le dossier porte un rapprochement ;
 *   toujours aucun appel `finance.*`.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { opportunityPrintDocument, type CitedMatrix } from '../../../core/analyses/opportunity-print';
import { ANALYSIS_KIND_LABELS, type DecisionMatrixData } from '../../../core/analyses/model';
import { reconciliationAccess, type OpportunityData } from '../../../core/analyses/opportunity';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';

const FAILURE = 'Le dossier d’opportunité n’a pas pu être écrit à cet emplacement.';

export const notAnOpportunity = (kindLabel: string) => `Seul un dossier d’opportunité s’exporte en PDF ; cette analyse est une ${kindLabel}.`;

async function citedMatrix(ctx: ModuleContext, projectId: string, matrixId: string | null): Promise<CitedMatrix> {
  if (matrixId === null) return { status: 'none' };
  try {
    const m = await ctx.app.call('analysis.get', { projectId, id: matrixId });
    if (m.kind !== 'decision_matrix') return { status: 'missing' };
    if (m.archived) return { status: 'archived', title: m.title };
    return { status: 'ok', title: m.title, data: m.data as DecisionMatrixData };
  } catch (e) {
    if (PosError.is(e) && e.code === 'NOT_FOUND') return { status: 'missing' };
    throw e;
  }
}

export async function exportOpportunityPdf(ctx: ModuleContext, p: ApiParams<'analysis.exportPdf'>): Promise<ApiResult<'analysis.exportPdf'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu ni imprimé si elle est refusée.
  const target = prepareExportTarget(p.targetPath, {
    workspaceDir: session.info.directory,
    overwrite: p.overwrite,
    what: 'Le dossier d’opportunité exporté',
    example: 'C:\\Users\\vous\\Documents\\Dossier.pdf',
    extension: '.pdf',
    refuseTypedDirectory: true,
  });

  const record = await ctx.app.call('analysis.get', { projectId: p.projectId, id: p.id });
  if (record.kind !== 'opportunity') throw new PosError('VALIDATION', notAnOpportunity(ANALYSIS_KIND_LABELS[record.kind]), [{ path: 'id', message: notAnOpportunity(ANALYSIS_KIND_LABELS[record.kind]) }]);
  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const data = record.data as OpportunityData;
  // Rapprochement figé (EXT-D4) : montants imprimés en mode individuel seulement (règle de l'écran) ; mode lu seulement s'il y en a un.
  let budgetReadable = false;
  if (data.reconciliation) {
    const status = await ctx.app.call('access.status');
    budgetReadable = reconciliationAccess(!status.team, status.team ? null : 'yes') === 'open';
  }
  const doc = opportunityPrintDocument({
    title: record.title,
    archived: record.archived,
    data,
    projectName: detail.project.name,
    projectCode: detail.project.code ?? null,
    matrix: await citedMatrix(ctx, p.projectId, data.matrixId),
    footer: printedBy(new Date()),
    budgetReadable,
  });

  // Bornes du document imprimable contrôlées par `printHtml` avant tout appel au port.
  const content = Buffer.from(await ctx.print.htmlToPdf(printHtml(doc), { orientation: 'portrait', pageSize: 'A4' }));
  if (content.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression du dossier n’a pas produit un PDF ; rien n’a été écrit.');
  let written;
  try {
    written = writeExportFile(target, content, FAILURE);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', FAILURE, { message: e instanceof Error ? e.message : String(e) });
  }
  return { path: written.path, tables: doc.tables.length, sha256: written.sha256, replaced: written.replaced };
}
