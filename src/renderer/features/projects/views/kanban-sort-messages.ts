/**
 * Textes du tri d'une colonne du tableau Kanban (T6b, UC-16, UC-37) : une seule source, en français clair, sans jargon. Trier **range
 * vraiment** les cartes (D-106) et « Annuler » rétablit l'ordre d'avant. Un nom de colonne cité est coupé par `cutColumnName` (idempotent).
 */
import { cutColumnName } from '../../../../core/domain/board';
import { columnSortedSummary, type SortCriterion, type SortKind } from '../../../../core/domain/board-sort';
import { plural } from '../../../components/text';

export const SORT_ENTRY = 'Trier…';
export const sortTitle = (column: string): string => `Trier la colonne « ${cutColumnName(column)} »`;
export const SORT_FIELD = 'Ranger les cartes';

export const SORT_LABEL: Record<SortKind, string> = {
  title: 'Par titre',
  due: 'Par échéance',
  newest: 'Par date de création, la plus récente d’abord',
  oldest: 'Par date de création, la plus ancienne d’abord',
};
export const SORT_SUBMIT = 'Trier';
export const SORT_CANCEL = 'Annuler';
/** Raison dite d'un critère inactif. */
export const SORT_NO_DUE = 'Aucune carte de cette colonne n’a d’échéance.';

export const SORT_CONDITION_IGNORED = 'La condition de la vue est ignorée : toutes les cartes de la colonne sont triées.';
export const SORT_FILTER_IGNORED = 'Le filtre est ignoré : toutes les cartes de la colonne sont triées.';
export const SORT_ARCHIVED_STAY = 'Les cartes archivées ne sont pas déplacées.';
export const SORT_AFTER = 'Après le tri, vous pouvez toujours glisser une carte à la main.';
export const SORT_ALREADY = 'Les cartes de cette colonne sont déjà dans cet ordre.';

/** Message qui suit un tri (région « status ») : la phrase du Journal, puis « Annuler ». */
export const SORT_BAR = 'Colonne triée';
export const SORT_UNDO = 'Annuler';
export const SORT_BAR_CLOSE = 'Fermer ce message';
export const sortedAnnouncement = (column: string, criterion: SortCriterion): string => `${columnSortedSummary(column, criterion)}.`;
export const sortBarText = (column: string, criterion: SortCriterion): string => `${sortedAnnouncement(column, criterion)} ${SORT_UNDO}`;
export const undoSortName = (column: string): string => `Annuler le tri de la colonne « ${cutColumnName(column)} »`;

export const sortFailed = (column: string, reason: string): string => `La colonne « ${cutColumnName(column)} » n’a pas été triée : ${reason}`;
/** Annulation faite ; les cartes qui ne sont plus dans la colonne ne sont pas remises, et la phrase le dit. */
export const undoDone = (column: string, skipped: number): string =>
  `Ordre d’avant rétabli dans la colonne « ${cutColumnName(column)} ».${skipped > 0 ? ` ${plural(skipped, 'carte n’est plus dans la colonne : elle n’a pas été remise', 'cartes ne sont plus dans la colonne : elles n’ont pas été remises')}.` : ''}`;
/** Plus aucune carte du tri dans la colonne : déplacées, archivées ou supprimées depuis. */
export const sortGone = (column: string): string => `aucune des cartes triées n’est encore dans la colonne « ${cutColumnName(column)} ».`;
export const undoFailed = (reason: string): string => `Rien n’a été annulé : ${reason}`;
