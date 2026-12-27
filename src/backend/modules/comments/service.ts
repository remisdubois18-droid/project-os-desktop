/**
 * Service des commentaires d'une carte (D2B, UC-37, UC-42). Toute écriture : transaction, une ligne au Journal par geste
 * (genre `comment`, rattachée à la carte, résumé en français dans `data.summary`, ancien et nouveau texte dans `data`),
 * identifiants créés par `session.newEntityId()`. Le service garde les règles propres.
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
import type { CommentCounts, CommentPlace, CommentPlaceView, CommentRecord, CommentThread } from '../../../core/contracts/api/comments';
import type { Item, Project } from '../../../core/contracts/entities';
import {
  COMMENT_CARD_DELETED_MESSAGE,
  COMMENT_DELETED_MESSAGE,
  COMMENT_MAX_PER_ITEM,
  COMMENT_NOT_AUTHOR_MESSAGE,
  COMMENT_PLACE_IMAGE_MESSAGE,
  COMMENT_PLACE_KIND_MESSAGE,
  COMMENT_PLACE_VERSION_MESSAGE,
  canChangeComment,
  commentLimitMessage,
  commentPlaceText,
  validateCommentText,
} from '../../../core/domain/card-notes';
import { viewKindOf } from '../../../core/documents/view-formats';
import { versionCitedBy } from '../../workspace/document-contents';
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
  version_id: string | null;
  place_page: number | null;
  place_x: number | null;
  place_y: number | null;
}

/**
 * Clés lisibles de `data` pour l'ancien et le nouveau texte (la page Journal imprime `data` telle quelle : aucun nom technique).
 * Le texte n'est **pas** dans `changes` : le point lit les `changes` d'un événement dont `entityId` est une carte comme des
 * champs de cette carte et présenterait deux commentaires simultanés comme un conflit « même champ » (constaté à l'étape 2).
 */
const TEXT_BEFORE = 'Texte avant';
const TEXT_AFTER = 'Texte après';
const PLACE = 'Endroit';

const placeKind = (fileName: string): 'pdf' | 'image' | null => {
  const kind = viewKindOf(fileName);
  return kind === 'converted' ? null : kind;
};

export class CommentService {
  constructor(private readonly s: WorkspaceSession) {}

  private rows(itemId: string): Row[] {
    return this.s.db.all<Row>('SELECT * FROM card_comments WHERE item_id = ? ORDER BY id', itemId);
  }

  private row(id: string): Row {
    const row = this.s.db.get<Row>('SELECT * FROM card_comments WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce commentaire n’existe plus : rouvrez la fiche et recommencez.', { id });
    return row;
  }

  /** Endroit de la ligne. Une version d'un autre document (ligne fabriquée) compte comme inconnue : rien n'en est dit. */
  private placeOf(r: Row): { place?: CommentPlaceView } {
    if (r.version_id === null || r.place_page === null || r.place_x === null || r.place_y === null) return {};
    const v = versionCitedBy(this.s.db, r.item_id, r.version_id);
    return { place: { versionId: r.version_id, page: r.place_page, x: r.place_x, y: r.place_y, version: v?.version ?? null, kind: v ? placeKind(v.fileName) : null } };
  }

  /** L'endroit demandé existe : une version de ce document, montrée telle quelle (une page convertie change d'un ordinateur à l'autre). */
  private checkedPlace(itemId: string, place: CommentPlace): CommentPlaceView {
    const refuse = (message: string) => new PosError('VALIDATION', message, [{ path: 'place', message }]);
    const v = versionCitedBy(this.s.db, itemId, place.versionId);
    if (!v) throw refuse(COMMENT_PLACE_VERSION_MESSAGE);
    const kind = placeKind(v.fileName);
    if (kind === null) throw refuse(COMMENT_PLACE_KIND_MESSAGE);
    if (kind === 'image' && place.page !== 1) throw refuse(COMMENT_PLACE_IMAGE_MESSAGE);
    return { ...place, version: v.version, kind };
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
        ...this.placeOf(r),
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
    this.s.projects.assertCommentable(c.project);
    return c;
  }

  /** Seul l'auteur modifie ou supprime (le profil de ce poste). */
  private assertAuthor(row: Row): void {
    if (canChangeComment(row.author_id, this.s.actor.id)) return;
    throw new PosError('FORBIDDEN', COMMENT_NOT_AUTHOR_MESSAGE);
  }

  private record(c: { item: Item; project: Project }, action: string, summary: string, commentId: string, before: string | null, after: string | null, place?: CommentPlaceView): void {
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
        ...(place ? { [PLACE]: commentPlaceText(place) } : {}),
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

  add(itemId: string, raw: string, place?: CommentPlace): CommentThread {
    return this.s.tx(() => {
      this.write(itemId, raw, place);
      return this.thread(itemId);
    });
  }

  /** Rend l'identifiant du commentaire écrit. */
  write(itemId: string, raw: string, asked?: CommentPlace): string {
    return this.s.tx(() => {
      const c = this.writable(itemId);
      let text = raw;
      const checked = validateCommentText(raw);
      if (!checked.ok) throw new PosError('VALIDATION', checked.message, [{ path: 'text', message: checked.message }]);
      text = checked.text;
      const count = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM card_comments WHERE item_id = ?', itemId)?.n ?? 0);
      if (count >= COMMENT_MAX_PER_ITEM) throw new PosError('VALIDATION', commentLimitMessage());
      const place = asked && this.checkedPlace(itemId, asked);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO card_comments (id, item_id, project_id, author_id, text, edited_at, deleted_at, deleted_by, created_at, created_by, updated_at, updated_by, version_id, place_page, place_x, place_y)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, itemId, c.project.id, this.s.actor.id, text, now, who, now, who, place?.versionId ?? null, place?.page ?? null, place?.x ?? null, place?.y ?? null,
      );
      this.record(c, 'added', `Commentaire ajouté sur ${c.item.ref}`, id, null, text, place);
      return id;
    });
  }

  edit(id: string, raw: string): CommentThread {
    return this.s.tx(() => {
      const row = this.row(id);
      const c = this.writable(row.item_id);
      this.assertAuthor(row);
      if (row.deleted_at) throw new PosError('IMMUTABLE', COMMENT_DELETED_MESSAGE);
      let text = raw;
      const checked = validateCommentText(raw);
      if (!checked.ok) throw new PosError('VALIDATION', checked.message, [{ path: 'text', message: checked.message }]);
      text = checked.text;
      if (text === row.text) return this.thread(row.item_id);
      const now = this.s.now();
      this.s.db.run('UPDATE card_comments SET text = ?, edited_at = ?, updated_at = ?, updated_by = ? WHERE id = ?', text, now, now, this.s.actor.name, id);
      this.record(c, 'edited', `Commentaire modifié sur ${c.item.ref}`, id, row.text, text);
      return this.thread(row.item_id);
    });
  }

  /** Commentaire d'un automatisme dont le geste est annulé ; déjà supprimé : rien à faire, modifié depuis : il reste. */
  withdraw(id: string): void {
    this.s.tx(() => {
      const row = this.row(id);
      if (row.edited_at) throw new PosError('CONFLICT', 'Ce commentaire a été modifié depuis.');
      if (!row.deleted_at) this.remove(id);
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
