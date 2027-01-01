/**
 * Plan de l'équipe (D-558 ; UC-16, UC-21) : une ligne par personne, ses tâches dans le temps, ses jours pris et ses jours libres. Noyau pur.
 *
 * Aucune charge n'est à régler dans la méthode : un jour est « pris » dès qu'une tâche ouverte le couvre et que la personne travaille ce jour-là.
 * Plusieurs tâches le même jour sont comptées et montrées, jamais jugées : une tâche peut ne demander qu'une heure. L'une le matin, l'autre l'après-midi
 * (D-1368) : une seule à la fois.
 *
 * `planTasks` est la seule règle qui dit quels éléments d'un projet sont des tâches du plan : le projet ouvert et les autres projets l'emploient, une
 * personne a donc les mêmes jours pris d'où que l'on regarde.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { assigneeOf } from '../reminders/work';
import { halvesOf, type DayHalves } from './day-halves';
import { findType, stateCategory } from './method-model';
import { leafPauses, pausedOn, type TaskPause } from './task-pauses';
import { computeWbsRollups } from './wbs-rollup';
import { buildWbsTree } from './wbs-tree';
import { calendarFor, normalizeName, type WorkcalCalendars } from './workcal-resolve';
import { planningSpan } from './workday-spans';
import { workParts, type WorkCalendar } from './workdays';

export interface TeamTask {
  id: string;
  person: string | null;
  start: string;
  end: string;
  /** Terminée ou annulée : dessinée, jamais comptée. */
  closed: boolean;
  halves?: DayHalves | undefined;
  /** Arrêts (D-1555) : la personne n'y est pas prise par cette tâche. */
  pauses?: readonly TaskPause[] | undefined;
}
export interface TeamDay {
  iso: string;
  /** Jour non travaillé par la personne : journée, demi-journée, ou `null`. */
  off: 'full' | 'half' | null;
  /** Absence de la personne un jour où l'équipe travaille. */
  absent: boolean;
  /** Tâches ouvertes ensemble ce jour-là ; 0 un jour non travaillé. */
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

/**
 * Tâches du plan d'un projet. `planned` : tous ses éléments des types de la vue Planning ; `shown` : ceux que la vue montre (ni archivés, ni cachés par
 * sa condition). `undated` : montrés, mais sans date.
 */
export function planTasks(def: MethodDefinition, planned: readonly Item[], shown: readonly Item[]): { tasks: (TeamTask & { item: Item })[]; undated: number } {
  const rollups = computeWbsRollups(def, buildWbsTree(planned).roots);
  const tasks: (TeamTask & { item: Item })[] = [];
  const pausesOf = leafPauses(planned);
  let undated = 0;
  for (const item of shown) {
    // Un type sans responsable n'est à personne. Un parent résume ses sous-éléments datés, comme sa barre du Gantt : le compter en plus doublerait ses jours.
    if (!findType(def, item.typeKey)?.roles?.assignee || rollups.byId.get(item.id)?.dates) continue;
    const span = planningSpan(def, item);
    const category = stateCategory(def, item.typeKey, item.state);
    if (span) tasks.push({ id: item.id, person: assigneeOf(def, item), ...span, halves: halvesOf(item), pauses: pausesOf(item.id), closed: category === 'done' || category === 'cancelled', item });
    else undated++;
  }
  return { tasks, undated };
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
  /** Tâches ouvertes le matin (`start` : sans celles qui commencent l'après-midi), ou l'après-midi (`end` : sans celles qui finissent à midi). */
  const open = (iso: string, edge: 'start' | 'end'): number =>
    shown.filter((t) => !t.closed && t.start <= iso && iso <= t.end && !pausedOn(iso, t.pauses) && !(t[edge] === iso && t.halves?.[edge] && !(t.start === t.end && t.halves.start && t.halves.end))).length;
  const days = isos.map((iso): TeamDay => {
    const mine = workParts(own, iso);
    const theirs = workParts(team, iso);
    const off = mine.am && mine.pm ? null : mine.am || mine.pm ? 'half' : 'full';
    return { iso, off, absent: off === 'full' && (theirs.am || theirs.pm), count: off === 'full' ? 0 : Math.max(open(iso, 'start'), open(iso, 'end')) };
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
