/** Textes du Calendrier (T8, UC-16) : semaine, mode, « +N autres » et fenêtre du jour. Mots simples, accord au nombre. */
import { formatDateFr } from '../../../../core/domain/dates';
import { plural } from '../../../components/text';

export const MODE_GROUP = 'Affichage du calendrier';
export const MODE_MONTH = 'Mois';
export const MODE_WEEK = 'Semaine';
export const MODE_LIST = 'Liste';
export const LIST_EMPTY = 'Rien à cette date ce mois-ci.';
/** Groupe des éléments en cours pendant le mois montré, qui finissent plus tard : « En cours, fin après février 2027 ». */
export const laterTitle = (monthName: string): string => `En cours, fin après ${monthName}`;
/** Pastille d'une tâche sans échéance, dont le début ne se change pas ici (D-558). */
export const START_FIXED = 'Cet élément n’a qu’un début : changez-le dans le Gantt ou dans sa fiche.';
export const ADD_FIELD = 'Titre du nouvel élément';
export const ADD_TYPE = 'Type du nouvel élément';
export const addName = (dayName: string): string => `Ajouter le ${dayName}`;
export const OFF_DAY = 'jour non travaillé';
/** « Nadia Benali ne travaille pas ; Julien Morel ne travaille pas une partie du jour ». */
export const absentText = (absent: readonly { name: string; part: boolean }[]): string => absent.map((a) => `${a.name} ne travaille pas${a.part ? ' une partie du jour' : ''}`).join(' ; ');
export const announceAdded = (ref: string, dayName: string): string => `${ref} ajouté le ${dayName}.`;
export const PREVIOUS_MONTH = 'Mois précédent';
export const NEXT_MONTH = 'Mois suivant';
export const PREVIOUS_WEEK = 'Semaine précédente';
export const NEXT_WEEK = 'Semaine suivante';
export const TODAY_BUTTON = 'Aujourd’hui';
export const DAY_NAMES = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

/** Ajout sur les jours que la souris a parcourus (D-1387). */
export const periodText = (start: string, end: string): string => `du ${formatDateFr(start)} au ${formatDateFr(end)}`;
export const announceAddedRange = (ref: string, start: string, end: string): string => `${ref} ajouté ${periodText(start, end)}.`;
export const NO_RANGE_TYPE = 'Aucun élément d’ici ne dure plusieurs jours. Ajoutez-le avec le bouton « + » d’un jour.';
export const ADD_PROJECT = 'Projet du nouvel élément';

/** Texte visible du bouton : « +3 autres ». */
export function moreText(hidden: number): string {
  return `+${plural(hidden, 'autre', 'autres')}`;
}

/** Nom accessible du bouton (contient le texte visible) : « +3 autres, jeudi 5 novembre ». */
export function moreName(hidden: number, dayName: string): string {
  return `${moreText(hidden)}, ${dayName}`;
}

/** Titre de la fenêtre : « Jeudi 5 novembre : 7 éléments ». */
export function dialogTitle(dayName: string, count: number): string {
  return `${dayName.charAt(0).toUpperCase()}${dayName.slice(1)} : ${plural(count, 'élément', 'éléments', 'Aucun élément')}`;
}

/** En-tête d'une colonne de la semaine : « lun. 2 ». */
export function weekHeader(shortName: string, dayOfMonth: number): string {
  return `${shortName} ${dayOfMonth}`;
}

export const LATE_WORD = 'En retard';
