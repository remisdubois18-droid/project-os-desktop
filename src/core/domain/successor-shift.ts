/**
 * Plan de repoussement des successeurs (GANTT-LIENS, D-258 ; UC-16, UC-21) : noyau pur, sans base, sans horloge, sans exception. Quand une tâche bouge
 * dans le Gantt, il dit **qui repousser et de combien** ; il n'écrit rien (la vue écrit par `items.update`, un élément à la fois, et garde une seule
 * annulation).
 *
 * Règles (fiche GANTT-LIENS, écrites au guide) :
 * - **seulement repousser** (décision du propriétaire, D-258, mot pour mot : « Non, seulement repousser (Recommandé) ») : un successeur déjà assez
 *   loin ne bouge pas ; quand la tâche recule, rien n'avance ; avancer reste un geste volontaire ;
 * - les liens suivis partent d'un élément qui a bougé (la tâche du geste, puis chaque successeur repoussé) ; chaque lien est contrôlé par les règles de
 *   `link-timing.ts` (type, décalage, calendrier du lien), les mêmes que le chemin critique ;
 * - parcours dans l'ordre des liens ; un successeur atteint par plusieurs liens prend le plus grand repoussement ;
 * - repoussement = le plus petit nombre k de jours de travail **du successeur** (sa personne responsable, sinon l'équipe) qui rend l'écart du lien
 *   positif ou nul ; début et fin sont repoussés ensemble de k jours de travail (sa durée en jours de travail est gardée) ; un jalon bouge d'un bloc ;
 * - jamais déplacés, et dits : élément terminé ou annulé (seulement si le lien le demanderait ; ses propres successeurs suivent ses dates réelles),
 *   sans dates, hors de la vue, dans un autre projet ; un repoussement qui sortirait de 2000 à 2999 ;
 * - plus de `SHIFT_MAX` éléments à repousser : aucun plan (« trop d'éléments ») ; dépendances en boucle atteintes : refus, aucun plan ;
 * - jours de l'équipe non lus : aucun repoussement (jamais de repli sur les jours du calendrier).
 */
import type { StateCategory } from '../contracts/method';
import { isIsoDate } from './dates';
import { effectiveTiming, linkCalendar, linkGap, shiftWorkdays, type DependencyType, type TimedTask } from './link-timing';
import { constraintBreach, isCeiling, type TaskConstraint } from './task-constraint';
import type { WorkCalendar } from './workdays';

const isCeilingBroken = (c: TaskConstraint | null | undefined, span: { start: string; end: string }, cal: WorkCalendar): boolean =>
  !!c && isCeiling(c.type) && constraintBreach(c, span, cal) === 'late';

/** Borne d'un geste (fiche GANTT-LIENS) : au-delà, rien n'est écrit et la phrase le dit. */
export const SHIFT_MAX = 200;

export interface ShiftTask {
  id: string;
  /** Période prévue (fin comprise) ; `null` : sans dates. */
  start: string | null;
  end: string | null;
  milestone: boolean;
  category: StateCategory | null;
  /** Jours de la ligne (personne responsable, sinon équipe) ; `null` : ceux de l'équipe (`ShiftInput.calendar`). */
  calendar: WorkCalendar | null;
  /** Repli sur l'équipe faute de lire les jours de la personne : la mention de la ligne, rendue avec le repoussement. */
  mention?: string | null;
  /** Contrainte de date (D-555) : la tâche n'est jamais repoussée au-delà de « au plus tard » ou « exactement ». */
  constraint?: TaskConstraint | null;
}

export interface ShiftLink {
  pred: string;
  succ: string;
  type?: DependencyType;
  lag?: number;
  /** L'autre extrémité est dans un autre projet. */
  external?: boolean;
}

export interface ShiftInput {
  /** La tâche du geste et ses nouvelles dates (fin comprise). */
  moved: { id: string; start: string; end: string };
  /** Éléments du Planning (la vue), avec leurs dates d'avant le geste. */
  tasks: readonly ShiftTask[];
  links: readonly ShiftLink[];
  /** Jours de l'équipe ; `null` : non lus, aucun repoussement. */
  calendar: WorkCalendar | null;
  /** Éléments du projet (pour dire « hors de la vue » plutôt que « autre projet ») ; absent : tout lien non externe vers un inconnu est « hors de la vue ». */
  projectItemIds?: ReadonlySet<string>;
  /** Lien ajouté ou changé dans le Gantt : seul ce lien est suivi depuis la tâche `moved` (ses autres liens ne sont pas rouverts). */
  via?: { pred: string; succ: string };
  max?: number;
}

export type KeptReason = 'done' | 'cancelled' | 'no_dates' | 'outside_view' | 'other_project' | 'out_of_range' | 'constraint';

export interface ShiftStep {
  id: string;
  /** Jours de travail du successeur dont il est repoussé (> 0). */
  days: number;
  start: string;
  end: string;
  mention: string | null;
}

export type ShiftPlan =
  | { status: 'ok'; shifts: ShiftStep[]; kept: { id: string; reason: KeptReason }[] }
  | { status: 'cycle'; ids: string[] }
  | { status: 'too_many'; max: number }
  | { status: 'no_calendar' };

/** Écart du lien P → S avec les dates données ; `null` hors de 2000 à 2999. */
function edgeGap(e: { type: DependencyType; lag: number }, pCal: WorkCalendar, sCal: WorkCalendar, p: TimedTask, s: TimedTask): number | null {
  return linkGap(linkCalendar(e, pCal, sCal), e.type, e.lag, p, s);
}

const ordered = (t: ShiftTask): TimedTask | null => {
  if (!isIsoDate(t.start) || !isIsoDate(t.end)) return null;
  const [start, end] = t.start <= t.end ? [t.start, t.end] : [t.end, t.start];
  return { start: t.milestone ? end : start, end, milestone: t.milestone };
};

/** Dates de `t` repoussées de `k` jours de travail de `cal` (jalon : d'un bloc, à sa date) ; `null` hors bornes. Aide commune (CH-12) : aussi appelée par le report d'une demande de changement (`core/changes/report-plan.ts`). */
export function shifted(cal: WorkCalendar, t: TimedTask, k: number): TimedTask | null {
  if (t.milestone) {
    const d = shiftWorkdays(cal, t.end, k);
    return d === null ? null : { start: d, end: d, milestone: true };
  }
  const start = shiftWorkdays(cal, t.start, k);
  const end = shiftWorkdays(cal, t.end, k);
  return start === null || end === null ? null : { start, end, milestone: false };
}

export function planSuccessorShift(a: ShiftInput): ShiftPlan {
  if (a.calendar === null) return { status: 'no_calendar' };
  const team = a.calendar;
  const max = a.max ?? SHIFT_MAX;
  const byId = new Map<string, ShiftTask>();
  for (const t of a.tasks) if (!byId.has(t.id)) byId.set(t.id, t);
  const calOf = (id: string): WorkCalendar => byId.get(id)?.calendar ?? team;

  // Dates en cours : celles d'avant le geste, puis la tâche du geste à ses nouvelles dates.
  const dates = new Map<string, TimedTask>();
  for (const t of byId.values()) {
    const d = ordered(t);
    if (d) dates.set(t.id, d);
  }
  const movedTask = byId.get(a.moved.id);
  const movedDates = ordered({ id: a.moved.id, start: a.moved.start, end: a.moved.end, milestone: movedTask?.milestone ?? false, category: null, calendar: null });
  if (!movedDates) return { status: 'ok', shifts: [], kept: [] };
  dates.set(a.moved.id, movedDates);

  const out = new Map<string, ShiftLink[]>();
  for (const l of a.links) out.set(l.pred, [...(out.get(l.pred) ?? []), l]);

  const kept: { id: string; reason: KeptReason }[] = [];
  const keep = (id: string, reason: KeptReason) => {
    if (!kept.some((k) => k.id === id)) kept.push({ id, reason });
  };
  /** Un successeur qui peut être repoussé : dans la vue, daté, ni terminé ni annulé. */
  const movable = (id: string): boolean => {
    const t = byId.get(id);
    return !!t && dates.has(id) && t.category !== 'done' && t.category !== 'cancelled';
  };

  // Éléments atteignables depuis la tâche du geste par des successeurs déplaçables ; dépendances en boucle : refus.
  const reach = new Set<string>([a.moved.id]);
  const stack = [a.moved.id];
  while (stack.length > 0) {
    const id = stack.pop()!;
    for (const l of out.get(id) ?? []) {
      if (l.external || !movable(l.succ) || reach.has(l.succ)) continue;
      reach.add(l.succ);
      stack.push(l.succ);
    }
  }
  const indeg = new Map<string, number>([...reach].map((id) => [id, 0]));
  for (const id of reach) for (const l of out.get(id) ?? []) if (!l.external && reach.has(l.succ)) indeg.set(l.succ, indeg.get(l.succ)! + 1);
  const queue = [...reach].filter((id) => indeg.get(id) === 0);
  const topo: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const l of out.get(id) ?? []) {
      if (l.external || !reach.has(l.succ)) continue;
      indeg.set(l.succ, indeg.get(l.succ)! - 1);
      if (indeg.get(l.succ) === 0) queue.push(l.succ);
    }
  }
  if (topo.length < reach.size || !topo.includes(a.moved.id)) {
    const order = a.tasks.map((t) => t.id);
    const ids = [...reach].filter((id) => !topo.includes(id)).sort((x, y) => order.indexOf(x) - order.indexOf(y));
    return { status: 'cycle', ids };
  }

  // Parcours dans l'ordre des liens : chaque élément a reçu tous ses prédécesseurs qui ont bougé.
  const changed = new Set<string>([a.moved.id]);
  const need = new Map<string, number>();
  const shifts: ShiftStep[] = [];
  for (const id of topo) {
    if (id !== a.moved.id) {
      const k = need.get(id) ?? 0;
      if (k > 0) {
        const next = shifted(calOf(id), dates.get(id)!, k);
        if (next === null) keep(id, 'out_of_range');
        else if (isCeilingBroken(byId.get(id)?.constraint, next, calOf(id))) keep(id, 'constraint');
        else {
          dates.set(id, next);
          changed.add(id);
          shifts.push({ id, days: k, start: next.start, end: next.end, mention: byId.get(id)?.mention ?? null });
          if (shifts.length > max) return { status: 'too_many', max };
        }
      }
    }
    if (!changed.has(id)) continue;
    const p = dates.get(id)!;
    const via = a.via;
    for (const l of (out.get(id) ?? []).filter((x) => !via || id !== a.moved.id || x.succ === via.succ)) {
      const timing = effectiveTiming({ type: l.type, lag: l.lag });
      if (l.external) {
        keep(l.succ, 'other_project');
        continue;
      }
      const target = byId.get(l.succ);
      if (!target) {
        keep(l.succ, a.projectItemIds && !a.projectItemIds.has(l.succ) ? 'other_project' : 'outside_view');
        continue;
      }
      const s = dates.get(l.succ);
      if (!s) {
        keep(l.succ, 'no_dates');
        continue;
      }
      const gap = edgeGap(timing, calOf(id), calOf(l.succ), p, s);
      if (gap === null) {
        keep(l.succ, 'out_of_range');
        continue;
      }
      if (gap >= 0) continue;
      if (target.category === 'done' || target.category === 'cancelled') {
        keep(l.succ, target.category);
        continue;
      }
      // Le plus petit k (jours de travail du successeur) qui rend l'écart positif ou nul : départ à −écart, puis ajusté (l'écart croît avec k).
      const sCal = calOf(l.succ);
      const gapAt = (k: number): number | null => {
        const moved = shifted(sCal, s, k);
        return moved === null ? null : edgeGap(timing, calOf(id), sCal, p, moved);
      };
      let k = -gap;
      let g = gapAt(k);
      for (let i = 0; i < 800 && g !== null && g < 0; i += 1) g = gapAt(++k);
      for (let i = 0; i < 800 && k > 1; i += 1) {
        const lower = gapAt(k - 1);
        if (lower === null || lower < 0) break;
        k -= 1;
      }
      if (g === null || g < 0) {
        keep(l.succ, 'out_of_range');
        continue;
      }
      need.set(l.succ, Math.max(need.get(l.succ) ?? 0, k));
    }
  }
  return { status: 'ok', shifts, kept };
}
