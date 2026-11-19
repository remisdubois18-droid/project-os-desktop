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
 * Calendrier (relance 1, réponse du propriétaire du 2026-11-18, D-256 : « Ceux de la personne en charge ») : chaque tâche compte sur **ses** jours
 * (`CriticalPathTask.calendar`, ceux de la personne en charge), sinon sur ceux de l'équipe (`CriticalPathInput.calendar`). Le passage arrière se fait en
 * dates : fin au plus tard = le dernier jour de travail de la tâche au plus tard à la fin du projet et avant le début au plus tard de chaque successeur
 * (le jour même pour un jalon) ; début au plus tard = durée − 1 jours de travail de la tâche en arrière. Marges : `workdayGap` sur le calendrier de la
 * tâche ; retard sur une dépendance : compté sur le calendrier du prédécesseur.
 *
 * Les jours se comptent par `countWorkdays`, `isWorkday` (`workdays.ts`) et `workdayGap` (`workday-spans.ts`) ; une demi-journée compte 1 comme partout
 * ailleurs (D-136). Calendrier de l'équipe absent : aucun calcul, aucun repli sur les jours du calendrier.
 */
import { dayNumber, fromDayNumber, isIsoDate } from './dates';
import { workdayGap } from './workday-spans';
import { MAX_DATE, MIN_DATE, countWorkdays, isWorkday, type WorkCalendar } from './workdays';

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
  calendar: WorkCalendar | null;
}

/** Veille de `iso`, `null` avant 2000. */
function dayBefore(iso: string | null): string | null {
  if (iso === null) return null;
  const d = fromDayNumber(dayNumber(iso) - 1);
  return inRange(d) ? d : null;
}

/** Dernier jour de travail de `cal` au plus tard le jour `iso` ; `null` si aucun depuis 2000. */
function lastWorkdayAtOrBefore(cal: WorkCalendar, iso: string): string | null {
  try {
    for (let n = dayNumber(iso); n >= dayNumber(MIN_DATE); n -= 1) {
      const day = fromDayNumber(n);
      if (isWorkday(cal, day)) return day;
    }
  } catch {
    return null;
  }
  return null;
}

/** Le `k`-ième jour de travail de `cal` avant `iso` (`iso` exclu ; `k` = 0 rend `iso`) ; `null` si la borne de 2000 est atteinte. */
function workdaysBack(cal: WorkCalendar, iso: string, k: number): string | null {
  if (k === 0) return iso;
  let left = k;
  try {
    for (let n = dayNumber(iso) - 1; n >= dayNumber(MIN_DATE); n -= 1) {
      const day = fromDayNumber(n);
      if (isWorkday(cal, day)) {
        left -= 1;
        if (left === 0) return day;
      }
    }
  } catch {
    return null;
  }
  return null;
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
    nodes.set(task.id, { id: task.id, start: task.milestone ? end : start, end, milestone: task.milestone === true, calendar: task.calendar ?? null });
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

  // Calendrier et durée de chaque tâche : ses propres jours (la personne en charge), sinon ceux de l'équipe.
  const calOf = (id: string): WorkCalendar => nodes.get(id)!.calendar ?? cal;
  const duration = new Map<string, number>();
  for (const id of ids) {
    const n = nodes.get(id)!;
    duration.set(id, n.milestone ? 0 : countWorkdays(calOf(id), n.start, n.end));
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

  // Fin du projet : la fin prévue la plus tardive des tâches calculées.
  const projectFinish = ids.reduce((m, id) => (nodes.get(id)!.end > m ? nodes.get(id)!.end : m), nodes.get(ids[0]!)!.end);

  // Passage arrière, en dates : chaque tâche finit au plus tard le dernier de SES jours de travail qui tombe au plus tard à la fin du projet et avant le
  // début au plus tard de chacun de ses successeurs (le jour même pour un jalon, qui est à la fin de sa journée).
  const lf = new Map<string, string | null>();
  const ls = new Map<string, string | null>();
  for (const id of [...topo].reverse()) {
    let bound: string | null = projectFinish;
    for (const s of succ.get(id) ?? []) {
      const b = nodes.get(s)!.milestone ? lf.get(s)! : dayBefore(ls.get(s)!);
      bound = bound === null || b === null ? null : b < bound ? b : bound;
    }
    const c = calOf(id);
    const finish = bound === null ? null : lastWorkdayAtOrBefore(c, bound);
    lf.set(id, finish);
    const d = duration.get(id)!;
    ls.set(id, finish === null || d === 0 ? finish : workdaysBack(c, finish, d - 1));
  }

  // Point d'arrivée d'un lien vers `s`, vu du prédécesseur : la veille de son début prévu (le jour même pour un jalon).
  const earlyBound = (s: string): string | null => (nodes.get(s)!.milestone ? nodes.get(s)!.end : dayBefore(nodes.get(s)!.start));
  const gap = (c: WorkCalendar, from: string, to: string | null): number => (to === null ? -countWorkdays(c, MIN_DATE, from) : (workdayGap(c, from, to) ?? 0));

  const lateLinks: CriticalPathResult['lateLinks'] = [];
  for (const e of edges) {
    const g = gap(calOf(e.pred), nodes.get(e.pred)!.end, earlyBound(e.succ));
    if (g < 0) lateLinks.push({ pred: e.pred, succ: e.succ, days: -g });
  }

  const tasks: ScheduledTask[] = ids.map((id) => {
    const n = nodes.get(id)!;
    const c = calOf(id);
    const totalFloat = gap(c, n.end, lf.get(id)!);
    const after = succ.get(id) ?? [];
    const freeFloat = after.length === 0 ? gap(c, n.end, projectFinish) : Math.min(...after.map((s) => gap(c, n.end, earlyBound(s))));
    return { id, duration: duration.get(id)!, earlyStart: n.start, earlyFinish: n.end, lateStart: ls.get(id)!, lateFinish: lf.get(id)!, totalFloat, freeFloat, critical: totalFloat <= 0 };
  });
  return { status: 'ok', tasks, excludedTasks, excludedLinks, lateLinks, finish: projectFinish };
}
