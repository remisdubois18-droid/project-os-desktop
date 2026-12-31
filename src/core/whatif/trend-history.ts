/**
 * Jalons qui glissent, sans référence (D-1394, UC-16, UC-19) : les dates prévues d'un jalon relues dans l'historique du projet. Noyau pur.
 *
 * - Un jour compte pour sa dernière valeur : une date changée puis remise le même jour n'a pas bougé, et la mise en place du premier jour n'est pas un report.
 * - Un changement de version de la méthode n'est jamais un report : le jalon repart de la date qu'il a donnée. Un import annulé non plus.
 */
import type { Change, HistoryEvent, Item, PhaseState } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate, toIsoDate } from '../domain/dates';
import { isMilestoneType } from '../domain/link-timing';
import { findType, stateCategory } from '../domain/method-model';
import { phaseMilestoneLabel } from '../domain/phases';
import { planningSpan } from '../domain/workday-spans';
import { byTrend, TREND_END_KEY, type TrendRow } from './trend';

export type TrendEvent = Pick<HistoryEvent, 'seq' | 'at' | 'action' | 'entityId' | 'changes' | 'correlationId'>;

/** Dates prévues d'un jalon, dans l'ordre des jours où elles ont été décidées : la première est la première connue. */
export interface DateTrail {
  key: string;
  itemId?: string;
  label: string;
  steps: { day: string; date: string }[];
  /** Date prévue aujourd'hui ; `null` : le jalon n'en a plus. */
  now: string | null;
  /** Jours de glissement depuis la première date connue ; négatif : avancé. */
  slip: number | null;
  /** Nombre de fois où la date a été repoussée. */
  reports: number;
  /** Jour du premier changement ; `null` : la date n'a jamais changé. */
  changedOn: string | null;
}

/** Jours montrés par la courbe, au plus (la même mesure que douze références). */
export const TRAIL_DAYS_MAX = 12;

interface State {
  day: string;
  date: string | null;
  /** Écrit par un changement de version de la méthode. */
  migrated?: boolean;
}

const dayOf = (at: string): string => toIsoDate(new Date(at));
const slipOf = (from: string, to: string): number => dayNumber(to) - dayNumber(from);
function groupBy<T>(list: readonly T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const own = out.get(key(x));
    if (own) own.push(x);
    else out.set(key(x), [x]);
  }
  return out;
}
const isMigration = (e: TrendEvent): boolean => e.action === 'migrated' || e.action === 'migration_reverted';

/** Champs dont dépend la date prévue d'un élément de ce type (`planningSpan`). */
function dateKeys(def: MethodDefinition, typeKey: string): string[] {
  const roles = findType(def, typeKey)?.roles;
  return [...new Set([roles?.due, roles?.date, roles?.start].filter((k) => k !== undefined))];
}

/**
 * Événements qui ont changé une de ces valeurs, du plus ancien au plus récent. Une opération d'ensemble défaite plus tard (import annulé, retour à l'ancienne
 * version de la méthode) porte le même numéro d'opération à l'aller et au retour : ses changements qui se compensent ne comptent pas.
 */
function relevant(events: readonly TrendEvent[], fields: readonly string[]): TrendEvent[] {
  const touched = events.filter((e) => e.changes.some((c) => fields.includes(c.field))).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.seq - b.seq));
  const back = (group: readonly TrendEvent[]): boolean =>
    group.length > 1 &&
    fields.every((f) => {
      const own = group.flatMap((e) => e.changes.filter((c) => c.field === f));
      return own.length === 0 || (own[0]!.before ?? null) === (own.at(-1)!.after ?? null);
    });
  const groups = groupBy(touched.filter((e) => e.correlationId !== null), (e) => e.correlationId!);
  return touched.filter((e) => e.correlationId === null || !back(groups.get(e.correlationId)!));
}

/** Valeur d'une date à chaque changement : d'abord celle d'avant le premier, connue depuis `since`. */
function statesOf(events: readonly TrendEvent[], fields: readonly string[], since: string | null, read: (value: (field: string) => unknown) => string | null): State[] {
  const own = relevant(events, fields);
  const values = new Map<string, unknown>();
  const changesOf = (e: TrendEvent): Change[] => e.changes.filter((c) => fields.includes(c.field));
  for (const c of own.flatMap(changesOf)) if (!values.has(c.field)) values.set(c.field, c.before ?? null);
  const at = (): string | null => read((f) => values.get(f));
  const first = own[0] ? dayOf(own[0].at) : null;
  const states: State[] = [{ day: since !== null && (first === null || since < first) ? since : (first ?? since ?? ''), date: at() }];
  for (const e of own) {
    for (const c of changesOf(e)) values.set(c.field, c.after ?? null);
    states.push({ day: dayOf(e.at), date: at(), ...(isMigration(e) ? { migrated: true } : {}) });
  }
  return states;
}

function trailOf(states: readonly State[], now: string | null): Pick<DateTrail, 'steps' | 'now' | 'slip' | 'reports' | 'changedOn'> | null {
  const from = states.findLastIndex((s) => s.migrated);
  // Une seule valeur par jour, la dernière ; un jalon laissé un moment sans date garde celle d'avant.
  const byDay = new Map((from < 0 ? states : states.slice(from)).map((s) => [s.day, s.date]));
  const steps = [...byDay].flatMap(([day, date]) => (date === null ? [] : [{ day, date }])).filter((s, i, all) => s.date !== all[i - 1]?.date);
  const first = steps[0];
  if (!first) return null;
  return {
    steps,
    now,
    slip: now === null ? null : slipOf(first.date, now),
    reports: steps.filter((s, i) => i > 0 && s.date > steps[i - 1]!.date).length,
    changedOn: steps[1]?.day ?? null,
  };
}

const asDate = (v: unknown): string | null => (typeof v === 'string' && isIsoDate(v) ? v : null);

/** Jalons dont l'historique est à lire : vivants, ni annulés, avec une date tenue par leur type. */
export const trailItems = (def: MethodDefinition, items: readonly Item[]): Item[] =>
  items.filter((i) => !i.deletedAt && isMilestoneType(def, i.typeKey) && stateCategory(def, i.typeKey, i.state) !== 'cancelled' && dateKeys(def, i.typeKey).length > 0);

/** Dates prévues de chaque jalon et de chaque fin d'étape, d'après leurs événements ; ceux qui ont le plus bougé d'abord. */
export function dateTrails(def: MethodDefinition, items: readonly Item[], itemEvents: readonly TrendEvent[], phases: readonly PhaseState[] = [], projectEvents: readonly TrendEvent[] = []): DateTrail[] {
  const eventsOf = groupBy(itemEvents, (e) => e.entityId);
  const ofItems = trailItems(def, items).flatMap((i): DateTrail[] => {
    const keys = dateKeys(def, i.typeKey);
    // Un champ que l'historique ne cite pas n'a jamais changé : il garde sa valeur d'aujourd'hui.
    const read = (value: (field: string) => unknown): string | null => {
      const past = Object.fromEntries(keys.flatMap((k) => (value(`fields.${k}`) === undefined ? [] : [[k, value(`fields.${k}`)]])));
      return planningSpan(def, { ...i, fields: { ...i.fields, ...past } as Item['fields'] })?.end ?? null;
    };
    const trail = trailOf(statesOf(eventsOf.get(i.id) ?? [], keys.map((k) => `fields.${k}`), dayOf(i.createdAt), read), planningSpan(def, i)?.end ?? null);
    return trail ? [{ key: i.id, itemId: i.id, label: `${i.ref} ${i.title}`, ...trail }] : [];
  });
  // Une étape dont la date n'a jamais changé n'est pas listée, comme avec une référence (D-1053).
  const ofPhases = phases.flatMap((p): DateTrail[] => {
    const field = `phases.${p.key}.plannedEnd`;
    const trail = trailOf(statesOf(projectEvents, [field], null, (value) => asDate(value(field) === undefined ? p.plannedEnd : value(field))), p.plannedEnd);
    const label = phaseMilestoneLabel(p.label, def.phases.find((x) => x.key === p.key)?.exit?.label);
    return trail && trail.changedOn !== null ? [{ key: `phase:${p.key}`, label, ...trail }] : [];
  });
  return [...ofItems, ...ofPhases].sort((a, b) => Math.abs(b.slip ?? 0) - Math.abs(a.slip ?? 0) || b.reports - a.reports || a.label.localeCompare(b.label, 'fr', { numeric: true }));
}

/** Jalon qu'aucune référence ne connaît : seul l'historique peut dire de combien il a bougé. */
export const unknownToReferences = (row: TrendRow): boolean => row.key !== TREND_END_KEY && row.dates.slice(0, -1).every((d) => d === null);

/** Lignes des références, complétées par l'historique pour les seuls jalons qu'elles ne connaissent pas : `trail` dit alors d'où vient le glissement. */
export function withTrails(rows: readonly TrendRow[], trails: readonly DateTrail[]): (TrendRow & { trail?: DateTrail })[] {
  const of = new Map(trails.map((t) => [t.key, t]));
  const [end, marks] = [rows.filter((r) => r.key === TREND_END_KEY), rows.filter((r) => r.key !== TREND_END_KEY)];
  const full = marks.map((r) => {
    const trail = unknownToReferences(r) ? of.get(r.key) : undefined;
    return trail && trail.changedOn !== null ? { ...r, slips: [...r.slips.slice(0, -1), trail.slip], trail } : r;
  });
  return [...end, ...full.sort(byTrend)];
}

/** Les mêmes dates, en colonnes pour la courbe : le premier jour connu, chaque jour où une date a changé, puis aujourd'hui (`today`, sans colonne à son nom). */
export function trailColumns(trails: readonly DateTrail[], today: string): { days: string[]; rows: TrendRow[] } {
  const starts = trails.flatMap((t) => t.steps.slice(0, 1).map((s) => s.day)).sort();
  const changes = [...new Set(trails.flatMap((t) => t.steps.slice(1).map((s) => s.day)))].filter((d) => d < today && d > starts[0]!).sort();
  if (starts.length === 0) return { days: [], rows: [] };
  const days = [...(starts[0]! < today ? [starts[0]!] : []), ...changes.slice(-(TRAIL_DAYS_MAX - 1))];
  const rows = trails.map((t): TrendRow => {
    const dates = [...days.map((d) => t.steps.findLast((s) => s.day <= d)?.date ?? null), t.now];
    return { key: t.key, label: t.label, dates, slips: dates.map((d) => (d === null ? null : slipOf(t.steps[0]!.date, d))), ...(t.itemId ? { itemId: t.itemId } : {}) };
  });
  return { days, rows };
}
