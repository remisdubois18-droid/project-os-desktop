/**
 * Rappels des cartes du tableau (TL1B, UC-15, UC-16 ; D-69) : libellés, purs. Les nombres viennent de
 * `computeBoardCardReminders` ; les lignes réutilisent `lineMeta` et `lineRoute` du centre. Le second nombre n'est jamais
 * additionné à celui des rappels du projet. Aucun « (s) » : accords par `plural`.
 */
import { BOARD_LEAD_DAYS, type BoardLeadDays } from '../../../core/contracts/api/shell';
import type { BoardCardGroupKey, BoardCardReminders } from '../../../core/reminders/board-cards';
import type { ReminderLine } from '../../../core/reminders/compute';
import { badgeName } from './reminders-model';

export const BOARD_SECTION_LABEL = 'Cartes du tableau';
export const LEAD_LABEL = 'Me prévenir';

export const BOARD_GROUP_LABELS: Record<BoardCardGroupKey, string> = {
  overdue: 'En retard',
  soon: 'Échéance proche',
};

/** Avances proposées, dans l'ordre de la liste : « le jour même » à « 7 jours avant ». */
export const LEAD_LABELS: Record<BoardLeadDays, string> = {
  0: 'le jour même',
  1: '1 jour avant',
  3: '3 jours avant',
  7: '7 jours avant',
};
export const LEAD_CHOICES: readonly BoardLeadDays[] = BOARD_LEAD_DAYS;

/** « Cartes du tableau (2) ». */
export const boardSectionTitle = (n: number): string => `${BOARD_SECTION_LABEL} (${n})`;

/** « cartes du tableau : 2 » (ajouté au nom du bouton seulement quand N > 0). */
export const boardCountName = (n: number): string => `cartes du tableau : ${n}`;

/** Nom accessible du bouton : celui d'aujourd'hui, suffixé seulement quand il y a des cartes à regarder. */
export function boardBadgeName(total: number, boardTotal: number): string {
  return boardTotal > 0 ? `${badgeName(total)} ; ${boardCountName(boardTotal)}` : badgeName(total);
}

export interface BoardGroup {
  key: BoardCardGroupKey;
  label: string;
  lines: ReminderLine[];
}

/** Listes non vides, « En retard » puis « Échéance proche ». */
export function boardGroups(b: BoardCardReminders): BoardGroup[] {
  return b.groups.filter((g) => g.lines.length > 0).map((g) => ({ key: g.key, label: BOARD_GROUP_LABELS[g.key], lines: g.lines }));
}
