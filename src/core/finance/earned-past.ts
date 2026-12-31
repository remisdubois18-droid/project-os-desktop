/**
 * Avancement d'une tâche à la fin d'un jour passé (D-1053, UC-18), pour la valeur acquise « au 31 du mois » : son statut et son reste à faire réestimé,
 * relus dans le Journal, et le temps passé daté jusqu'à ce jour. La charge prévue est celle d'aujourd'hui. Une fin réelle saisie l'emporte sur le jour où
 * le statut a changé. Un élément saisi dans l'application après ce jour n'a pas de passé connu : ses chiffres d'aujourd'hui sont gardés. Noyau pur.
 */
import { stateAt, timelines, type BurndownEvent } from '../agile/burndown';
import type { MethodDefinition } from '../contracts/method';
import type { Item } from '../contracts/entities';
import { toIsoDate } from '../domain/dates';
import { stateCategory } from '../domain/method-model';
import { pushTo } from '../domain/grouping';
import type { EarnedValueTaskInput } from './earned-value';

export interface PastInput {
  day: string;
  def: MethodDefinition;
  items: readonly PastItem[];
  /** Événements des éléments, puis des restes réestimés, dans n'importe quel ordre. */
  itemEvents: readonly BurndownEvent[];
  remainingEvents: readonly BurndownEvent[];
  /** Temps passé par élément jusqu'à ce jour, dans l'unité de la charge. */
  spent: ReadonlyMap<string, number>;
}

export type PastProgress = Pick<EarnedValueTaskInput, 'spent' | 'remaining' | 'planned' | 'remainingSource'> & { done: boolean | null };

type PastItem = Pick<Item, 'id' | 'typeKey' | 'state' | 'actualEnd'>;

/** Rend, pour un élément et ses chiffres d'aujourd'hui, ceux de la fin du jour ; `null` : passé inconnu. */
export function pastProgress(input: PastInput): (item: PastItem, now: PastProgress) => PastProgress | null {
  const lines = timelines(input.itemEvents, new Set(input.items.map((i) => i.id)));
  const estimates = new Map<string, { day: string; seq: number; before: unknown; after: unknown }[]>();
  for (const e of input.remainingEvents) {
    const c = e.changes.find((x) => x.field === 'remaining');
    if (c) pushTo(estimates, e.entityId, { day: toIsoDate(new Date(e.at)), seq: e.seq, before: c.before, after: c.after });
  }
  for (const list of estimates.values()) list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.seq - b.seq));
  /** Reste réestimé ce jour-là ; `null` : aucun, le reste se calcule. */
  const estimateOf = (id: string, now: PastProgress): number | null => {
    const list = estimates.get(id);
    const value = list ? (list.findLast((e) => e.day <= input.day)?.after ?? (list[0]!.day > input.day ? list[0]!.before : null)) : now.remainingSource === 'reestimated' ? now.remaining : null;
    return typeof value === 'number' && value >= 0 ? value : null;
  };
  return (item, now) => {
    const line = lines.get(item.id);
    const born = line?.states[0];
    const known = born !== undefined && !(born.before === undefined && born.day > input.day);
    const ended = now.done === true && item.actualEnd ? item.actualEnd <= input.day : null;
    if (!known && ended === null) return null;
    const state = stateAt(line, input.day, item.state);
    const category = stateCategory(input.def, item.typeKey, typeof state === 'string' ? state : null);
    const done = ended ?? (category === null ? null : category === 'done');
    const spent = input.spent.get(item.id) ?? 0;
    const planned = now.planned ?? null;
    if (done) return { done, spent, planned, remaining: 0, remainingSource: 'done' };
    const estimate = estimateOf(item.id, now);
    if (estimate !== null) return { done, spent, planned, remaining: estimate, remainingSource: 'reestimated' };
    return planned === null ? { done, spent, planned, remaining: null, remainingSource: 'none' } : { done, spent, planned, remaining: Math.max(0, planned - spent), remainingSource: 'computed' };
  };
}
