/**
 * Planning commun à tous les projets (D-616) : lignes d'un projet, fenêtre de dates, repli au départ. Fonctions pures ; le jour est donné.
 * La période d'un élément reste la règle unique du noyau (`planningSpan`, et `projectSpans` pour un élément découpé), l'échelle celle du Planning d'un projet (`planScale`).
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { CommonColumn } from './all-tasks';
import { addDays, dayNumber } from './dates';
import { planScale, scaleAvailable, type ScalePlan, type TimelineScale } from './timeline-scale';
import type { ShownSpans } from './wbs-rollup';
import { planningSpan } from './workday-spans';

/** Jours dessinés au plus de part et d'autre d'aujourd'hui : une année mal tapée n'écrase pas la frise de tous les projets, et « Par mois » tient toujours. */
export const FAR_DAYS = 3650;
/** Au-delà de ce nombre de lignes, les projets s'ouvrent repliés. */
export const FOLD_ABOVE = 200;

export interface Period {
  start: string;
  end: string;
}

export interface PlanRow<T> extends Period {
  task: T;
}

export interface ProjectPlan<T> {
  /** Éléments datés à montrer, rangés par début puis par fin. */
  rows: PlanRow<T>[];
  undated: number;
  /** Début ou fin à plus de dix ans d'aujourd'hui : comptés, pas dessinés. */
  far: number;
  /** Terminés et datés, cachés par le réglage. */
  doneHidden: number;
  /** De la première date à la dernière ; `null` sans ligne. */
  period: Period | null;
}

const refs = new Intl.Collator('fr', { numeric: true });
const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** `spans` : périodes montrées du projet entier (un élément découpé a les dates de ses sous-éléments, même ceux qu'un filtre cache) ; absent : dates propres. */
export function planProject<T extends { item: Item; column: CommonColumn }>(def: MethodDefinition, tasks: readonly T[], today: string, showDone: boolean, spans?: ShownSpans): ProjectPlan<T> {
  const plan: ProjectPlan<T> = { rows: [], undated: 0, far: 0, doneHidden: 0, period: null };
  const [min, max] = [addDays(today, -FAR_DAYS), addDays(today, FAR_DAYS)];
  for (const task of tasks) {
    const span = spans ? spans.of(task.item) : planningSpan(def, task.item);
    if (task.column === 'done' && !showDone) plan.doneHidden += span ? 1 : 0;
    else if (!span) plan.undated += 1;
    else if (span.start < min || span.end > max) plan.far += 1;
    else {
      plan.rows.push({ task, ...span });
      plan.period = plan.period ? { start: span.start < plan.period.start ? span.start : plan.period.start, end: span.end > plan.period.end ? span.end : plan.period.end } : span;
    }
  }
  plan.rows.sort((a, b) => order(a.start, b.start) || order(a.end, b.end) || refs.compare(a.task.item.ref, b.task.item.ref));
  return plan;
}

/** Un seul projet montré s'ouvre toujours : replié, il ne dirait rien. */
export const foldedAtStart = (projects: number, rows: number): boolean => projects > 1 && rows > FOLD_ABOVE;

export interface PlanFrame {
  /** Premier jour dessiné (numéro de jour). */
  from: number;
  /** Jours à montrer, avant d'élargir à la place offerte : ce qui décide des échelles possibles. */
  days: number;
  /** Échelle retenue : le choix, ou « Automatique » s'il est trop fin. */
  scale: TimelineScale;
  plan: ScalePlan;
}

/** Fenêtre de la frise : toutes les périodes et une semaine avant aujourd'hui, avec les marges du Planning d'un projet, puis de quoi remplir `room` pixels. */
export function planFrame(periods: readonly (Period | null)[], today: string, wanted: TimelineScale, room: number): PlanFrame {
  const now = dayNumber(today);
  let from = now - 7;
  let to = now + 7;
  for (const p of periods) {
    if (!p) continue;
    from = Math.min(from, dayNumber(p.start) - 3);
    to = Math.max(to, dayNumber(p.end) + 7);
  }
  from = Math.max(from, now - FAR_DAYS);
  const days = Math.min(Math.max(to, from + 34), now + FAR_DAYS) - from + 1;
  const scale = scaleAvailable(wanted, days) ? wanted : 'auto';
  const plan = planScale(scale, days);
  return { from, days, scale, plan: plan.width < room ? planScale(plan.level, Math.max(days, Math.floor(room / plan.dayWidth))) : plan };
}

/** Place d'une période dans la frise, en pixels, coupée à la fenêtre. */
export function placeOf({ start, end }: Period, { from, plan }: Pick<PlanFrame, 'from' | 'plan'>): { left: number; width: number } {
  const a = Math.max(dayNumber(start), from);
  const b = Math.min(dayNumber(end), from + plan.drawnDays - 1);
  return { left: (a - from) * plan.dayWidth, width: (b - a + 1) * plan.dayWidth };
}
