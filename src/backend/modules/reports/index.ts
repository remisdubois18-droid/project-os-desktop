/**
 * Module backend « reports » — titulaire : chantier BAO-7 (UC-15, UC-21, UC-29 en partie ; D-259). Météo et points
 * d'avancement d'un projet. Migrations : identifiants `reports.NNNN_nom`. Méthodes d'API : `report.*` (contrat :
 * src/core/contracts/api/reports.ts).
 */
import type { ReportsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveReportAccessTarget } from './access';
import { reportsMigrations } from './migrations';
import { ReportService } from './service';

function createReportHandlers(ctx: ModuleContext): Handlers<keyof ReportsApi & string> {
  const r = () => ctx.requireSession().service('reports', (s) => new ReportService(s, ctx.app, ctx.print));
  return {
    'report.list': (p) => r().list(p.projectId),
    'report.get': (p) => r().get(p.id),
    'report.latest': (p) => r().latest(p.projectId, p.sections ?? []),
    'report.exportWord': (p) => r().exportWord(p),
    'report.latestByProject': (p) => r().latestByProject(p.projectIds),
    'report.exportDeck': (p) => r().exportDeck(p),
    'report.exportPdf': (p) => r().exportPdf(p),
    'report.create': (p) => r().create(p),
    // Tranche l3-4b (L3.8-e, L3.8-d) : édition diffusée et pièces ajoutées après le point, transmises au service (aucun chemin local).
    'report.update': (p) => r().update(p.id, p.weather, p.weatherNote, p.rev, { edition: p.edition, addedPieces: p.addedPieces }),
    'report.remove': (p) => r().remove(p.id),
    'report.record': (p) => r().record(p),
  };
}

export const reportsModule: BackendModule = {
  id: 'reports',
  migrations: reportsMigrations,
  createHandlers: createReportHandlers,
  resolveAccessTarget: resolveReportAccessTarget,
  /**
   * Réplication : `progress_reports` est répliquée, de portée projet (colonne `project_id`). `report.create` se journalise sous
   * `report.record` (cliché compris) ; `update` et `remove` sont captées et rejouées telles quelles. Aucun fichier géré.
   */
  replication: { replicatedTables: ['progress_reports'] },
  tableScopes: { progress_reports: { kind: 'project', project: { column: 'project_id' } } },
};
