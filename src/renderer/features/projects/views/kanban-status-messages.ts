/**
 * Textes du choix « déplacer une carte change son statut » (tranche l3-6, D-293 Q28) : bandeau de la première utilisation, ligne du
 * tableau, fenêtre du choix, refus, commentaire et exception justifiée d'un dépôt. Français clair, sans jargon interne (ni « workflow »,
 * « transition », « rang », « clé », « identifiant »…), pluriels par `plural`, jamais « (s) ».
 */
import { plural } from '../../../components/text';

const list = (refs: readonly string[]): string => refs.join(', ');

/* ------------------------------------------------------------------------------------------- Bandeau de la première utilisation */
export const QUESTION_TITLE = 'Le tableau et le statut des cartes';
export const QUESTION_TEXT = 'Déplacer une carte doit-il changer le statut de l’action et l’avancement du projet ?';
export const QUESTION_HELP = 'Votre réponse vaut pour tout le projet ; vous pourrez la changer ensuite depuis la ligne du tableau.';
export const ANSWER_YES = 'Oui, le statut suit la colonne';
export const ANSWER_NO = 'Non, le tableau reste un rangement';
export const ANSWER_LATER = 'Plus tard';

/** Aperçu de « Oui » : les cartes qui rejoindront la colonne de leur statut. */
export const previewYes = (refs: readonly string[]): string =>
  refs.length === 0
    ? 'Avec « Oui », aucune carte ne change de colonne.'
    : `Avec « Oui », ${plural(refs.length, 'carte', 'cartes')} ${refs.length > 1 ? 'rejoindront la colonne de leur statut' : 'rejoindra la colonne de son statut'} : ${list(refs)}.`;
/** Aperçu de « Non » (retour) : les cartes qui reviennent dans la colonne où elles sont rangées. */
export const previewNo = (refs: readonly string[]): string =>
  refs.length === 0 ? 'Avec « Non », aucune carte ne change de colonne.' : `Avec « Non », les cartes reviennent dans la colonne où elles sont rangées : ${list(refs)}.`;

/* ------------------------------------------------------------------------------------------------------- Ligne du tableau */
export const FOLLOW_LINE_YES = 'Déplacer une carte change son statut (choix du chef de projet)';
export const FOLLOW_LINE_NO = 'Déplacer une carte ne change pas son statut (choix du chef de projet)';
export const FOLLOW_LINE_WAIT = 'Déplacer une carte ne change pas son statut : le chef de projet n’a pas encore choisi';
export const CHANGE_BUTTON = 'Changer…';
/** « Pourquoi ? » en mode « Oui » (l'explication d'avant reste pour « Non »). */
export const MODE_FOLLOW_WHY =
  'Vous créez, nommez, déplacez et archivez les colonnes comme vous voulez. Les colonnes qui portent un statut de la méthode le suivent : déplacer une carte dans l’une d’elles change son statut, avec les mêmes conditions que dans la fiche, et l’avancement du projet, le tableau de bord et les rappels suivent. Une colonne que vous avez ajoutée ne fait que ranger. Les gestes groupés (déplacer toutes les cartes, trier, copier, règles automatiques) ne changent jamais un statut : une carte reste affichée dans la colonne de son statut.';
export const NO_STATUS_COLUMN_WHY = 'Aucune colonne de ce tableau ne correspond à un statut de la méthode : déplacer une carte ne fait que la ranger.';

/* --------------------------------------------------------------------------------------------------------- Fenêtre du choix */
export const DIALOG_TITLE = 'Déplacer une carte change-t-il son statut ?';
export const DIALOG_GROUPED =
  'Les gestes groupés (déplacer toutes les cartes, trier, copier, règles automatiques) ne changent jamais un statut : avec « Oui », une carte reste affichée dans la colonne de son statut.';
export const DIALOG_SAVE = 'Enregistrer';
export const DIALOG_CANCEL = 'Annuler';
export const choiceSaved = (follows: boolean): string =>
  follows ? 'Choix enregistré : déplacer une carte change désormais son statut.' : 'Choix enregistré : déplacer une carte ne change plus son statut.';
export const choiceFailed = (reason: string): string => `Le choix n’a pas été enregistré : ${reason}`;
export const LATER_SAID = 'La question vous sera reposée à la prochaine ouverture du projet.';

/* ------------------------------------------------------------------------------------------- Dépôt : refus, commentaire, exception */
export const notPlanned = (ref: string, from: string, to: string, column: string = from): string =>
  `${ref} ne peut pas passer de « ${from} » à « ${to} » : la méthode ne prévoit pas ce passage. La carte reste dans « ${column} ».`;
export const refusedTitle = (ref: string, to: string): string => `${ref} ne peut pas passer à « ${to} » :`;
export const stays = (column: string): string => `La carte reste dans « ${column} ».`;
export const DEROGATE_BUTTON = 'Exception justifiée…';
export const commentLabel = (optionLabel: string): string => `Commentaire pour « ${optionLabel} »`;
export const derogationLabel = (optionLabel: string): string => `Motif de l’exception justifiée (« ${optionLabel} »)`;
export const DEROGATION_HINT = 'L’exception justifiée et les conditions non remplies seront tracées dans l’historique.';
export const SUBMIT_COMMENT = 'Confirmer';
export const SUBMIT_DEROGATION = 'Passer avec une exception justifiée';
export const TRANSITION_CANCEL = 'Annuler';
export const TRANSITION_CLOSE = 'Fermer';
export const dialogTitle = (ref: string, to: string): string => `${ref} : passer à « ${to} »`;
/** Annonce d'un dépôt qui a changé le statut. */
export const statusMoved = (ref: string, stateLabel: string, position: number, total: number, column: string): string =>
  `${ref} passe à « ${stateLabel} » ; position ${position} sur ${total} dans « ${column} ».`;
export const statusFailed = (ref: string, reason: string, column: string): string => `${ref} n’a pas changé de statut : ${reason} La carte reste dans « ${column} ».`;
export const statusNotPlaced = (reason: string): string => `Statut changé ; la carte n’a pas pu être rangée : ${reason}`;
