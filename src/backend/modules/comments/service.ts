/**
 * Service des commentaires d'une carte (D2B, UC-37, UC-42). Toute écriture : transaction, une ligne au Journal par geste
 * (genre `comment`, rattachée à la carte, résumé en français dans `data.summary`, ancien et nouveau texte dans `data`),
 * identifiants créés par `session.newEntityId()` (imposés au rejeu). Le droit d'écriture sur la carte est contrôlé avant
 * l'appel (catalogue d'accès + `access.ts`) ; le service garde les règles propres.
 *
 * Règles de rejeu. **Toujours**, à l'origine, au point et au rejeu d'une opération reçue : la carte et la ligne existent, la
 * carte n'est pas supprimée, le projet est modifiable, **seul l'auteur modifie ou supprime** (garde qui protège les données :
 * sans elle une opération forgée, acceptée au point, réécrirait le commentaire d'un autre) et **un commentaire supprimé n'est
 * plus modifié** (sans elle le texte reparaîtrait dans une ligne « supprimée »). **À l'origine et au point seulement** (jamais
 * au rejeu d'une opération reçue du point, qui l'a déjà acceptée) : le texte vide ou trop long et le nombre de commentaires.
 * Rien n'est calculé d'après l'état du poste qui rejoue : le texte est une valeur absolue reçue.
 *
 * Un commentaire ne change ni `rev`, ni `updated_at`, ni `updated_by` de la carte (comme le rang de D1A, les étiquettes de D2a).
 */
import { PosError } from '../../../core/contracts/errors';
import type { CommentCounts, CommentRecord, CommentThread } from '../../../core/contracts/api/comments';
import type { Item, Project } from '../../../core/contracts/entities';
import {
  COMMENT_CARD_DELETED_MESSAGE,
  COMMENT_DELETED_MESSAGE,
  COMMENT_MAX_PER_ITEM,
  COMMENT_NOT_AUTHOR_MESSAGE,
  canChangeComment,
  commentLimitMessage,
  validateCommentText,
} from '../../../core/domain/card-notes';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  item_id: string;
  project_id: string;
  author_id: string;
  text: string;
  edited_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  created_by: string;
}

/**
 * Clés lisibles de `data` pour l'ancien et le nouveau texte (la page Journal imprime `data` telle quelle : aucun nom technique).
 * Le texte n'est **pas** dans `changes` : le point lit les `changes` d'un événement dont `entityId` est une carte comme des
 * champs de cette carte et présenterait deux commentaires simultanés comme un conflit « même champ » (constaté à l'étape 2).
 */
const TEXT_BEFORE = 'Texte avant';
const TEXT_AFTER = 'Texte après';

export class CommentService {
  constructor(private readonly s: WorkspaceSession) {}

  /** Contrôles d'usage (bornes, texte) : à l'origine et au point, pas au rejeu d'une opération reçue du point. */
  private get checkedHere(): boolean {
    const info = this.s.callInfo();
    return !(info.replayed && info.replaySource === 'received');
  }

  private rows(itemId: string): Row[] {
    return this.s.db.all<Row>('SELECT * FROM card_comments WHERE item_id = ? ORDER BY id', itemId);
  }

  private row(id: string): Row {
    const row = this.s.db.get<Row>('SELECT * FROM card_comments WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce commentaire n’existe plus : rouvrez la carte et recommencez.', { id });
    return row;
  }

  private thread(itemId: string): CommentThread {
    const me = this.s.actor.id;
    const comments = this.rows(itemId).map(
      (r): CommentRecord => ({
        id: r.id,
        itemId: r.item_id,
        authorName: r.created_by,
        mine: canChangeComment(r.author_id, me),
        text: r.deleted_at ? '' : r.text,
        createdAt: r.created_at,
        editedAt: r.edited_at,
        deletedAt: r.deleted_at,
        deletedBy: r.deleted_by,
      }),
    );
    return { itemId, comments, count: comments.filter((c) => !c.deletedAt).length };
  }

  /** Carte existante (la lecture accepte une carte supprimée : consultation). */
  private card(itemId: string): { item: Item; project: Project } {
    const item = this.s.items.get(itemId);
    return { item, project: this.s.projects.get(item.projectId) };
  }

  private writable(itemId: string): { item: Item; project: Project } {
    const c = this.card(itemId);
    if (c.project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses commentaires ne se modifient pas.');
    if (c.item.deletedAt) throw new PosError('IMMUTABLE', COMMENT_CARD_DELETED_MESSAGE);
    this.s.projects.assertWritable(c.project);
    return c;
  }

  private isTeam(): boolean {
    return this.s.db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
  }

  /** Seul l'auteur modifie ou supprime : la phrase dit le nom de l'auteur en équipe, le profil du poste en espace individuel. */
  private assertAuthor(row: Row): void {
    if (canChangeComment(row.author_id, this.s.actor.id)) return;
    const message = this.isTeam() ? `Ce commentaire a été écrit par ${row.created_by} : seul son auteur peut le modifier ou le supprimer.` : COMMENT_NOT_AUTHOR_MESSAGE;
    throw new PosError('FORBIDDEN', message);
  }

  private record(c: { item: Item; project: Project }, action: string, summary: string, commentId: string, before: string | null, after: string | null): void {
    this.s.record({
      projectId: c.project.id,
      entityKind: 'comment',
      entityId: c.item.id,
      action: `comment.${action}`,
      data: {
        ref: c.item.ref,
        title: c.item.title,
        summary,
        commentId,
        ...(before === null ? {} : { [TEXT_BEFORE]: before }),
        ...(after === null ? {} : { [TEXT_AFTER]: after }),
      },
    });
  }

  list(itemId: string): CommentThread {
    this.card(itemId);
    return this.thread(itemId);
  }

  counts(projectId: string): CommentCounts {
    this.s.projects.get(projectId);
    const rows = this.s.db.all<{ item_id: string; n: number }>(
      'SELECT item_id, COUNT(*) AS n FROM card_comments WHERE project_id = ? AND deleted_at IS NULL GROUP BY item_id',
      projectId,
    );
    return { projectId, counts: Object.fromEntries(rows.map((r) => [r.item_id, Number(r.n)])) };
  }

  add(itemId: string, raw: string): CommentThread {
    return this.s.tx(() => {
      const c = this.writable(itemId);
      let text = raw;
      if (this.checkedHere) {
        const checked = validateCommentText(raw);
        if (!checked.ok) throw new PosError('VALIDATION', checked.message, [{ path: 'text', message: checked.message }]);
        text = checked.text;
        const count = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM card_comments WHERE item_id = ?', itemId)?.n ?? 0);
        if (count >= COMMENT_MAX_PER_ITEM) throw new PosError('VALIDATION', commentLimitMessage());
      }
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO card_comments (id, item_id, project_id, author_id, text, edited_at, deleted_at, deleted_by, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?)`,
        id, itemId, c.project.id, this.s.actor.id, text, now, who, now, who,
      );
      this.record(c, 'added', `Commentaire ajouté sur ${c.item.ref}`, id, null, text);
      return this.thread(itemId);
    });
  }

  edit(id: string, raw: string): CommentThread {
    return this.s.tx(() => {
      const row = this.row(id);
      const c = this.writable(row.item_id);
      this.assertAuthor(row);
      if (row.deleted_at) throw new PosError('IMMUTABLE', COMMENT_DELETED_MESSAGE);
      let text = raw;
      if (this.checkedHere) {
        const checked = validateCommentText(raw);
        if (!checked.ok) throw new PosError('VALIDATION', checked.message, [{ path: 'text', message: checked.message }]);
        text = checked.text;
      }
      if (text === row.text) return this.thread(row.item_id);
      const now = this.s.now();
      this.s.db.run('UPDATE card_comments SET text = ?, edited_at = ?, updated_at = ?, updated_by = ? WHERE id = ?', text, now, now, this.s.actor.name, id);
      this.record(c, 'edited', `Commentaire modifié sur ${c.item.ref}`, id, row.text, text);
      return this.thread(row.item_id);
    });
  }

  remove(id: string): CommentThread {
    return this.s.tx(() => {
      const row = this.row(id);
      const c = this.writable(row.item_id);
      this.assertAuthor(row);
      if (row.deleted_at) return this.thread(row.item_id);
      const now = this.s.now();
      const who = this.s.actor.name;
      // Valeurs absolues, `edited_at` compris : une modification faite sur un autre poste avant de recevoir cette suppression a posé
      // `edited_at` là-bas seulement ; la ligne supprimée est la même partout.
      this.s.db.run(`UPDATE card_comments SET text = '', edited_at = NULL, deleted_at = ?, deleted_by = ?, updated_at = ?, updated_by = ? WHERE id = ?`, now, who, now, who, id);
      this.record(c, 'removed', `Commentaire supprimé sur ${c.item.ref}`, id, row.text, null);
      return this.thread(row.item_id);
    });
  }
}
