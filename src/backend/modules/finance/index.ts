/**
 * Module backend « finance » — responsable : Chantier E — Budget, achats, ressources et charge (UC-18).
 * Migrations : identifiants `finance.NNNN_nom`. Méthodes d'API : `finance.*` (contrat : src/core/contracts/api/finance.ts).
 */
import type { FinanceApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const financeModule: BackendModule = {
  id: 'finance',
  migrations: [],
  createHandlers: (): Handlers<keyof FinanceApi & string> => ({}),
};
