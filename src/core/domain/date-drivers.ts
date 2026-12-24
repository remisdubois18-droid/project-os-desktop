/**
 * « Pourquoi cette date ? » (D-555 ; UC-16), comme l'inspecteur de tâche de Microsoft Project : ce qui tient le début ou la fin d'une tâche. Noyau pur.
 *
 * Un prédécesseur **décide** de la date quand son lien n'a plus de marge (écart nul ou négatif, en jours de travail du calendrier du lien, la même règle
 * que le recalcul) ; avec une marge positive, il laisse ce nombre de jours. Rien ne tient la tâche : sa date a été choisie à la main. Un lien dont
 * l'écart est inconnu (dates ou jours de travail non lus) empêche de le conclure ; un prédécesseur supprimé, annulé ou sans dates ne tient rien.
 */
import { dependencyGap, type DependencyType, type TimedTask } from './link-timing';
import { constraintBreach, deadlineMissed, type TaskScheduling } from './task-constraint';
import type { WorkCalendar } from './workdays';

export interface DriverLink {
  /** Vide avec le titre : l'élément d'un autre projet n'a pas pu être lu. */
  ref: string;
  title: string;
  /** Nom de son projet, quand ce n'est pas celui de la tâche. */
  project?: string;
  span: TimedTask | null;
  /** Lien qui ne compte pas : prédécesseur supprimé ou annulé ; ou `unread` : non consultable ici, ses dates sont inconnues. */
  out?: 'deleted' | 'cancelled' | 'unread';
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
  /** Tenue, ou tâche placée avant (`early`) ou après (`late`) ce que la contrainte demande ; « le plus tard possible » : `LatestPlace` si elle n'y est pas. */
  constraint: 'held' | 'early' | 'late' | LatestPlace | null;
  deadlineMissed: boolean;
  /** Ni prédécesseur sans marge ou inconnu, ni contrainte : la date a été choisie. */
  chosen: boolean;
}

/**
 * « Le plus tard possible » n'a pas de date à comparer : seul le recalcul dit où la tâche irait. `idle` : il ne la déplace pas (commencée, finie ou
 * annulée) ; `unknown` : calcul impossible.
 */
export type LatestPlace = { start: string; end: string } | 'idle' | 'unknown';

function constraintState(c: TaskScheduling['constraint'], span: TimedTask, calendar: WorkCalendar | null, latest: LatestPlace): DateDrivers['constraint'] {
  if (c === null) return null;
  if (c.type !== 'alap') return constraintBreach(c, span, calendar) ?? 'held';
  return typeof latest === 'object' && latest.start === span.start && latest.end === span.end ? 'held' : latest;
}

export function dateDrivers(a: { span: TimedTask; scheduling: TaskScheduling; links: readonly DriverLink[]; calendar: WorkCalendar | null; latest?: LatestPlace }): DateDrivers {
  const links = a.links
    .map((l): DriverLine => ({ ...l, gap: a.calendar && l.span ? dependencyGap(l, l.span, l.calendar ?? a.calendar, a.span, a.calendar) : null }))
    .sort((x, y) => (x.gap ?? Infinity) - (y.gap ?? Infinity));
  /** Laisse la tâche libre : une marge, ou rien à compter (supprimé, annulé, sans dates). */
  const free = (l: DriverLine): boolean => (l.gap === null ? l.span === null && l.out !== 'unread' : l.gap > 0);
  return {
    links,
    constraint: constraintState(a.scheduling.constraint, a.span, a.calendar, a.latest ?? 'unknown'),
    deadlineMissed: deadlineMissed(a.scheduling.deadline, a.span.end),
    chosen: a.scheduling.constraint === null && links.every(free),
  };
}
