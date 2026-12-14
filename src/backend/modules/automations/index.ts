/**
 * Module backend « automations » — responsable : chantier T11 (boutons de carte et de tableau du Kanban ; UC-16 en partie, UC-37, UC-42).
 * Migrations : identifiants `automations.NNNN_nom`. Méthodes d'API : `automation.*` (contrat : src/core/contracts/api/automations.ts).
 */
import type { AutomationApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { automationsMigrations } from './migrations';
import { AutomationService, ButtonPersonNames } from './service';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

function createAutomationHandlers(ctx: ModuleContext): Handlers<keyof AutomationApi & string> {
  const c = () => ctx.requireSession().service('automations', (s) => new AutomationService(s));
  return {
    'automation.list': (p) => c().list(p.projectId),
    'automation.saveButton': (p) => c().saveButton(p),
    'automation.archiveButton': (p) => c().setArchived(p.projectId, p.id, true),
    'automation.restoreButton': (p) => c().setArchived(p.projectId, p.id, false),
    'automation.setPaused': (p) => c().setPaused(p.projectId, p.buttonId ?? null, p.paused),
    'automation.beginRun': (p) => c().beginRun(p),
    'automation.finishRun': (p) => c().finishRun(p),
    'automation.markUndone': (p) => c().markUndone(p),
    'automation.setDueRepeat': (p) => c().setDueRepeat(p),
    'automation.saveRepeat': (p) => c().saveRepeat(p),
    'automation.archiveRepeat': (p) => c().setRepeatArchived(p.projectId, p.id, true),
    'automation.restoreRepeat': (p) => c().setRepeatArchived(p.projectId, p.id, false),
  };
}

export const automationsModule: BackendModule = {
  id: 'automations',
  /** D-328 : la personne d'une étape « responsable » d'un bouton suit sa fiche (renommage, fusion, retrait). */
  onSessionOpen(session) {
    session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).add('automations.buttons', new ButtonPersonNames(session));
  },
  /** Suppression définitive (D-326) : exécutions, répétitions et échéances visant la carte d'un élément effacé. */
  purgeItemData: (session, { itemIds }) =>
    owned(
      deleteRowsWhere(session.db, 'automation_runs', 'target_card', itemIds),
      deleteRowsWhere(session.db, 'automation_due_occurrences', 'card', itemIds),
      deleteRowsWhere(session.db, 'automation_due_occurrences', 'next_card', itemIds),
      deleteRowsWhere(session.db, 'automation_due_repeats', 'target_card', itemIds),
    ),
  migrations: automationsMigrations,
  createHandlers: createAutomationHandlers,
  /**
   * Réplication : les six tables sont répliquées, de portée projet (colonne `project_id`). Les écritures sont captées et rejouées ;
   * les identifiants d'un bouton sont créés par `session.newEntityId()` (imposés au rejeu), celui d'une exécution est dérivé de sa clé
   * (déterministe). **Aucune méthode du module ne déclenche de geste** : le rejeu transporte des lignes et des écritures ordinaires.
   */
  replication: { replicatedTables: ['automation_buttons', 'automation_settings', 'automation_runs', 'automation_due_repeats', 'automation_due_occurrences', 'automation_card_repeats'] },
  tableScopes: {
    automation_buttons: { kind: 'project', project: { column: 'project_id' } },
    automation_settings: { kind: 'project', project: { column: 'project_id' } },
    automation_runs: { kind: 'project', project: { column: 'project_id' } },
    automation_due_repeats: { kind: 'project', project: { column: 'project_id' } },
    automation_due_occurrences: { kind: 'project', project: { column: 'project_id' } },
    automation_card_repeats: { kind: 'project', project: { column: 'project_id' } },
  },
};
