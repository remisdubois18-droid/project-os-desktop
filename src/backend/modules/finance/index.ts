/**
 * Module backend « finance » — responsable : Chantier E — Budget, achats, ressources et charge (UC-18).
 * Migrations : identifiants `finance.NNNN_nom`. Méthodes d'API : `finance.*` (contrat : src/core/contracts/api/finance.ts).
 */
import type { FinanceApi } from '../../../core/contracts/api';
import { validateFinanceBlock } from '../../../core/finance';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { financeMigrations } from './migrations';
import { FinanceService } from './service';

function createFinanceHandlers(ctx: ModuleContext): Handlers<keyof FinanceApi & string> {
  const f = () => ctx.requireSession().service('finance', (s) => new FinanceService(s));
  return {
    'finance.config': (p) => f().config(p.projectId),
    'finance.validateConfig': (p) => ({ issues: validateFinanceBlock(p.block, p.definition) }),
    'finance.budget': (p) => f().budget(p.projectId),
    'finance.workload': (p) => f().workload(p.projectId),
    'finance.capacities': (p) => f().capacities(p.projectId),
    'finance.setCapacity': (p) => f().setCapacity(p.projectId, p.resource, p.capacity),
  };
}

export const financeModule: BackendModule = {
  id: 'finance',
  validateMethodBlock: (block, definition) => validateFinanceBlock(block, definition),
  migrations: financeMigrations,
  createHandlers: createFinanceHandlers,
  /** Portée de la table (R-48 ; proposée par K au lot L0) : sans effet sur la capture (aucune réplication déclarée). */
  tableScopes: { finance_capacities: { kind: 'project', project: { column: 'project_id' } } },
};
