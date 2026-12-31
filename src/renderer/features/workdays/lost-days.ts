/**
 * Tâches raccourcies par un changement des jours de travail (D-1240, UC-16, UC-21), sans React. Changer ces jours ne déplace aucune date : une tâche
 * qui traverse une nouvelle fermeture perd donc du travail. On compare les jours d'avant et d'après, puis on propose de garder la durée : la fin
 * recule d'autant, et les suivantes que le lien ne tient plus sont repoussées par la règle du Gantt (`successorWrites`). Rien n'est écrit sans un clic.
 *
 * Comptées : les tâches d'un planning qui ont un début et une fin, ni finies ni annulées, dont la fin n'est pas passée. Écartés : un parent, qui suit
 * ses sous-éléments, et un jalon, qui n'a pas de durée.
 */
import type { WorkcalState } from '../../../core/contracts/api/workcal';
import type { Item, Project } from '../../../core/contracts/entities';
import { halvesChange, halvesOf, WHOLE_DAYS, withHalves, type DayHalves } from '../../../core/domain/day-halves';
import { isMilestoneType, spanFrom } from '../../../core/domain/link-timing';
import { stateCategory } from '../../../core/domain/method-model';
import { hasItemRight, itemRightNote, projectWritable } from '../../../core/domain/project-writable';
import { schedulingOf } from '../../../core/domain/task-constraint';
import { withPauses } from '../../../core/domain/task-pauses';
import { calendarsForProject } from '../../../core/domain/workcal-lent';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import { planningSpan } from '../../../core/domain/workday-spans';
import { countWorkdays, type WorkCalendar } from '../../../core/domain/workdays';
import { DEPENDENCY_KIND } from '../../../core/portfolio/dependencies';
import { assigneeOf } from '../../../core/reminders/compute';
import type { Atomic, CallFn } from '../../api/atomic';
import { buildGanttModel, planSpan } from '../projects/gantt/gantt-model';
import * as G from '../projects/gantt/gantt-messages';
import { rowDaysOf, type RowDays } from '../projects/gantt/gantt-row-days';
import { successorWrites, type ShiftContext } from '../projects/gantt/gantt-shift';
import { revertGesture, writeShift, type DatesUndo, type GanttCall, type ShiftWrite } from '../projects/gantt/gantt-write';
import { limitWarnings } from '../projects/scheduling-text';
import { dueDaysFrom } from '../projects/views/automation-run';

interface Span {
  start: string;
  end: string;
}
export interface LostTask {
  id: string;
  ref: string;
  title: string;
  who: string | null;
  /** Jours de travail perdus, et ceux d'avant. */
  lost: number;
  before: number;
  from: Span;
  /** Même durée qu'avant, avec les nouveaux jours ; `null` : hors de 2000 à 2999. */
  to: Span | null;
}
export interface LostProject {
  id: string;
  name: string;
  /** La personne peut-elle changer ces tâches ? */
  writable: boolean;
  tasks: LostTask[];
  ctx: ShiftContext;
  /** Pourquoi la personne ne peut pas changer un élément de ce type ; `null` : elle le peut. */
  rightNote: (typeKey: string) => string | null;
}
export interface LostDays {
  projects: LostProject[];
  /** Projets qui n'ont pas pu être lus. */
  unread: number;
}

type DaysOf = (assignee: string | null) => RowDays;

/** Jours de chaque personne dans un projet, lus dans l'état donné ; un projet reçu en prêt garde les jours portés par le prêt, un projet qui a les siens les garde. */
function daysIn(state: WorkcalState, projectId: string, today: string): DaysOf & { team: WorkCalendar } {
  const calendars = calendarsForProject(state, projectId);
  const team = calendarFor(null, calendars);
  const people = dueDaysFrom(calendars, today);
  return Object.assign((assignee: string | null) => rowDaysOf(assignee, people, team), { team: team.calendar });
}

async function readProject(call: CallFn, project: Project, was: ReturnType<typeof daysIn>, now: ReturnType<typeof daysIn>, today: string): Promise<LostProject | null> {
  const [detail, items] = await Promise.all([call('projects.get', { id: project.id }), call('items.list', { projectId: project.id })]);
  const def = detail.method.definition;
  const planned = new Set(def.views.filter((v) => v.kind === 'timeline').flatMap((v) => v.typeKeys));
  const parents = new Set(items.flatMap((i) => (i.parentId ? [i.parentId] : [])));
  const tasks: LostTask[] = [];
  for (const item of items) {
    if (!planned.has(item.typeKey) || parents.has(item.id) || item.actualEnd || isMilestoneType(def, item.typeKey)) continue;
    if (['done', 'cancelled'].includes(stateCategory(def, item.typeKey, item.state) ?? '')) continue;
    const from = planningSpan(def, item);
    if (!from || from.end < today) continue;
    const plan = planSpan(def, item, from);
    if (!plan.ok || Object.keys(plan.fields).length < 2) continue;
    const who = assigneeOf(def, item);
    const cal = withPauses(now(who).calendar!, item.pauses);
    const before = countWorkdays(withPauses(was(who).calendar!, item.pauses), from.start, from.end);
    const lost = before - countWorkdays(cal, from.start, from.end);
    if (lost <= 0) continue;
    const to = spanFrom(cal, from.start, before, false);
    // Une tâche commencée garde son début, même si ce jour n'est plus travaillé.
    tasks.push({ id: item.id, ref: item.ref, title: item.title, who, lost, before, from, to: to && { start: item.actualStart ? from.start : to.start, end: to.end } });
  }
  if (tasks.length === 0) return null;
  const links = await call('links.list', { projectId: project.id, kind: DEPENDENCY_KIND, includeIncoming: true });
  const byId = new Map(items.map((i) => [i.id, i]));
  return {
    id: project.id,
    name: project.name,
    writable: projectWritable(detail.project) && tasks.every((t) => hasItemRight(detail.project, def, byId.get(t.id)!.typeKey)),
    tasks: tasks.sort((a, b) => (a.from.start < b.from.start ? -1 : a.from.start > b.from.start ? 1 : a.ref.localeCompare(b.ref, 'fr', { numeric: true }))),
    rightNote: (typeKey) => itemRightNote(detail.project, def, typeKey),
    ctx: {
      def,
      model: buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links, phases: null }),
      rowDays: new Map(items.map((i) => [i.id, now(assigneeOf(def, i))])),
      team: now.team,
      projectItemIds: new Set(byId.keys()),
      currentItem: (id) => byId.get(id),
      refOf: (id) => byId.get(id)?.ref ?? G.OTHER_PROJECT_END,
    },
  };
}

/** Tâches des projets en cours qui perdent des jours de travail entre `before` et `after` ; `only` : dans ce seul projet, dont les jours ont changé. */
export async function tasksLosingDays(call: CallFn, before: WorkcalState, after: WorkcalState, today: string, only?: string): Promise<LostDays> {
  const projects: LostProject[] = [];
  let unread = 0;
  for (const project of await call('projects.list', { status: ['active'] })) {
    if (only !== undefined && project.id !== only) continue;
    try {
      const found = await readProject(call, project, daysIn(before, project.id, today), daysIn(after, project.id, today), today);
      if (found) projects.push(found);
    } catch {
      unread += 1;
    }
  }
  return { projects, unread };
}

export interface KeepPlan {
  writes: ShiftWrite[];
  /** Dates de chaque tâche choisie : sa durée retrouvée, et repoussée si une autre tâche choisie passe avant elle. */
  spans: ReadonlyMap<string, Span>;
  /** Suivantes repoussées, qui ne font pas partie des tâches choisies. */
  followers: { ref: string; title: string; from: Span; to: Span }[];
  /** Ce qui ne suit pas, et les dates qui ne tiennent plus. */
  notes: string[];
}

const lastPlan = new WeakMap<LostProject, { key: string; plan: KeepPlan }>();
/** Écritures qui gardent la durée des tâches choisies d'un projet, suivantes comprises. Rien n'est écrit. Même choix : même calcul, fait une fois. */
export function planKeep(p: LostProject, chosen: ReadonlySet<string>): KeepPlan {
  const key = p.tasks.filter((t) => chosen.has(t.id)).map((t) => t.id).join(' ');
  const known = lastPlan.get(p);
  if (known?.key === key) return known.plan;
  const plan = computeKeep(p, chosen);
  lastPlan.set(p, { key, plan });
  return plan;
}

function computeKeep(p: LostProject, chosen: ReadonlySet<string>): KeepPlan {
  const { def } = p.ctx;
  const fresh = new Map<string, Item>();
  const currentItem = (id: string): Item | undefined => fresh.get(id) ?? p.ctx.currentItem(id);
  const put = (id: string, fields: Record<string, string>, halves?: DayHalves) => {
    const item = currentItem(id)!;
    fresh.set(id, withHalves({ ...item, fields: { ...item.fields, ...fields } }, halves));
  };
  const notes = new Set<string>();
  const kept = new Map<string, Parameters<typeof G.keptSentence>[0][number]>();
  const picked = p.tasks.filter((t) => chosen.has(t.id));
  for (const t of picked) {
    const plan = planSpan(def, currentItem(t.id)!, t.to);
    if (plan.ok) put(t.id, plan.fields);
    else kept.set(t.ref, { ref: t.ref, why: { text: plan.why } });
  }
  // Une tâche à la fois : une tâche choisie peut aussi être la suivante d'une autre, avec sa durée déjà retrouvée. Sans rien qui l'attende, elle ou l'un de
  // ses parents, il n'y a rien à repousser.
  const awaited = new Set(p.ctx.model.cpmLinks.map((l) => l.pred));
  const leads = (id: string): boolean => {
    const seen = new Set<string>();
    for (let x: string | null = id; x !== null && !seen.has(x); x = currentItem(x)?.parentId ?? null) {
      if (awaited.has(x)) return true;
      seen.add(x);
    }
    return false;
  };
  for (const t of picked) {
    if (!leads(t.id)) continue;
    const w = successorWrites({ ...p.ctx, currentItem }, { id: t.id, ...planningSpan(def, currentItem(t.id)!)! });
    if (!w.ok) {
      notes.add(`Les suivantes de ${t.ref} restent à leur date. ${w.why}`);
      continue;
    }
    // Une suivante que la personne ne peut pas changer ferait refuser tout le reste : celles-là restent, et c'est dit.
    const refused = w.writes.map((x) => p.rightNote(currentItem(x.item.id)!.typeKey)).find((why) => why !== null);
    if (refused) {
      notes.add(`Les suivantes de ${t.ref} restent à leur date. ${refused}`);
      continue;
    }
    for (const x of w.writes) put(x.item.id, x.fields, x.halves?.after);
    for (const k of w.kept) kept.set(k.ref, k);
    if (w.note) notes.add(w.note);
  }
  const writes: ShiftWrite[] = [];
  const followers: KeepPlan['followers'] = [];
  for (const [id, now] of fresh) {
    const was = p.ctx.currentItem(id)!;
    const fields = Object.fromEntries(Object.entries(now.fields).filter(([k, v]) => v !== was.fields[k])) as Record<string, string>;
    const halves = halvesChange(was, halvesOf(now) ?? WHOLE_DAYS);
    if (Object.keys(fields).length === 0 && !halves.halves) continue;
    writes.push({ item: was, fields, before: Object.fromEntries(Object.keys(fields).map((k) => [k, (was.fields[k] as string | null | undefined) ?? null])), ...halves });
    if (!chosen.has(id)) followers.push({ ref: was.ref, title: was.title, from: planningSpan(def, was)!, to: planningSpan(def, now)! });
    else for (const line of limitWarnings(was.ref, schedulingOf(was), planningSpan(def, now)!, p.ctx.rowDays.get(id)?.calendar ?? null)) notes.add(line);
  }
  const spans = new Map(picked.map((t) => [t.id, planningSpan(def, currentItem(t.id)!)!]));
  const sentence = G.keptSentence([...kept.values()]);
  return { writes, spans, followers, notes: sentence ? [...notes, sentence] : [...notes] };
}

export type Kept = { ok: true; undos: DatesUndo[] } | { ok: false; why: string };

/** Écrit tout, ou rien. */
export async function keepDurations(call: CallFn, atomic: Atomic<CallFn>, writes: readonly ShiftWrite[], refOf: (id: string) => string): Promise<Kept> {
  const out = await writeShift(call as unknown as GanttCall, writes, undefined, atomic as unknown as Atomic<GanttCall>);
  return out.failed ? { ok: false, why: `${refOf(out.failed.itemId)} : ${out.failed.why}` } : { ok: true, undos: out.steps };
}

/** Remet toutes les dates d'avant, ou aucune ; rend la raison d'un refus. */
export async function undoKeep(atomic: Atomic<CallFn>, undos: readonly DatesUndo[], refOf: (id: string) => string): Promise<string | null> {
  try {
    await atomic(async (call) => {
      for (const u of [...undos].reverse()) {
        const r = await revertGesture(call as unknown as GanttCall, u);
        if (!r.ok) throw new Error(`${refOf(u.itemId)} : ${r.why}`);
      }
    });
    return null;
  } catch (e) {
    return e instanceof Error || typeof (e as { message?: unknown } | null)?.message === 'string' ? (e as { message: string }).message : 'échec inattendu.';
  }
}
