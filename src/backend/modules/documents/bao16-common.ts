/**
 * BAO-16 (UC-15, UC-21) — partie commune des exports d'écran (`documents.exportDashboard`, `documents.exportPortfolio`) :
 * destination (mêmes refus que la frise, `timeline-pdf.ts` : nom, dossier, aide R-41, extension imposée selon le format),
 * rendu d'un `PrintDocument` en PDF (port d'impression du module, contrôle `%PDF-`) ou en classeur (brique commune
 * `core/documents/print-workbook.ts`, archive par `packageBytes`), écriture nommée. Lecture seule.
 */
import { markAiFile } from '../../workspace/ai-mark';
import { PosError } from '../../../core/contracts/errors';
import type { RiskRegister } from '../../../core/contracts/api/risks';
import type { ScreenExportFormat, ScreenExportResult } from '../../../core/contracts/api/documents-exports';
import { printHtml, type PrintDocument } from '../../../core/documents/print-html';
import { printWorkbook, type PrintWorkbookTyped } from '../../../core/documents/print-workbook';
import { prepareExportTarget, writeExportFile, type ExportTarget } from '../../util/export-target';
import { checkFileName } from './export-board';
import { packageBytes } from './package';
import type { ModuleContext } from '../types';
import { NOT_SHARED, PORTFOLIO_SHARING_SERVICE, type PortfolioSharingOf } from '../../../core/portfolio/sharing';
import type { LateCounter } from '../../../core/domain/late-days';
import { lateCounterFrom } from '../../../core/reminders/late';
import { lateUnitOf } from '../../../core/ui/layout';
import { charterPrint } from './charter';

/** Destination contrôlée avant toute lecture : rien n'est lu ni imprimé si elle est refusée. */
export function screenExportTarget(ctx: ModuleContext, p: { targetPath: string; overwrite?: boolean | undefined; format: ScreenExportFormat }, what: string, stem: string): ExportTarget {
  const session = ctx.requireSession();
  checkFileName(p.targetPath);
  const extension = `.${p.format}`;
  const target = prepareExportTarget(p.targetPath, { workspaceDir: session.info.directory, overwrite: p.overwrite, what, example: `C:\\Users\\vous\\Documents\\${stem}${extension}`, extension, refuseTypedDirectory: true });
  checkFileName(target.path);
  return target;
}

/** Rend le document au format demandé, puis l'écrit ; `failure` : phrase de l'erreur d'écriture. */
export async function writeScreenExport(
  ctx: ModuleContext,
  target: ExportTarget,
  doc: PrintDocument,
  format: ScreenExportFormat,
  opts: { sheetName: string; failure: string; notPdf: string; typed?: PrintWorkbookTyped | undefined; /** Projet du document, pour l'en-tête de la charte ; absent : tout l'espace. */ project?: { name: string; code: string | null } | undefined },
): Promise<ScreenExportResult> {
  let content: Buffer;
  let truncated = 0;
  if (format === 'pdf') {
    // Bornes du document imprimable (20 000 lignes, 20 Mio) contrôlées par `printHtml` avant tout appel au port.
    content = Buffer.from(await ctx.print.htmlToPdf(charterPrint(ctx.requireSession(), printHtml(doc), opts.project ?? null), { orientation: doc.orientation === 'portrait' ? 'portrait' : 'landscape', pageSize: 'A4' }));
    if (content.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', opts.notPdf);
  } else {
    // Même borne en lignes que le PDF (20 000), contrôlée par `printWorkbook` avant toute archive ni écriture.
    const wb = printWorkbook(doc, opts.sheetName, opts.typed);
    truncated = wb.truncated;
    content = markAiFile(ctx.requireSession(), packageBytes(wb.parts.map((x) => ({ name: x.name, data: Buffer.from(x.text, 'utf8') })), ['[Content_Types].xml']));
  }
  let written;
  try {
    written = writeExportFile(target, content, opts.failure);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', opts.failure, { message: e instanceof Error ? e.message : String(e) });
  }
  return { path: written.path, format, tables: doc.tables.length, truncated, sha256: written.sha256, replaced: written.replaced };
}

/** Avec qui cette personne partage ses demandes et ses arbitrages (D-543). */
export const portfolioSharingOf = (ctx: ModuleContext): ReturnType<PortfolioSharingOf> => ctx.requireSession().service<PortfolioSharingOf>(PORTFOLIO_SHARING_SERVICE, () => NOT_SHARED)();

/** Registres des risques d'un projet, un par type coté, tous statuts compris ; aucun si la méthode ne cote pas les risques. */
export async function riskRegisters(ctx: ModuleContext, projectId: string): Promise<RiskRegister[]> {
  const first = await ctx.app.call('risks.register', { projectId, scope: 'all' });
  const registers = first.configured ? [first] : [];
  for (const t of first.types) if (t.typeKey !== first.typeKey) registers.push(await ctx.app.call('risks.register', { projectId, typeKey: t.typeKey, scope: 'all' }));
  return registers;
}

/** Retards d'un fichier exporté comptés comme à l'écran (D-620) ; jours de travail non lus : jours du calendrier, et l'unité le dit. */
export async function lateCounterOf(ctx: ModuleContext, today: string, projectId: string | null = null): Promise<LateCounter> {
  const unit = lateUnitOf((await ctx.app.call('ui.getPreferences')).entries);
  const count = lateCounterFrom(unit, unit === 'work' ? await ctx.app.call('workcal.get', {}).catch(() => null) : null, today);
  return (due, on, who, project = projectId) => count(due, on, who, project);
}
