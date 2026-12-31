import type { CommentPlace } from '../../core/contracts/api/comments';

/** Commentaire commencé, tel que gardé en cas d'arrêt (D-1030) : le nouveau texte, sa mention, son endroit, et le commentaire repris. */
export interface KeptComment {
  text: string;
  topic: string | null;
  place: CommentPlace | null;
  edit: { id: string; text: string } | null;
  /** Réponse commencée sous un commentaire (D-1390) ; absente d'une copie plus ancienne. */
  reply?: { to: string; text: string };
}

export const readKeptComment = (content: string): KeptComment => JSON.parse(content) as KeptComment;

/** Ce que la personne avait écrit, pour le relire et le copier. */
export const keptCommentText = (k: KeptComment): string => [k.text, k.edit?.text ?? '', k.reply?.text ?? ''].filter((t) => t.trim() !== '').join('\n\n');
