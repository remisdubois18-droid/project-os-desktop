/**
 * Textes des commentaires et des pièces jointes d'un élément (D2B) : français clair, sans jargon interne ; fonctions pures,
 * essayées sans écran. Les pluriels passent par `plural` de l'interface (celui du noyau), jamais un « (s) » ni une copie locale.
 * La fiche dit « élément » (LEXIQUE) ; les commentaires servent aussi à la page d'un document : leurs phrases valent pour les deux.
 * Les bornes viennent du noyau (`domain/card-notes.ts`) : aucun chiffre n'est écrit ici.
 */
import { formatSize } from '../../../core/domain/text';
import { CARD_FILE_MAX_BYTES, CARD_FILE_MAX_PER_ITEM, COMMENT_TEXT_MAX } from '../../../core/domain/card-notes';
import { plural } from '../../components/text';

/* ------------------------------------------------------------------------------------------------ Commentaires */
export const COMMENTS_TITLE = 'Commentaires';
export const commentsCount = (n: number): string => plural(n, 'commentaire', 'commentaires');
export const COMMENTS_EMPTY = 'Aucun commentaire. Écrivez ici ce qu’il faut savoir : une décision, une question, un point d’attention.';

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

export const COMMENT_DELETE_ASK = 'Supprimer ce commentaire ? Il disparaîtra, mais son texte reste lisible dans le Journal, dans les sauvegardes déjà faites et dans l’historique d’échange entre les postes.';
export const COMMENT_DELETE_CONFIRM = 'Supprimer le commentaire';

export const COMMENTS_CARD_DELETED = 'Élément supprimé : ses commentaires sont en lecture seule.';
export const COMMENTS_PROJECT_CLOSED = 'Ce projet n’est plus actif : ses commentaires sont en lecture seule.';

/** Annonces de la zone d'état de la fiche. */
export const COMMENT_PUBLISHED = 'Commentaire publié.';
export const COMMENT_EDITED = 'Commentaire modifié.';
export const COMMENT_DELETED = 'Commentaire supprimé.';

/* ------------------------------------------------------------------------------------------------ Compteurs de la carte */
export const cardCommentsBadge = (n: number): string => commentsCount(n);
export const cardFilesBadge = (n: number): string => plural(n, 'pièce jointe', 'pièces jointes');

/* ------------------------------------------------------------------------------------------------ Pièces jointes */
export const CARD_FILES_TITLE = 'Pièces jointes';
export const cardFilesCount = (n: number): string => plural(n, 'pièce jointe', 'pièces jointes');
export const CARD_FILES_EMPTY = 'Aucune pièce jointe. Ajoutez un fichier (PDF, image, document…) pour le garder avec l’élément.';
export const CARD_FILES_ADD = 'Ajouter un fichier…';
export const CARD_FILES_ADD_TITLE = 'Joindre un fichier à l’élément';
/** Rappel des bornes, lues des constantes du noyau. */
export const cardFilesLimitsNote = (): string => `${formatSize(CARD_FILE_MAX_BYTES)} au plus par fichier, ${CARD_FILE_MAX_PER_ITEM} fichiers au plus par élément.`;
export const CARD_FILES_COPY_NOTE = 'Le fichier est copié dans le dossier de l’Espace de travail : l’original n’est pas touché.';

export const FILE_OPEN = 'Ouvrir';
export const FILE_REMOVE = 'Retirer';
export const fileButtonName = (verb: string, name: string): string => `${verb} ${name}`;
export const fileMeta = (size: string, who: string, date: string): string => `${size} · ajouté par ${who} le ${date}`;

export const FILE_MODIFIED = 'Le fichier a été modifié sur ce poste depuis son ajout.';
export const FILE_NOT_YET = 'Le fichier n’est pas encore arrivé sur ce poste : il sera récupéré à la prochaine synchronisation.';
export const FILE_MISSING = 'Fichier introuvable';
export const FILE_MISSING_HELP = 'Il n’est plus à sa place sur ce poste. « Retirer » enlève la pièce de l’élément.';
export const FILE_INACCESSIBLE = 'Fichier inaccessible';
export const FILE_INACCESSIBLE_HELP = 'Ce poste ne peut pas lire ce fichier.';

export const removeFileAsk = (name: string): string => `Retirer « ${name} » de l’élément ? Une trace reste dans l’historique. L’original n’est pas touché.`;
export const FILE_REMOVE_CONFIRM = 'Retirer la pièce jointe';
export const CARD_FILES_CANCEL = 'Annuler';

export const CARD_FILES_CARD_DELETED = 'Élément supprimé : ses pièces jointes sont en lecture seule.';
export const CARD_FILES_PROJECT_CLOSED = 'Ce projet n’est plus actif : ses pièces jointes sont en lecture seule.';

export const FILE_ADDED = 'Pièce jointe ajoutée.';
export const FILE_REMOVED = 'Pièce jointe retirée.';
