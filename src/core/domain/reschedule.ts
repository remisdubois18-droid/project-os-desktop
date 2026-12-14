/**
 * Recalcul du planning (audit du 2026-12-11, constat FUN-05, story US-051 ; décision D-323 ; UC-16, UC-21) : noyau pur, sans base, sans horloge, sans
 * exception. Il dit **où chaque tâche doit être** d'après ses dépendances, comme le calcul de Microsoft Project (touche F9) ; il n'écrit rien (la vue
 * montre le résultat, puis écrit en un seul lot avec un seul « Annuler »).
 *
 * Règles (celles de Microsoft Project, avec les règles de lien du produit, `link-timing.ts`, les mêmes que le chemin critique et le repoussement) :
 * - passage avant dans l'ordre des liens : une tâche commence dès que tous ses liens entrants le permettent (fin → début, début → début, fin → fin,
 *   début → fin, avec décalage positif ou négatif en jours de travail du calendrier du lien) ;
 * - sa durée en jours de travail **de son calendrier** (la personne en charge, sinon l'équipe) est gardée ;
 * - « Début au plus tôt le » (`notBefore`, contrainte « Ne pas commencer avant » de Microsoft Project) : la tâche ne commence jamais avant ce jour. La
 *   vue la met à la date écrite de chaque tâche quand rien ne doit avancer (mode par défaut : seulement repousser, comme D-258) ;
 * - début du projet (`projectStart`) : borne commune, comme Microsoft Project ;
 * - une tâche sans aucune borne (ni lien entrant, ni contrainte, ni début du projet) reste où elle est ;
 * - jamais déplacées, et dites quand un lien voudrait les repousser : tâche terminée, commencée (son début réel est acquis, comme dans
 *   Microsoft Project), récapitulative (sa barre suit ses sous-tâches) ; leurs dates réelles servent à leurs successeurs ;
 * - tâche annulée ou sans dates : hors du calcul (comme le chemin critique) ; liens vers un autre projet, vers une tâche hors du calcul, ou en double
 *   entre les deux mêmes tâches : ignorés et comptés ;
 * - placement : le jour qui porte la tâche est calé sur un jour de travail de son calendrier, sa durée en jours de travail est gardée (au moins 1) ;
 *   une tâche bien placée telle qu'écrite n'est touchée que si elle peut commencer plus tôt (sans « début au plus tôt ») ;
 * - dépendances en boucle : refus, aucun plan ; jours de l'équipe non lus : aucun calcul (jamais de repli sur les jours du calendrier).
 */
import type { StateCategory } from '../contracts/method';
import { cycleMembers } from './critical-path';
import { isIsoDate } from './dates';
import { effectiveTiming, linkCalendar, linkGap, shiftWorkdays, type DependencyType, type TimedTask } from './link-timing';
import { workdayGap } from './workday-spans';
import { countWorkdays, isWorkday, type WorkCalendar } from './workdays';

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
  hasChildren?: boolean;
  /** Dates qui ne peuvent pas être écrites (type sans date modifiable, élément introuvable) : jamais déplacée, ses successeurs partent de ses dates. */
  locked?: boolean;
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

export type FixedReason = 'done' | 'started' | 'parent' | 'locked' | 'out_of_range';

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

/** Plus grand décalage essayé, en jours de travail (bien au-delà de 2000 à 2999 : une date hors bornes arrête la recherche avant). */
const K_MAX = 1 << 20;

/**
 * Le plus petit k tel que `ok(k)`, sachant `ok` croissant (faux puis vrai) ; `null` si une date sort de 2000 à 2999 avant de trouver. Recherche par
 * bonds doublés depuis 0, puis par dichotomie : quelques dizaines d'essais quel que soit l'écart (relecture indépendante : jamais un pas à la fois).
 */
function smallestK(ok: (k: number) => boolean | null): number | null {
  const v0 = ok(0);
  if (v0 === null) return null;
  let yes: number;
  let no: number;
  if (v0) {
    // Vrai dès 0 : chercher vers le passé le premier faux (une date hors bornes compte comme faux : on ne descend pas plus bas).
    yes = 0;
    let step = 1;
    for (;;) {
      if (step > K_MAX) return yes;
      const v = ok(-step);
      if (v !== true) {
        no = -step;
        break;
      }
      yes = -step;
      step *= 2;
    }
  } else {
    no = 0;
    let step = 1;
    for (;;) {
      if (step > K_MAX) return null;
      const v = ok(step);
      if (v === null) return null;
      if (v) {
        yes = step;
        break;
      }
      no = step;
      step *= 2;
    }
  }
  while (yes - no > 1) {
    const mid = Math.floor((yes + no) / 2);
    if (ok(mid) === true) yes = mid;
    else no = mid;
  }
  return yes;
}

const ordered = (t: RescheduleTask): TimedTask | null => {
  if (!isIsoDate(t.start) || !isIsoDate(t.end)) return null;
  const [start, end] = t.start <= t.end ? [t.start, t.end] : [t.end, t.start];
  return { start: t.milestone ? end : start, end, milestone: t.milestone };
};

const fixedReason = (t: RescheduleTask): FixedReason | null =>
  t.hasChildren ? 'parent' : t.locked ? 'locked' : t.category === 'done' ? 'done' : t.category === 'active' ? 'started' : null;

export function reschedule(a: RescheduleInput): ReschedulePlan {
  if (a.calendar === null) return { status: 'no_calendar' };
  const team = a.calendar;
  const byId = new Map<string, RescheduleTask>();
  const order: string[] = [];
  const dates = new Map<string, TimedTask>();
  for (const t of a.tasks) {
    if (byId.has(t.id)) continue;
    byId.set(t.id, t);
    // Annulée : hors du calcul, comme pour le chemin critique (et comme une tâche inactive de Microsoft Project) ; ses liens sont ignorés.
    const d = t.category === 'cancelled' ? null : ordered(t);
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
    if (seen.has(key)) {
      ignoredLinks += 1;
      continue;
    }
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

  /** Jour qui porte une tâche : son début, ou la date d'un jalon. */
  const anchorOf = (t: TimedTask): string => (t.milestone ? t.end : t.start);
  for (const id of topo) {
    const task = byId.get(id)!;
    const d = dates.get(id)!;
    const cal = calOf(id);
    const linksIn = incoming.get(id) ?? [];
    const floors = [task.notBefore, projectStart].filter((f): f is string => isIsoDate(f));
    // Aucune borne (ni lien entrant, ni contrainte, ni début du projet) : la tâche reste où elle est.
    if (linksIn.length === 0 && floors.length === 0) continue;
    /** Toutes les bornes respectées par ces dates ? `null` : une date hors de 2000 à 2999. */
    const fits = (t: TimedTask): boolean | null => {
      for (const e of linksIn) {
        const g = linkGap(linkCalendar(e, calOf(e.pred), cal), e.type, e.lag, dates.get(e.pred)!, t);
        if (g === null) return null;
        if (g < 0) return false;
      }
      return floors.every((f) => anchorOf(t) >= f);
    };
    // Placement à k jours de travail de la tâche : le jour qui la porte est calé sur un jour de travail, puis sa durée en jours de travail est gardée
    // (comme Microsoft Project : une tâche écrite à partir d'un samedi garde ses 5 jours de travail).
    const days = d.milestone ? 0 : Math.max(1, countWorkdays(cal, d.start, d.end));
    const base = isWorkday(cal, anchorOf(d)) ? anchorOf(d) : shiftWorkdays(cal, anchorOf(d), 1);
    const placed = (k: number): TimedTask | null => {
      const s0 = base === null ? null : shiftWorkdays(cal, base, k);
      if (s0 === null) return null;
      if (d.milestone) return { start: s0, end: s0, milestone: true };
      const e0 = days === 1 ? s0 : shiftWorkdays(cal, s0, days - 1);
      return e0 === null ? null : { start: s0, end: e0, milestone: false };
    };
    const asWritten = fits(d);
    const k = smallestK((x) => {
      const t = placed(x);
      return t === null ? null : fits(t);
    });
    const target = k === null ? null : placed(k);
    const late = (t: TimedTask) => workdayGap(cal, anchorOf(d), anchorOf(t)) ?? 0;
    const why = fixedReason(task);
    if (why !== null) {
      if (asWritten !== true) fixed.push({ id, reason: why, days: target ? Math.max(late(target), 1) : 0 });
      continue;
    }
    if (target === null) {
      if (asWritten !== true) fixed.push({ id, reason: 'out_of_range', days: 0 });
      continue;
    }
    // Bien placée telle qu'écrite et rien de plus tôt n'est permis : on n'y touche pas.
    if (asWritten === true && anchorOf(target) >= anchorOf(d)) continue;
    if (target.start === d.start && target.end === d.end) continue;
    dates.set(id, target);
    moves.push({ id, days: late(target), before: { start: d.start, end: d.end }, start: target.start, end: target.end });
  }
  return { status: 'ok', moves, fixed, ignoredLinks, finishBefore, finishAfter: finishOf() };
}
