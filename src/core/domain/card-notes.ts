/**
 * Commentaires et pièces jointes d'une carte (D2B, UC-37, UC-42) : bornes et règles pures, sans état. Lu par le service, par
 * l'écran et par les essais : une seule source pour chaque borne. Ce fichier n'importe rien hors du noyau.
 *
 * Commentaire : texte brut, jamais interprété (ni mise en forme, ni lien cliquable). Les bornes sont proposées par D2B et
 * restent à ratifier ; les modifier ici suffit, aucun autre fichier n'écrit un chiffre.
 */

/** Longueur maximale du texte d'un commentaire (environ une page). */
export const COMMENT_TEXT_MAX = 2000;
/** Nombre maximal de commentaires d'une carte : borne contre une entrée fabriquée, très au-delà de l'usage réel. */
export const COMMENT_MAX_PER_ITEM = 500;

export const COMMENT_EMPTY_MESSAGE = 'Le commentaire est vide : écrivez quelques mots avant de le publier.';
export const COMMENT_DELETED_MESSAGE = 'Ce commentaire a été supprimé : il ne peut plus être modifié.';
export const COMMENT_NOT_AUTHOR_MESSAGE = 'Ce commentaire a été écrit sous un autre profil de ce poste : seul son auteur peut le modifier.';
export const COMMENT_NOT_AUTHOR_TEAM_MESSAGE = 'Seul l’auteur d’un commentaire peut le modifier ou le supprimer.';
export const COMMENT_CARD_DELETED_MESSAGE = 'Cette carte a été supprimée : restaurez-la avant de modifier ses commentaires.';

export const commentTooLongMessage = (): string => `Le commentaire est trop long : ${COMMENT_TEXT_MAX.toLocaleString('fr-FR')} caractères au plus.`;
export const commentLimitMessage = (): string => `Une carte porte au plus ${COMMENT_MAX_PER_ITEM} commentaires.`;

/** Nombre de caractères tels que la personne les compte (un caractère hors plan de base compte pour un). */
export const characterCount = (text: string): number => Array.from(text).length;

/** Texte nettoyé d'un commentaire : fins de ligne ramenées à `\n`, blancs de bord retirés, retours à la ligne gardés. */
export const normalizeCommentText = (raw: string): string => raw.replace(/\r\n?/g, '\n').trim();

export type CommentTextCheck = { ok: true; text: string } | { ok: false; message: string };

/** Texte à enregistrer, ou la phrase du refus (vide, trop long). */
export function validateCommentText(raw: string): CommentTextCheck {
  const text = normalizeCommentText(raw);
  if (text === '') return { ok: false, message: COMMENT_EMPTY_MESSAGE };
  if (characterCount(text) > COMMENT_TEXT_MAX) return { ok: false, message: commentTooLongMessage() };
  return { ok: true, text };
}

/** Seul l'auteur modifie ou supprime son commentaire (aucune modération). Un auteur inconnu ne change rien. */
export const canChangeComment = (authorId: string, actorId: string): boolean => authorId !== '' && authorId === actorId;
