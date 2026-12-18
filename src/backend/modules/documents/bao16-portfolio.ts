/**
 * BAO-16, étape 2 (UC-21) — `documents.exportPortfolio` : indicateurs du portefeuille en PDF (A4 paysage) ou en `.xlsx`.
 * Lecture seule : aucune écriture dans une table, aucun événement.
 *
 * **Le serveur ne croit pas l'écran** : il lit `portfolio.overview` (`ctx.app.call`) et ne garde
 * que les projets **affichés** que l'écran envoie (`projectIds`), dans l'ordre du portefeuille ; un identifiant inconnu,
 * en double ou illisible est ignoré sans le dire. Aucun texte de l'écran n'atteint le fichier.
 *
 * Colonne « Météo » (FINITIONS-D280 F3, BAO-7-D16) : lue par `report.latestByProject`, bornée à `REPORT_PROJECTS_MAX` projets.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { REPORT_PROJECTS_MAX, type WeatherLevel } from '../../../core/contracts/api/reports';
import { portfolioPrintDocument } from '../../../core/documents/portfolio-print';
import { printedBy } from '../../../core/documents/print-html';
import type { ModuleContext } from '../types';
import { screenExportTarget, writeScreenExport } from './bao16-common';

export async function exportPortfolio(ctx: ModuleContext, p: ApiParams<'documents.exportPortfolio'>): Promise<ApiResult<'documents.exportPortfolio'>> {
  const target = screenExportTarget(ctx, p, 'Le fichier des indicateurs du portefeuille', 'portefeuille');
  const overview = await ctx.app.call('portfolio.overview', { today: p.today, ...(p.includeClosed !== undefined ? { includeClosed: p.includeClosed } : {}) });
  const wanted = new Set(p.projectIds);
  const rows = overview.rows.filter((r) => wanted.has(r.projectId));
  if (rows.length === 0) throw new PosError('VALIDATION', 'Aucun projet à exporter.');
  const asked = rows.slice(0, REPORT_PROJECTS_MAX).map((r) => r.projectId);
  const weather = new Map<string, WeatherLevel>();
  if (asked.length > 0) {
    for (const w of await ctx.app.call('report.latestByProject', { projectIds: asked })) weather.set(w.projectId, w.weather);
  }
  const doc = portfolioPrintDocument({ overview, rows, footer: printedBy(new Date()), weather });
  const written = await writeScreenExport(ctx, target, doc, p.format, {
    sheetName: 'Portefeuille',
    failure: 'Le fichier des indicateurs du portefeuille n’a pas pu être écrit à cet emplacement.',
    notPdf: 'L’impression des indicateurs du portefeuille n’a pas produit un PDF ; rien n’a été écrit.',
  });
  return { ...written, projects: rows.length };
}
