/**
 * `finance.exportBudget` (UC-18, UC-17 en lecture) : budget du projet en PDF (A4 paysage) ou en classeur `.xlsx`.
 * Destination contrôlée avant toute lecture (R-41) ; lectures par l’API ; un seul document (`budgetExportDocument`) pour les deux formats.
 * L’historique des dépassements n’est lu que sur demande (`overrunHistory`), ligne par ligne ; une erreur arrête l’export.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { RiskRegister } from '../../../core/contracts/api/risks';
import { toIsoDate } from '../../../core/domain/dates';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { printWorkbook } from '../../../core/documents/print-workbook';
import { budgetExportDocument } from '../../../core/finance/budget-export';
import { budgetOverrunSection, readOverrunHistory } from '../../../core/finance/budget-overruns';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { ZipWriter } from '../../util/zip';
import { markAiFile } from '../../workspace/ai-mark';
import type { ModuleContext } from '../types';
import { charterPrint } from '../documents/charter';

/** Partie qu'un lecteur de paquet OPC attend en tête de l'archive. */
const FIRST_PART = '[Content_Types].xml';
const FAILURE = 'Le fichier du budget n’a pas pu être écrit à cet emplacement.';

export async function exportBudget(ctx: ModuleContext, p: ApiParams<'finance.exportBudget'>): Promise<ApiResult<'finance.exportBudget'>> {
  const session = ctx.requireSession();
  // Destination d'abord : rien n'est lu ni imprimé si elle est refusée.
  const extension = `.${p.format}`;
  const target = prepareExportTarget(p.targetPath, {
    workspaceDir: session.info.directory,
    overwrite: p.overwrite,
    what: 'Le budget exporté',
    example: `C:\\Users\\vous\\Documents\\Budget${extension}`,
    extension,
    refuseTypedDirectory: true,
  });

  session.items.requireWhole(p.projectId);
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
  // Étape 4d : dépassements des seules lignes du budget lu ; historique lu seulement s'il est demandé, ligne par ligne.
  const history = p.overrunHistory ? await readOverrunHistory((q) => ctx.app.call('history.list', q), summary.lines) : null;
  const overruns = budgetOverrunSection(detail.method.definition, summary, history);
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
    content = Buffer.from(await ctx.print.htmlToPdf(charterPrint(session, printHtml(doc), detail.project), { orientation: 'landscape', pageSize: 'A4' }));
    if (content.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression du budget n’a pas produit un PDF ; rien n’a été écrit.');
  } else {
    // Même borne en lignes que le PDF (20 000), contrôlée par `printWorkbook` avant toute archive ni écriture.
    const wb = printWorkbook(doc, 'Budget', typed);
    truncated = wb.truncated;
    const zip = ZipWriter.inMemory();
    for (const part of [...wb.parts.filter((x) => x.name === FIRST_PART), ...wb.parts.filter((x) => x.name !== FIRST_PART)]) zip.add(part.name, Buffer.from(part.text, 'utf8'));
    zip.finish();
    content = markAiFile(session, zip.bytes());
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
