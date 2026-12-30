/**
 * Textes des commentaires et des pièces jointes d'un élément (D2B) : français clair, sans jargon interne ; fonctions pures,
 * essayées sans écran. Les pluriels passent par `plural` de l'interface (celui du noyau), jamais un « (s) » ni une copie locale.
 * La fiche dit « élément » (LEXIQUE).
 * Les bornes viennent du noyau (`domain/card-notes.ts`) : aucun chiffre n'est écrit ici.
 */
import { formatSize } from '../../../core/domain/text';
import { CARD_FILE_MAX_BYTES, CARD_FILE_MAX_PER_ITEM, COMMENT_TEXT_MAX } from '../../../core/domain/card-notes';
import { plural } from '../../components/text';

/* ------------------------------------------------------------------------------------------------ Commentaires */
export const COMMENTS_TITLE = 'Commentaires';
export const commentsCount = (n: number): string => plural(n, 'commentaire', 'commentaires');
/** Ce que porte le fil : un élément, ou un document (sa page et sa fiche). */
export type CommentsAbout = 'card' | 'document';
export const commentsEmpty = (about: CommentsAbout): string =>
  `Aucun commentaire. Écrivez ici ce qu’il faut savoir sur ${about === 'document' ? 'ce document' : 'cet élément'} : une décision, une question, un point d’attention.`;

export const COMMENT_FIELD = 'Votre commentaire';
export const COMMENT_PUBLISH = 'Publier';
export const commentHint = (): string => `${COMMENT_TEXT_MAX.toLocaleString('fr-FR')} caractères au plus. Ctrl + Entrée pour publier.`;

export const COMMENT_EDIT = 'Modifier';
export const COMMENT_DELETE = 'Supprimer';
export const COMMENT_SAVE = 'Enregistrer le commentaire';
export const COMMENT_CANCEL = 'Annuler';
export const COMMENT_EDIT_FIELD = 'Modifier votre commentaire';
export const COMMENT_SHOW_PLACE = 'Voir l’endroit';
/** Nom accessible d'un bouton d'un commentaire : cite l'auteur, sans « de » devant son nom (« de Inès »). */
export const commentButtonName = (verb: string, author: string): string => `${verb} le commentaire écrit par ${author}`;

export const commentAuthorLine = (author: string, date: string): string => `${author} · ${date}`;
export const editedOn = (date: string): string => `modifié le ${date}`;
export const deletedLine = (name: string, date: string): string => `Commentaire supprimé par ${name} le ${date}.`;

/* Répondre, régler (D-1390) */
export const COMMENT_REPLY = 'Répondre';
export const COMMENT_REPLY_FIELD = 'Votre réponse';
export const COMMENT_REPLY_PUBLISH = 'Publier la réponse';
export const COMMENT_SETTLE = 'Réglé';
/** Ce que fait le bouton « Réglé », en entier. */
export const COMMENT_SETTLE_NAME = 'Marquer comme réglé';
export const COMMENT_REOPEN = 'Rouvrir';
export const replyButtonName = (author: string): string => `${COMMENT_REPLY} au commentaire écrit par ${author}`;
export const repliesCount = (n: number): string => plural(n, 'réponse', 'réponses');
export const settledLine = (name: string, date: string): string => `Réglé par ${name} le ${date}`;
export const THREAD_FOLDED = 'Réglé';
/** Annonces, avec « Annuler ». */
export const THREAD_SETTLED = 'Commentaire marqué comme réglé.';
export const THREAD_REOPENED = 'Commentaire rouvert.';
export const THREAD_UNDO_FAILED = 'Ce geste n’a pas pu être annulé';
export const COMMENT_OPEN_ITEM = 'Ouvrir la fiche';

const EXCERPT = 80;
/** Début d'un commentaire, sur une ligne. */
export const commentExcerpt = (text: string): string => {
  const signs = [...text.replace(/\s+/g, ' ')];
  return signs.length > EXCERPT ? `${signs.slice(0, EXCERPT).join('')}…` : signs.join('');
};

export const commentDeleteAsk = (about: CommentsAbout): string =>
  `Supprimer ce commentaire ? Il disparaîtra ${about === 'document' ? 'de ce document' : 'de l’élément'}, mais son texte reste lisible dans le Journal, dans les sauvegardes déjà faites et dans l’historique d’échange entre les postes.`;
export const COMMENT_DELETE_CONFIRM = 'Supprimer le commentaire';

export const commentsDeleted = (about: CommentsAbout): string => `${about === 'document' ? 'Document supprimé' : 'Élément supprimé'} : ses commentaires sont en lecture seule.`;
/** Commentaire commencé que l'on ne peut plus publier. */
export const COMMENT_KEPT = 'Votre commentaire commencé n’est pas publié. Copiez-le avant de fermer.';
/** La copie de secours du commentaire commencé (D-1030) a été refusée. */
export const COMMENT_NOT_KEPT = 'Ce commentaire commencé n’a pas pu être gardé en cas d’arrêt. Publiez-le sans attendre.';
/** Commentaire repris qui visait un endroit du document (D-727). */
export const COMMENT_HELD_PLACE = 'Il sera publié à l’endroit du document que vous aviez choisi.';
export const COMMENT_DROP_PLACE = 'Publier sans cet endroit';
export const COMMENT_RESUME = 'Reprendre ce commentaire';
export const COMMENT_RESUME_CLOSED = 'On ne peut plus commenter ici pour l’instant.';
export const COMMENT_COPY = 'Copier mon commentaire';
export const COMMENTS_PROJECT_CLOSED = 'Ce projet n’est plus actif : ses commentaires sont en lecture seule.';

/** Annonces de la zone d'état de la fiche. */
export const COMMENT_PUBLISHED = 'Commentaire publié.';
export const REPLY_PUBLISHED = 'Réponse publiée.';
export const COMMENT_EDITED = 'Commentaire modifié.';
export const COMMENT_DELETED = 'Commentaire supprimé.';

/* ------------------------------------------------------------------------------------------------ Compteurs de la carte */
export const cardCommentsBadge = (n: number): string => commentsCount(n);
export const cardFilesBadge = (n: number): string => plural(n, 'pièce jointe', 'pièces jointes');

/* ------------------------------------------------------------------------------------------------ Pièces jointes */
export const CARD_FILES_TITLE = 'Pièces jointes';
export const cardFilesCount = (n: number): string => plural(n, 'pièce jointe', 'pièces jointes');
/** En consultation : rien à ajouter. */
export const CARD_FILES_EMPTY_READ = 'Aucune pièce jointe.';
export const CARD_FILES_EMPTY = 'Aucune pièce jointe. Ajoutez un fichier (PDF, image, document…) pour le garder avec l’élément.';
export const CARD_FILES_ADD = 'Ajouter un fichier…';
export const CARD_FILES_ADD_TITLE = 'Joindre un fichier à l’élément';
/** Rappel des bornes, lues des constantes du noyau. */
export const cardFilesLimitsNote = (): string => `${formatSize(CARD_FILE_MAX_BYTES)} au plus par fichier, ${CARD_FILE_MAX_PER_ITEM} fichiers au plus par élément.`;
export const CARD_FILES_COPY_NOTE = 'Le fichier est copié dans le dossier de l’Espace de travail : l’original n’est pas touché.';

export const FILE_OPEN = 'Ouvrir';
export const FILE_REMOVE = 'Retirer';
export const FILE_TO_TRASH = 'Vous pourrez la restaurer depuis « Éléments supprimés » du projet, sur cet ordinateur.';
export const fileButtonName = (verb: string, name: string): string => `${verb} ${name}`;
export const fileMeta = (size: string, who: string, date: string): string => `${size} · ajouté par ${who} le ${date}`;

export const FILE_MODIFIED = 'Le fichier a été modifié sur ce poste depuis son ajout.';
export const FILE_MISSING = 'Fichier introuvable';
export const FILE_MISSING_HELP = 'Il n’est plus à sa place sur ce poste. « Retirer » enlève la pièce de l’élément.';
/** Projet repris sans le contenu de ses pièces : ce poste ne l'a jamais eu. */
export const FILE_ABSENT_HELP = 'Son contenu n’est pas sur ce poste. Demandez-le à la personne qui l’a joint.';
export const FILE_INACCESSIBLE = 'Fichier inaccessible';
export const FILE_INACCESSIBLE_HELP = 'Ce poste ne peut pas lire ce fichier.';

/** `kept` : son contenu est encore ici, la pièce ira dans la corbeille de ce poste (D-1031). */
export const removeFileAsk = (name: string, kept: boolean): string => kept ? `Retirer « ${name} » de l’élément ? ${FILE_TO_TRASH} L’original n’est pas touché.` : `Retirer « ${name} » de l’élément ? La copie gardée par Project OS est effacée, sans passer par la corbeille. Une trace reste dans l’historique et l’original n’est pas touché.`;
export const FILE_REMOVE_CONFIRM = 'Retirer la pièce jointe';
export const CARD_FILES_CANCEL = 'Annuler';

export const CARD_FILES_CARD_DELETED = 'Élément supprimé : ses pièces jointes sont en lecture seule.';
export const CARD_FILES_PROJECT_CLOSED = 'Ce projet n’est plus actif : ses pièces jointes sont en lecture seule.';

export const FILE_ADDED = 'Pièce jointe ajoutée.';
export const FILE_REMOVED = 'Pièce jointe retirée.';
