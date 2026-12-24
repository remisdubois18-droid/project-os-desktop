/** Texte d'une contrainte de date (D-555), le même dans la fiche, le planning et l'historique : « Commencer exactement le 04/01/2027 ». */
import { formatDateFr } from '../../../core/domain/dates';
import { CONSTRAINT_LABELS, constraintBreach, deadlineMissed, type TaskConstraint, type TaskScheduling } from '../../../core/domain/task-constraint';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { brokenBy, pastDeadline } from './gantt/gantt-messages';

export const constraintText = (c: TaskConstraint): string => (c.date === null ? CONSTRAINT_LABELS[c.type] : `${CONSTRAINT_LABELS[c.type]} ${formatDateFr(c.date)}`);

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
