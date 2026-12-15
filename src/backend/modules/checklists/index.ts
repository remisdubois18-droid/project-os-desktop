/**
 * Module backend « checklists » — titulaire : chantier T7-LISTES-A-COCHER (plusieurs listes par carte ; P3b pour la liste libre d'origine).
 * Migrations : identifiants `checklists.NNNN_nom`. Méthodes d'API : `checklist.*` (contrat : src/core/contracts/api/checklists.ts).
 */
import type { ChecklistApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveChecklistAccessTarget } from './access';
import { checklistsMigrations } from './migrations';
import { ChecklistAssigneeNames, ChecklistService } from './service';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import { clearColumnWhere, deleteRowsWhere, owned } from '../../util/purge-rows';
import { validateChecklistsBlock } from '../../../core/domain/checklist-templates';

function createChecklistHandlers(ctx: ModuleContext): Handlers<keyof ChecklistApi & string> {
  const c = () => ctx.requireSession().service('checklists', (s) => new ChecklistService(s));
  return {
    'checklist.list': (p) => c().list(p.itemId),
    'checklist.add': (p) => c().add(p.itemId, p.text, p.listId),
    'checklist.toggle': (p) => c().toggle(p.id, p.done),
    'checklist.rename': (p) => c().rename(p.id, p.text),
    'checklist.remove': (p) => c().remove(p.id),
    'checklist.move': (p) => c().move(p.id, p.direction),
    'checklist.addList': (p) => c().addList(p.itemId, p.title),
    'checklist.renameList': (p) => c().renameList(p.id, p.title),
    'checklist.removeList': (p) => c().removeList(p.id),
    'checklist.moveList': (p) => c().moveList(p.id, p.direction),
    'checklist.counts': (p) => c().counts(p.projectId),
    'checklist.setDetails': (p) => c().setDetails(p.id, p.assignee, p.dueOn),
    'checklist.markConverted': (p) => c().markConverted(p.id, p.itemId),
  };
}

export const checklistsModule: BackendModule = {
  id: 'checklists',
  /** Audit US-037 : bloc `modules.checklists` (modèles de listes par type, par exemple la bascule d'une mise en production). */
  validateMethodBlock: (block, definition) => validateChecklistsBlock(block, definition),
  /** Suppression définitive (D-326) : cases et listes d'un élément effacé ; une case convertie en élément effacé perd ce lien. */
  purgeItemData: (session, { itemIds }) => {
    clearColumnWhere(session.db, 'checklist_items', 'converted_item_id', itemIds);
    return owned(deleteRowsWhere(session.db, 'checklist_items', 'item_id', itemIds), deleteRowsWhere(session.db, 'checklist_lists', 'item_id', itemIds));
  },
  migrations: checklistsMigrations,
  createHandlers: createChecklistHandlers,
  resolveAccessTarget: resolveChecklistAccessTarget,
  /** D-328 : le responsable d'une case suit sa fiche (renommage, fusion, retrait). */
  onSessionOpen(session) {
    session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).add('checklists.assignee', new ChecklistAssigneeNames(session));
  },
  /**
   * Réplication : `checklist_items` et `checklist_lists` (T7a) sont répliquées, de portée projet (colonne `project_id` de la ligne, comme
   * `meeting_details`). Les écritures sont captées et rejouées ; les identifiants des cases sont créés par
   * `session.newEntityId()` (imposés au rejeu) ; `toggle` pose l'état demandé, `move` échange deux positions : rejeu
   * déterministe. Aucun fichier géré, aucune méthode non captée.
   */
  replication: { replicatedTables: ['checklist_items', 'checklist_lists'] },
  tableScopes: {
    checklist_items: { kind: 'project', project: { column: 'project_id' } },
    checklist_lists: { kind: 'project', project: { column: 'project_id' } },
  },
};
