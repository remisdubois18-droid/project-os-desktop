/**
 * Module backend « finance » — responsable : Chantier E — Budget, achats, ressources et charge (UC-18).
 * Migrations : identifiants `finance.NNNN_nom`. Méthodes d'API : `finance.*` (contrat : src/core/contracts/api/finance.ts).
 */
import type { FinanceApi } from '../../../core/contracts/api';
import { validateFinanceBlock } from '../../../core/finance';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { exportBudget } from './budget-export';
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
    'finance.setCapacity': (p) => f().setCapacity(p.projectId, p.resource, p.capacity, { unit: p.unit, period: p.period }),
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
