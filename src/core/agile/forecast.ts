/**
 * Fin prévue des versions à la vitesse de l'équipe (D-1065 ; UC-16). Calcul PUR : la date du jour et les jours de travail sont des paramètres.
 *
 * Vitesse : points faits par jour de travail d'une personne, sur les sprints terminés que la méthode prend dans sa moyenne. Une absence
 * passée ne fait donc pas paraître l'équipe lente, et une absence à venir repousse la date. Les versions se font l'une après l'autre, dans
 * l'ordre de leurs dates visées : la même équipe ne donne pas toute sa vitesse à chacune en même temps.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, dayNumber, toIsoDate } from '../domain/dates';
import { findType, roleValue, stateCategory } from '../domain/method-model';
import { MAX_DATE, MIN_DATE } from '../domain/workdays';
import type { BurndownEvent } from './burndown';
import type { AgileConfig } from './config';
import { carrierOf, sprintOf } from './plan';
import { pointsOf, type AgileSummary, type SprintTotals } from './sprints';
import type { VersionsSummary } from './versions';

/** Au-delà, une date ne veut plus rien dire. */
export const FORECAST_MAX_DAYS = 3 * 366;

export interface VersionForecast {
  /**
   * `date` : prévue ; `finished` : plus rien à finir ; `no-points` : ce qui reste n'a pas de points ; `no-speed` : aucun sprint terminé qui
   * permette de mesurer ; `too-far` : au-delà de trois ans.
   */
  kind: 'date' | 'finished' | 'no-points' | 'no-speed' | 'too-far';
  date: string | null;
  /** À la vitesse du meilleur et du moins bon des sprints comptés ; `null` avec un seul sprint, ou si le moins bon n'a rien fini. */
  earliest: string | null;
  latest: string | null;
  /** Jours du calendrier après la date visée ; 0 : tenue, ou aucune date visée. */
  lateDays: number;
  /** Éléments à finir sans points : la date ne les compte pas. */
  withoutPoints: number;
}

export interface ForecastInput {
  def: MethodDefinition;
  config: AgileConfig;
  summary: Pick<AgileSummary, 'velocity'>;
  versions: Pick<VersionsSummary, 'versions'>;
  today: string;
  /** Jour de clôture de chaque sprint, s'il est connu (`closedDays`). */
  closedOn?: ReadonlyMap<string, string>;
  /** Jours de travail disponibles ce jour-là, toutes personnes réunies (0 : personne). */
  capacityOn: (iso: string) => number;
}

/**
 * Personnes dont les absences comptent : celles qui portent les éléments des sprints comptés et en cours. Si la méthode ne donne pas de
 * responsable à ces éléments, celles qui portent un élément du projet, quel qu'il soit.
 */
export function teamOf(def: MethodDefinition, config: AgileConfig, items: readonly Item[], summary: Pick<AgileSummary, 'sprints' | 'velocity'>, measured: readonly MeasuredSprint[]): string[] {
  const counted = new Set([...measured.map((m) => m.sprint), ...summary.sprints.filter((s) => s.category === 'active')].map((s) => s.id));
  const namesOf = (keep: (it: Item) => boolean): string[] => {
    const names = new Set<string>();
    for (const it of items) {
      if (it.deletedAt || !keep(it) || stateCategory(def, it.typeKey, it.state) === 'cancelled') continue;
      const who = roleValue(findType(def, it.typeKey), 'assignee', it.fields);
      if (typeof who === 'string' && who.trim() !== '') names.add(who.trim());
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'fr'));
  };
  const carriers = namesOf((it) => carrierOf(config, it) !== undefined && counted.has(sprintOf(config, it) ?? ''));
  return carriers.length > 0 ? carriers : namesOf(() => true);
}

/** Dernier jour où chaque sprint est passé à « terminé », lu dans l'historique. */
export function closedDays(def: MethodDefinition, config: AgileConfig, sprints: readonly Pick<SprintTotals, 'id'>[], events: readonly BurndownEvent[]): Map<string, string> {
  const ids = new Set(sprints.map((s) => s.id));
  const out = new Map<string, string>();
  const done = (state: unknown): boolean => typeof state === 'string' && stateCategory(def, config.sprintType, state) === 'done';
  for (const e of events) {
    const change = ids.has(e.entityId) ? e.changes.find((c) => c.field === 'state') : undefined;
    if (!change || !done(change.after) || done(change.before)) continue;
    const day = toIsoDate(new Date(e.at));
    if (day > (out.get(e.entityId) ?? '')) out.set(e.entityId, day);
  }
  return out;
}

export interface MeasuredSprint {
  sprint: SprintTotals;
  start: string;
  end: string;
}

/**
 * Derniers sprints terminés qui se mesurent : un sprint sans dates ne prend pas la place d'un autre. Un sprint clos avant sa fin prévue
 * s'arrête à sa clôture, à aujourd'hui au plus tard ; clos en retard, il garde sa fin prévue.
 */
export function countedSprints(summary: Pick<AgileSummary, 'velocity'>, today: string, closedOn: ReadonlyMap<string, string> = new Map()): MeasuredSprint[] {
  return summary.velocity.sprints
    .flatMap((sprint): MeasuredSprint[] => {
      const { start, end: planned } = sprint;
      if (!start || !planned || start < MIN_DATE || planned > MAX_DATE) return [];
      const stop = closedOn.get(sprint.id) ?? today;
      const end = planned < stop ? planned : stop;
      return end < start || dayNumber(end) - dayNumber(start) > FORECAST_MAX_DAYS ? [] : [{ sprint, start, end }];
    })
    .slice(-summary.velocity.window);
}

/** Vitesses par jour de travail d'une personne ; `null` si aucun sprint compté n'a de dates et de jours de travail, ou si rien n'a été fini. */
export function speedOf(sprints: readonly MeasuredSprint[], capacityOn: (iso: string) => number): { average: number; best: number | null; worst: number | null; sprints: number } | null {
  const measured = sprints.flatMap(({ sprint, start, end }) => {
    let capacity = 0;
    for (let d = start; d <= end; d = addDays(d, 1)) capacity += capacityOn(d);
    return capacity > 0 ? [{ points: sprint.completed, capacity }] : [];
  });
  const total = measured.reduce((n, s) => n + s.points, 0);
  if (total <= 0) return null;
  const rates = measured.map((s) => s.points / s.capacity);
  const range = rates.length > 1;
  return { average: total / measured.reduce((n, s) => n + s.capacity, 0), best: range ? Math.max(...rates) : null, worst: range ? Math.min(...rates) : null, sprints: measured.length };
}

/** Dates où les cumuls demandés (croissants) sont atteints en travaillant à `rate` ; `null` au-delà de la limite. */
function datesFor(targets: readonly number[], rate: number, today: string, capacityOn: (iso: string) => number): (string | null)[] {
  const out: (string | null)[] = targets.map(() => null);
  let done = 0;
  let next = 0;
  for (let i = 0, day = today; i < FORECAST_MAX_DAYS && next < targets.length; i += 1, day = addDays(day, 1)) {
    done += capacityOn(day) * rate;
    while (next < targets.length && done >= targets[next]! - 1e-6) out[next++] = day;
  }
  return out;
}

/** Une prévision par version ni livrée ni annulée. */
export function forecastVersions({ def, config, summary, versions, today, closedOn, capacityOn }: ForecastInput): Map<string, VersionForecast> {
  const speed = speedOf(countedSprints(summary, today, closedOn), capacityOn);
  const out = new Map<string, VersionForecast>();
  const planned: { id: string; aim: string | null; target: number; withoutPoints: number }[] = [];
  let before = 0;
  for (const v of versions.versions) {
    if (v.category === 'done' || v.category === 'cancelled') continue;
    const open = v.items.filter((i) => stateCategory(def, i.typeKey, i.state) !== 'done');
    const withoutPoints = open.filter((i) => pointsOf(i, carrierOf(config, i)!.pointsField) === null).length;
    const none = (kind: VersionForecast['kind']) => out.set(v.id, { kind, date: null, earliest: null, latest: null, lateDays: 0, withoutPoints });
    if (open.length === 0) none('finished');
    else if (v.remaining <= 0) none('no-points');
    else if (!speed) none('no-speed');
    else planned.push({ id: v.id, aim: v.date, target: (before += v.remaining), withoutPoints });
  }
  if (!speed || planned.length === 0) return out;
  const targets = planned.map((p) => p.target);
  const at = (rate: number | null) => (rate !== null && rate > 0 ? datesFor(targets, rate, today, capacityOn) : targets.map(() => null));
  const [dates, earliest, latest] = [at(speed.average), at(speed.best), at(speed.worst)];
  planned.forEach((p, i) => {
    const date = dates[i]!;
    out.set(p.id, {
      kind: date === null ? 'too-far' : 'date',
      date,
      earliest: earliest[i]!,
      latest: latest[i]!,
      lateDays: date !== null && p.aim !== null && date > p.aim ? dayNumber(date) - dayNumber(p.aim) : 0,
      withoutPoints: p.withoutPoints,
    });
  });
  return out;
}
