/**
 * Éléments sur plusieurs jours dans une grille de semaine (D-557 ; UC-16), sans React : chaque élément garde la même ligne du début à la fin de la
 * semaine, comme un agenda. Le jour de fin porte la pastille de l'élément ; les jours d'avant portent la suite de sa barre.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { lastDay } from './last-day';
import { findType, roleDate } from './method-model';
import { pausedOn, type TaskPause } from './task-pauses';
import type { ShownSpans } from './wbs-rollup';

export interface SpanItem {
  id: string;
  start: string;
  end: string;
}
export interface WeekLanes {
  /** Ligne de chaque élément placé (0 en haut). */
  laneOf: ReadonlyMap<string, number>;
  /** Éléments sans place dans cette semaine : comptés dans « autres ». */
  hidden: ReadonlySet<string>;
}

/** Range les éléments de plusieurs jours qui touchent la semaine `days` (7 dates rangées) sur `max` lignes au plus ; le plus ancien d'abord. */
export function weekLanes(days: readonly string[], items: readonly SpanItem[], max: number): WeekLanes {
  const from = days[0]!;
  const to = days[days.length - 1]!;
  const laneOf = new Map<string, number>();
  const hidden = new Set<string>();
  const busyUntil: string[] = [];
  const inWeek = items.filter((i) => i.start < i.end && i.start <= to && i.end >= from).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.end > b.end ? -1 : a.end < b.end ? 1 : a.id < b.id ? -1 : 1));
  for (const i of inWeek) {
    const start = i.start < from ? from : i.start;
    let lane = busyUntil.findIndex((d) => d < start);
    if (lane < 0) lane = busyUntil.length;
    if (lane >= max) {
      hidden.add(i.id);
      continue;
    }
    busyUntil[lane] = i.end;
    laneOf.set(i.id, lane);
  }
  return { laneOf, hidden };
}

/** Lignes d'un jour : l'élément de chaque ligne, `null` pour une ligne à laisser vide (un autre élément la garde plus loin dans la semaine). */
export function dayLanes<T extends SpanItem>(iso: string, items: readonly T[], lanes: WeekLanes): (T | null)[] {
  const out: (T | null)[] = [];
  for (const i of items) {
    const lane = lanes.laneOf.get(i.id);
    if (lane === undefined || iso < i.start || iso > i.end) continue;
    while (out.length < lane) out.push(null);
    out[lane] = i;
  }
  return Array.from(out, (x) => x ?? null);
}

/**
 * Place du titre sur la suite d'une barre, dans la semaine `days` : sa plus longue partie sans interruption, la première à longueur égale ; `null` : aucun jour de
 * barre ne s'y dessine, la pastille de fin dit tout (D-1558).
 */
export function tailTitle(days: readonly string[], { start, end }: Pick<SpanItem, 'start' | 'end'>, pauses?: readonly TaskPause[]): { day: string; days: number } | null {
  let best: { day: string; days: number } | null = null;
  let run: { day: string; days: number } | null = null;
  for (const day of days) {
    if (day < start || day >= end || pausedOn(day, pauses)) run = null;
    else if (run) run.days += 1;
    else run = { day, days: 1 };
    if (run && (!best || run.days > best.days)) best = { ...run };
  }
  return best;
}

/**
 * Jour de la pastille d'un élément, et début de sa barre (le même jour : pas de barre) ; `null` : sans date. La pastille est à la date que le
 * geste déplace (dernier jour d'un élément qui en dure plusieurs, sinon rôle `date`, sinon échéance) ; à défaut, au seul début. Un parent finit avec
 * ses sous-éléments (`shownSpans`).
 */
export function calendarPlace(def: MethodDefinition, item: Item, spans: ShownSpans): { start: string; day: string } | null {
  const span = spans.of(item);
  if (!span) return null;
  const parent = spans.parentIds.has(item.id);
  const last = parent ? null : lastDay(def, item);
  if (last) return { start: last.start, day: last.end };
  const own = parent ? null : roleDate(findType(def, item.typeKey), item.fields, 'date', 'due');
  const day = own ?? span.end;
  return { start: day === span.end ? span.start : day, day };
}

/** Éléments qui touchent le mois `month` (« AAAA-MM ») et finissent après lui : la liste du mois les dit à part, la fin la plus proche d'abord. */
export function endingAfter<T extends SpanItem>(month: string, items: readonly T[]): T[] {
  const key = (i: T): string => `${i.end} ${i.start}`;
  return items.filter((i) => i.start.slice(0, 7) <= month && i.end.slice(0, 7) > month).sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}
