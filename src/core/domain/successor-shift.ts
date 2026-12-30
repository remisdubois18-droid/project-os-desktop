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
 * - parent (`bars`) : sa barre suit ses sous-éléments déplacés, et ses propres liens partent d'elle ; il n'est jamais déplacé, et c'est dit quand un lien
 *   vers sa fin n'est plus tenu ;
 * - parcours dans l'ordre des liens ; un successeur atteint par plusieurs liens prend le plus grand repoussement ;
 * - repoussement = le plus petit nombre k de jours de travail **du successeur** (sa personne responsable, sinon l'équipe) qui rend l'écart du lien
 *   positif ou nul ; son début avance de k jours de travail et sa durée en jours de travail est gardée (`shifted`) ; un jalon bouge d'un bloc ;
 * - plusieurs tâches déplacées d'un même geste (D-942) : aucune n'est repoussée en plus ; un lien entre elles qui n'est plus tenu (jours de travail
 *   différents d'une personne à l'autre) est dit ;
 * - jamais déplacés, et dits : élément commencé (comme le recalcul), terminé ou annulé (seulement si le lien le demanderait),
 *   sans dates, hors de la vue, dans un autre projet ; un repoussement qui sortirait de 2000 à 2999 ;
 * - plus de `SHIFT_MAX` éléments à repousser : aucun plan (« trop d'éléments ») ; dépendances en boucle atteintes : refus, aucun plan ;
 * - jours de l'équipe non lus : aucun repoussement (jamais de repli sur les jours du calendrier).
 */
import type { StateCategory } from '../contracts/method';
import { isIsoDate } from './dates';
import { barPart, type DayHalves } from './day-halves';
import { successorShiftInHalves } from './half-plan';
import { effectiveTiming, linkCalendar, linkGap, shifted, type DependencyType, type TimedTask } from './link-timing';
import { barSpan } from './parent-links';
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
  /** Un début réel est noté : la tâche est commencée, même si son statut ne le dit pas. */
  started?: boolean;
  /** Jours de la ligne (personne responsable, sinon équipe) ; `null` : ceux de l'équipe (`ShiftInput.calendar`). */
  calendar: WorkCalendar | null;
  /** Repli sur l'équipe faute de lire les jours de la personne : la mention de la ligne, rendue avec le repoussement. */
  mention?: string | null;
  /** Contrainte de date (D-555) : la tâche n'est jamais repoussée au-delà de « au plus tard » ou « exactement ». */
  constraint?: TaskConstraint | null;
  /** Commence l'après-midi, finit à midi (D-1368). */
  halves?: DayHalves | undefined;
  /** Calcul en demi-journées (`half-plan.ts`) : un jalon avance d'autant de places à la fois, une tâche en jours en dure au moins autant ; absent : 1. */
  grain?: number;
}

export interface ShiftLink {
  pred: string;
  succ: string;
  type?: DependencyType;
  lag?: number;
  /** L'autre extrémité est dans un autre projet. */
  external?: boolean;
}

export interface MovedTask {
  id: string;
  start: string;
  end: string;
  /** Ses demi-journées après le geste ; absent : celles qu'elle a. */
  halves?: DayHalves | undefined;
}

export interface ShiftInput {
  /** La tâche du geste et ses nouvelles dates (fin comprise), ou toutes celles d'un geste sur plusieurs barres (D-942). */
  moved: MovedTask | readonly MovedTask[];
  /** Éléments du Planning (la vue), avec leurs dates d'avant le geste. */
  tasks: readonly ShiftTask[];
  links: readonly ShiftLink[];
  /** Jours de l'équipe ; `null` : non lus, aucun repoussement. */
  calendar: WorkCalendar | null;
  /** Éléments du projet (pour dire « hors de la vue » plutôt que « autre projet ») ; absent : tout lien non externe vers un inconnu est « hors de la vue ». */
  projectItemIds?: ReadonlySet<string>;
  /**
   * Lien ajouté ou changé dans le Gantt : seul ce lien est suivi depuis la tâche `moved` (ses autres liens ne sont pas rouverts). Plusieurs suivantes :
   * un lien posé sur un parent vaut pour ses sous-éléments.
   */
  via?: { succs: ReadonlySet<string> };
  /** Parents et leurs sous-éléments sans enfant (`shiftTree`) : la barre d'un parent va du premier début à la dernière fin de ceux qui ont des dates. */
  bars?: ReadonlyMap<string, readonly string[]>;
  max?: number;
}

export type KeptReason = 'moved' | 'parent' | 'started' | 'done' | 'cancelled' | 'no_dates' | 'outside_view' | 'other_project' | 'out_of_range' | 'constraint';

export interface ShiftStep {
  id: string;
  /** Jours de travail du successeur dont il est repoussé (> 0). */
  days: number;
  start: string;
  end: string;
  mention: string | null;
  /** Demi-journées après le déplacement (D-1368) ; absent : aucune tâche du calcul n'en a. */
  halves?: DayHalves;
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

export function planSuccessorShift(a: ShiftInput): ShiftPlan {
  if (a.calendar === null) return { status: 'no_calendar' };
  const inHalves = successorShiftInHalves(a, planSuccessorShift);
  if (inHalves) return inHalves;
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
  const placed = new Map<string, TimedTask>();
  for (const m of 'id' in a.moved ? [a.moved] : a.moved) {
    const at = ordered({ ...m, milestone: byId.get(m.id)?.milestone ?? false, category: null, calendar: null });
    if (at) placed.set(m.id, at);
  }
  if (placed.size === 0) return { status: 'ok', shifts: [], kept: [] };

  // Barre d'un parent : du premier début à la dernière fin de ses sous-éléments ; sans sous-élément daté, ses propres dates.
  const bars = a.bars ?? new Map<string, readonly string[]>();
  const barOf = (id: string): TimedTask | null => {
    const span = barSpan(bars.get(id), (x) => {
      const d = dates.get(x);
      return d && barPart(team, d);
    });
    return span ? { ...span, milestone: false } : (dates.get(id) ?? null);
  };
  for (const id of bars.keys()) {
    const bar = barOf(id);
    if (bar) dates.set(id, bar);
  }
  for (const [id, at] of placed) dates.set(id, at);

  const out = new Map<string, ShiftLink[]>();
  for (const l of a.links) (out.get(l.pred) ?? out.set(l.pred, []).get(l.pred)!).push(l);
  // Du sous-élément vers ses parents qui ont des liens : leur barre se recompte après lui. Un lien ajouté (`via`) n'en rouvre aucun autre.
  const up = new Map<string, string[]>();
  for (const [p, below] of bars) if (out.has(p)) for (const id of below) if (!placed.has(id) || !a.via) (up.get(id) ?? up.set(id, []).get(id)!).push(p);

  const kept: { id: string; reason: KeptReason }[] = [];
  const keep = (id: string, reason: KeptReason) => {
    if (!kept.some((k) => k.id === id)) kept.push({ id, reason });
  };
  /** Même règle que le recalcul (`reschedule.ts`) : ce qui est commencé, terminé ou annulé ne bouge pas. */
  const heldBy = (t: ShiftTask): 'started' | 'done' | 'cancelled' | null =>
    t.category === 'done' || t.category === 'cancelled' ? t.category : t.category === 'active' || t.started ? 'started' : null;
  /** Un successeur qui peut être repoussé : dans la vue, daté, ni commencé, ni terminé, ni annulé. */
  const movable = (id: string): boolean => {
    const t = byId.get(id);
    return !!t && dates.has(id) && !bars.has(id) && heldBy(t) === null;
  };
  /** Ce qui se recompte après `id` : ses suivantes déplaçables et la barre de ses parents. */
  const nextOf = (id: string): string[] => [...(out.get(id) ?? []).filter((l) => !l.external && movable(l.succ)).map((l) => l.succ), ...(up.get(id) ?? [])];

  // Éléments atteignables depuis les tâches du geste par des successeurs déplaçables ; dépendances en boucle : refus.
  const reach = new Set<string>(placed.keys());
  const stack = [...reach];
  while (stack.length > 0) {
    const id = stack.pop()!;
    for (const x of nextOf(id)) {
      if (reach.has(x)) continue;
      reach.add(x);
      stack.push(x);
    }
  }
  const indeg = new Map<string, number>([...reach].map((id) => [id, 0]));
  for (const id of reach) for (const x of nextOf(id)) indeg.set(x, indeg.get(x)! + 1);
  const queue = [...reach].filter((id) => indeg.get(id) === 0);
  const topo: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const x of nextOf(id)) {
      indeg.set(x, indeg.get(x)! - 1);
      if (indeg.get(x) === 0) queue.push(x);
    }
  }
  if (topo.length < reach.size) {
    const order = a.tasks.map((t) => t.id);
    const ids = [...reach].filter((id) => !topo.includes(id)).sort((x, y) => order.indexOf(x) - order.indexOf(y));
    return { status: 'cycle', ids };
  }

  // Parcours dans l'ordre des liens : chaque élément a reçu tous ses prédécesseurs qui ont bougé.
  const changed = new Set<string>(placed.keys());
  const need = new Map<string, number>();
  const shifts: ShiftStep[] = [];
  const ontoBars: { l: ShiftLink; p: TimedTask }[] = [];
  for (const id of topo) {
    if (!placed.has(id) && bars.has(id)) {
      const [was, now] = [dates.get(id), barOf(id)];
      if (now) dates.set(id, now);
      if (now && (was?.start !== now.start || was.end !== now.end)) changed.add(id);
    } else if (!placed.has(id)) {
      const grain = byId.get(id)?.grain ?? 1;
      const step = dates.get(id)?.milestone ? grain : 1;
      const k = Math.ceil((need.get(id) ?? 0) / step) * step;
      if (k > 0) {
        const next = shifted(calOf(id), dates.get(id)!, k, grain);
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
    for (const l of (out.get(id) ?? []).filter((x) => !via || !placed.has(id) || via.succs.has(x.succ))) {
      const timing = effectiveTiming({ type: l.type, lag: l.lag });
      if (l.external) {
        keep(l.succ, 'other_project');
        continue;
      }
      if (bars.has(l.succ)) {
        ontoBars.push({ l, p });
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
      if (placed.has(l.succ)) {
        keep(l.succ, 'moved');
        continue;
      }
      const held = heldBy(target);
      if (held !== null) {
        keep(l.succ, held);
        continue;
      }
      // Le plus petit k (jours de travail du successeur) qui rend l'écart positif ou nul : départ à −écart, puis ajusté (l'écart croît avec k).
      const sCal = calOf(l.succ);
      const gapAt = (k: number): number | null => {
        const moved = shifted(sCal, s, k, target.grain ?? 1);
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
  // Liens vers la fin d'un parent : contrôlés sur sa barre une fois tout déplacé ; il ne bouge pas, c'est dit.
  for (const { l, p } of ontoBars) {
    const bar = dates.get(l.succ);
    const gap = bar ? edgeGap(effectiveTiming({ type: l.type, lag: l.lag }), calOf(l.pred), calOf(l.succ), p, bar) : null;
    if (gap !== null && gap < 0) keep(l.succ, 'parent');
  }
  return { status: 'ok', shifts, kept };
}
