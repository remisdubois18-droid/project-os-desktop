/**
 * Textes des commentaires et des pièces jointes d'une carte (D2B) : français clair, sans jargon interne ; fonctions pures,
 * essayées sans écran. Les pluriels passent par `plural` de l'interface (celui du noyau), jamais un « (s) » ni une copie locale.
 * Les bornes viennent du noyau (`domain/card-notes.ts`) : aucun chiffre n'est écrit ici.
 */
import { COMMENT_TEXT_MAX } from '../../../core/domain/card-notes';
import { plural } from '../../components/text';

/* ------------------------------------------------------------------------------------------------ Commentaires */
export const COMMENTS_TITLE = 'Commentaires';
export const commentsCount = (n: number): string => plural(n, 'commentaire', 'commentaires');
export const COMMENTS_EMPTY = 'Aucun commentaire. Écrivez ici ce qu’il faut savoir sur cette carte : une décision, une question, un point d’attention.';

export const COMMENT_FIELD = 'Votre commentaire';
export const COMMENT_PUBLISH = 'Publier';
export const commentHint = (): string => `${COMMENT_TEXT_MAX.toLocaleString('fr-FR')} caractères au plus. Ctrl + Entrée pour publier.`;

export const COMMENT_EDIT = 'Modifier';
export const COMMENT_DELETE = 'Supprimer';
export const COMMENT_SAVE = 'Enregistrer le commentaire';
export const COMMENT_CANCEL = 'Annuler';
export const COMMENT_EDIT_FIELD = 'Modifier votre commentaire';
/** Nom accessible d'un bouton d'un commentaire : cite l'auteur. */
export const commentButtonName = (verb: string, author: string): string => `${verb} le commentaire de ${author}`;

export const commentAuthorLine = (author: string, date: string): string => `${author} · ${date}`;
export const editedOn = (date: string): string => `modifié le ${date}`;
export const deletedLine = (name: string, date: string): string => `Commentaire supprimé par ${name} le ${date}.`;

export const COMMENT_DELETE_ASK = 'Supprimer ce commentaire ? Il disparaîtra de la carte ; le Journal garde une trace de ce qui a été supprimé, avec le texte.';
export const COMMENT_DELETE_CONFIRM = 'Supprimer le commentaire';

export const COMMENTS_CARD_DELETED = 'Carte supprimée : ses commentaires sont en lecture seule.';
export const COMMENTS_PROJECT_CLOSED = 'Ce projet n’est plus actif : ses commentaires sont en lecture seule.';

/** Annonces de la zone d'état de la fiche. */
export const COMMENT_PUBLISHED = 'Commentaire publié.';
export const COMMENT_EDITED = 'Commentaire modifié.';
export const COMMENT_DELETED = 'Commentaire supprimé.';

/* ------------------------------------------------------------------------------------------------ Compteurs de la carte */
export const cardCommentsBadge = (n: number): string => commentsCount(n);
export const cardFilesBadge = (n: number): string => plural(n, 'pièce jointe', 'pièces jointes');
