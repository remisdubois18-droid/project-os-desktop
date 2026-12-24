/**
 * « Pourquoi cette date ? » (D-555 ; UC-16), comme l'inspecteur de tâche de Microsoft Project : ce qui tient le début ou la fin d'une tâche. Noyau pur.
 *
 * Un prédécesseur **décide** de la date quand son lien n'a plus de marge (écart nul ou négatif, en jours de travail du calendrier du lien, la même règle
 * que le recalcul) ; avec une marge positive, il laisse ce nombre de jours. Rien ne tient la tâche : sa date a été choisie à la main.
 */
import { dependencyGap, type DependencyType, type TimedTask } from './link-timing';
import { constraintBreach, deadlineMissed, type TaskScheduling } from './task-constraint';
import type { WorkCalendar } from './workdays';

export interface DriverLink {
  ref: string;
  title: string;
  span: TimedTask | null;
  type: DependencyType;
  lag: number;
  /** Jours de travail du prédécesseur : un lien « fin → début, 0 jour » se compte sur eux ; absents, ceux de la tâche. */
  calendar?: WorkCalendar | null;
  /** Référence de la tâche parente qui porte le lien, quand il est hérité d'elle. */
  via?: string;
}
export interface DriverLine extends DriverLink {
  /** Jours de travail entre ce que le lien demande et la date de la tâche : 0 = il décide, négatif = il n'est pas tenu ; `null` : non calculé. */
  gap: number | null;
}
export interface DateDrivers {
  /** Prédécesseurs, celui qui décide d'abord. */
  links: DriverLine[];
  constraint: 'held' | 'early' | 'late' | null;
  deadlineMissed: boolean;
  /** Ni prédécesseur sans marge, ni contrainte : la date a été choisie. */
  chosen: boolean;
}

export function dateDrivers(a: { span: TimedTask; scheduling: TaskScheduling; links: readonly DriverLink[]; calendar: WorkCalendar | null }): DateDrivers {
  const links = a.links
    .map((l): DriverLine => ({ ...l, gap: a.calendar && l.span ? dependencyGap(l, l.span, l.calendar ?? a.calendar, a.span, a.calendar) : null }))
    .sort((x, y) => (x.gap ?? Infinity) - (y.gap ?? Infinity));
  const breach = constraintBreach(a.scheduling.constraint, a.span, a.calendar);
  return {
    links,
    constraint: a.scheduling.constraint ? (breach ?? 'held') : null,
    deadlineMissed: deadlineMissed(a.scheduling.deadline, a.span.end),
    chosen: a.scheduling.constraint === null && !links.some((l) => l.gap !== null && l.gap <= 0),
  };
}
