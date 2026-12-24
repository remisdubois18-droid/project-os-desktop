/**
 * Plan de l'équipe (D-558 ; UC-16, UC-21) : une ligne par personne, ses tâches dans le temps, ses jours pris et ses jours libres. Noyau pur.
 *
 * Aucune charge n'est à régler dans la méthode : un jour est « pris » dès qu'une tâche ouverte le couvre et que la personne travaille ce jour-là.
 * Plusieurs tâches le même jour sont comptées et montrées, jamais jugées : une tâche peut ne demander qu'une heure.
 */
import { calendarFor, normalizeName, type WorkcalCalendars } from './workcal-resolve';
import { workParts, type WorkCalendar } from './workdays';

export interface TeamTask {
  id: string;
  person: string | null;
  start: string;
  end: string;
  /** Terminée ou annulée : dessinée, jamais comptée. */
  closed: boolean;
}
export interface TeamDay {
  iso: string;
  /** Jour non travaillé par la personne : journée, demi-journée, ou `null`. */
  off: 'full' | 'half' | null;
  /** Absence de la personne un jour où l'équipe travaille. */
  absent: boolean;
  /** Tâches ouvertes ce jour-là ; 0 un jour non travaillé. */
  count: number;
}
export interface TeamRow<T extends TeamTask> {
  person: string | null;
  days: TeamDay[];
  /** Tâches qui touchent la période, avec leur ligne (0 en haut). */
  bars: { task: T; lane: number }[];
  lanes: number;
  /** Jours travaillés de la période, jours pris, jours à plusieurs tâches. */
  worked: number;
  busy: number;
  several: number;
}

const byName = (a: string, b: string): number => a.localeCompare(b, 'fr', { sensitivity: 'base' });

/**
 * Lignes du plan pour les jours `isos` (rangés). `people` : personnes à montrer même sans tâche. « Sans responsable » vient en premier, s'il y en a.
 * `calendars` : `null` si les jours de travail ne sont pas lus ; du lundi au vendredi est alors compté.
 */
export function teamPlan<T extends TeamTask>(isos: readonly string[], tasks: readonly T[], people: readonly string[], calendars: WorkcalCalendars | null): TeamRow<T>[] {
  const from = isos[0]!;
  const to = isos[isos.length - 1]!;
  const source: WorkcalCalendars = calendars ?? { team: null, people: [], project: null };
  const team = calendarFor(null, source).calendar;
  const groups = new Map<string, T[]>();
  for (const p of people) if (normalizeName(p)) groups.set(normalizeName(p), []);
  for (const t of tasks) {
    const name = normalizeName(t.person);
    const known = groups.get(name);
    if (known) known.push(t);
    else if (name !== '' || (t.start <= to && t.end >= from)) groups.set(name, [t]);
  }
  return [...groups.keys()]
    .sort((a, b) => (a === '' ? -1 : b === '' ? 1 : byName(a, b)))
    .map((name) => row(name || null, isos, groups.get(name)!, name ? calendarFor(name, source).calendar : team, team));
}

function row<T extends TeamTask>(person: string | null, isos: readonly string[], tasks: readonly T[], own: WorkCalendar, team: WorkCalendar): TeamRow<T> {
  const from = isos[0]!;
  const to = isos[isos.length - 1]!;
  const shown = tasks.filter((t) => t.start <= to && t.end >= from).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.end > b.end ? -1 : a.end < b.end ? 1 : a.id < b.id ? -1 : 1));
  const until: string[] = [];
  const bars = shown.map((task) => {
    let lane = until.findIndex((end) => end < task.start);
    if (lane < 0) lane = until.length;
    until[lane] = task.end;
    return { task, lane };
  });
  const days = isos.map((iso): TeamDay => {
    const mine = workParts(own, iso);
    const theirs = workParts(team, iso);
    const off = mine.am && mine.pm ? null : mine.am || mine.pm ? 'half' : 'full';
    return { iso, off, absent: off === 'full' && (theirs.am || theirs.pm), count: off === 'full' ? 0 : shown.filter((t) => !t.closed && t.start <= iso && iso <= t.end).length };
  });
  return {
    person,
    days,
    bars,
    lanes: until.length,
    worked: days.filter((d) => d.off !== 'full').length,
    busy: days.filter((d) => d.count > 0).length,
    several: days.filter((d) => d.count > 1).length,
  };
}
