/**
 * Module backend « cardfiles » — responsable : chantier D2B (pièces jointes d'une carte ; UC-37, UC-42). Migrations :
 * identifiants `cardfiles.NNNN_nom`. Méthodes d'API : `cardfile.*` (contrat : src/core/contracts/api/cardfiles.ts).
 */
import type { CardFileApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveCardFileAccessTarget } from './access';
import { cardfilesMigrations } from './migrations';
import { CardFileService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

function createCardFileHandlers(ctx: ModuleContext): Handlers<keyof CardFileApi & string> {
  // Le service est gardé en cache par session ; `attachDeps` pose le canal contenus (magasin de l'espace + appel capturable).
  const c = () => {
    const svc = ctx.requireSession().service('cardfiles', (s) => new CardFileService(s));
    svc.attachDeps({ files: ctx.files, call: (p) => ctx.app.call('cardfile.add', p) });
    return svc;
  };
  return {
    'cardfile.list': (p) => c().list(p.itemId),
    'cardfile.add': (p) => c().add(p),
    'cardfile.remove': (p) => c().remove(p.id),
    'cardfile.counts': (p) => c().counts(p.projectId),
  };
}

export const cardfilesModule: BackendModule = {
  id: 'cardfiles',
  /** Suppression définitive (D-326) : pièces jointes d'un élément effacé, et leurs fichiers. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'card_files', 'item_id', itemIds, { fileColumns: ['relative_path'], sha256Columns: ['sha256'] })),
  migrations: cardfilesMigrations,
  createHandlers: createCardFileHandlers,
  resolveAccessTarget: resolveCardFileAccessTarget,
  /**
   * Réplication : `card_files` est répliquée, de portée projet (colonne `project_id`) ; `cardfile.add` est capturée en forme
   * `fileRef` (la forme `sourcePath`, non captée, dépose le contenu au magasin puis appelle la même méthode par
   * `outsideOperation`) ; la table est déclarée en `managedFiles` : code de contrôle, taille et **projet** forment la référence
   * du contenu, `relative_path` son chemin de pose propre au poste (dérivé, jamais reçu).
   */
  replication: {
    replicatedTables: ['card_files'],
    managedFiles: [{ table: 'card_files', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
  },
  tableScopes: { card_files: { kind: 'project', project: { column: 'project_id' } } },
  /**
   * Dossier de fichiers qui suit sa carte : pièces sous `files/cards/<carte>/` ; retiré des copies servies avec la carte.
   * Hypothèse de lecture (aucun module ne déclare `objectFileDirs` sur `items`) : validée par l'essai à deux postes de l'étape 6.
   */
  objectFileDirs: [{ table: 'items', idColumn: 'id', dir: 'cards' }],
};
