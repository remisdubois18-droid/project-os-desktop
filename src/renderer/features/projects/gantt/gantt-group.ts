/**
 * Plusieurs barres d'un coup (D-942, UC-16), sans React : choisir des lignes (une par une, une plage, un parent avec ses sous-éléments), puis les déplacer
 * toutes du même nombre de jours de travail, chacune sur les jours de sa personne en charge. Ce qui est commencé, terminé ou annulé reste à sa place
 * et c'est dit ; les suivantes qui ne sont pas choisies sont repoussées une seule fois, d'après l'ensemble (`successorWrites`).
 */
import type { Item } from '../../../../core/contracts/entities';
import { countWorkdays, isWorkday, type WorkCalendar } from '../../../../core/domain/workdays';
import { dayNumber } from '../../../../core/domain/dates';
import { SHIFT_MAX } from '../../../../core/domain/successor-shift';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import { limitWarnings } from '../scheduling-text';
import * as M from './gantt-messages';
import type { GanttRow } from './gantt-model';
import { shiftPlan, successorWrites, type ShiftContext, type SuccessorWrites } from './gantt-shift';
import type { ShiftWrite } from './gantt-write';

/** Comment une ligne est choisie : ajoutée ou retirée, ou toute la plage depuis la dernière choisie. */
export type PickHow = 'toggle' | 'range';

/** L'élément et tous ses descendants, d'après `parentId`. */
export function withDescendants(items: readonly Pick<Item, 'id' | 'parentId'>[], ids: Iterable<string>): Set<string> {
  const children = new Map<string, string[]>();
  for (const i of items) if (i.parentId) (children.get(i.parentId) ?? children.set(i.parentId, []).get(i.parentId)!).push(i.id);
  const out = new Set<string>();
  const stack = [...ids];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    stack.push(...(children.get(id) ?? []));
  }
  return out;
}

/** Lignes choisies après un geste sur `id` ; un parent emmène ses sous-éléments, un jalon d'étape ne se choisit pas. */
export function pickRows(rows: readonly Pick<GanttRow, 'id' | 'phase'>[], items: readonly Pick<Item, 'id' | 'parentId'>[], picked: ReadonlySet<string>, id: string, how: PickHow, anchor: string | null): Set<string> {
  const at = rows.findIndex((r) => r.id === id);
  const next = new Set(picked);
  if (at < 0 || rows[at]!.phase) return next;
  const from = how === 'range' && anchor !== null ? rows.findIndex((r) => r.id === anchor) : -1;
  if (from >= 0) {
    const range = rows.slice(Math.min(from, at), Math.max(from, at) + 1).filter((r) => !r.phase);
    for (const x of withDescendants(items, range.map((r) => r.id))) next.add(x);
    return next;
  }
  const removed = next.has(id);
  for (const x of withDescendants(items, [id])) {
    if (removed) next.delete(x);
    else next.add(x);
  }
  return next;
}

/** Jours de travail entre l'ancien et le nouveau début d'une barre déposée (négatif : plus tôt) ; sans calendrier, jours du calendrier. */
export function daysBetween(cal: WorkCalendar | null, from: string, to: string): number {
  if (!cal) return dayNumber(to) - dayNumber(from);
  const [a, b] = from <= to ? [from, to] : [to, from];
  const n = countWorkdays(cal, a, b) - (isWorkday(cal, from) ? 1 : 0);
  return from <= to ? n : -n;
}

export type GroupPlan =
  | { ok: true; writes: ShiftWrite[]; moved: number; after: Extract<SuccessorWrites, { ok: true }>; left: { ref: string; why: M.KeptWhy | { text: string } }[]; warnings: string[] }
  | { ok: false; why: string };

/** Déplace les éléments de `ids` de `n` jours de travail ; `refused` : raison pour laquelle la personne ne peut pas modifier un élément. */
export function planGroup(ctx: ShiftContext & { parentIds: ReadonlySet<string> }, ids: Iterable<string>, n: number, refused: (id: string) => string | null): GroupPlan {
  const tasks = new Map(ctx.model.planTasks.map((t) => [t.id, t]));
  const writes: ShiftWrite[] = [];
  const spans: { id: string; start: string; end: string }[] = [];
  const left: { ref: string; why: M.KeptWhy | { text: string } }[] = [];
  const warnings: string[] = [];
  /** Choisies mais retenues : elles ne sont pas non plus repoussées par les autres. */
  const stay = new Set<string>();
  for (const id of ids) {
    const item = ctx.currentItem(id);
    const task = tasks.get(id);
    // Un parent n'a rien à écrire : sa barre suit ses sous-éléments.
    if (!item || !task || ctx.parentIds.has(id)) continue;
    const held: M.KeptWhy | null = task.category === 'done' || task.category === 'cancelled' ? task.category : task.category === 'active' || item.actualStart ? 'started' : task.end === null ? 'no_dates' : null;
    const denied = refused(id);
    if (held !== null || denied !== null) {
      stay.add(id);
      left.push({ ref: item.ref, why: held ?? { text: denied! } });
      continue;
    }
    const cal = ctx.rowDays.get(id)?.calendar ?? ctx.team;
    const plan = shiftPlan(ctx.def, item, cal, n);
    if (!plan.ok) {
      stay.add(id);
      left.push({ ref: item.ref, why: { text: plan.why } });
      continue;
    }
    writes.push({ item, fields: plan.fields, before: plan.before });
    spans.push({ id, start: plan.start, end: plan.end });
    warnings.push(...limitWarnings(item.ref, schedulingOf(item), plan, cal));
  }
  if (writes.length > SHIFT_MAX) return { ok: false, why: M.groupTooMany(SHIFT_MAX) };
  if (writes.length === 0) return { ok: false, why: [M.GROUP_NOTHING, M.keptSentence(left)].filter(Boolean).join(' ') };
  const planTasks = ctx.model.planTasks.map((t) => (stay.has(t.id) && t.category !== 'done' && t.category !== 'cancelled' ? { ...t, category: 'active' as const } : t));
  const after = successorWrites({ ...ctx, model: { ...ctx.model, planTasks } }, spans);
  if (!after.ok) return after;
  // Chacune est nommée une fois, avec sa vraie raison.
  const named = new Set(left.map((l) => l.ref));
  return { ok: true, writes, moved: writes.length, after: { ...after, kept: after.kept.filter((k) => !named.has(k.ref)) }, left, warnings };
}
