/**
 * Module backend « risks » — responsable : Chantier E — Risques (UC-17).
 * Migrations : identifiants `risks.NNNN_nom`. Méthodes d'API : `risks.*` (contrat : src/core/contracts/api/risks.ts).
 * Le module ne stocke rien : un risque est un objet du noyau ; registre et matrice sont calculés à la lecture.
 */
import type { RisksApi } from '../../../core/contracts/api';
import { computeRiskRegister, resolveRisksConfig, validateRisksBlock } from '../../../core/risks';
import type { BackendModule, Handlers, ModuleContext } from '../types';

function createRisksHandlers(ctx: ModuleContext): Handlers<keyof RisksApi & string> {
  const methodOf = (projectId: string) => {
    const s = ctx.requireSession();
    return s.projects.methodOf(s.projects.get(projectId));
  };
  return {
    'risks.config': (p) => resolveRisksConfig(methodOf(p.projectId)),
    'risks.validateConfig': (p) => ({ issues: validateRisksBlock(p.block, p.definition) }),
    'risks.register': (p) => {
      const def = methodOf(p.projectId);
      const items = ctx.requireSession().items.list({ projectId: p.projectId });
      return computeRiskRegister(def, resolveRisksConfig(def), items, { typeKey: p.typeKey, scope: p.scope });
    },
  };
}

export const risksModule: BackendModule = {
  id: 'risks',
  validateMethodBlock: (block, definition) => validateRisksBlock(block, definition),
  migrations: [],
  createHandlers: createRisksHandlers,
};
