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
 * - tâche récapitulative (D-329 (2), comme Microsoft Project) : un lien « fin → début » ou « début → début » posé sur elle contraint **chacune de ses
 *   sous-tâches** (à toute profondeur) ; vue comme prédécesseur, elle va du début le plus tôt à la fin la plus tardive de ses sous-tâches calculées
 *   (sans sous-tâche calculée : ses dates propres). Un lien « fin → fin » ou « début → fin » vers elle (refusé par Microsoft Project) ne contraint
 *   que sa barre : s'il n'est pas tenu, elle est dite. Un lien entre une tâche et l'une de ses sous-tâches (refusé par Microsoft Project) est ignoré ;
 * - avancement réel (D-333, comme Microsoft Project) : une tâche qui a un **début réel** commence ce jour-là, quel que soit le mode ; avec une **fin
 *   réelle**, elle finit ce jour-là ; sans fin réelle, elle garde sa durée en jours de travail depuis son début réel. Ses dates écrites sont alignées
 *   sur le réel (déplacement `actual`, même vers le passé) et ses successeurs partent du réel ; un lien ne la repousse jamais (dite `actual` s'il
 *   voudrait). Une tâche dont les dates ne s'écrivent pas (`locked`) n'est pas déplacée, mais ses successeurs partent aussi de son réel ;
 * - travail en retard (D-337, « Replanifier le travail » de Microsoft Project), seulement avec un jour d'état `statusDate` : une tâche commencée non
 *   finie (ni « terminée ») dont le reste, `ceil(durée × (1 − % / 100))` jours de travail, ne tient plus avant sa fin finit le jour de travail qui suit
 *   le jour d'état + ce reste ; une tâche non commencée dont le début est passé part du jour de travail qui suit le jour d'état (durée gardée) ;
 *   déplacements marqués `late`, successeurs qui suivent ; une tâche à venir n'est jamais avancée ;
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
import { countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from './workdays';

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
  /** Tâche récapitulative qui la contient (D-329 (2)) ; `null` ou absent : à la racine. Un parent inconnu du calcul est ignoré. */
  parentId?: string | null;
  /** Dates qui ne peuvent pas être écrites (type sans date modifiable, élément introuvable) : jamais déplacée, ses successeurs partent de ses dates. */
  locked?: boolean;
  /** « Début au plus tôt le » (AAAA-MM-JJ) ; `null` ou absent : aucune. */
  notBefore?: string | null;
  /** Début réel (D-333) ; `null` ou absent : pas commencée au réel. */
  actualStart?: string | null;
  /** Fin réelle (D-333), seulement avec un début réel ; `null` ou absent : pas finie au réel. */
  actualEnd?: string | null;
  /** Pourcentage achevé (D-333), 0 à 100 ; absent : 0. Sert au report du travail en retard (D-337). */
  percentComplete?: number;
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
  /**
   * D-337, « Replanifier le travail inachevé » de Microsoft Project : jour d'état (AAAA-MM-JJ, le jour du poste) après lequel le travail en retard est
   * reporté. Une tâche commencée et non finie garde son début réel, et le reste de sa durée (`1 − pourcentage achevé`, en jours de travail, au moins 1)
   * reprend le premier jour de travail **après** ce jour : sa fin est repoussée si elle tombait avant. Une tâche non commencée (ni début réel, ni
   * terminée, ni commencée par son état) ne commence pas avant ce même jour. Absent : rien n'est reporté (comme avant).
   */
  statusDate?: string | null;
}

export type FixedReason = 'done' | 'started' | 'parent' | 'locked' | 'out_of_range' | 'actual';

export interface RescheduleMove {
  id: string;
  /** Déplacement qui aligne les dates écrites sur l'avancement réel (D-333) ; absent : déplacement par les liens ou les bornes. */
  actual?: true;
  /** D-337 : travail en retard reporté après le jour d'état (`statusDate`). */
  late?: true;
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

/** Début le plus tôt, fin la plus tardive ; `null` sans période. */
const rollup = (spans: readonly TimedTask[]): TimedTask | null =>
  spans.length === 0
    ? null
    : { start: spans.reduce((m, x) => (x.start < m ? x.start : m), spans[0]!.start), end: spans.reduce((m, x) => (x.end > m ? x.end : m), spans[0]!.end), milestone: false };

const fixedReason = (t: RescheduleTask): FixedReason | null =>
  t.hasChildren ? 'parent' : t.locked ? 'locked' : t.category === 'done' ? 'done' : t.category === 'active' ? 'started' : null;

/**
 * Dates d'une tâche d'après son avancement réel (D-333) ; `null` : aucun début réel (ou date invalide). Jalon : la fin réelle, sinon le début réel.
 * Sans fin réelle, la durée écrite (`days` jours de travail, au moins 1) est gardée depuis le début réel ; une date hors de 2000 à 2999 : `null`.
 */
function actualSpan(t: RescheduleTask, d: TimedTask, cal: WorkCalendar, days: number): TimedTask | null {
  // Une tâche récapitulative n'a pas de réel propre (sa barre suit ses sous-tâches, jamais écrite ; relecture D-333).
  if (t.hasChildren) return null;
  const inBounds = (x: string | null | undefined): x is string => isIsoDate(x) && x >= MIN_DATE && x <= MAX_DATE;
  const s = inBounds(t.actualStart) ? t.actualStart : null;
  if (s === null) return null;
  const e = inBounds(t.actualEnd) && t.actualEnd >= s ? t.actualEnd : null;
  if (d.milestone) return { start: e ?? s, end: e ?? s, milestone: true };
  if (e !== null) return { start: s, end: e, milestone: false };
  // Le jour réel est gardé tel quel (même un jour non travaillé : c'est ce qui s'est passé) ; la fin compte les jours de travail qui suivent.
  const first = isWorkday(cal, s) ? s : shiftWorkdays(cal, s, 1);
  const end = first === null ? null : days <= 1 ? first : shiftWorkdays(cal, first, days - 1);
  return end === null ? null : { start: s, end, milestone: false };
}

export function reschedule(a: RescheduleInput): ReschedulePlan {
  if (a.calendar === null) return { status: 'no_calendar' };
  const team = a.calendar;
  const byId = new Map<string, RescheduleTask>();
  const order: string[] = [];
  const dates = new Map<string, TimedTask>();
  for (const t of a.tasks) if (!byId.has(t.id)) byId.set(t.id, t);
  const calOf = (id: string): WorkCalendar => byId.get(id)?.calendar ?? team;

  // Arbre (D-329 (2)) : parent connu du calcul, sans boucle (une chaîne qui reboucle est coupée).
  const parentOf = (id: string): string | null => {
    const p = byId.get(id)?.parentId;
    return p && p !== id && byId.has(p) ? p : null;
  };
  const ancestorsOf = (id: string): string[] => {
    const out: string[] = [];
    const seenUp = new Set<string>([id]);
    for (let p = parentOf(id); p !== null && !seenUp.has(p); p = parentOf(p)) {
      seenUp.add(p);
      out.push(p);
    }
    return out;
  };
  const ancestors = new Map<string, string[]>([...byId.keys()].map((id) => [id, ancestorsOf(id)]));
  // Annulée : hors du calcul, comme pour le chemin critique (et comme une tâche inactive de Microsoft Project) ; ses liens sont ignorés. Une tâche
  // récapitulative sans dates propres entre au calcul par le cumul de ses sous-tâches datées (à toute profondeur, annulées exclues ; relecture D-329).
  const own = new Map<string, TimedTask>();
  for (const [id, t] of byId) {
    const d = t.category === 'cancelled' ? null : ordered(t);
    if (d) own.set(id, d);
  }
  const datedBelow = new Map<string, TimedTask[]>();
  for (const [id, d] of own) for (const anc of ancestors.get(id)!) datedBelow.set(anc, [...(datedBelow.get(anc) ?? []), d]);
  for (const [id, t] of byId) {
    if (t.category === 'cancelled') continue;
    const d = own.get(id) ?? rollup(datedBelow.get(id) ?? []);
    if (d) {
      dates.set(id, d);
      order.push(id);
    }
  }
  /** Sous-tâches calculées de chaque tâche : rattachées au plus proche ancêtre calculé (un parent annulé est sauté). */
  const kids = new Map<string, string[]>();
  for (const id of order) {
    const p = ancestors.get(id)!.find((x) => dates.has(x));
    if (p !== undefined) kids.set(p, [...(kids.get(p) ?? []), id]);
  }
  const related = (a: string, b: string): boolean => (ancestors.get(a) ?? []).includes(b) || (ancestors.get(b) ?? []).includes(a);

  type Edge = { pred: string; succ: string; type: DependencyType; lag: number };
  const edges: Edge[] = [];
  const seen = new Set<string>();
  let ignoredLinks = 0;
  for (const l of a.links) {
    if (l.external || !dates.has(l.pred) || !dates.has(l.succ) || related(l.pred, l.succ)) {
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

  // Contraintes de chaque tâche : ses liens entrants, plus les liens « fin → début » et « début → début » posés sur chacun de ses parents (D-329 (2)).
  const incoming = new Map<string, Edge[]>();
  for (const e of edges) incoming.set(e.succ, [...(incoming.get(e.succ) ?? []), e]);
  const inherited = (id: string): Edge[] => (ancestors.get(id) ?? []).flatMap((a) => (incoming.get(a) ?? []).filter((e) => e.type === 'fs' || e.type === 'ss'));
  // Ordre de calcul : chaque contrainte (propre ou héritée) après son prédécesseur, chaque parent après ses sous-tâches (sa barre en dépend).
  const succ = new Map<string, string[]>();
  const order2 = (from: string, to: string) => succ.set(from, [...(succ.get(from) ?? []), to]);
  for (const e of edges) order2(e.pred, e.succ);
  for (const id of order) {
    for (const e of inherited(id)) order2(e.pred, id);
    for (const k of kids.get(id) ?? []) order2(k, id);
  }
  const inCycle = cycleMembers(order, succ);
  if (inCycle.size > 0) return { status: 'cycle', ids: order.filter((id) => inCycle.has(id)) };

  // Ordre (Kahn), stable sur l'ordre reçu.
  const indeg = new Map<string, number>(order.map((id) => [id, 0]));
  for (const tos of succ.values()) for (const to of tos) indeg.set(to, indeg.get(to)! + 1);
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
    // Une tâche récapitulative calculée ne compte que par ses sous-tâches (ses dates propres ne sont pas montrées).
    for (const [id, d] of dates) if (!kids.has(id) && (f === null || d.end > f)) f = d.end;
    return f;
  };
  const finishBefore = finishOf();
  const moves: RescheduleMove[] = [];
  const fixed: { id: string; reason: FixedReason; days: number }[] = [];
  const projectStart = isIsoDate(a.projectStart) ? a.projectStart : null;
  // D-337 : jour d'état ; le travail en retard reprend le premier jour de travail (du calendrier de la tâche) qui le suit.
  const resume = isIsoDate(a.statusDate) && a.statusDate >= MIN_DATE && a.statusDate < MAX_DATE ? a.statusDate : null;
  const calResume = (cal: WorkCalendar): string | null => (resume === null ? null : shiftWorkdays(cal, resume, 1));

  /** Jour qui porte une tâche : son début, ou la date d'un jalon. */
  const anchorOf = (t: TimedTask): string => (t.milestone ? t.end : t.start);
  for (const id of topo) {
    const task = byId.get(id)!;
    const d = dates.get(id)!;
    const cal = calOf(id);
    const children = kids.get(id) ?? [];
    if (children.length > 0) {
      // Tâche récapitulative calculée (D-329 (2)) : sa barre va du début le plus tôt à la fin la plus tardive de ses sous-tâches, jamais écrite. Un lien
      // « fin → fin » ou « début → fin » posé sur elle, qui ne contraint pas ses sous-tâches, est dit s'il n'est pas tenu.
      const roll = rollup(children.map((k) => dates.get(k)!))!;
      dates.set(id, roll);
      let worst = 0;
      // Seuls « fin → fin » et « début → fin » : les autres liens sont portés par les sous-tâches (dites elles-mêmes si elles ne bougent pas).
      for (const e of (incoming.get(id) ?? []).filter((x) => x.type === 'ff' || x.type === 'sf')) {
        const g = linkGap(linkCalendar(e, calOf(e.pred), cal), e.type, e.lag, dates.get(e.pred)!, roll);
        if (g !== null && g < worst) worst = g;
      }
      if (worst < 0) fixed.push({ id, reason: 'parent', days: -worst });
      continue;
    }
    const linksIn = [...(incoming.get(id) ?? []), ...inherited(id)];
    // Avancement réel (D-333) : le réel fait foi, avant toute borne (« début au plus tôt » et début du projet ne comptent pas, comme une contrainte que
    // Microsoft Project ignore pour une tâche commencée) ; un lien qui voudrait la repousser est dit (`actual`, jours manquants), jamais appliqué.
    let real = actualSpan(task, d, cal, d.milestone ? 0 : Math.max(1, countWorkdays(cal, d.start, d.end)));
    // D-337 : reste d'une tâche commencée, non finie, reporté après le jour d'état (la fin seule bouge : le début réel est acquis).
    let late = false;
    if (real !== null && resume !== null && !real.milestone && task.category !== 'done' && !(isIsoDate(task.actualEnd) && task.actualEnd >= real.start)) {
      const days = Math.max(1, countWorkdays(cal, d.start, d.end));
      const remaining = Math.max(1, Math.ceil(days * (1 - Math.min(99, Math.max(0, task.percentComplete ?? 0)) / 100)));
      const from = calResume(cal);
      const end = from === null ? null : remaining === 1 ? from : shiftWorkdays(cal, from, remaining - 1);
      if (end !== null && end > real.end) {
        real = { start: real.start, end, milestone: false };
        late = true;
      }
    }
    if (real !== null) {
      let worst = 0;
      for (const e of linksIn) {
        const g = linkGap(linkCalendar(e, calOf(e.pred), cal), e.type, e.lag, dates.get(e.pred)!, real);
        if (g !== null && g < worst) worst = g;
      }
      if (worst < 0) fixed.push({ id, reason: 'actual', days: -worst });
      if (real.start === d.start && real.end === d.end) continue;
      dates.set(id, real);
      // Dates non modifiables : non écrite, mais dite (ses successeurs partent de son réel ; relecture D-333).
      if (task.locked) {
        fixed.push({ id, reason: 'locked', days: 0 });
        continue;
      }
      moves.push({
        id,
        actual: true,
        ...(late ? { late: true as const } : {}),
        // Jours de travail du déplacement : ceux du début, ou ceux de la fin quand seul le reste est reporté (le début réel ne bouge pas).
        days: (late && real.start === d.start ? workdayGap(cal, d.end, real.end) : workdayGap(cal, anchorOf(d), anchorOf(real))) ?? 0,
        before: { start: d.start, end: d.end },
        start: real.start,
        end: real.end,
      });
      continue;
    }
    // D-337 : une tâche non commencée (ni réel, ni état commencé ou terminé) ne commence pas avant le premier jour de travail après le jour d'état.
    // Seulement une tâche en retard (son jour avant la reprise) : une tâche à venir n'en reçoit aucune borne (elle ne serait jamais avancée par elle).
    const resumeDay = resume !== null && fixedReason(task) === null ? calResume(cal) : null;
    const lateFloor = resumeDay !== null && anchorOf(d) < resumeDay ? resumeDay : null;
    const floors = [task.notBefore, projectStart, lateFloor].filter((f): f is string => isIsoDate(f));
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
    const lateBy = (t: TimedTask) => workdayGap(cal, anchorOf(d), anchorOf(t)) ?? 0;
    const why = fixedReason(task);
    if (why !== null) {
      if (asWritten !== true) fixed.push({ id, reason: why, days: target ? Math.max(lateBy(target), 1) : 0 });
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
    moves.push({
      id,
      ...(lateFloor !== null && anchorOf(d) < lateFloor && anchorOf(target) === lateFloor ? { late: true as const } : {}),
      days: lateBy(target),
      before: { start: d.start, end: d.end },
      start: target.start,
      end: target.end,
    });
  }
  return { status: 'ok', moves, fixed, ignoredLinks, finishBefore, finishAfter: finishOf() };
}
