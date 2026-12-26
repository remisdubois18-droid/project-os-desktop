/** Durée conseillée d'un statut (D-632) : un repère, jamais un blocage. */
import type { WorkflowStateDef } from '../contracts/method';
import { plural } from './text';

/** Vrai quand un élément encore ouvert est resté plus longtemps que conseillé dans ce statut. */
export const staysTooLong = (state: Pick<WorkflowStateDef, 'category' | 'maxDays'> | undefined, days: number | null | undefined): boolean =>
  !!state?.maxDays && state.category !== 'done' && state.category !== 'cancelled' && days !== null && days !== undefined && days > state.maxDays;

/** « Dans ce statut depuis 9 jours, 5 jours conseillés ». */
export function stayText(days: number, maxDays: number | undefined): string {
  const since = days === 0 ? 'Dans ce statut depuis aujourd’hui' : `Dans ce statut depuis ${plural(days, 'jour', 'jours')}`;
  return maxDays ? `${since}, ${plural(maxDays, 'jour conseillé', 'jours conseillés')}` : since;
}
