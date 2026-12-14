/**
 * Recalcul du planning (audit du 2026-12-11, constat FUN-05, story US-051 ; décision D-323 ; UC-16, UC-21) : noyau pur, sans base, sans horloge, sans
 * exception. Il dit **où chaque tâche doit être** d'après ses dépendances, comme le calcul de Microsoft Project (touche F9) ; il n'écrit rien (la vue
 * montre le résultat, puis écrit en un seul lot avec un seul « Annuler »).
 *
 * Règles (celles de Microsoft Project, avec les règles de lien du produit, `link-timing.ts`, les mêmes que le chemin critique et le repoussement) :
 * - passage avant dans l'ordre des liens : une tâche commence dès que tous ses liens entrants le permettent (fin → début, début → début, fin → fin,
 *   début → fin, avec décalage positif ou négatif en jours de travail du calendrier du lien) ;
 * - sa durée en jours de travail **de son calendrier** (la personne en charge, sinon l'équipe) est gardée : début et fin bougent ensemble ;
 * - « Début au plus tôt le » (`notBefore`, contrainte « Ne pas commencer avant » de Microsoft Project) : la tâche ne commence jamais avant ce jour. La
 *   vue la met à la date écrite de chaque tâche quand rien ne doit avancer (mode par défaut : seulement repousser, comme D-258) ;
 * - début du projet (`projectStart`) : borne commune, comme Microsoft Project ;
 * - une tâche sans aucune borne (ni lien entrant, ni contrainte, ni début du projet) reste où elle est ;
 * - jamais déplacées, et dites quand un lien voudrait les repousser : tâche terminée, annulée, commencée (son début réel est acquis, comme dans
 *   Microsoft Project), récapitulative (sa barre suit ses sous-tâches) ; leurs dates réelles servent à leurs successeurs ;
 * - liens vers un autre projet ou vers une tâche hors du calcul : ignorés et comptés ; tâche sans dates : hors du calcul ;
 * - dépendances en boucle : refus, aucun plan ; jours de l'équipe non lus : aucun calcul (jamais de repli sur les jours du calendrier).
 */
import type { StateCategory } from '../contracts/method';
import { cycleMembers } from './critical-path';
import { isIsoDate } from './dates';
import { effectiveTiming, linkCalendar, linkGap, type DependencyType, type TimedTask } from './link-timing';
import { shifted } from './successor-shift';
import { workdayGap } from './workday-spans';
import type { WorkCalendar } from './workdays';

export interface RescheduleTask {
  id: string;
  /** Période écrite (fin comprise) ; `null` : sans dates, hors du calcul. */
  start: string | null;
  end: string | null;
  milestone: boolean;
  category: StateCategory | null;
  /** Jours de la personne en charge ; `null` : ceux de l'équipe (`RescheduleInput.calendar`). */
  calendar: WorkCalendar | null;
  /** Tâche récapitulative (ses sous-tâches portent le travail) : jamais déplacée. */
  summary?: boolean;
  /** « Début au plus tôt le » (AAAA-MM-JJ) ; `null` ou absent : aucune. */
  notBefore?: string | null;
}

export interface RescheduleLink {
  pred: string;
  succ: string;
  type?: DependencyType;
  lag?: number;
  /** L'autre extrémité est dans un autre projet. */
  external?: boolean;
}

export interface RescheduleInput {
  tasks: readonly RescheduleTask[];
  links: readonly RescheduleLink[];
  /** Jours de l'équipe ; `null` : non lus, aucun calcul. */
  calendar: WorkCalendar | null;
  /** Début du projet : aucune tâche ne commence avant ; absent : pas de borne commune. */
  projectStart?: string | null;
}

export type FixedReason = 'done' | 'cancelled' | 'started' | 'summary' | 'out_of_range';

export interface RescheduleMove {
  id: string;
  /** Jours de travail de la tâche (son calendrier) : positif = repoussée, négatif = avancée. */
  days: number;
  before: { start: string; end: string };
  start: string;
  end: string;
}

export type ReschedulePlan =
  | {
      status: 'ok';
      /** Tâches à déplacer, dans l'ordre des liens. */
      moves: RescheduleMove[];
      /** Tâches qu'un lien voudrait repousser de `days` jours de travail mais qui ne bougent pas, et pourquoi. */
      fixed: { id: string; reason: FixedReason; days: number }[];
      /** Liens ignorés : vers un autre projet, vers une tâche hors du calcul ou sans dates. */
      ignoredLinks: number;
      /** Fin la plus tardive des tâches calculées, avant et après le recalcul. */
      finishBefore: string | null;
      finishAfter: string | null;
    }
  | { status: 'cycle'; ids: string[] }
  | { status: 'no_calendar' };

/** Borne d'essais d'une recherche : bien au-delà de tout écart réel (le premier essai tombe presque toujours juste). */
const SEARCH_MAX = 4000;

/**
 * Le plus petit k tel que `ok(k)` (vrai pour tout k assez grand, `ok` croissant) en partant de `guess` ; `null` si `ok` sort des bornes (2000 à 2999)
 * ou si la recherche n'aboutit pas.
 */
function smallestK(ok: (k: number) => boolean | null, guess: number): number | null {
  let k = guess;
  let v = ok(k);
  for (let i = 0; i < SEARCH_MAX && v === false; i += 1) v = ok(++k);
  if (v !== true) return null;
  for (let i = 0; i < SEARCH_MAX; i += 1) {
    if (ok(k - 1) !== true) return k;
    k -= 1;
  }
  return null;
}

const ordered = (t: RescheduleTask): TimedTask | null => {
  if (!isIsoDate(t.start) || !isIsoDate(t.end)) return null;
  const [start, end] = t.start <= t.end ? [t.start, t.end] : [t.end, t.start];
  return { start: t.milestone ? end : start, end, milestone: t.milestone };
};

const fixedReason = (t: RescheduleTask): FixedReason | null =>
  t.summary ? 'summary' : t.category === 'done' ? 'done' : t.category === 'cancelled' ? 'cancelled' : t.category === 'active' ? 'started' : null;

export function reschedule(a: RescheduleInput): ReschedulePlan {
  if (a.calendar === null) return { status: 'no_calendar' };
  const team = a.calendar;
  const byId = new Map<string, RescheduleTask>();
  const order: string[] = [];
  const dates = new Map<string, TimedTask>();
  for (const t of a.tasks) {
    if (byId.has(t.id)) continue;
    byId.set(t.id, t);
    const d = ordered(t);
    if (d) {
      dates.set(t.id, d);
      order.push(t.id);
    }
  }
  const calOf = (id: string): WorkCalendar => byId.get(id)?.calendar ?? team;

  type Edge = { pred: string; succ: string; type: DependencyType; lag: number };
  const edges: Edge[] = [];
  const seen = new Set<string>();
  let ignoredLinks = 0;
  for (const l of a.links) {
    if (l.external || !dates.has(l.pred) || !dates.has(l.succ)) {
      ignoredLinks += 1;
      continue;
    }
    const key = `${l.pred}\u0000${l.succ}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ pred: l.pred, succ: l.succ, ...effectiveTiming({ type: l.type, lag: l.lag }) });
  }

  const succ = new Map<string, string[]>();
  for (const e of edges) succ.set(e.pred, [...(succ.get(e.pred) ?? []), e.succ]);
  const inCycle = cycleMembers(order, succ);
  if (inCycle.size > 0) return { status: 'cycle', ids: order.filter((id) => inCycle.has(id)) };

  // Ordre des liens (Kahn), stable sur l'ordre reçu.
  const incoming = new Map<string, Edge[]>();
  const indeg = new Map<string, number>(order.map((id) => [id, 0]));
  for (const e of edges) {
    incoming.set(e.succ, [...(incoming.get(e.succ) ?? []), e]);
    indeg.set(e.succ, indeg.get(e.succ)! + 1);
  }
  const queue = order.filter((id) => indeg.get(id) === 0);
  const topo: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const s of succ.get(id) ?? []) {
      indeg.set(s, indeg.get(s)! - 1);
      if (indeg.get(s) === 0) queue.push(s);
    }
  }

  const finishOf = (): string | null => {
    let f: string | null = null;
    for (const d of dates.values()) if (f === null || d.end > f) f = d.end;
    return f;
  };
  const finishBefore = finishOf();
  const moves: RescheduleMove[] = [];
  const fixed: { id: string; reason: FixedReason; days: number }[] = [];
  const projectStart = isIsoDate(a.projectStart) ? a.projectStart : null;

  for (const id of topo) {
    const task = byId.get(id)!;
    const d = dates.get(id)!;
    const cal = calOf(id);
    /** Pour chaque borne (lien entrant, contrainte, début du projet), le plus petit décalage qui la respecte ; `null` : hors de 2000 à 2999. */
    const bounds: (number | null)[] = [];
    for (const e of incoming.get(id) ?? []) {
      const p = dates.get(e.pred)!;
      const c = linkCalendar(e, calOf(e.pred), cal);
      const gapAt = (k: number): number | null => {
        const moved = shifted(cal, d, k);
        return moved === null ? null : linkGap(c, e.type, e.lag, p, moved);
      };
      const g0 = gapAt(0);
      bounds.push(
        g0 === null
          ? null
          : smallestK((k) => {
              const g = gapAt(k);
              return g === null ? null : g >= 0;
            }, -g0),
      );
    }
    for (const floor of [task.notBefore, projectStart]) {
      if (!isIsoDate(floor)) continue;
      // Un jalon n'a qu'une date (sa fin) : la contrainte porte sur elle.
      const startOf = (t: TimedTask) => (t.milestone ? t.end : t.start);
      bounds.push(
        smallestK((k) => {
          const moved = shifted(cal, d, k);
          return moved === null ? null : startOf(moved) >= floor;
        }, workdayGap(cal, startOf(d), floor) ?? 0),
      );
    }
    // Aucune borne : la tâche reste où elle est. Une borne hors de 2000 à 2999 : `null`.
    if (bounds.length === 0) continue;
    const need = bounds.some((k) => k === null) ? null : Math.max(...(bounds as number[]));
    if (need === 0) continue;
    const why = fixedReason(task);
    if (why !== null) {
      if (need !== null && need > 0) fixed.push({ id, reason: why, days: need });
      continue;
    }
    const next = need === null ? null : shifted(cal, d, need);
    if (need === null || next === null) {
      fixed.push({ id, reason: 'out_of_range', days: need ?? 0 });
      continue;
    }
    dates.set(id, next);
    moves.push({ id, days: need, before: { start: d.start, end: d.end }, start: next.start, end: next.end });
  }
  return { status: 'ok', moves, fixed, ignoredLinks, finishBefore, finishAfter: finishOf() };
}
