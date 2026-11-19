/**
 * Module backend « procurement » — responsable : chantier BAO-10 — Marchés et contrats, achats détaillés (UC-18).
 * Méthodes d'API : `procurement.*` (contrat : src/core/contracts/api/procurement.ts). Lecture seule : aucune migration (liste vide), ni
 * réplication, ni portée de table (aucune table ; les objets désignés sont ceux du noyau, déjà répliqués).
 */
import type { ProcurementApi } from '../../../core/contracts/api';
import { validateProcurementBlock } from '../../../core/procurement';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { ProcurementService } from './service';

function createProcurementHandlers(ctx: ModuleContext): Handlers<keyof ProcurementApi & string> {
  const p = () => ctx.requireSession().service('procurement', (s) => new ProcurementService(s));
  return {
    'procurement.config': (x) => p().config(x.projectId),
    'procurement.validateConfig': (x) => ({ issues: validateProcurementBlock(x.block, x.definition) }),
    'procurement.summary': (x) => p().summary(x.projectId),
  };
}

export const procurementModule: BackendModule = {
  id: 'procurement',
  validateMethodBlock: (block, definition) => validateProcurementBlock(block, definition),
  migrations: [],
  createHandlers: createProcurementHandlers,
};
