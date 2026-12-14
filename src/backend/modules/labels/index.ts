/**
 * Module backend « labels » — responsable : chantier D2a (étiquettes d'un projet posées sur les cartes du tableau Kanban ;
 * UC-37, UC-42). Migrations : identifiants `labels.NNNN_nom`. Méthodes d'API : `label.*` (contrat : src/core/contracts/api/labels.ts).
 */
import type { LabelApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { labelsMigrations } from './migrations';
import { LabelService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

function createLabelHandlers(ctx: ModuleContext): Handlers<keyof LabelApi & string> {
  const l = () => ctx.requireSession().service('labels', (s) => new LabelService(s));
  return {
    'label.get': (p) => l().get(p.projectId),
    'label.create': (p) => l().create(p),
    'label.update': (p) => l().update(p),
    'label.remove': (p) => l().remove(p),
    'label.attach': (p) => l().attach(p.itemId, p.labelId),
    'label.detach': (p) => l().detach(p.itemId, p.labelId),
    'label.setOnCards': (p) => l().setOnCards(p),
  };
}

export const labelsModule: BackendModule = {
  id: 'labels',
  /** Suppression définitive (D-326) : étiquettes posées sur un élément effacé (les étiquettes du projet restent). */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'label_assignments', 'item_id', itemIds)),
  migrations: labelsMigrations,
  createHandlers: createLabelHandlers,
  /**
   * Réplication : les deux tables sont répliquées, de portée projet (colonne `project_id` de la ligne, comme `boards`). Les
   * écritures sont captées et rejouées ; l'identifiant d'une étiquette est créé par `session.newEntityId()` (imposé au
   * rejeu) ; nom et couleur sont posés en valeur absolue ; une pose est un couple (carte, étiquette) posé ou retiré, jamais
   * incrémenté ; le retrait d'une étiquette supprime ses poses par son identifiant. Aucun fichier géré, aucune méthode non captée.
   */
  replication: { replicatedTables: ['labels', 'label_assignments'] },
  tableScopes: {
    labels: { kind: 'project', project: { column: 'project_id' } },
    label_assignments: { kind: 'project', project: { column: 'project_id' } },
  },
};
