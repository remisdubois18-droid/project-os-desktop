/**
 * Textes des colonnes du tableau Kanban (D1B, réécrits par K-LIBRE : colonnes libres sur tous les projets) : français clair, sans jargon interne (ni « workflow », « transition », « rang »,
 * « clé », « identifiant »…) ; fonctions pures, essayées sans écran. Les pluriels passent par `plural`.
 */
import { COLUMN_RANK_OVERFLOW_MESSAGE, PROVISIONAL_COLUMN_LABEL } from '../../../../core/domain/board';
import { plural } from '../../../components/text';

/* ------------------------------------------------------------------------------------------------ Ligne du tableau */
export const WHY_BUTTON = 'Pourquoi ?';
/** Une seule ligne pour tous les tableaux : les colonnes sont à la personne, quelle que soit la méthode (K-LIBRE). */
export const MODE_LINE = 'Vos colonnes : à votre idée.';
/** Cartes à étapes : le tableau range, il ne fait jamais avancer le projet (D-66) ; l'étape se change dans la fiche. */
export const MODE_STEPS_WHY =
  'Vous créez, nommez, déplacez et retirez les colonnes comme vous voulez. Le tableau est un outil de rangement : déplacer une carte ne change ni son étape, ni l’avancement du projet, ni le tableau de bord, ni les rappels. Pour changer l’étape d’une carte, ouvrez-la et utilisez le volet « Statut ».';
export const modeFreeWhy = (methodName: string): string =>
  `Votre méthode (« ${methodName} ») ne fixe pas d’étapes pour ces cartes : vous créez, nommez, déplacez et retirez les colonnes comme vous voulez. Placer une carte dans une colonne ne change aucune étape de la méthode, et ne la marque ni « terminée » ni « en retard » dans le tableau de bord et les rappels.`;
export const MODE_MIXED = 'Ce tableau mélange des cartes avec et sans étapes : il ne peut pas s’afficher. Corrigez la méthode (menu Méthodes).';

/** Lecture limitée ou copie partielle : le compte ne lit pas l'organisation du projet, il voit un repli en lecture seule. */
export const LIMITED_STEPS = 'Vous voyez ici les cartes rangées selon leurs étapes, en lecture seule : l’organisation en colonnes du chef de projet ne vous est pas montrée.';
export const LIMITED_FREE = 'Les colonnes de ce tableau ne vous sont pas montrées : toutes les cartes que vous pouvez lire sont rangées ici.';

/* ------------------------------------------------------------------------------------------------ Fenêtre « Colonnes » */
export const COLUMNS_BUTTON = 'Colonnes';
export const COLUMNS_TITLE = 'Colonnes du tableau';
export const COLUMNS_CLOSE = 'Fermer';
export const COLUMN_RENAME = 'Renommer';
export const COLUMN_RENAME_FIELD = 'Nom de la colonne';
export const COLUMN_RENAME_SAVE = 'Enregistrer';
export const COLUMN_RENAME_CANCEL = 'Annuler';
export const COLUMN_UP = 'Monter';
export const COLUMN_DOWN = 'Descendre';
export const COLUMN_REMOVE = 'Retirer';

/** Étape d'une carte, en texte sur la carte (jamais un bouton). */
export const stepNote = (stepLabel: string): string => `Étape « ${stepLabel} »`;
/** Position d'une colonne, donnée en description accessible (deux colonnes peuvent porter le même nom). */
export const columnPosition = (position: number, total: number): string => `${position} sur ${total}`;

/* ------------------------------------------------------------------------------------------------ Tableau libre */
export const FREE_EMPTY = 'Ce tableau n’a pas encore de colonnes.';
export const FREE_START_STEPS = 'Commencer avec les étapes de la méthode';
export const FREE_START = 'Commencer avec À faire, En cours, Fait';
export const FREE_START_COLUMNS = ['À faire', 'En cours', 'Fait'] as const;
export const ADD_COLUMN = 'Ajouter une colonne';
export const ADD_COLUMN_OPEN = '+ Ajouter une colonne';
export const ADD_COLUMN_FIELD = 'Nom de la nouvelle colonne';
export const ADD_COLUMN_SUBMIT = 'Ajouter';
export const ADD_COLUMN_CANCEL = 'Annuler';
export { PROVISIONAL_COLUMN_LABEL };

export const removeAsk = (label: string, cards: number): string => (cards === 0 ? `La colonne « ${label} » est vide : la retirer ?` : `La colonne « ${label} » contient ${plural(cards, 'carte', 'cartes')}. Où les mettre ?`);
export const REMOVE_DESTINATION = 'Mettre les cartes dans';
/** Le retrait supprime la colonne pour de bon : rien ne la restaure (« Archiver » viendra avec les menus de colonne). */
export const REMOVE_FINAL = 'Le retrait est définitif : le nom de la colonne et sa limite de cartes sont perdus.';
export const REMOVE_CONFIRM = 'Retirer la colonne';
export const REMOVE_CANCEL = 'Annuler';
export const FIRST_COLUMN_CANNOT_REMOVE = 'La première colonne reçoit les cartes nouvelles : placez d’abord une autre colonne en première position.';
export const removeStale = (label: string): string => `La colonne « ${label} » a changé depuis que vous l’avez affichée : rouvrez la fenêtre et recommencez.`;
export const removeTooMany = (label: string): string => `La colonne « ${label} » contient plus de 500 cartes : déplacez-en d’abord une partie.`;

/** Le calcul du rang d'une colonne a échoué : l'ordre ne change pas. */
export const ORDER_IMPOSSIBLE = COLUMN_RANK_OVERFLOW_MESSAGE;

/* ------------------------------------------------------------------------------------------------ Annonces et refus */
export const columnMoved = (label: string, position: number, total: number): string => `La colonne « ${label} » est maintenant en position ${position} sur ${total}.`;
export const columnEdge = (label: string, edge: 'first' | 'last'): string => `La colonne « ${label} » est déjà ${edge === 'first' ? 'la première' : 'la dernière'}.`;
export const cardPlacedAnnounce = (ref: string, label: string): string => `${ref} est maintenant dans « ${label} ».`;
export const addedNotPlaced = (ref: string, target: string): string => `${ref} a été ajoutée, mais elle n’a pas pu être placée dans « ${target} ».`;
export const columnSaveFailed = 'Cette colonne ne peut pas être enregistrée.';
export const PLACE_FAILED = 'Cette carte ne peut pas être placée ici.';
