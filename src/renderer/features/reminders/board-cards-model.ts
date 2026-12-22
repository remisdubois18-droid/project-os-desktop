/**
 * Rappels des cartes du tableau (TL1B, UC-15, UC-16 ; D-69) : libellés, purs. Les nombres viennent de
 * `computeBoardCardReminders` ; les lignes réutilisent `lineMeta` et `lineRoute` du centre. Le second nombre n'est jamais
 * additionné à celui des rappels du projet. Aucun « (s) » : accords par `plural`.
 */
import { BOARD_LEAD_DAYS, type BoardLeadDays } from '../../../core/contracts/api/shell';
import { caseLateLabel, type BoardCardGroupKey, type BoardCardReminders, type CaseLine } from '../../../core/reminders/board-cards';
import type { ReminderLine } from '../../../core/reminders/compute';
import { badgeName } from './reminders-model';
import { formatDate } from '../../components/dates';

export const BOARD_SECTION_LABEL = 'Cartes du tableau';
export const LEAD_LABEL = 'Me prévenir';

/** Case de la notification des cartes du tableau (étape 3) et ses deux phrases d'information. */
export const BOARD_NOTIFICATION_LABEL = 'Notification des cartes du tableau';
export const BOARD_NOTIFICATION_NOTE =
  'Cette notification s’affiche une fois par jour, au lancement de l’application ou au passage de minuit si elle reste ouverte. Elle ne dit que des nombres, jamais le titre d’une carte.';
export const BOARD_NOTIFICATION_ONLY_NOTE = 'Elle est indépendante de la notification de bureau des rappels : le même jour, vous pouvez recevoir les deux.';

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

/** Groupe des cases en retard, dans « Cartes du tableau » (T7, étape 11 bis). */
export const CASE_GROUP_LABEL = 'Cases en retard';

/** « Projet · 2 cases en retard (la plus ancienne : 25 octobre 2026) » : jamais le texte d'une case. */
export function caseLineMeta(c: CaseLine): string {
  return [c.line.projectName, c.line.date ? `${caseLateLabel(c.late)} (la plus ancienne : ${formatDate(c.line.date)})` : caseLateLabel(c.late)].join(' · ');
}
