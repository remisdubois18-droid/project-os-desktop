/**
 * Planning en demi-journées (D-1368 ; UC-16) : passage d'un calcul écrit en jours à deux places par jour (`day-halves.ts`), et retour. Chaque calcul du
 * planning (`critical-path.ts`, `reschedule.ts`, `successor-shift.ts`) appelle d'abord la fonction d'ici, avec lui-même : `null`, aucune tâche ne porte
 * de demi-journée et il se fait en jours, comme toujours. Les nombres de jours rendus peuvent alors finir par 0,5.
 */
import type { CriticalPathInput, CriticalPathResult } from './critical-path';
import { countedHalves, dayOfHalf, fromHalves, halfAt, halfCalendar, halfOfPlace, halvesFit, sameHalves, toHalves, WHOLE_DAYS, type DayHalves, type HalvedSpan } from './day-halves';
import type { RescheduleInput, ReschedulePlan, RescheduleTask } from './reschedule';
import type { ShiftInput, ShiftPlan } from './successor-shift';
import type { TaskConstraint } from './task-constraint';
import { shiftWorkdays } from './link-timing';
import { workdayGap } from './workday-spans';
import { isWorkday, type WorkCalendar } from './workdays';

interface Halvable {
  start: string | null;
  end: string | null;
  milestone?: boolean;
  halves?: DayHalves | undefined;
}

/** Période dans l'ordre, telle que les calculs la lisent ; `null` : une date manque. */
function spanOf(t: Halvable): (HalvedSpan & { milestone: boolean }) | null {
  if (!t.start || !t.end) return null;
  const [start, end] = t.start <= t.end ? [t.start, t.end] : [t.end, t.start];
  return { start: t.milestone ? end : start, end, milestone: t.milestone === true, halves: t.halves };
}
const placed = (cal: WorkCalendar, t: Halvable): { start: string | null; end: string | null } => {
  const span = spanOf(t);
  return span ? toHalves(cal, span) : { start: t.start, end: t.end };
};

/**
 * Deux places à la fois pour une tâche comptée en jours entiers (sa durée, son reste), et pour un jalon : il garde sa moitié de journée, donc il avance ou
 * recule de jours entiers.
 */
function grainOf(cal: WorkCalendar, t: Halvable): { grain?: number } {
  const span = spanOf(t);
  const h = span && countedHalves(cal, span);
  return t.milestone || !h || (!h.start && !h.end) ? { grain: 2 } : {};
}

/** Date d'une contrainte : au matin pour un début, au soir pour une fin ; un jalon, ou la tâche déjà placée ce jour-là, garde sa demi-journée. */
function constraintAt(c: TaskConstraint | null | undefined, cal: WorkCalendar, t: Halvable, margins = false): TaskConstraint | null {
  if (!c || c.date === null) return c ?? null;
  const at = placed(cal, t);
  const own = (edge: string | null): string | null => (edge !== null && dayOfHalf(edge) === c.date ? edge : null);
  if (c.type === 'snet') return { ...c, date: halfAt(c.date, 0) };
  // Un plafond porte sur le jour : commencer ce jour-là l'après-midi, c'est encore commencer au plus tard ce jour-là. La marge d'une tâche en jours entiers
  // se compte en jours entiers.
  if (c.type === 'fnlt' || (c.type === 'snlt' && !t.milestone && !(margins && grainOf(cal, t).grain))) return { ...c, date: halfAt(c.date, 1) };
  if (t.milestone) {
    // « Exactement le » un jour chômé : le jour de travail suivant, comme en jours entiers.
    const day = c.type === 'mso' && !isWorkday(cal, c.date) ? shiftWorkdays(cal, c.date, 1) : c.date;
    return { ...c, date: halfAt(day ?? c.date, at.end !== null && halfOfPlace(at.end) === 0 ? 0 : 1) };
  }
  if (c.type === 'fnet' && !isWorkday(cal, c.date)) return { ...c, date: halfAt(shiftWorkdays(cal, c.date, 1) ?? c.date, 1) };
  if (c.type === 'fnet' || c.type === 'mfo') return { ...c, date: own(at.end) ?? halfAt(c.date, 1) };
  return { ...c, date: own(at.start) ?? halfAt(c.date, 0) };
}

/** Jours entiers d'une tâche entière avant et après, comme sans demi-journée (elle a pu être écrite sur un jour chômé) ; `null` : à compter en places. */
const daysBetween = (cal: WorkCalendar, was: HalvedSpan, now: HalvedSpan, byEnd = false): number | null =>
  sameHalves(was.halves, WHOLE_DAYS) && sameHalves(now.halves, WHOLE_DAYS) ? ((byEnd ? workdayGap(cal, was.end, now.end) : workdayGap(cal, was.start, now.start)) ?? 0) : null;

const twice = <L extends { lag?: number }>(links: readonly L[]): L[] => links.map((l) => (l.lag ? { ...l, lag: l.lag * 2 } : l));

const halved = (tasks: readonly Halvable[], ...dates: readonly (string | null | undefined)[]): boolean =>
  tasks.some((t) => t.halves && (t.halves.start || t.halves.end)) && halvesFit([...dates, ...tasks.flatMap((t) => [t.start, t.end])]);

export function criticalPathInHalves(a: CriticalPathInput, run: (a: CriticalPathInput) => CriticalPathResult): CriticalPathResult | null {
  const team = a.calendar;
  if (team === null || !halved(a.tasks, ...a.tasks.flatMap((t) => [t.deadline, t.constraint?.date]))) return null;
  const r = run({
    calendar: halfCalendar(team),
    links: twice(a.links),
    tasks: a.tasks.map((t) => {
      const cal = t.calendar ?? team;
      return { ...t, ...placed(cal, t), ...grainOf(cal, t), halves: undefined, calendar: halfCalendar(cal), deadline: halfAt(t.deadline, 1), constraint: constraintAt(t.constraint, cal, t, true) };
    }),
  });
  return {
    ...r,
    finish: dayOfHalf(r.finish),
    lateLinks: r.lateLinks.map((l) => ({ ...l, days: l.days / 2, ...(l.lag ? { lag: l.lag / 2 } : {}) })),
    tasks: r.tasks.map((t) => ({
      ...t,
      duration: t.duration / 2,
      earlyStart: dayOfHalf(t.earlyStart),
      earlyFinish: dayOfHalf(t.earlyFinish),
      lateStart: dayOfHalf(t.lateStart),
      lateFinish: dayOfHalf(t.lateFinish),
      totalFloat: t.totalFloat / 2,
      freeFloat: t.freeFloat / 2,
    })),
  };
}

export function rescheduleInHalves(a: RescheduleInput, run: (a: RescheduleInput) => ReschedulePlan): ReschedulePlan | null {
  const team = a.calendar;
  if (team === null || !halved(a.tasks, a.projectStart, a.statusDate, ...a.tasks.flatMap((t) => [t.notBefore, t.constraint?.date, t.deadline, t.actualStart, t.actualEnd]))) return null;
  const byId = new Map(a.tasks.map((t) => [t.id, t]));
  const task = (t: RescheduleTask): RescheduleTask => {
    const cal = t.calendar ?? team;
    const at = placed(cal, t);
    const anchor = t.milestone ? at.end : at.start;
    /** La demi-journée où la tâche est déjà, si c'est le même jour. */
    const here = (iso: string | null | undefined, edge: string | null, half: 0 | 1) => (iso && edge !== null && dayOfHalf(edge) === iso ? edge : halfAt(iso, half));
    return {
      ...t,
      ...at,
      halves: undefined,
      calendar: halfCalendar(cal),
      notBefore: here(t.notBefore, anchor, 0),
      constraint: constraintAt(t.constraint, cal, t),
      // « Ne pas finir avant le » un jour chômé : la fin écrite tient déjà ce jour-là ; déplacée, la tâche ira au soir du jour de travail suivant.
      endHeld: t.constraint?.type === 'fnet' && t.constraint.date !== null && at.end !== null && at.end >= halfAt(t.constraint.date, 1),
      deadline: halfAt(t.deadline, 1),
      actualStart: here(t.actualStart, anchor, t.milestone ? 1 : 0),
      actualEnd: here(t.actualEnd, at.end, 1),
      ...grainOf(cal, t),
    };
  };
  const plan = run({ ...a, calendar: halfCalendar(team), projectStart: halfAt(a.projectStart, 0), statusDate: halfAt(a.statusDate, 1), links: twice(a.links), tasks: a.tasks.map(task) });
  if (plan.status !== 'ok') return plan;
  return {
    ...plan,
    fixed: plan.fixed.map((f) => ({ ...f, days: f.days / 2 })),
    finishBefore: dayOfHalf(plan.finishBefore),
    finishAfter: dayOfHalf(plan.finishAfter),
    moves: plan.moves.flatMap((m) => {
      const t = byId.get(m.id)!;
      const was = spanOf(t)!;
      const cal = t.calendar ?? team;
      const now = fromHalves(cal, { start: m.start, end: m.end, milestone: t.milestone });
      if (now.start === was.start && now.end === was.end && sameHalves(now.halves, was.halves)) return [];
      return [{ ...m, days: daysBetween(cal, was, now, m.late && now.start === was.start) ?? m.days / 2, before: { start: was.start, end: was.end }, start: now.start, end: now.end, halves: now.halves }];
    }),
  };
}

export function successorShiftInHalves(a: ShiftInput, run: (a: ShiftInput) => ShiftPlan): ShiftPlan | null {
  const team = a.calendar;
  const moved = 'id' in a.moved ? [a.moved] : a.moved;
  if (team === null || !halved([...a.tasks, ...moved.map((m) => ({ ...m, milestone: false }))], ...a.tasks.map((t) => t.constraint?.date))) return null;
  const byId = new Map(a.tasks.map((t) => [t.id, t]));
  const plan = run({
    ...a,
    calendar: halfCalendar(team),
    links: twice(a.links),
    moved: moved.map((m) => {
      const t = byId.get(m.id);
      const at = placed(t?.calendar ?? team, { ...m, halves: m.halves ?? t?.halves, milestone: t?.milestone ?? false });
      return { id: m.id, start: at.start!, end: at.end! };
    }),
    tasks: a.tasks.map((t) => {
      const cal = t.calendar ?? team;
      return { ...t, ...placed(cal, t), ...grainOf(cal, t), halves: undefined, calendar: halfCalendar(cal), constraint: constraintAt(t.constraint, cal, t) };
    }),
  });
  if (plan.status !== 'ok') return plan;
  return {
    ...plan,
    shifts: plan.shifts.map((s) => {
      const t = byId.get(s.id)!;
      const cal = t.calendar ?? team;
      const was = spanOf(t)!;
      const now = fromHalves(cal, { start: s.start, end: s.end, milestone: t.milestone });
      const places = halfCalendar(cal);
      const [from, to] = [toHalves(cal, was), s].map((x) => (t.milestone ? x.end : x.start)) as [string, string];
      return { ...s, days: daysBetween(cal, was, now) ?? (workdayGap(places, from, to) ?? s.days) / 2, start: now.start, end: now.end, halves: now.halves };
    }),
  };
}
