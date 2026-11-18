/**
 * Chemin critique et marges en jours de travail (BAO-3, UC-16 ; D-255, D-256) : noyau pur, sans base, sans horloge, sans exception. Les problèmes
 * sont rendus comme des données (écartés, retards sur une dépendance, calendrier absent).
 *
 * **Le calcul ne déplace aucune date** (même principe que `step-durations.ts` et D-112 (7)) : aucun recalcul automatique des successeurs.
 * - « Au plus tôt » = la période prévue de la tâche (début et fin écrits) ; rien n'est repoussé par ses prédécesseurs.
 * - « Au plus tard » = passage arrière sur les liens fin → début : une tâche doit finir avant le début au plus tard de chacun de ses successeurs, et au
 *   plus tard à la fin prévue la plus tardive des tâches calculées (fin du projet).
 * - Marge totale = jours de travail entre la fin prévue et la fin au plus tard ; marge libre = jours de travail entre la fin prévue et le début prévu
 *   du successeur le plus proche (ou la fin du projet sans successeur). Négative : le successeur commence avant la fin du prédécesseur (retard sur une
 *   dépendance, listé dans `lateLinks`). Critique : marge totale nulle ou négative.
 * - Un jalon dure 0 jour, à la fin de sa journée : la tâche qui le suit le jour de travail suivant n'a aucun écart.
 *
 * Les jours se comptent par `countWorkdays` et `isWorkday` (`workdays.ts`), une demi-journée compte 1 comme partout ailleurs (D-136). Chaque date est
 * repérée par son rang de jour de travail depuis le premier début calculé : une tâche occupe les rangs ]début, fin] ; sa durée est `countWorkdays(début,
 * fin)`. Calendrier absent : aucun calcul, aucun repli sur les jours du calendrier.
 */
import { dayNumber, fromDayNumber, isIsoDate } from './dates';
import { MAX_DATE, MIN_DATE, addWorkdays, countWorkdays, isWorkday, type WorkCalendar } from './workdays';

export interface CriticalPathTask {
  id: string;
  /** Début prévu (AAAA-MM-JJ) ; `null` ou invalide : tâche écartée (`no_dates`). */
  start: string | null;
  /** Fin prévue, comprise. Deux dates inversées sont remises dans l'ordre (comme `planningSpan`). */
  end: string | null;
  /** Jalon : 0 jour, à la fin du jour `end`. */
  milestone?: boolean;
}

/** Lien fin → début : `succ` commence après la fin de `pred`. Un lien `depends_on` (`fromId` dépend de `toId`) donne `pred = toId`, `succ = fromId`. */
export interface CriticalPathLink {
  pred: string;
  succ: string;
  /** L'autre extrémité est dans un autre projet : montrée, jamais calculée. */
  external?: boolean;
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
  /** Retards sur une dépendance : le successeur commence `days` jours de travail trop tôt. */
  lateLinks: { pred: string; succ: string; days: number }[];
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
}

/** Composantes fortement connexes (Tarjan, itératif) : les nœuds d'un cycle (taille > 1, ou boucle sur soi). */
function cycleMembers(ids: readonly string[], succ: ReadonlyMap<string, readonly string[]>): Set<string> {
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
    nodes.set(task.id, { id: task.id, start: task.milestone ? end : start, end, milestone: task.milestone === true });
    order.push(task.id);
  }

  // Liens retenus : deux extrémités calculables, sans doublon.
  const edges: { pred: string; succ: string }[] = [];
  const seen = new Set<string>();
  const candidate: { pred: string; succ: string }[] = [];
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
    const key = `${link.pred}\u0000${link.succ}`;
    if (seen.has(key)) continue;
    seen.add(key);
    candidate.push({ pred: link.pred, succ: link.succ });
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

  // Rangs de jours de travail depuis le premier début calculé (R0).
  const r0 = ids.reduce((m, id) => (nodes.get(id)!.start < m ? nodes.get(id)!.start : m), nodes.get(ids[0]!)!.start);
  const rank = (iso: string): number => countWorkdays(cal, r0, iso);
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const id of ids) {
    const n = nodes.get(id)!;
    const finish = rank(n.end);
    ef.set(id, finish);
    es.set(id, n.milestone ? finish : finish - countWorkdays(cal, n.start, n.end));
  }

  // Ordre topologique (Kahn) : graphe sans cycle à ce point.
  const succ = new Map<string, string[]>();
  const indeg = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const e of edges) {
    succ.set(e.pred, [...(succ.get(e.pred) ?? []), e.succ]);
    indeg.set(e.succ, indeg.get(e.succ)! + 1);
  }
  const queue = ids.filter((id) => indeg.get(id) === 0);
  const topo: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const s of succ.get(id) ?? []) {
      indeg.set(s, indeg.get(s)! - 1);
      if (indeg.get(s) === 0) queue.push(s);
    }
  }

  const projectFinish = Math.max(...ids.map((id) => ef.get(id)!));
  const lf = new Map<string, number>();
  const ls = new Map<string, number>();
  for (const id of [...topo].reverse()) {
    const after = succ.get(id) ?? [];
    const finish = after.reduce((m, s) => Math.min(m, ls.get(s)!), projectFinish);
    lf.set(id, finish);
    ls.set(id, finish - (ef.get(id)! - es.get(id)!));
  }

  // Date du rang `k` : le k-ième jour de travail depuis R0 (k ≥ 1) ; pour k ≤ 0, le (1 − k)-ième jour de travail avant R0. `null` hors bornes.
  const dateAt = (k: number): string | null => {
    try {
      if (k >= 1) return addWorkdays(cal, fromDayNumber(dayNumber(r0) - 1), k);
      let left = 1 - k;
      for (let n = dayNumber(r0) - 1; n >= dayNumber(MIN_DATE); n -= 1) {
        const iso = fromDayNumber(n);
        if (isWorkday(cal, iso)) {
          left -= 1;
          if (left === 0) return iso;
        }
      }
      return null;
    } catch {
      return null;
    }
  };

  const lateLinks: CriticalPathResult['lateLinks'] = [];
  for (const e of edges) {
    const gap = es.get(e.succ)! - ef.get(e.pred)!;
    if (gap < 0) lateLinks.push({ pred: e.pred, succ: e.succ, days: -gap });
  }

  const tasks: ScheduledTask[] = ids.map((id) => {
    const n = nodes.get(id)!;
    const duration = ef.get(id)! - es.get(id)!;
    const totalFloat = lf.get(id)! - ef.get(id)!;
    const after = succ.get(id) ?? [];
    const freeFloat = after.length === 0 ? projectFinish - ef.get(id)! : Math.min(...after.map((s) => es.get(s)! - ef.get(id)!));
    const lateFinish = dateAt(lf.get(id)!);
    const lateStart = n.milestone || duration === 0 ? lateFinish : dateAt(ls.get(id)! + 1);
    return { id, duration, earlyStart: n.start, earlyFinish: n.end, lateStart, lateFinish, totalFloat, freeFloat, critical: totalFloat <= 0 };
  });
  const finish = ids.reduce((m, id) => (nodes.get(id)!.end > m ? nodes.get(id)!.end : m), nodes.get(ids[0]!)!.end);
  return { status: 'ok', tasks, excludedTasks, excludedLinks, lateLinks, finish };
}
