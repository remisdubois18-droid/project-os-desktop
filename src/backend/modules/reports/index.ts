/**
 * Module backend « reports » — titulaire : chantier BAO-7 (UC-15, UC-21, UC-29 en partie ; D-259). Météo et points
 * d'avancement d'un projet. Migrations : identifiants `reports.NNNN_nom`. Méthodes d'API : `report.*` (contrat :
 * src/core/contracts/api/reports.ts).
 */
import type { ReportsApi } from '../../../core/contracts/api';
import { provideReportEditions } from '../../../core/reports/edition-port';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { FollowPageService } from './follow/service';
import { reportsMigrations } from './migrations';
import { editionDocumentIdsOf, purgeReportItemData, purgeReports, reportsInTrash, ReportService, restoreReport } from './service';

function createReportHandlers(ctx: ModuleContext): Handlers<keyof ReportsApi & string> {
  const r = () => ctx.requireSession().service('reports', (s) => new ReportService(s, ctx.app, ctx.print));
  const follow = () => ctx.requireSession().service('reports.follow', (s) => new FollowPageService(s, ctx.app));
  return {
    'report.followPage': (p) => follow().look(p.projectId, p.options),
    'report.followWrite': (p) => follow().write(p),
    'report.followForget': (p) => follow().forget(p.projectId),
    'report.list': (p) => r().list(p.projectId),
    'report.get': (p) => r().get(p.id),
    'report.latest': (p) => r().latest(p.projectId, p.sections ?? []),
    'report.exportWord': (p) => r().exportWord(p),
    'report.latestByProject': (p) => r().latestByProject(p.projectIds),
    'report.exportDeck': (p) => r().exportDeck(p),
    'report.exportPdf': (p) => r().exportPdf(p),
    'report.create': (p) => r().create(p),
    // Tranche l3-4b (L3.8-e, L3.8-d) : édition diffusée et pièces ajoutées après le point, transmises au service (aucun chemin local).
    // Tranche b3-editeur : choix du diaporama gardés avec le point (`deck`).
    'report.update': (p) => r().update(p.id, p.weather, p.weatherNote, p.rev, { edition: p.edition, addedPieces: p.addedPieces, deck: p.deck }),
    'report.remove': (p) => r().remove(p.id),
  };
}

export const reportsModule: BackendModule = {
  id: 'reports',
  migrations: reportsMigrations,
  createHandlers: createReportHandlers,
  // Corbeille commune (DATA-03, D-326) : points supprimés, restaurés ou supprimés définitivement par le module `trash`.
  trashSources: [
    {
      kind: 'report',
      list: (session, projectId) => reportsInTrash(session, projectId),
      restore: (session, id) => restoreReport(session, id),
      purge: (session, projectId, ids) => purgeReports(session, projectId, ids),
    },
  ],
  purgeItemData: (session, scope) => purgeReportItemData(session, scope.projectId, scope.itemIds),
  /**
   * MANDAT-AUTONOMIE, tranche l3-5c (D-291 Q26) : port de session des éditions diffusées des points (`core/reports/edition-port.ts`),
   * lu par le portefeuille et par la génération des documents sans import entre modules. Lecture unique des annexes
   * (`editionDocumentIdsOf`), relue à chaque appel : une écriture d'annexe change la marque de la base, donc la synthèse gardée.
   */
  onSessionOpen(session) {
    provideReportEditions(session, { editionIdsOf: (projectId) => editionDocumentIdsOf(session, projectId) });
  },
  /**
   * Déclaration de réplication gardée pour ses lecteurs locaux (fichier du projet, corbeille : D-428) : `progress_reports`, de
   * portée projet (colonne `project_id`). Capture et rejeu entre postes retirés (D-428). Aucun fichier géré.
   */
  replication: { replicatedTables: ['progress_reports'] },
  tableScopes: { progress_reports: { kind: 'project', project: { column: 'project_id' } } },
};
