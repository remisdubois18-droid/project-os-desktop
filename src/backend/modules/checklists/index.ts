/**
 * Module backend « checklists » — responsable : chantier P3b (liste à cocher libre sur une action, UC-31, RC-15).
 * Migrations : identifiants `checklists.NNNN_nom`. Méthodes d'API : `checklist.*` (contrat : src/core/contracts/api/checklists.ts).
 */
import type { ChecklistApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveChecklistAccessTarget } from './access';
import { checklistsMigrations } from './migrations';
import { ChecklistService } from './service';

function createChecklistHandlers(ctx: ModuleContext): Handlers<keyof ChecklistApi & string> {
  const c = () => ctx.requireSession().service('checklists', (s) => new ChecklistService(s));
  return {
    'checklist.list': (p) => c().list(p.itemId),
    'checklist.add': (p) => c().add(p.itemId, p.text),
    'checklist.toggle': (p) => c().toggle(p.id, p.done),
    'checklist.rename': (p) => c().rename(p.id, p.text),
    'checklist.remove': (p) => c().remove(p.id),
    'checklist.move': (p) => c().move(p.id, p.direction),
  };
}

export const checklistsModule: BackendModule = {
  id: 'checklists',
  migrations: checklistsMigrations,
  createHandlers: createChecklistHandlers,
  resolveAccessTarget: resolveChecklistAccessTarget,
  /**
   * Réplication : `checklist_items` est répliquée, de portée projet (colonne `project_id` de la ligne, comme
   * `meeting_details`). Les écritures sont captées et rejouées ; les identifiants des cases sont créés par
   * `session.newEntityId()` (imposés au rejeu) ; `toggle` pose l'état demandé, `move` échange deux positions : rejeu
   * déterministe. Aucun fichier géré, aucune méthode non captée.
   */
  replication: { replicatedTables: ['checklist_items'] },
  tableScopes: { checklist_items: { kind: 'project', project: { column: 'project_id' } } },
};
