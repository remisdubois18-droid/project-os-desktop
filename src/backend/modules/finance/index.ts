/**
 * Module backend « finance » — responsable : Chantier E — Budget, achats, ressources et charge (UC-18).
 * Migrations : identifiants `finance.NNNN_nom`. Méthodes d'API : `finance.*` (contrat : src/core/contracts/api/finance.ts).
 */
import type { FinanceApi } from '../../../core/contracts/api';
import { resourceCostForBudget, validateFinanceBlock, withResourcesOutlook, type ResourceCostTotals } from '../../../core/finance';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { exportBudget } from './budget-export';
import { earnedValue } from './earned-value';
import { financeMigrations } from './migrations';
import { FinanceService } from './service';

function createFinanceHandlers(ctx: ModuleContext): Handlers<keyof FinanceApi & string> {
  const f = () => ctx.requireSession().service('finance', (s) => new FinanceService(s));
  return {
    'finance.config': (p) => f().config(p.projectId),
    'finance.validateConfig': (p) => ({ issues: validateFinanceBlock(p.block, p.definition) }),
    // BAO-8, étape 3 : coût des ressources en totaux, lu par `resources.project`. De sa réponse, le droit des taux (`rateAccess`,
    // toujours vrai en V1, D-428) est lu d'abord (`resourceCostForBudget`) ; méthode sans charge → « non configuré » (relance 1, m1).
    // Un échec de cette lecture facultative ne casse pas le budget (relance 1, m2) : « non lu : sa lecture a échoué » ; un refus
    // (`FORBIDDEN`) : « non montré (droit) ». L'erreur n'est ni rendue ni journalisée ici (son texte pourrait porter un nom ou un taux).
    // Seulement quand l'opération est la lecture du budget ou son export : lu au sein d'une autre opération (point d'avancement,
    // tableau de bord), le budget est rendu sans ce coût, qui n'a rien à faire dans ces usages.
    'finance.budget': async (p) => {
      const summary = f().budget(p.projectId);
      const root = ctx.requireSession().callInfo().method;
      if (!summary.configured || (root !== 'finance.budget' && root !== 'finance.exportBudget')) return summary;
      let cost: ResourceCostTotals | null = null;
      let unavailable = false;
      try {
        cost = resourceCostForBudget(await ctx.app.call('resources.project', { projectId: p.projectId }));
      } catch (error) {
        unavailable = (error as { code?: unknown } | null)?.code !== 'FORBIDDEN';
      }
      return withResourcesOutlook(summary, cost, { unavailable });
    },
    'finance.workload': (p) => f().workload(p.projectId),
    'finance.earnedValue': (p) => earnedValue(ctx, p),
    'finance.exportBudget': (p) => exportBudget(ctx, p),
  };
}

export const financeModule: BackendModule = {
  id: 'finance',
  validateMethodBlock: (block, definition) => validateFinanceBlock(block, definition),
  migrations: financeMigrations,
  // D-328 : la capacité par projet est retirée (`finance.0003_drop_capacities`) ; ses événements d'avant restent au Journal (ajout seul), avec un
  // identifiant « projet:nom » que le contrôle d'un fichier de projet refuse : ils sont de l'historique du poste, jamais emportés par le fichier.
  replication: { stationEventKinds: ['finance_capacity'] },
  createHandlers: createFinanceHandlers,
};
