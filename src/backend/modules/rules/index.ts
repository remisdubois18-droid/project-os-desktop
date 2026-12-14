/**
 * Module backend « rules » — responsable : chantier T12 (règles automatiques « Quand… alors… » du Kanban ; UC-37, UC-42).
 * Migrations : identifiants `rules.NNNN_nom`. Méthodes d'API : `rule.*` (contrat : src/core/contracts/api/rules.ts).
 */
import type { RulesApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { rulesMigrations } from './migrations';
import { RuleService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

function createRuleHandlers(ctx: ModuleContext): Handlers<keyof RulesApi & string> {
  const c = () => ctx.requireSession().service('rules', (s) => new RuleService(s));
  return {
    'rule.list': (p) => c().list(p.projectId),
    'rule.create': (p) => c().create(p),
    'rule.update': (p) => c().update(p),
    'rule.archive': (p) => c().setArchived(p.projectId, p.id, true),
    'rule.restore': (p) => c().setArchived(p.projectId, p.id, false),
    'rule.begin': (p) => c().begin(p),
    'rule.finish': (p) => c().finish(p),
    'rule.skip': (p) => c().skip(p),
    'rule.setCap': (p) => c().setCap(p.projectId, p.maxPerHour),
    'rule.listFired': (p) => c().listFired(p.projectId),
    'rule.claimFired': (p) => c().claimFired(p),
  };
}

export const rulesModule: BackendModule = {
  id: 'rules',
  /** Suppression définitive (D-326) : exécutions et déclenchements des règles sur la carte d'un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'rule_runs', 'card', itemIds), deleteRowsWhere(session.db, 'rule_fired', 'card', itemIds)),
  migrations: rulesMigrations,
  createHandlers: createRuleHandlers,
  /**
   * Réplication : les tables sont répliquées, de portée projet (colonne `project_id`). Les identifiants d'une règle et d'une exécution sont créés
   * par `session.newEntityId()` (imposés au rejeu). **Aucune méthode du module ne déclenche de geste** : le rejeu transporte des lignes et des
   * écritures ordinaires, il n'exécute jamais une règle.
   */
  replication: { replicatedTables: ['automation_rules', 'rule_runs', 'rule_settings', 'rule_fired'] },
  tableScopes: {
    automation_rules: { kind: 'project', project: { column: 'project_id' } },
    rule_runs: { kind: 'project', project: { column: 'project_id' } },
    rule_settings: { kind: 'project', project: { column: 'project_id' } },
    rule_fired: { kind: 'project', project: { column: 'project_id' } },
  },
};
