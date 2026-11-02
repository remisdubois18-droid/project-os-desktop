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

export const CHECKLIST_EMPTY = 'Aucune case. Une liste libre aide à suivre les étapes de l’action ; elle ne bloque aucun changement d’état et ne termine pas la carte.';
export const CHECKLIST_LIST_EMPTY = 'Aucune case dans cette liste.';
export const CHECKLIST_DELETED = 'Action supprimée : ses listes sont en lecture seule.';

export const NEW_CASE_PLACEHOLDER = 'Nouvelle case…';
/** Nom accessible du champ d'une nouvelle case : cite la liste quand il y en a plusieurs. */
export const newCaseLabel = (listTitle: string | null): string => (listTitle === null ? 'Nouvelle case' : `Nouvelle case dans la liste « ${listTitle} »`);
export const ADD_CASE = 'Ajouter';

export const NEW_LIST_LABEL = 'Titre de la nouvelle liste';
export const NEW_LIST_PLACEHOLDER = 'Titre de la nouvelle liste…';
export const ADD_LIST = 'Ajouter une liste';
export const LISTS_LIMIT = `Une carte porte au plus ${CHECKLIST_MAX_LISTS} listes.`;

export const listRenameButton = (title: string): string => `Renommer la liste « ${title} »`;
export const listRenameField = (title: string): string => `Nouveau titre de la liste « ${title} »`;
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
