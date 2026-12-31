/**
 * Chemin critique et marges en jours de travail (BAO-3, UC-16 ; D-255, D-256) : noyau pur, sans base, sans horloge, sans exception. Les problèmes
 * sont rendus comme des données (écartés, retards sur une dépendance, calendrier absent).
 *
 * **Le calcul ne déplace aucune date** (même principe que `step-durations.ts` et D-112 (7)) : le calcul lui-même ne repousse rien. Le repoussement des
 * successeurs après un geste du Gantt (GANTT-LIENS, D-258) est fait par `successor-shift.ts`, avec les mêmes règles de lien (`link-timing.ts`).
 * - « Au plus tôt » = la période prévue de la tâche (début et fin écrits) ; rien n'est repoussé par ses prédécesseurs.
 * - « Au plus tard » = passage arrière sur les liens, selon leur type et leur décalage (`link-timing.ts`, GANTT-LIENS) : pour « fin → début, 0 jour »,
 *   une tâche doit finir avant le début au plus tard de chacun de ses successeurs ; toujours au plus tard à la fin prévue la plus tardive des tâches
 *   calculées (fin du projet).
 * - Marge totale = jours de travail entre la fin prévue et la fin au plus tard ; marge libre = le plus petit écart des liens sortants (`linkGap` ; pour
 *   « fin → début, 0 jour » : jours de travail entre la fin prévue et le début prévu du successeur), ou jusqu'à la fin du projet sans successeur.
 *   Négative : retard sur une dépendance, listé dans `lateLinks`. Critique : marge totale nulle ou négative.
 * - Un jalon dure 0 jour, à la fin de sa journée : la tâche qui le suit le jour de travail suivant n'a aucun écart.
 *
 * Calendrier (relance 1, réponse du propriétaire du 2026-11-18, D-256 : « Ceux de la personne en charge ») : chaque tâche compte sur **ses** jours
 * (`CriticalPathTask.calendar`, ceux de la personne en charge), sinon sur ceux de l'équipe (`CriticalPathInput.calendar`). Le passage arrière se fait en
 * dates : fin au plus tard = le dernier jour de travail de la tâche au plus tard à la fin du projet et avant la borne de chaque lien sortant (pour
 * « fin → début, 0 jour » : avant le début au plus tard du successeur, le jour même pour un jalon) ; début au plus tard = durée − 1 jours de travail de
 * la tâche en arrière. Marge totale : `workdayGap` sur le calendrier de la tâche ; écart d'un lien et retard : sur le calendrier du lien (celui du
 * prédécesseur pour « fin → début, 0 jour », règle de BAO-3 ; sinon celui du successeur, `linkCalendar`).
 *
 * Les jours se comptent par `countWorkdays`, `isWorkday` (`workdays.ts`) et `workdayGap` (`workday-spans.ts`) ; une demi-journée compte 1 comme partout
 * ailleurs (D-136). Calendrier de l'équipe absent : aucun calcul, aucun repli sur les jours du calendrier.
 */
import { isIsoDate } from './dates';
import type { DayHalves } from './day-halves';
import { criticalPathInHalves } from './half-plan';
import { dependencyGap, effectiveTiming, lastWorkdayAtOrBefore, linkCalendar, predLateBound, shiftWorkdays, workedMorning, type DependencyType } from './link-timing';
import { heldDate, type TaskConstraint } from './task-constraint';
import { workdayGap } from './workday-spans';
import { MAX_DATE, MIN_DATE, countWorkdays, type WorkCalendar } from './workdays';

export interface CriticalPathTask {
  id: string;
  /** Début prévu (AAAA-MM-JJ) ; `null` ou invalide : tâche écartée (`no_dates`). */
  start: string | null;
  /** Fin prévue, comprise. Deux dates inversées sont remises dans l'ordre (comme `planningSpan`). */
  end: string | null;
  /** Jalon : 0 jour, à la fin du jour `end`. */
  milestone?: boolean;
  /** Jours de travail de la personne en charge (relance 1, D-256) ; absent ou `null` : ceux de l'équipe (`CriticalPathInput.calendar`). */
  calendar?: WorkCalendar | null;
  /** Date limite (D-555) : borne la fin au plus tard, donc la marge (négative si la fin prévue la dépasse) ; sans effet sur les dates. */
  deadline?: string | null;
  /** Contrainte de date (D-555, D-1238) : « au plus tard » et « exactement » bornent la fin au plus tard comme une date limite ; sans effet sur les dates. */
  constraint?: TaskConstraint | null;
  /** Commence l'après-midi, finit à midi (D-1368). */
  halves?: DayHalves | undefined;
  /** Calcul en demi-journées (`half-plan.ts`) : une tâche comptée en jours dure au moins ce nombre de places ; absent : 1. */
  grain?: number;
}

/**
 * Lien de dépendance. Un lien `depends_on` (`fromId` dépend de `toId`) donne `pred = toId`, `succ = fromId`. Sans type ni décalage : fin → début,
 * 0 jour (`succ` commence après la fin de `pred`, règle de BAO-3).
 */
export interface CriticalPathLink {
  pred: string;
  succ: string;
  /** L'autre extrémité est dans un autre projet : montrée, jamais calculée. */
  external?: boolean;
  /** GANTT-LIENS : type du lien (défaut `fs`, fin → début). */
  type?: DependencyType;
  /** GANTT-LIENS : décalage en jours de travail (défaut 0). */
  lag?: number;
  /** D-329 : lien qu'un lien posé sur une tâche récapitulative vaut pour une sous-tâche (`parent-links.ts`) ; gardé en plus d'un lien écrit. */
  inherited?: boolean;
}

export interface ScheduledTask {
  id: string;
  /** Durée en jours de travail (0 pour un jalon). */
  duration: number;
  earlyStart: string;
  earlyFinish: string;
  /** `null` si la date tombe hors de 2000 à 2999. */
  lateStart: string | null;
  lateFinish: string | null;
  /** Marge totale, en jours de travail (négative : retard). */
  totalFloat: number;
  /** Marge libre, en jours de travail (négative : retard sur un successeur). */
  freeFloat: number;
  critical: boolean;
}

export type TaskExclusion = 'no_dates' | 'out_of_range' | 'cycle';
export type LinkExclusion = 'other_project' | 'unknown_end' | 'excluded_end';

export interface CriticalPathResult {
  status: 'ok' | 'no_calendar';
  /** Tâches calculées, dans l'ordre reçu. */
  tasks: ScheduledTask[];
  excludedTasks: { id: string; reason: TaskExclusion }[];
  excludedLinks: { pred: string; succ: string; reason: LinkExclusion }[];
  /**
   * Retards sur une dépendance : le bout du successeur est `days` jours de travail trop tôt (pour « fin → début, 0 jour » : il commence avant la fin
   * du prédécesseur). `type` et `lag` seulement s'ils diffèrent du défaut.
   */
  lateLinks: { pred: string; succ: string; days: number; type?: DependencyType; lag?: number }[];
  /** GANTT-LIENS : liens dont le bout décalé du prédécesseur sort de 2000 à 2999 (écart inconnu) ; absent s'il n'y en a aucun. */
  outOfRangeLinks?: { pred: string; succ: string }[];
  /** Fin prévue la plus tardive des tâches calculées. */
  finish: string | null;
}

export interface CriticalPathInput {
  tasks: readonly CriticalPathTask[];
  links: readonly CriticalPathLink[];
  /** Calendrier de l'équipe du projet ; `null` : jours non lus. */
  calendar: WorkCalendar | null;
}

const inRange = (iso: string): boolean => iso >= MIN_DATE && iso <= MAX_DATE;

interface Node {
  id: string;
  start: string;
  end: string;
  milestone: boolean;
  calendar: WorkCalendar | null;
  deadline: string | null;
  constraint: TaskConstraint | null;
  grain: number;
}

/** Composantes fortement connexes (Tarjan, itératif) : les nœuds d'un cycle (taille > 1, ou boucle sur soi). */
export function cycleMembers(ids: readonly string[], succ: ReadonlyMap<string, readonly string[]>): Set<string> {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const out = new Set<string>();
  let counter = 0;
  for (const root of ids) {
    if (index.has(root)) continue;
    const work: { id: string; next: number }[] = [{ id: root, next: 0 }];
    index.set(root, counter);
    low.set(root, counter);
    counter += 1;
    stack.push(root);
    onStack.add(root);
    while (work.length > 0) {
      const frame = work[work.length - 1]!;
      const nexts = succ.get(frame.id) ?? [];
      if (frame.next < nexts.length) {
        const w = nexts[frame.next]!;
        frame.next += 1;
        if (!index.has(w)) {
          index.set(w, counter);
          low.set(w, counter);
          counter += 1;
          stack.push(w);
          onStack.add(w);
          work.push({ id: w, next: 0 });
        } else if (onStack.has(w)) {
          low.set(frame.id, Math.min(low.get(frame.id)!, index.get(w)!));
        }
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent) low.set(parent.id, Math.min(low.get(parent.id)!, low.get(frame.id)!));
      if (low.get(frame.id) === index.get(frame.id)) {
        const members: string[] = [];
        for (;;) {
          const w = stack.pop()!;
          onStack.delete(w);
          members.push(w);
          if (w === frame.id) break;
        }
        const selfLoop = members.length === 1 && (succ.get(members[0]!) ?? []).includes(members[0]!);
        if (members.length > 1 || selfLoop) for (const m of members) out.add(m);
      }
    }
  }
  return out;
}

export function criticalPath(a: CriticalPathInput): CriticalPathResult {
  if (a.calendar === null) return { status: 'no_calendar', tasks: [], excludedTasks: [], excludedLinks: [], lateLinks: [], finish: null };
  const inHalves = criticalPathInHalves(a, criticalPath);
  if (inHalves) return inHalves;
  const cal = a.calendar;
  const excludedTasks: CriticalPathResult['excludedTasks'] = [];
  const excludedLinks: CriticalPathResult['excludedLinks'] = [];

  // Tâches retenues : deux dates valides dans 2000 à 2999, remises dans l'ordre.
  const nodes = new Map<string, Node>();
  const order: string[] = [];
  const known = new Set<string>();
  for (const task of a.tasks) {
    if (known.has(task.id)) continue;
    known.add(task.id);
    const s = isIsoDate(task.start) ? task.start : null;
    const e = isIsoDate(task.end) ? task.end : null;
    if (s === null || e === null) {
      excludedTasks.push({ id: task.id, reason: 'no_dates' });
      continue;
    }
    if (!inRange(s) || !inRange(e)) {
      excludedTasks.push({ id: task.id, reason: 'out_of_range' });
      continue;
    }
    const [start, end] = s <= e ? [s, e] : [e, s];
    nodes.set(task.id, { id: task.id, start: task.milestone ? end : start, end, milestone: task.milestone === true, calendar: task.calendar ?? null, deadline: isIsoDate(task.deadline) && inRange(task.deadline) ? task.deadline : null, constraint: task.constraint ?? null, grain: task.grain ?? 1 });
    order.push(task.id);
  }

  // Liens retenus : deux extrémités calculables, sans doublon.
  type Edge = { pred: string; succ: string; type: DependencyType; lag: number; inherited?: boolean };
  const edges: Edge[] = [];
  const seen = new Set<string>();
  const candidate: Edge[] = [];
  for (const link of a.links) {
    if (link.external) {
      excludedLinks.push({ pred: link.pred, succ: link.succ, reason: 'other_project' });
      continue;
    }
    if (!known.has(link.pred) || !known.has(link.succ)) {
      excludedLinks.push({ pred: link.pred, succ: link.succ, reason: 'unknown_end' });
      continue;
    }
    if (!nodes.has(link.pred) || !nodes.has(link.succ)) {
      excludedLinks.push({ pred: link.pred, succ: link.succ, reason: 'excluded_end' });
      continue;
    }
    const timing = effectiveTiming({ type: link.type, lag: link.lag });
    // Un lien hérité (D-329) s'ajoute à un lien écrit entre les mêmes tâches ; deux liens d'une même sorte et de même règle n'en font qu'un.
    const key = link.inherited ? `${link.pred}\u0000${link.succ}\u0000${timing.type}\u0000${timing.lag}` : `${link.pred}\u0000${link.succ}`;
    if (seen.has(key) || (link.inherited && seen.has(`${link.pred}\u0000${link.succ}\u0000${timing.type}\u0000${timing.lag}`))) continue;
    seen.add(key);
    if (!link.inherited) seen.add(`${link.pred}\u0000${link.succ}\u0000${timing.type}\u0000${timing.lag}`);
    candidate.push({ pred: link.pred, succ: link.succ, ...timing, ...(link.inherited ? { inherited: true } : {}) });
  }
  const succAll = new Map<string, string[]>();
  for (const e of candidate) succAll.set(e.pred, [...(succAll.get(e.pred) ?? []), e.succ]);
  const inCycle = cycleMembers(order, succAll);
  for (const id of order) if (inCycle.has(id)) excludedTasks.push({ id, reason: 'cycle' });
  for (const e of candidate) {
    if (inCycle.has(e.pred) || inCycle.has(e.succ)) excludedLinks.push({ pred: e.pred, succ: e.succ, reason: 'excluded_end' });
    else edges.push(e);
  }
  const ids = order.filter((id) => !inCycle.has(id));
  if (ids.length === 0) return { status: 'ok', tasks: [], excludedTasks, excludedLinks, lateLinks: [], finish: null };

  // Calendrier et durée de chaque tâche : ses propres jours (la personne en charge), sinon ceux de l'équipe.
  const calOf = (id: string): WorkCalendar => nodes.get(id)!.calendar ?? cal;
  const duration = new Map<string, number>();
  for (const id of ids) {
    const n = nodes.get(id)!;
    duration.set(id, n.milestone ? 0 : countWorkdays(calOf(id), n.start, n.end));
  }

  // Ordre topologique (Kahn) : graphe sans cycle à ce point.
  const out = new Map<string, Edge[]>();
  const indeg = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const e of edges) {
    out.set(e.pred, [...(out.get(e.pred) ?? []), e]);
    indeg.set(e.succ, indeg.get(e.succ)! + 1);
  }
  const queue = ids.filter((id) => indeg.get(id) === 0);
  const topo: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const e of out.get(id) ?? []) {
      indeg.set(e.succ, indeg.get(e.succ)! - 1);
      if (indeg.get(e.succ) === 0) queue.push(e.succ);
    }
  }
  // Calendrier d'un lien : celui du successeur, sauf « fin → début, 0 jour » (celui du prédécesseur, BAO-3).
  const linkCal = (e: Edge): WorkCalendar => linkCalendar(e, calOf(e.pred), calOf(e.succ));

  // Fin du projet : la fin prévue la plus tardive des tâches calculées.
  const projectFinish = ids.reduce((m, id) => (nodes.get(id)!.end > m ? nodes.get(id)!.end : m), nodes.get(ids[0]!)!.end);

  // Passage arrière, en dates : chaque tâche finit au plus tard le dernier de SES jours de travail qui tombe au plus tard à la fin du projet et à la borne
  // de chacun de ses liens sortants (`predLateBound`, `link-timing.ts`) ; pour « fin → début, 0 jour » : avant le début au plus tard du successeur (le
  // jour même pour un jalon, qui est à la fin de sa journée). Une borne sur son début (début → début, début → fin) se reporte sur sa fin par sa durée.
  const lf = new Map<string, string | null>();
  const ls = new Map<string, string | null>();
  for (const id of [...topo].reverse()) {
    const n = nodes.get(id)!;
    const c = calOf(id);
    // Une tâche écrite sur des jours chômés se place comme une tâche d'un jour.
    const d = n.milestone ? 0 : Math.max(n.grain, duration.get(id)!);
    let bound: string | null = projectFinish;
    const tighten = (b: string | null) => {
      bound = bound === null || b === null ? null : b < bound ? b : bound;
    };
    if (n.deadline !== null) tighten(n.deadline);
    const startBounds: (string | null)[] = [];
    // Date qu'une contrainte ne laisse pas dépasser : sur la fin, ou sur le début (reporté sur la fin par la durée, plus bas).
    const held = n.constraint ? heldDate(n.constraint, c) : null;
    if (held !== null && (n.constraint!.type === 'fnlt' || n.constraint!.type === 'mfo')) tighten(held);
    if (held !== null && (n.constraint!.type === 'snlt' || n.constraint!.type === 'mso')) startBounds.push(held);
    for (const e of out.get(id) ?? []) {
      const s = nodes.get(e.succ)!;
      const b = predLateBound(linkCal(e), e.type, e.lag, n, s, { start: ls.get(e.succ)!, end: lf.get(e.succ)! });
      if (b.side === 'end') tighten(b.day);
      else startBounds.push(b.day);
    }
    let finish: string | null = bound === null ? null : lastWorkdayAtOrBefore(c, bound);
    for (const sb of startBounds) {
      const lastStart = sb === null ? null : lastWorkdayAtOrBefore(c, workedMorning(c, sb));
      const f = lastStart === null ? null : d <= 1 ? lastStart : shiftWorkdays(c, lastStart, d - 1);
      finish = finish === null || f === null ? null : f < finish ? f : finish;
    }
    lf.set(id, finish);
    ls.set(id, finish === null || d === 0 ? finish : shiftWorkdays(c, finish, -(d - 1)));
  }

  const gap = (c: WorkCalendar, from: string, to: string | null): number => (to === null ? -countWorkdays(c, MIN_DATE, from) : (workdayGap(c, from, to) ?? 0));
  const task = (id: string) => nodes.get(id)!;
  /**
   * Écart d'un lien : `dependencyGap` (`link-timing.ts`), la règle partagée avec le portefeuille (L1-A) — pour « fin → début, 0 jour », exactement la
   * formule de BAO-3 (calendrier du prédécesseur, veille du début du successeur, le jour même pour un jalon) ; `null` hors de 2000 à 2999.
   */
  const edgeGap = (e: Edge): number | null => dependencyGap(e, task(e.pred), calOf(e.pred), task(e.succ), calOf(e.succ));

  const lateLinks: CriticalPathResult['lateLinks'] = [];
  const outOfRangeLinks: { pred: string; succ: string }[] = [];
  const gaps = new Map<Edge, number | null>();
  for (const e of edges) {
    const g = edgeGap(e);
    gaps.set(e, g);
    if (g === null) outOfRangeLinks.push({ pred: e.pred, succ: e.succ });
    // Un lien hérité n'est pas listé : son retard est celui du lien écrit sur le parent (D-329).
    else if (g < 0 && !e.inherited) lateLinks.push({ pred: e.pred, succ: e.succ, days: -g, ...(e.type !== 'fs' ? { type: e.type } : {}), ...(e.lag !== 0 ? { lag: e.lag } : {}) });
  }

  const tasks: ScheduledTask[] = ids.map((id) => {
    const n = nodes.get(id)!;
    const c = calOf(id);
    const totalFloat = gap(c, n.end, lf.get(id)!);
    const known = (out.get(id) ?? []).map((e) => gaps.get(e)!).filter((g): g is number => g !== null);
    const freeFloat = known.length === 0 ? gap(c, n.end, projectFinish) : Math.min(...known);
    return { id, duration: duration.get(id)!, earlyStart: n.start, earlyFinish: n.end, lateStart: ls.get(id)!, lateFinish: lf.get(id)!, totalFloat, freeFloat, critical: totalFloat <= 0 };
  });
  return { status: 'ok', tasks, excludedTasks, excludedLinks, lateLinks, ...(outOfRangeLinks.length > 0 ? { outOfRangeLinks } : {}), finish: projectFinish };
}
