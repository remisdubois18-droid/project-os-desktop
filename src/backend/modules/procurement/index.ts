/**
 * Module backend « procurement » — responsable : chantier BAO-10 — Marchés et contrats, achats détaillés (UC-18).
 * Méthodes d'API : `procurement.*` (contrat : src/core/contracts/api/procurement.ts). Une seule écriture, l'accord redonné (D-817), dans l'historique de l'élément : aucune migration (liste vide), ni
 * réplication, ni portée de table (aucune table ; les objets désignés sont ceux du noyau, déjà répliqués).
 */
import type { ProcurementApi } from '../../../core/contracts/api';
import { validateProcurementBlock } from '../../../core/procurement';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { readInvoiceFile } from './e-invoice';
import { ProcurementService } from './service';

function createProcurementHandlers(ctx: ModuleContext): Handlers<keyof ProcurementApi & string> {
  const p = () => ctx.requireSession().service('procurement', (s) => new ProcurementService(s));
  return {
    'procurement.config': (x) => p().config(x.projectId),
    'procurement.validateConfig': (x) => ({ issues: validateProcurementBlock(x.block, x.definition) }),
    'procurement.summary': (x) => p().summary(x.projectId),
    'procurement.confirmAmount': (x) => p().confirmAmount(x),
    'procurement.readInvoice': (x) => readInvoiceFile(x.sourcePath),
  };
}

export const procurementModule: BackendModule = {
  id: 'procurement',
  validateMethodBlock: (block, definition) => validateProcurementBlock(block, definition),
  migrations: [],
  createHandlers: createProcurementHandlers,
  itemTransitionFacts: (session, item) => session.service('procurement', (s) => new ProcurementService(s)).transitionFacts(item),
};
