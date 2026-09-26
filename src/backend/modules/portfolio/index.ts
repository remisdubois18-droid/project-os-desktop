/**
 * Module backend « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Migrations : identifiants `portfolio.NNNN_nom`. Méthodes d'API : `portfolio.*` (contrat : src/core/contracts/api/portfolio.ts).
 */
import type { PortfolioApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const portfolioModule: BackendModule = {
  id: 'portfolio',
  migrations: [],
  createHandlers: (): Handlers<keyof PortfolioApi & string> => ({}),
};
