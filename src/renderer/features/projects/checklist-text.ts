/**
 * Textes des listes à cocher d'une carte (T7a) : français clair, sans jargon interne ; fonctions pures, essayées sans écran
 * (`tests/unit-web/t7-textes.test.ts`). Les pluriels passent par `plural` de l'interface. Les bornes viennent du noyau.
 */
import { CHECKLIST_LIST_TITLE_MAX, CHECKLIST_MAX_LISTS, DEFAULT_LIST_TITLE, progressBadge } from '../../../core/domain/checklist-lists';
import { plural } from '../../components/text';

export const CHECKLIST_TITLE = 'Liste à cocher';
export const CHECKLIST_LIST_TITLE_MAX_LENGTH = CHECKLIST_LIST_TITLE_MAX;
export const CHECKLIST_DEFAULT_TITLE = DEFAULT_LIST_TITLE;

/** Compteur d'une liste ou de la carte : « 2/5 », ou « Aucune case » quand elle est vide. */
export const checklistCounter = (c: { done: number; total: number }): string => (c.total === 0 ? 'Aucune case' : `${c.done}/${c.total}`);

/** Repère de la carte du tableau : « Cases 2/5 » ; rien quand la carte n'a pas de case. */
export const cardCasesBadge = (c: { done: number; total: number }): string | null => progressBadge(c.done, c.total);

/** Liste vide : une phrase visible, l'explication repliée derrière « Pourquoi ? » (reste de UX-N08). */
export const CHECKLIST_EMPTY_LEAD = 'Aucune case.';
export const CHECKLIST_EMPTY_WHY = 'Une liste libre aide à suivre les étapes de l’action ; elle ne bloque aucun changement d’état et ne termine pas l’élément.';
export const CHECKLIST_EMPTY_TOGGLE = 'Pourquoi ?';
export const CHECKLIST_EMPTY = `${CHECKLIST_EMPTY_LEAD} ${CHECKLIST_EMPTY_WHY}`;
export const CHECKLIST_LIST_EMPTY = 'Aucune case dans cette liste.';
export const CHECKLIST_DELETED = 'Action supprimée : ses listes sont en lecture seule.';

export const NEW_CASE_PLACEHOLDER = 'Nouvelle case…';
/** Nom accessible du champ d'une nouvelle case : cite la liste quand il y en a plusieurs. */
export const newCaseLabel = (listTitle: string | null): string => (listTitle === null ? 'Nouvelle case' : `Nouvelle case dans la liste « ${listTitle} »`);
/** Dites par le bouton indisponible tant que le champ est vide (DSA-21). */
export const ADD_CASE_WAIT = 'Écrivez d’abord le texte de la case.';
export const ADD_LIST_WAIT = 'Écrivez d’abord le titre de la liste.';
export const ADD_CASE = 'Ajouter';

export const NEW_LIST_LABEL = 'Nom de la nouvelle liste';
export const NEW_LIST_PLACEHOLDER = 'Ajouter une liste : son nom…';
export const ADD_LIST = 'Créer la liste';
export const LISTS_LIMIT = `Une carte porte au plus ${CHECKLIST_MAX_LISTS} listes.`;

export const listRenameButton = (title: string): string => `Renommer la liste « ${title} »`;
export const listRenameField = (title: string): string => `Nouveau nom de la liste « ${title} »`;
export const listMoveUp = (title: string): string => `Monter la liste « ${title} »`;
export const listMoveDown = (title: string): string => `Descendre la liste « ${title} »`;
export const listRemoveButton = (title: string): string => `Retirer la liste « ${title} »`;
export const LIST_SAVE = 'Enregistrer';
export const LIST_CANCEL = 'Annuler';

/** Confirmation avant de retirer une liste : dit le nombre de cases qui partent avec elle. */
export function listRemoveAsk(title: string, cases: number): string {
  return cases === 0
    ? `Retirer la liste « ${title} » ? Elle est vide.`
    : `Retirer la liste « ${title} » ? ${plural(cases, 'case sera retirée', 'cases seront retirées')} avec elle ; leur texte reste lisible dans le Journal.`;
}
export const listRemoveConfirm = (title: string): string => `Confirmer le retrait de la liste « ${title} »`;

export const caseRenameButton = (text: string): string => `Renommer la case « ${text} »`;
export const caseMoveUp = (text: string): string => `Monter la case « ${text} »`;
export const caseMoveDown = (text: string): string => `Descendre la case « ${text} »`;
export const caseRemoveButton = (text: string): string => `Retirer la case « ${text} »`;
export const caseCheckbox = (text: string): string => `Case « ${text} »`;

/* ------------------------------------------------------------------------------------------------ T7b : la case se précise */

export const CASE_WHO_LABEL = 'Responsable';
export const CASE_DUE_LABEL = 'Pour le';
export const caseWhoField = (text: string): string => `Responsable de la case « ${text} »`;
export const caseDueField = (text: string): string => `Échéance de la case « ${text} »`;
export const CASE_LATE = 'En retard';
export const CASE_DETAILS_SAVED = 'Case enregistrée.';

/** Repère de la carte du tableau : « 1 case en retard », « 2 cases en retard » ; rien à zéro. */
export const cardLateBadge = (n: number): string | null => (n <= 0 ? null : `${plural(n, 'case', 'cases')} en retard`);

export const CONVERT_BUTTON = 'Créer une carte';
export const convertButtonName = (text: string): string => `Créer une carte depuis la case « ${text} »`;
export const CONVERT_TITLE = 'Créer une carte';
export const CONVERT_CONFIRM = 'Créer la carte';
export const CONVERT_CANCEL = 'Annuler';
export const CONVERT_BUSY = 'Création en cours…';
/** Carte créée depuis la case : la référence quand elle se lit, sinon le texte neutre. */
export const convertedWith = (ref: string): string => `Carte créée : ${ref}`;
export const CONVERTED_NEUTRAL = 'Carte créée';
export const convertedOpen = (ref: string): string => `Ouvrir la carte ${ref}`;
export const CONVERT_OPEN = 'Ouvrir';

export const convertTitleLine = (title: string): string => `Titre de la carte : « ${title} »`;
export const convertColumnLine = (column: string | null): string => (column === null ? 'La carte arrivera dans le tableau, sous la carte d’origine.' : `La carte sera rangée sous la carte d’origine, dans la colonne « ${column} ».`);
export const CONVERT_NO_PLACE = 'La carte ne sera pas rangée dans un tableau : elle arrivera là où arrive une carte nouvelle.';
export const convertDueLine = (date: string): string => `L’échéance de la case est reprise : ${date}.`;
export const CONVERT_DUE_NONE = 'Le type de cette carte n’a pas de date : l’échéance de la case n’est pas reprise.';
export const CONVERT_ASSIGNEE_NONE = 'Le type de cette carte n’a pas de responsable : le responsable de la case n’est pas repris.';
export const CONVERT_LATE_COUNT = 'Cette carte comptera comme en retard au cockpit.';
export const CONVERT_LATE_REMINDER = 'Cette carte entrera dans le groupe « Cartes du tableau » des rappels, en retard.';
export const CONVERT_KEEPS = 'La case reste telle quelle, non cochée : elle affichera la référence de la carte créée. Rien d’autre n’est copié.';
export const CONVERT_NOT_ATOMIC = 'Trois gestes se suivent, l’un après l’autre : si l’un échoue, les précédents restent faits et la phrase le dit. Il n’y a pas d’« Annuler ».';
export const convertLimit = (column: string, count: number, limit: number): string => `La colonne « ${column} » aura ${plural(count, 'carte', 'cartes')} pour une limite de ${limit} : la carte y sera rangée quand même.`;
export const convertMissing = (what: string[]): string => `Vous ne pouvez pas créer de carte depuis une case : il vous manque le droit de ${what.join(', ')}.`;

export const CONVERT_DONE_PLACED = 'Carte créée sous la carte d’origine, et notée sur la case.';
export const convertDoneAt = (ref: string): string => `Carte créée : ${ref}, notée sur la case.`;
export function convertOutcome(r: { itemRef: string | null; placed: boolean; marked: boolean; failures: { stage: string; message: string }[] }): string {
  // Création refusée, ou lot annulé (D-314 : la case n'a pas pu être notée) : rien n'est écrit, la cause qui compte est dite.
  if (r.itemRef === null) return `La carte n’a pas été créée : ${(r.failures.find((f) => f.stage !== 'place') ?? r.failures[0])?.message ?? 'échec inattendu'}`;
  const parts: string[] = [];
  const mark = r.failures.find((f) => f.stage === 'mark');
  const place = r.failures.find((f) => f.stage === 'place');
  if (!mark && !place) return convertDoneAt(r.itemRef);
  parts.push(`La carte ${r.itemRef} a été créée.`);
  if (place) parts.push(`Elle n’a pas été rangée sous la carte d’origine (${place.message}) : elle est là où arrive une carte nouvelle.`);
  if (mark) parts.push(`La case ne porte pas sa référence (${mark.message}) : la carte existe, rien n’est perdu, mais la case peut encore être convertie.`);
  return parts.join(' ');
}
