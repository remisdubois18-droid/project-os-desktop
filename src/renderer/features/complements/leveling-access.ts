/**
 * Droits et mention de l'onglet « Lissage » (BAO-26, relance 1 de l'étape 4, D-274) : choix purs, sans lecture.
 *
 * - `levelingAccess` : le lissage ne calcule et ne montre des propositions que si le compte peut modifier **tous** les éléments du projet (droit
 *   `items.update` entier), hors copie et projet clos ; sinon la phrase qui dit pourquoi (m3, m4 ; règle des fuites, D-267).
 * - `levelMentionOf` : mention d'une ligne calculée sur les jours de l'équipe faute de lire ceux de la personne responsable ; même règle que les
 *   échéances et le Gantt (`dueDaysFrom` de `views/automation-run.ts`, droit `workcal.people`, D-136 Q2), jamais recopiée.
 */
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { LEVEL_TEAM_MENTION } from '../../../core/leveling/messages';
import { dueDaysFrom } from '../projects/views/automation-run';
import { readOnlySentence } from './leveling-messages';

export type ItemsUpdatePermission = 'yes' | 'partial' | 'no';

/** `permission` absent : droit pas encore lu (rien n'est proposé, aucune phrase encore). */
export function levelingAccess(copy: boolean, writable: boolean, permission: ItemsUpdatePermission | undefined): { can: boolean; sentence: string | null } {
  if (!copy && writable && permission === undefined) return { can: false, sentence: null };
  if (!copy && writable && permission === 'yes') return { can: true, sentence: null };
  return { can: false, sentence: readOnlySentence(copy, writable, permission ?? 'no') };
}

/** Ce que l'écran a lu : calendriers, droit `workcal.people`, nom de la personne de l'écran. */
export interface LevelDaysRead {
  calendars: WorkcalCalendars;
  readsPeople: boolean;
  me: string;
}

export function levelMentionOf(assignee: string | null | undefined, read: LevelDaysRead, today: string): string | null {
  const name = (assignee ?? '').trim();
  if (name === '') return null;
  return dueDaysFrom(read, today)(name).ok ? null : LEVEL_TEAM_MENTION;
}
