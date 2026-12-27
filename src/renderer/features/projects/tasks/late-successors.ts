/**
 * Suites d'une date changée hors du planning (D-635, UC-16) : liste, fiche, Kanban, « Mon travail ». Les suivantes ne bougent jamais seules ; si un
 * lien n'est plus respecté, on le dit, et « Repousser les suivantes » les repousse par le plan du Gantt. Sans React : `use-late-successors.ts` le branche.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../../core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../../../core/domain/automation-dates';
import { findType } from '../../../../core/domain/method-model';
import { planningSpan } from '../../../../core/domain/workday-spans';
import type { ResolvedCalendar } from '../../../../core/domain/workcal-resolve';
import { assigneeOf } from '../../../../core/reminders/compute';
import type { Atomic, CallFn } from '../../../api/atomic';
import { buildGanttModel } from '../gantt/gantt-model';
import { rowDaysOf } from '../gantt/gantt-row-days';
import * as G from '../gantt/gantt-messages';
import { successorWrites, type ShiftContext } from '../gantt/gantt-shift';
import { writeShift, type DatesUndo, type GanttCall } from '../gantt/gantt-write';
import type { DueDaysOf } from '../../../../core/domain/automation-steps';

const dateKeys = (type: ObjectTypeDef | undefined): (string | undefined)[] => [type?.roles?.date, startKeyOf(type) ?? undefined, dueKeyOf(type) ?? undefined];

/** Ces champs portent-ils une date du planning de cet élément ? */
export const touchesDates = (def: MethodDefinition, typeKey: string, fields: readonly string[]): boolean => {
  const keys = dateKeys(findType(def, typeKey));
  return fields.some((f) => keys.includes(f));
};

export interface LateReads {
  call: CallFn;
  dueDays: (projectId: string) => Promise<DueDaysOf>;
  team: (projectId: string) => Promise<ResolvedCalendar | null>;
}

type Found = Extract<ReturnType<typeof successorWrites>, { ok: true }>;

/** Tout est relu : l'élément vient d'être écrit, la page peut être en retard. `null` : aucun lien ne part de ces éléments. */
async function shiftContext(r: LateReads, projectId: string, def: MethodDefinition, ids: readonly string[]): Promise<{ ctx: ShiftContext; keep: (item: Item) => void } | null> {
  const links = await r.call('links.list', { projectId, kind: 'depends_on', includeIncoming: true });
  if (links.length === 0) return null;
  const items = await r.call('items.list', { projectId });
  const fresh = new Map(items.map((i) => [i.id, i]));
  // Un lien posé sur un parent vaut pour ses sous-éléments : la chaîne des parents compte.
  const reach = new Set<string>();
  for (const id of ids) for (let at: string | null | undefined = id; at && !reach.has(at); at = fresh.get(at)?.parentId) reach.add(at);
  if (!links.some((l) => reach.has(l.toId))) return null;
  const [dueDays, team] = await Promise.all([r.dueDays(projectId), r.team(projectId)]);
  const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links, phases: null });
  const rowDays = new Map(items.map((i) => [i.id, rowDaysOf(assigneeOf(def, i), dueDays, team && { calendar: team.calendar, origin: team.origin })]));
  return {
    ctx: { def, model, rowDays, team: team?.calendar ?? null, projectItemIds: new Set(fresh.keys()), currentItem: (id) => fresh.get(id), refOf: (id) => fresh.get(id)?.ref ?? G.OTHER_PROJECT_END },
    keep: (item) => void fresh.set(item.id, item),
  };
}

function plansOf(ctx: ShiftContext, def: MethodDefinition, id: string): ReturnType<typeof successorWrites> | null {
  const item = ctx.currentItem(id);
  const span = item && !item.deletedAt ? planningSpan(def, item) : null;
  return span ? successorWrites(ctx, { id, ...span }) : null;
}

/** Références des suivantes dont le lien n'est plus respecté après le changement de `ids` ; `why` : elles n'ont pas pu être calculées. */
export async function lateSuccessors(r: LateReads, projectId: string, def: MethodDefinition, ids: readonly string[]): Promise<{ refs: string[]; why: string | null }> {
  const read = await shiftContext(r, projectId, def, ids);
  const refs = new Set<string>();
  let why: string | null = null;
  for (const id of read ? ids : []) {
    const plan = plansOf(read!.ctx, def, id);
    if (plan && !plan.ok) why = plan.why;
    // Un élément changé par le même geste garde la date que la personne vient de lui donner : il est nommé comme les autres.
    if (plan?.ok) for (const w of plan.writes) refs.add(w.ref);
  }
  return { refs: [...refs], why };
}

export interface Pushed {
  steps: DatesUndo[];
  /** Référence de chaque élément repoussé, pour le compte rendu d'une annulation. */
  refs: ReadonlyMap<string, string>;
  /** Ce qui a été fait, ou pourquoi rien ne l'a été. */
  text: string;
  failed: boolean;
}

/** Repousse les suivantes de chaque élément, l'une après l'autre, en un seul lot : tout est écrit, ou rien. */
export async function pushSuccessors(r: LateReads, atomic: Atomic<CallFn>, projectId: string, def: MethodDefinition, ids: readonly string[]): Promise<Pushed> {
  const read = await shiftContext(r, projectId, def, ids);
  if (!read) return { steps: [], refs: new Map(), text: '', failed: false };
  const total = new Map<string, number>();
  const kept: Found['kept'] = [];
  const notes = new Set<string>();
  const refused = (text: string) => Object.assign(new Error(text), { refused: text });
  try {
    const steps = await atomic(async (inBatch) => {
      const done: DatesUndo[] = [];
      for (const id of ids) {
        const plan = plansOf(read.ctx, def, id);
        if (!plan) continue;
        if (!plan.ok) throw refused(plan.why);
        const out = await writeShift(inBatch as unknown as GanttCall, plan.writes, read.keep);
        if (out.failed) throw refused(G.shiftRefused(read.ctx.refOf(out.failed.itemId), out.failed.why, true));
        done.push(...out.steps);
        for (const w of plan.writes) total.set(w.ref, (total.get(w.ref) ?? 0) + w.days);
        kept.push(...plan.kept.filter((k) => !kept.some((x) => x.ref === k.ref)));
        if (plan.note) notes.add(plan.note);
      }
      return done;
    });
    const written = [...total].map(([ref, days]) => ({ ref, days }));
    return { steps, refs: new Map(steps.map((s) => [s.itemId, read.ctx.refOf(s.itemId)])), text: written.length === 0 ? '' : [G.shiftedSentence(written), G.keptSentence(kept), ...notes].filter(Boolean).join(' '), failed: false };
  } catch (e) {
    const text = (e as { refused?: string }).refused;
    if (text === undefined) throw e;
    return { steps: [], refs: new Map(), text, failed: true };
  }
}
