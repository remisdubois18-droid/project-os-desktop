/**
 * Jalons ponctuels dans les vues (chantier BAO-26, étape 2 ; UC-16). Un élément dont le type porte le trait `milestone` est
 * dessiné comme un point (losange) dans la frise et marqué « Jalon » sur sa pastille du calendrier. Seul le trait compte :
 * un type à seul rôle `date` sans le trait (réunion, décision datée) reste une barre, sans le mot. `isMilestoneType` du Gantt
 * n'est volontairement pas employée ici (elle retient aussi ces types-là).
 *
 * Jalon posé un jour non travaillé (tranche jalon-ferme, CH-390 ; S07-c) : la frise le dit comme « Mon travail » (« tombe un jour non
 * travaillé », `reminderWork(...).off` = `!isWorkday`). L'écran ne calcule aucun jour : il lit les jours que la partie locale de
 * l'application a rendus pour l'élément (`planning.workdays`, jours de la personne responsable, sinon de l'équipe, `barDays`). Un jour y
 * est « non travaillé » en entier (`part: 'day'`) exactement quand `isWorkday` est faux (aucune demi-journée travaillée) : même règle.
 * La date n'est jamais déplacée (D-136 (4)).
 */
import type { MethodDefinition } from '../../../../core/contracts/method';
import { longDate } from '../../../../core/domain/board-print';
import { findType } from '../../../../core/domain/method-model';
import type { BarDays } from '../../../../core/domain/workday-spans';
import './milestones.css';

export const MILESTONE_WORD = 'Jalon';
/** Mot visible devant le titre d'un jalon posé un jour non travaillé (frise). */
export const MILESTONE_OFF_WORD = 'Jour non travaillé';
const OFF_PHRASE = 'jour non travaillé';

/** Le type de l'élément porte-t-il le trait `milestone` ? */
export function isPointMilestone(def: MethodDefinition, typeKey: string): boolean {
  return findType(def, typeKey)?.traits.includes('milestone') ?? false;
}

/**
 * Le jalon tombe-t-il un jour non travaillé ? `bar` : jours rendus par la partie locale pour cet élément (`barDays`) ; `null` (jours non
 * lus, droit refusé, échec, élément absent de la réponse) : `false`, rien n'est dit (l'écran ne devine jamais).
 */
export function milestoneOffDay(bar: BarDays | null, date: string): boolean {
  return bar !== null && bar.off.some((s) => s.part === 'day' && s.from <= date && date <= s.to);
}

/** Nom accessible d'un jalon dans la frise : « R-3 Mise en service, jalon le 12 mars 2027[, jour non travaillé][, en retard] ». */
export function milestoneTimelineName(ref: string, title: string, date: string, late = false, off = false): string {
  return `${ref} ${title}, jalon le ${longDate(date) ?? date}${off ? `, ${OFF_PHRASE}` : ''}${late ? ', en retard' : ''}`;
}

/** Infobulle d'un jalon dans la frise : « R-3 — Mise en service : jalon le 12 mars 2027[, jour non travaillé] ». */
export function milestoneTimelineTitle(ref: string, title: string, date: string, off = false): string {
  return `${ref} — ${title} : jalon le ${longDate(date) ?? date}${off ? `, ${OFF_PHRASE}` : ''}`;
}
