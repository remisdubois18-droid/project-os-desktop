/** Ce que « Mon plan du jour » montre (D-563, UC-16) : fonctions pures sur la lecture `myday.get`. */
import type { DayEntry, DayKind, MyDay, OwnTask, PlannedItem } from '../contracts/api/myday';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { toIsoDate } from './dates';
import { initialFieldValues, missingRequired } from './fields';
import { searchFold } from './search-text';

export interface DayLine {
  kind: DayKind;
  id: string;
  title: string;
  minutes: number | null;
  /** Heure choisie (D-1391), « 14:00 ». */
  start: string | null;
  dueOn: string | null;
  done: boolean;
  /** Jour pour lequel la ligne était prévue ; `null` : arrivée d'elle-même, à son échéance. */
  day: string | null;
  item: PlannedItem | null;
  own: OwnTask | null;
}

const ofEntry = (e: DayEntry, tasks: ReadonlyMap<string, OwnTask>): DayLine | null => {
  const own = e.kind === 'own' ? (tasks.get(e.id) ?? null) : null;
  const from = e.item ?? own;
  if (!from) return null;
  return { kind: e.kind, id: e.id, title: from.title, minutes: e.minutes, start: e.start, dueOn: from.dueOn, done: e.item ? e.item.closed : own!.doneAt !== null, day: e.day, item: e.item ?? null, own };
};
const ofTask = (t: OwnTask): DayLine => ({ kind: 'own', id: t.id, title: t.title, minutes: t.minutes, start: t.start, dueOn: t.dueOn, done: t.doneAt !== null, day: null, item: null, own: t });

export interface DayView {
  /** Le plan d'aujourd'hui : prévu ce jour, resté des jours passés, et tâches personnelles arrivées à échéance. */
  today: DayLine[];
  /** Prévu un autre jour, puis tâches personnelles sans jour. */
  later: DayLine[];
  /** Tâches personnelles terminées, la plus récente d'abord. */
  done: DayLine[];
  /** Durée prévue de ce qui reste à faire aujourd'hui, et nombre de lignes sans durée. */
  minutes: number;
  unknown: number;
}

export function dayView(d: MyDay, today: string): DayView {
  const tasks = new Map(d.tasks.map((t) => [t.id, t]));
  const lines = d.entries.flatMap((e) => ofEntry(e, tasks) ?? []);
  const planned = new Set(lines.filter((l) => l.kind === 'own').map((l) => l.id));
  const loose = d.tasks.filter((t) => t.doneAt === null && !planned.has(t.id)).map(ofTask);
  // Fait un autre jour : la ligne a rempli son rôle.
  const now = [...lines.filter((l) => l.day! <= today && !(l.done && l.day! < today)), ...loose.filter((l) => l.dueOn !== null && l.dueOn <= today)];
  const shown = new Set(now.map((l) => l.id));
  const left = now.filter((l) => !l.done);
  return {
    today: now,
    later: [...lines.filter((l) => l.day! > today && !l.done).sort((a, b) => a.day!.localeCompare(b.day!)), ...loose.filter((l) => !shown.has(l.id))],
    done: d.tasks.filter((t) => t.doneAt !== null && !shown.has(t.id)).map(ofTask),
    minutes: left.reduce((n, l) => n + (l.minutes ?? 0), 0),
    unknown: left.filter((l) => l.minutes === null).length,
  };
}

/** Jour local d'un instant, pour dire « fait aujourd'hui ». */
export const localDay = (at: string): string => toIsoDate(new Date(at));

/** Ordre après avoir posé `id` à la place de `over` ; `null` : rien ne change. */
export function reordered<T extends { id: string }>(lines: readonly T[], id: string, over: string): T[] | null {
  const from = lines.findIndex((l) => l.id === id);
  const to = lines.findIndex((l) => l.id === over);
  if (from < 0 || to < 0 || from === to) return null;
  const next = [...lines];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}

/**
 * Places à écrire pour qu'une tâche rendue (`id`, ancienne ligne `was`) retrouve la sienne. Une voisine partie du plan depuis, ou rangée un
 * autre jour, ne bouge pas. Sans jour, l'ordre suit la création : la tâche et ses voisines prennent alors une place dans le plan (`plan`).
 */
export function placesBack(before: readonly DayLine[], now: MyDay, was: DayLine, id: string, today: string): Record<'plan' | 'order', Pick<DayLine, 'kind' | 'id'>[]> {
  const days = new Map(now.entries.map((e) => [e.id, e.day]));
  const open = new Set(now.tasks.filter((t) => t.doneAt === null).map((t) => t.id));
  const lines = before.flatMap((l) => {
    if (l.id === was.id) return [{ kind: l.kind, id, day: l.day }];
    const same = l.day === null ? open.has(l.id) && !days.has(l.id) : days.get(l.id) === l.day;
    return same ? [{ kind: l.kind, id: l.id, day: l.day }] : [];
  });
  const loose = was.day === null && was.dueOn !== null && was.dueOn <= today ? lines.filter((l) => l.day === null) : [];
  const plan = loose.length > 1 ? loose : [];
  const order = lines.filter((l) => l.day !== null || plan.includes(l));
  return { plan, order: order.length > 1 ? order : [] };
}

/** Valeur de priorité qui veut dire « haute » dans la méthode, reconnue à son mot ; `null` : aucune. */
export function highPriority(type: ObjectTypeDef): { key: string; value: string } | null {
  const field = type.fields.find((f) => f.key === type.roles?.priority);
  for (const mot of ['haut', 'elev', 'fort', 'urgent', 'critique', 'must', 'indispensable']) {
    const hit = field?.options?.find((o) => searchFold(o.label).startsWith(mot));
    if (field && hit) return { key: field.key, value: hit.key };
  }
  return null;
}

/** Type d'une tâche ajoutée en une ligne : la première action de la méthode qui n'exige rien d'autre qu'un titre. */
export function quickType(def: MethodDefinition): ObjectTypeDef | null {
  return def.objectTypes.find((t) => t.traits.includes('action') && missingRequired(t.fields, initialFieldValues(t.fields, {}).values).length === 0) ?? null;
}
