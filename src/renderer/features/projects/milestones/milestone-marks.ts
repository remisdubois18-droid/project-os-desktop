/**
 * Jalons ponctuels dans les vues (chantier BAO-26, étape 2 ; UC-16). Un élément dont le type porte le trait `milestone` est
 * dessiné comme un point (losange) dans la frise et marqué « Jalon » sur sa pastille du calendrier. Seul le trait compte :
 * un type à seul rôle `date` sans le trait (réunion, décision datée) reste une barre, sans le mot. `isMilestoneType` du Gantt
 * n'est volontairement pas employée ici (elle retient aussi ces types-là).
 */
import type { MethodDefinition } from '../../../../core/contracts/method';
import { longDate } from '../../../../core/domain/board-print';
import { findType } from '../../../../core/domain/method-model';
import './milestones.css';

export const MILESTONE_WORD = 'Jalon';

/** Le type de l'élément porte-t-il le trait `milestone` ? */
export function isPointMilestone(def: MethodDefinition, typeKey: string): boolean {
  return findType(def, typeKey)?.traits.includes('milestone') ?? false;
}

/** Nom accessible d'un jalon dans la frise : « R-3 Mise en service, jalon le 12 mars 2027[, en retard] ». */
export function milestoneTimelineName(ref: string, title: string, date: string, late = false): string {
  return `${ref} ${title}, jalon le ${longDate(date) ?? date}${late ? ', en retard' : ''}`;
}

/** Infobulle d'un jalon dans la frise : « R-3 — Mise en service : jalon le 12 mars 2027 ». */
export function milestoneTimelineTitle(ref: string, title: string, date: string): string {
  return `${ref} — ${title} : jalon le ${longDate(date) ?? date}`;
}
