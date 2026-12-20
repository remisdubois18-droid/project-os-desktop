/**
 * Textes des colonnes du tableau Kanban (D1B, réécrits par K-LIBRE : colonnes libres sur tous les projets) : français clair, sans jargon interne (ni « workflow », « transition », « rang »,
 * « clé », « identifiant »…) ; fonctions pures, essayées sans écran. Les pluriels passent par `plural`.
 */
import { COLUMN_RANK_OVERFLOW_MESSAGE, PROVISIONAL_COLUMN_LABEL } from '../../../../core/domain/board';

/* ------------------------------------------------------------------------------------------------ Ligne du tableau */
export const WHY_BUTTON = 'Pourquoi ?';
/**
 * C6 (audit du 18/12/2026, PIL-10) : la ligne du tableau dit en une phrase ce que fait un déplacement. « Vos colonnes : à votre
 * idée. » est retirée : posée à côté de « Déplacer une carte change son statut », elle laissait croire que les colonnes ne font
 * que ranger. Cette phrase-ci sert quand le tableau ne suit pas les statuts (tableau libre, ou aucune colonne qui porte un statut).
 */
export const MODE_LINE = 'Déplacer une carte la range, sans changer son statut';
/** Cartes à étapes, tableau qui ne suit pas les statuts : le tableau range, il ne fait pas avancer le projet (D-66) ; l'étape se change dans la fiche. */
export const MODE_STEPS_WHY =
  'Vous créez, nommez, déplacez et archivez les colonnes comme vous voulez. Ici, le tableau sert à ranger : déplacer une carte ne change ni son statut, ni l’avancement du projet, ni le tableau de bord, ni les rappels. Pour changer le statut d’une carte, ouvrez-la et utilisez le volet « Statut ».';
export const modeFreeWhy = (methodName: string): string =>
  `Votre méthode (« ${methodName} ») ne fixe pas de statuts pour ces cartes : vous créez, nommez, déplacez et archivez les colonnes comme vous voulez. Placer une carte dans une colonne ne change aucun statut de la méthode, et ne la marque ni « terminée » ni « en retard » dans le tableau de bord et les rappels.`;
export const MODE_MIXED = 'Ce tableau mélange des cartes avec et sans statuts : il ne peut pas s’afficher. Corrigez la méthode (menu Méthodes).';

/** Lecture limitée ou copie partielle : le compte ne lit pas l'organisation du projet, il voit un repli en lecture seule. */
export const LIMITED_STEPS = 'Vous voyez ici les cartes rangées selon leurs statuts, en lecture seule : l’organisation en colonnes du chef de projet ne vous est pas montrée.';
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
export const COLUMN_REMOVE = 'Archiver la colonne';

/** Étape d'une carte, en texte sur la carte (jamais un bouton). */
export const stepNote = (stepLabel: string): string => `Statut « ${stepLabel} »`;
/** Position d'une colonne, donnée en description accessible (deux colonnes peuvent porter le même nom). */
export const columnPosition = (position: number, total: number): string => `${position} sur ${total}`;

/* ------------------------------------------------------------------------------------------------ Tableau libre */
export const FREE_EMPTY = 'Ce tableau n’a pas encore de colonnes.';
export const FREE_START_STEPS = 'Commencer avec les statuts de la méthode';
export const FREE_START = 'Commencer avec À faire, En cours, Fait';
export const FREE_START_COLUMNS = ['À faire', 'En cours', 'Fait'] as const;
export const ADD_COLUMN = 'Ajouter une colonne';
export const ADD_COLUMN_OPEN = '+ Ajouter une colonne';
export const ADD_COLUMN_FIELD = 'Nom de la nouvelle colonne';
export const ADD_COLUMN_SUBMIT = 'Ajouter';
export const ADD_COLUMN_CANCEL = 'Annuler';
export { PROVISIONAL_COLUMN_LABEL };

/** Archiver une colonne la range avec ses cartes (D-87 : « Retirer » n'existe plus, plus aucune suppression définitive). */
export const COLUMN_ARCHIVE_HELP = 'Archiver cette colonne la range avec ses cartes ; vous pourrez la restaurer.';
export const COLUMN_ARCHIVE_WHERE = 'Une colonne archivée se retrouve dans « Éléments archivés » du menu du tableau.';
/** Raisons dites quand « Archiver la colonne » est inactif (phrases du noyau, une seule source). */
export { COLUMN_INTAKE_MESSAGE as ARCHIVE_COLUMN_INTAKE, COLUMN_LAST_MESSAGE as ARCHIVE_COLUMN_LAST } from '../../../../core/domain/board-archive';

/** Le calcul du rang d'une colonne a échoué : l'ordre ne change pas. */
export const ORDER_IMPOSSIBLE = COLUMN_RANK_OVERFLOW_MESSAGE;

/* ------------------------------------------------------------------------------------------------ Annonces et refus */
export const columnMoved = (label: string, position: number, total: number): string => `La colonne « ${label} » est maintenant en position ${position} sur ${total}.`;
export const columnEdge = (label: string, edge: 'first' | 'last'): string => `La colonne « ${label} » est déjà ${edge === 'first' ? 'la première' : 'la dernière'}.`;
export const cardPlacedAnnounce = (ref: string, label: string): string => `${ref} est maintenant dans « ${label} ».`;
export const addedNotPlaced = (ref: string, target: string): string => `${ref} a été ajoutée, mais elle n’a pas pu être placée dans « ${target} ».`;
export const columnSaveFailed = 'Cette colonne ne peut pas être enregistrée.';
export const PLACE_FAILED = 'Cette carte ne peut pas être placée ici.';
