/**
 * Module backend « comments » — responsable : chantier D2B (commentaires libres d'une carte ; UC-37, UC-42). Migrations :
 * identifiants `comments.NNNN_nom`. Méthodes d'API : `comment.*` (contrat : src/core/contracts/api/comments.ts).
 */
import type { CommentApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { commentsMigrations } from './migrations';
import { CommentService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

const commentsOf = (session: WorkspaceSession): CommentService => session.service('comments', (s) => new CommentService(s));

function createCommentHandlers(ctx: ModuleContext): Handlers<keyof CommentApi & string> {
  const c = () => commentsOf(ctx.requireSession());
  return {
    'comment.list': (p) => c().list(p.itemId),
    'comment.add': (p) => c().add(p.itemId, p.text, p.place, p.replyTo),
    'comment.edit': (p) => c().edit(p.id, p.text),
    'comment.remove': (p) => c().remove(p.id),
    'comment.settle': (p) => c().settle(p.id, p.settled, p.from),
    'comment.counts': (p) => c().counts(p.projectId),
  };
}

export const commentsModule: BackendModule = {
  id: 'comments',
  /** Suppression définitive (D-326) : commentaires d'un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'card_comment_threads', 'item_id', itemIds), deleteRowsWhere(session.db, 'card_comments', 'item_id', itemIds)),
  /** Geste « commenter » des automatismes (D-603). */
  itemGestures: {
    comment: {
      run: (session, e) => {
        if (e.itemId === null) throw new PosError('UNSUPPORTED', 'Un commentaire demande un élément.');
        return commentsOf(session).write(e.itemId, e.text);
      },
      undo: (session, id) => commentsOf(session).withdraw(id),
    },
  },
  migrations: commentsMigrations,
  createHandlers: createCommentHandlers,
  /**
   * Réplication : `card_comments` est répliquée, de portée projet (colonne `project_id` de la ligne, comme `checklist_items`).
   * Les écritures sont captées et rejouées ; l'identifiant d'un commentaire est créé par `session.newEntityId()` (imposé au
   * rejeu) ; le texte est posé en valeur absolue ; la suppression vide le texte et date la ligne, elle n'efface jamais la
   * ligne (la modification qui la suit reste déterministe). Aucun fichier géré, aucune méthode non captée. `card_comment_threads` (D-1390) suit la
   * même portée ; deux personnes qui règlent le même fil écrivent la même ligne, la dernière l'emporte.
   */
  replication: { replicatedTables: ['card_comments', 'card_comment_threads'] },
  tableScopes: { card_comments: { kind: 'project', project: { column: 'project_id' } }, card_comment_threads: { kind: 'project', project: { column: 'project_id' } } },
};
