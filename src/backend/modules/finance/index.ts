/**
 * Module backend « finance » — responsable : Chantier E — Budget, achats, ressources et charge (UC-18).
 * Migrations : identifiants `finance.NNNN_nom`. Méthodes d'API : `finance.*` (contrat : src/core/contracts/api/finance.ts).
 */
import type { FinanceApi } from '../../../core/contracts/api';
import { ratesReadable, resourceCostForBudget, resourcesReadable, validateFinanceBlock, withResourcesOutlook, type ResourceCostTotals } from '../../../core/finance';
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
    // BAO-8, étape 3 : coût des ressources en totaux. Le droit est lu d'abord dans l'aperçu des permissions du compte
    // (`access.myPermissions`, aucune trace de refus ; modèle `baselines.compare`) : sans `resources.project` sur le projet,
    // **aucun appel** ; sinon `resources.project`, sous les droits du compte. De sa réponse, le droit des taux (`rateAccess`)
    // est lu d'abord (`resourceCostForBudget`) : sans lui, « non montré (droit) », que la méthode configure la charge ou non ;
    // avec lui, méthode sans charge → « non configuré » (relance 1, m1).
    // Un échec de cette lecture facultative ne casse pas le budget (relance 1, m2). Aperçu des permissions illisible : le droit
    // n'est pas établi → « non montré (droit) ». `resources.project` en échec : « non lu : sa lecture a échoué », **seulement**
    // pour un compte dont l'aperçu, relu sur l'espace, accorde aussi les taux ; un refus (`FORBIDDEN`), ou tout autre compte :
    // « non montré (droit) ». L'erreur n'est ni rendue ni journalisée ici (son texte pourrait porter un nom ou un taux).
    // Seulement quand l'opération est la lecture du budget ou son export : lu au sein d'une autre opération (point d'avancement,
    // tableau de bord, écriture captée), le budget est rendu sans ce coût — `resources.*` est déclaré non capté, un appel
    // imbriqué rendrait toute l'opération non captée (`capture-precablage`), et le coût n'a rien à faire dans ces usages.
    'finance.budget': async (p) => {
      const summary = f().budget(p.projectId);
      const root = ctx.requireSession().callInfo().method;
      if (!summary.configured || (root !== 'finance.budget' && root !== 'finance.exportBudget')) return summary;
      let readable = false;
      try {
        readable = resourcesReadable(await ctx.app.call('access.myPermissions', { projectId: p.projectId }));
      } catch {
        readable = false;
      }
      if (!readable) return withResourcesOutlook(summary, null);
      let cost: ResourceCostTotals | null = null;
      let unavailable = false;
      try {
        cost = resourceCostForBudget(await ctx.app.call('resources.project', { projectId: p.projectId }));
      } catch (error) {
        try {
          unavailable = (error as { code?: unknown } | null)?.code !== 'FORBIDDEN' && ratesReadable(await ctx.app.call('access.myPermissions'));
        } catch {
          unavailable = false;
        }
      }
      return withResourcesOutlook(summary, cost, { unavailable });
    },
    'finance.workload': (p) => f().workload(p.projectId),
    'finance.capacities': (p) => f().capacities(p.projectId),
    'finance.setCapacity': (p) => f().setCapacity(p.projectId, p.resource, p.capacity, { unit: p.unit, period: p.period }),
    'finance.earnedValue': (p) => earnedValue(ctx, p),
    'finance.exportBudget': (p) => exportBudget(ctx, p),
  };
}

export const financeModule: BackendModule = {
  id: 'finance',
  validateMethodBlock: (block, definition) => validateFinanceBlock(block, definition),
  migrations: financeMigrations,
  createHandlers: createFinanceHandlers,
  /**
   * Réplication (tranche T6 de la fiche `sync-documents` §2.15 ; R-03/D-13, R-12/D-18) : les capacités sont du contenu
   * de l'espace, identiques sur les postes qui lisent le projet. Seule `finance.setCapacity` écrit ; elle est captée
   * telle quelle : mise à jour par clé naturelle (projet, ressource), sans identifiant créé ni chemin local, heure et
   * auteur de l'opération (`session.now()`, `session.actor`) ; événement `finance.capacity_set` avec ses changements
   * (capacité, unité, période). Unité et période sont relues dans la méthode du projet (répliquée) : rejeu déterministe
   * à méthode égale seulement. Méthode migrée sur un autre poste entre la saisie et son rejeu au point (relecture du
   * tour 2, défaut R7) : le point écrirait une autre unité que l'auteur ; il refuse l'écriture par un conflit présenté
   * (clé `context.unit`, `analyzeEntityWrite`), jamais une capacité réinterprétée (5 « j » devenus 5 « h »). Méthode
   * migrée sur le poste qui **reçoit** la saisie avant de la recevoir (relecture du troisième tour, sondes Z2 et Z2b) :
   * le point fige dans l'opération distribuée l'unité et la période qu'il a appliquées (paramètres facultatifs `unit` et
   * `period` du contrat), que le poste reprend telles quelles au rejeu reçu — même capacité partout, ignorée sous la
   * méthode migrée (EC-26), jamais réinterprétée. Saisie de la valeur déjà présente : captée, heure et auteur de cette
   * saisie (défaut R6) ; refusée sans conflit au point si un autre poste a écrit sur la même capacité entre-temps (C10,
   * sondes Z3 et Z3b). Budget et charge sont recalculés à la lecture depuis les objets (déjà répliqués).
   */
  replication: { replicatedTables: ['finance_capacities'] },
  /** Portée de la table (R-48 ; proposée par K au lot L0) : remise aux postes dont le compte lit le projet. */
  tableScopes: { finance_capacities: { kind: 'project', project: { column: 'project_id' } } },
};
