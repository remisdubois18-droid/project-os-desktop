/** Texte d'une contrainte de date (D-555), le même dans la fiche, le planning et l'historique : « Commencer exactement le 04/01/2027 ». */
import { constraintBreach, constraintWords, deadlineMissed, type TaskConstraint, type TaskScheduling } from '../../../core/domain/task-constraint';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { brokenBy, pastDeadline } from './gantt/gantt-messages';

export const constraintText = (c: TaskConstraint): string => constraintWords(c);

/**
 * Phrases à dire quand un geste donne à un élément les dates `span` : contrainte non tenue, date limite dépassée ; vide, rien à dire. `calendar` : jours de
 * travail de l'élément, `null` s'ils ne sont pas lus.
 */
export function limitWarnings(ref: string, s: TaskScheduling, span: { start: string; end: string }, calendar: WorkCalendar | null): string[] {
  const out: string[] = [];
  if (s.constraint && constraintBreach(s.constraint, span, calendar) !== null) out.push(brokenBy(ref, constraintText(s.constraint)));
  if (s.deadline !== null && deadlineMissed(s.deadline, span.end)) out.push(pastDeadline(ref, s.deadline));
  return out;
}
