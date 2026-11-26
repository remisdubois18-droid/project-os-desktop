/**
 * BAO-8, étape 2 (UC-18 ; UC-17 en lecture) — `finance.exportBudget` : budget du projet en PDF (A4 paysage) ou en classeur
 * `.xlsx`. Parcours sur le modèle de BAO-16 (`documents/bao16-common.ts`, que ce module ne peut pas importer) :
 * - destination contrôlée **avant toute lecture** (aide R-41 : jamais dans l'espace, remplacement seulement confirmé,
 *   dossier absent refusé, extension imposée selon le format) ;
 * - lectures **par l'API, sous les droits du compte** (`ctx.app.call`) : `projects.get`, `finance.budget`, et seulement
 *   si `risks` est demandé, `risks.register` (tous les risques, un appel par type de risque) ; jamais `computeBudget` en
 *   direct ni `items.list` sans filtre : le fichier ne contient que ce que le compte lit ;
 * - étape 4d (D-271, réponses 14 et 20) : tableau « Dépassements ». Seulement si `overrunHistory` est demandé, l'historique
 *   de chaque ligne **rendue par `finance.budget`** (jamais une autre) est lu par `history.list`, **ligne par ligne et sans
 *   `projectId`**, toujours par l'API et sous les droits du compte : le refus d'une ligne lue dont le compte ne lit pas
 *   l'historique est attrapé pour cette ligne (état présent et la phrase de la ligne ; le refus reste inscrit par le noyau,
 *   au plus un par ligne et par minute) et **l'export ne casse pas** ; toute autre erreur arrête l'export. Sans
 *   `overrunHistory` : l'état présent seulement et une phrase — « n'est pas dans ce fichier » si l'aperçu des droits du
 *   compte (`access.myPermissions`, toujours permis, sans trace) dit qu'il lit l'historique (`yes` ou `partial`, D25 c),
 *   sinon celle du compte qui ne le lit pas. Aucun filtre d'accès ici ;
 * - un seul document (`budgetExportDocument`, noyau) : PDF par le port d'impression du module (BAO-8-D1, CH-159) puis
 *   contrôle `%PDF-` ; classeur par la brique commune `printWorkbook` avec l'option des cellules typées (CH-160), mis en
 *   archive par `ZipWriter` ; écriture par `writeExportFile`. Rien n'est écrit dans l'espace ; aucun événement.
 */
import { existsSync, statSync } from 'node:fs';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { RiskRegister } from '../../../core/contracts/api/risks';
import { toIsoDate } from '../../../core/domain/dates';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { printWorkbook } from '../../../core/documents/print-workbook';
import { budgetExportDocument } from '../../../core/finance/budget-export';
import { BUDGET_OVERRUN_NOT_IN_FILE, budgetOverrunSection, readOverrunHistory } from '../../../core/finance/budget-overruns';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { ZipWriter } from '../../util/zip';
import type { ModuleContext } from '../types';

/** Partie qu'un lecteur de paquet OPC attend en tête de l'archive. */
const FIRST_PART = '[Content_Types].xml';
const FAILURE = 'Le fichier du budget n’a pas pu être écrit à cet emplacement.';

/** Aperçu des droits du compte, lu par l'API (toujours permis, sans trace) : lit-il l'historique du projet, en entier ou selon l'élément ? */
async function readsHistory(ctx: ModuleContext, projectId: string): Promise<boolean> {
  const status = await ctx.app.call('access.status');
  if (!status.team) return true;
  const mine = await ctx.app.call('access.myPermissions', { projectId });
  const decision = mine.capabilities.find((c) => c.method === 'history.list')?.decision;
  return decision === 'always' || decision === 'granted' || decision === 'partial';
}

export async function exportBudget(ctx: ModuleContext, p: ApiParams<'finance.exportBudget'>): Promise<ApiResult<'finance.exportBudget'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu ni imprimé si elle est refusée.
  if (existsSync(p.targetPath) && statSync(p.targetPath).isDirectory()) throw new PosError('VALIDATION', 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.', { path: p.targetPath });
  const extension = `.${p.format}`;
  const target = prepareExportTarget(p.targetPath, {
    workspaceDir: session.info.directory,
    overwrite: p.overwrite,
    what: 'Le budget exporté',
    example: `C:\\Users\\vous\\Documents\\Budget${extension}`,
    extension,
  });

  const detail = await ctx.app.call('projects.get', { id: p.projectId });
  const summary = await ctx.app.call('finance.budget', { projectId: p.projectId });
  let risks: RiskRegister[] | undefined;
  if (p.risks) {
    const first = await ctx.app.call('risks.register', { projectId: p.projectId, scope: 'all' });
    risks = [first];
    for (const t of first.types) {
      if (t.typeKey !== first.typeKey) risks.push(await ctx.app.call('risks.register', { projectId: p.projectId, typeKey: t.typeKey, scope: 'all' }));
    }
  }
  // Étape 4d : dépassements des seules lignes du budget lu ; historique lu seulement s'il est demandé, ligne par ligne (droit vérifié par l'API).
  const history = p.overrunHistory ? await readOverrunHistory((q) => ctx.app.call('history.list', q), summary.lines) : null;
  const overruns = budgetOverrunSection(detail.method.definition, summary, history, history === null && (await readsHistory(ctx, p.projectId)) ? { notice: BUDGET_OVERRUN_NOT_IN_FILE } : {});
  const now = new Date();
  const { doc, typed } = budgetExportDocument({
    summary,
    risks,
    overruns,
    projectName: detail.project.name,
    projectCode: detail.project.code ?? null,
    today: toIsoDate(now),
    footer: printedBy(now),
    method: detail.method.definition,
  });

  let content: Buffer;
  let truncated = 0;
  if (p.format === 'pdf') {
    // Bornes du document imprimable (20 000 lignes, 20 Mio) contrôlées par `printHtml` avant tout appel au port.
    content = Buffer.from(await ctx.print.htmlToPdf(printHtml(doc), { orientation: 'landscape', pageSize: 'A4' }));
    if (content.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression du budget n’a pas produit un PDF ; rien n’a été écrit.');
  } else {
    // Même borne en lignes que le PDF (20 000), contrôlée par `printWorkbook` avant toute archive ni écriture.
    const wb = printWorkbook(doc, 'Budget', typed);
    truncated = wb.truncated;
    const zip = ZipWriter.inMemory();
    for (const part of [...wb.parts.filter((x) => x.name === FIRST_PART), ...wb.parts.filter((x) => x.name !== FIRST_PART)]) zip.add(part.name, Buffer.from(part.text, 'utf8'));
    zip.finish();
    content = zip.bytes();
  }
  let written;
  try {
    written = writeExportFile(target, content, FAILURE);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', FAILURE, { message: e instanceof Error ? e.message : String(e) });
  }
  return { path: written.path, format: p.format, tables: doc.tables.length, truncated, sha256: written.sha256, replaced: written.replaced };
}
