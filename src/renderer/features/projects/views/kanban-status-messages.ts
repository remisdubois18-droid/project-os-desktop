/**
 * Textes du choix « déplacer une carte change son statut » (tranche l3-6, D-293 Q28 ; « Oui » par défaut, audit US-029) : ligne du
 * tableau, fenêtre du choix, refus, commentaire et exception justifiée d'un dépôt. Français clair, sans jargon interne (ni « workflow »,
 * « transition », « rang », « clé », « identifiant »…), pluriels par `plural`, jamais « (s) ».
 */
import { cutColumnName } from '../../../../core/domain/board';
import { plural } from '../../../components/text';
/** Libellés communs à la fiche et au tableau (N5) : une seule source, `status-texts.ts`. */
export { DEROGATE_BUTTON, DEROGATION_HINT, SUBMIT_COMMENT, SUBMIT_DEROGATION, commentLabel, derogationLabel } from '../status-texts';

const list = (refs: readonly string[]): string => refs.join(', ');

/* ------------------------------------------------------------------------------------------------------------- Réponses */
export const ANSWER_YES = 'Oui, le statut suit la colonne';
export const ANSWER_NO = 'Non, le tableau reste un rangement';

/** Aperçu de « Oui » : les cartes qui rejoindront la colonne de leur statut. */
export const previewYes = (refs: readonly string[]): string =>
  refs.length === 0
    ? 'Avec « Oui », aucune carte ne change de colonne.'
    : `Avec « Oui », ${plural(refs.length, 'carte', 'cartes')} ${refs.length > 1 ? 'rejoindront la colonne de leur statut' : 'rejoindra la colonne de son statut'} : ${list(refs)}.`;
/** Aperçu de « Non » (retour) : les cartes qui reviennent dans la colonne où elles sont rangées. */
export const previewNo = (refs: readonly string[]): string =>
  refs.length === 0 ? 'Avec « Non », aucune carte ne change de colonne.' : `Avec « Non », les cartes reviennent dans la colonne où elles sont rangées : ${list(refs)}.`;

/* ------------------------------------------------------------------------------------------------------- Ligne du tableau */
export const FOLLOW_LINE_YES = 'Déplacer une carte change son statut';
export const FOLLOW_LINE_NO = 'Déplacer une carte ne change pas son statut (choix du chef de projet)';
export const CHANGE_BUTTON = 'Changer…';
/** « Pourquoi ? » en mode « Oui » (l'explication d'avant reste pour « Non »). */
export const MODE_FOLLOW_WHY =
  'Vous créez, nommez, déplacez et archivez les colonnes comme vous voulez. Les colonnes qui portent un statut de la méthode le suivent : déplacer une carte dans l’une d’elles change son statut, avec les mêmes conditions que dans la fiche, et l’avancement du projet, le tableau de bord et les rappels suivent. Une colonne que vous avez ajoutée ne fait que ranger. Les gestes groupés (déplacer toutes les cartes, trier, copier, règles des cartes) ne changent jamais un statut : une carte reste affichée dans la colonne de son statut.';
export const NO_STATUS_COLUMN_WHY = 'Aucune colonne de ce tableau ne correspond à un statut de la méthode : déplacer une carte ne fait que la ranger.';

/* --------------------------------------------------------------------------------------------------------- Fenêtre du choix */
export const DIALOG_TITLE = 'Déplacer une carte change-t-il son statut ?';
export const DIALOG_GROUPED =
  'Les gestes groupés (déplacer toutes les cartes, trier, copier, règles des cartes) ne changent jamais un statut : avec « Oui », une carte reste affichée dans la colonne de son statut.';
export const DIALOG_SAVE = 'Enregistrer';
export const DIALOG_CANCEL = 'Annuler';
export const choiceSaved = (follows: boolean): string =>
  follows ? 'Choix enregistré : déplacer une carte change désormais son statut.' : 'Choix enregistré : déplacer une carte ne change plus son statut.';
export const choiceFailed = (reason: string): string => `Le choix n’a pas été enregistré : ${reason}`;

/* ------------------------------------------------------------------------------------------- Dépôt : refus, commentaire, exception */
export const notPlanned = (ref: string, from: string, to: string, column: string = from): string =>
  `${ref} ne peut pas passer de « ${from} » à « ${to} » : la méthode ne prévoit pas ce passage. La carte reste dans « ${column} ».`;
export const refusedTitle = (ref: string, to: string): string => `${ref} ne peut pas passer à « ${to} » :`;
export const stays = (column: string): string => `La carte reste dans « ${column} ».`;
export const TRANSITION_CANCEL = 'Annuler';
export const TRANSITION_CLOSE = 'Fermer';
export const dialogTitle = (ref: string, to: string): string => `${ref} : passer à « ${to} »`;
/** Annonce d'un dépôt qui a changé le statut. */
export const statusMoved = (ref: string, stateLabel: string, position: number, total: number, column: string): string =>
  `${ref} passe à « ${stateLabel} » ; position ${position} sur ${total} dans « ${column} ».`;
/** Un automatisme a fait suivre un autre statut au même instant (D-603). */
export const statusRelayed = (ref: string, stateLabel: string): string => `${ref} passe à « ${stateLabel} », par un automatisme.`;
/** Carte modifiée ailleurs pendant que la personne écrivait son commentaire : elle vient d'être relue. */
export const CARD_CHANGED_CONFIRM = 'La carte a changé pendant votre saisie. Vérifiez-la, puis confirmez de nouveau.';
export const statusFailed = (ref: string, reason: string, column: string): string => `${ref} n’a pas changé de statut : ${reason} La carte reste dans « ${column} ».`;
export const statusNotPlaced = (ref: string, stateLabel: string, reason: string): string =>
  `${ref} passe à « ${stateLabel} » ; statut changé, mais la carte n’a pas pu être rangée : ${reason}`;

/* --------------------------------------------------------------------------------------- Gestes groupés en « Oui » (D-66) */
/** Cartes rangées par un geste groupé dans une colonne-statut d'un autre statut : elles gardent leur statut et paraissent dans sa colonne. */
export const groupedKept = (n: number, column: string): string =>
  `${plural(n, 'carte garde son statut', 'cartes gardent leur statut')} : ${n > 1 ? 'elles s’affichent dans la colonne de leur statut' : 'elle s’affiche dans la colonne de son statut'}, pas dans « ${column} ».`;
/** La même chose, avant d'écrire : dans la fenêtre qui choisit la colonne d'arrivée. */
export const groupedWillKeep = (n: number, column: string): string =>
  `${plural(n, 'carte a un autre statut que', 'cartes ont un autre statut que')} « ${cutColumnName(column)} » : ${n > 1 ? 'elles seront dans la colonne de leur statut' : 'elle sera dans la colonne de son statut'}. Pour changer un statut, glissez la carte.`;
