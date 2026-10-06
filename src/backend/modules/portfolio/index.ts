/**
 * Module backend « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Migrations : identifiants `portfolio.NNNN_nom`. Méthodes d'API : `portfolio.*` (contrat : src/core/contracts/api/portfolio.ts).
 * Indicateurs, dépendances et charge partagée sont recalculés à la lecture ; seule la capacité partagée est stockée.
 */
import type { PortfolioApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { exportDependenciesVsdx } from './export-vsdx';
import { portfolioMigrations } from './migrations';
import { PortfolioService } from './service';

function createPortfolioHandlers(ctx: ModuleContext): Handlers<keyof PortfolioApi & string> {
  const svc = () => ctx.requireSession().service('portfolio', (s) => new PortfolioService(s));
  return {
    'portfolio.overview': (p) => svc().overview(p.today, p.includeClosed ?? false),
    'portfolio.dependencies': (p) => svc().dependencies(p.today, p.projectId, p.includeClosed ?? false),
    'portfolio.exportDependenciesVsdx': (p) => exportDependenciesVsdx(ctx, p),
    'portfolio.targets': (p) => svc().targets(p.projectId, p.fromId, p.query, p.limit),
    'portfolio.workload': (p) => svc().workload(p.period, p.includeClosed ?? false),
    'portfolio.capacities': () => svc().capacities(),
    'portfolio.setCapacity': (p) => svc().setCapacity(p.resource, p.unit, p.period, p.capacity),
  };
}

export const portfolioModule: BackendModule = {
  id: 'portfolio',
  migrations: portfolioMigrations,
  createHandlers: createPortfolioHandlers,
  /** Portée de la table (R-48 ; proposée par K au lot L0) : sans effet sur la capture (aucune réplication déclarée). */
  tableScopes: { portfolio_capacities: { kind: 'workspace' } },
};
