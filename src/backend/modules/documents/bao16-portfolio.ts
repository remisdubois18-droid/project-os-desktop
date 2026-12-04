/**
 * BAO-16, étape 2 (UC-21) — `documents.exportPortfolio` : indicateurs du portefeuille en PDF (A4 paysage) ou en `.xlsx`.
 * Lecture seule : aucune écriture dans une table, aucun événement.
 *
 * **Le serveur ne croit pas l'écran** : il lit `portfolio.overview` sous les droits du compte (`ctx.app.call`) et ne garde
 * que les projets **affichés** que l'écran envoie (`projectIds`), dans l'ordre du portefeuille ; un identifiant inconnu,
 * en double ou illisible est ignoré sans le dire. Aucun texte de l'écran n'atteint le fichier.
 *
 * Colonne « Météo » (FINITIONS-D280 F3, BAO-7-D16) : `report.latestByProject` est appelé sous les droits du compte **seulement**
 * si une décision à blanc, sans trace, l'accorde (comme `portfolio/reads.ts`) : sinon aucun appel (un appel imbriqué refusé
 * inscrirait `access.denied` au Journal), « — » partout, et l'export réussit. Bornée à `REPORT_PROJECTS_MAX` projets.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { REPORT_PROJECTS_MAX, type WeatherLevel } from '../../../core/contracts/api/reports';
import { newId } from '../../../core/domain/ids';
import { portfolioPrintDocument } from '../../../core/documents/portfolio-print';
import { printedBy } from '../../../core/documents/print-html';
import type { ServiceOperationKind } from '../../workspace/call-context';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';
import { screenExportTarget, writeScreenExport } from './bao16-common';

/** Nature de la décision à blanc de l'export (lecture seule ; message jamais rendu). */
const EXPORT_DECISION = 'portfolioExport' as string as ServiceOperationKind;

/** Le compte de l'appel lit-il la météo du portefeuille ? Décision à blanc, sans trace ; une décision qui échoue : non (côté prudent). */
function readsWeather(session: WorkspaceSession): boolean {
  try {
    const actor = session.actor;
    const operation = { kind: EXPORT_DECISION, operationId: session.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
    return session.checkServiceWrite({ operation, action: 'update', method: 'report.latestByProject', target: { projectId: null } }).allowed;
  } catch {
    return false;
  }
}

export async function exportPortfolio(ctx: ModuleContext, p: ApiParams<'documents.exportPortfolio'>): Promise<ApiResult<'documents.exportPortfolio'>> {
  const target = screenExportTarget(ctx, p, 'Le fichier des indicateurs du portefeuille', 'portefeuille');
  const overview = await ctx.app.call('portfolio.overview', { today: p.today, ...(p.includeClosed !== undefined ? { includeClosed: p.includeClosed } : {}) });
  const wanted = new Set(p.projectIds);
  const rows = overview.rows.filter((r) => wanted.has(r.projectId));
  if (rows.length === 0) throw new PosError('VALIDATION', 'Aucun projet à exporter.');
  const asked = rows.slice(0, REPORT_PROJECTS_MAX).map((r) => r.projectId);
  const weather = new Map<string, WeatherLevel>();
  if (asked.length > 0 && readsWeather(ctx.requireSession())) {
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
