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
 *   finie (ni « terminée ») dont la fin est passée finit le jour de travail qui suit le jour d'état + son reste, `ceil(durée × (1 − % / 100))` jours de
 *   travail ; une fin à venir ne bouge pas, donc refaire le recalcul ne repousse rien de plus ; une tâche non commencée dont le début est passé part du jour de travail qui suit le jour d'état (durée gardée) ;
 *   déplacements marqués `late`, successeurs qui suivent ; une tâche à venir n'est jamais avancée ;
 * - tâche annulée ou sans dates : hors du calcul (comme le chemin critique) ; liens vers un autre projet, vers une tâche hors du calcul, ou en double
 *   entre les deux mêmes tâches : ignorés et comptés ;
 * - contrainte de date (D-555, `task-constraint.ts`, les huit sortes de Microsoft Project), sans effet sur une tâche commencée ou finie : « ne pas
 *   commencer / finir avant » est une borne de plus ; « commencer / finir au plus tard » plafonne la place trouvée ; « exactement » la fixe ; un lien
 *   que le plafond ou la date fixe ne laisse pas tenir est dit (`constraint`), la contrainte gagne ; « le plus tard possible » se place, une fois
 *   tout le reste calculé, juste avant ce que demandent ses suivantes, sans dépasser la fin du planning ni sa date limite ;
 * - placement : le jour qui porte la tâche est calé sur un jour de travail de son calendrier, sa durée en jours de travail est gardée (au moins 1) ;
 *   une tâche bien placée telle qu'écrite n'est touchée que si elle peut commencer plus tôt (sans « début au plus tôt ») ;
 * - dépendances en boucle : refus, aucun plan ; jours de l'équipe non lus : aucun calcul (jamais de repli sur les jours du calendrier).
 */
import type { StateCategory } from '../contracts/method';
import { cycleMembers } from './critical-path';
import { isIsoDate } from './dates';
import { barPart, closedPlace, dayOfHalf, halfAt, halfOfPlace, type DayHalves } from './day-halves';
import { rescheduleInHalves } from './half-plan';
import { effectiveTiming, lagged, lastWorkdayAtOrBefore, linkCalendar, linkGap, shiftWorkdays, spanFrom, spanUntil, workedMorning, type DependencyType, type TimedTask } from './link-timing';
import { constraintBreach, heldDate, isCeiling, type TaskConstraint } from './task-constraint';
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
  /** Contrainte de date (D-555) ; `null` ou absente : dès que possible. */
  constraint?: TaskConstraint | null;
  /** Date limite (D-555) : borne seulement une tâche « le plus tard possible ». */
  deadline?: string | null;
  /** Début réel (D-333) ; `null` ou absent : pas commencée au réel. */
  actualStart?: string | null;
  /** Fin réelle (D-333), seulement avec un début réel ; `null` ou absent : pas finie au réel. */
  actualEnd?: string | null;
  /** Pourcentage achevé (D-333), 0 à 100 ; absent : 0. Sert au report du travail en retard (D-337). */
  percentComplete?: number;
  /** Commence l'après-midi, finit à midi (D-1368). */
  halves?: DayHalves | undefined;
  /** Calcul en demi-journées (`half-plan.ts`) : une tâche comptée en jours dure au moins ce nombre de places, son reste s'arrondit à son multiple, un jalon avance d'autant ; absent : 1. */
  grain?: number;
  /** Calcul en demi-journées : la fin écrite tient déjà la contrainte « ne pas finir avant le », tombée un jour chômé. */
  endHeld?: boolean;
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
   * reprend le premier jour de travail **après** ce jour, si sa fin est passée. Une tâche non commencée (ni début réel, ni
   * terminée, ni commencée par son état) ne commence pas avant ce même jour. Absent : rien n'est reporté (comme avant).
   */
  statusDate?: string | null;
}

export type FixedReason = 'done' | 'started' | 'parent' | 'locked' | 'out_of_range' | 'actual' | 'constraint';

export interface RescheduleMove {
  id: string;
  /** Déplacement qui aligne les dates écrites sur l'avancement réel (D-333) ; absent : déplacement par les liens ou les bornes. */
  actual?: true;
  /** D-337 : travail en retard reporté après le jour d'état (`statusDate`). */
  late?: true;
  /** D-555 : placée par sa contrainte de date (plafond, date exacte ou « le plus tard possible »). */
  constrained?: true;
  /** Jours de travail de la tâche (son calendrier) : positif = repoussée, négatif = avancée. */
  days: number;
  before: { start: string; end: string };
  start: string;
  end: string;
  /** Demi-journées après le déplacement (D-1368) ; absent : aucune tâche du calcul n'en a. */
  halves?: DayHalves;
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
const rollup = (cal: WorkCalendar, below: readonly TimedTask[]): TimedTask | null => {
  const spans = below.map((x) => barPart(cal, x));
  return spans.length === 0
    ? null
    : { start: spans.reduce((m, x) => (x.start < m ? x.start : m), spans[0]!.start), end: spans.reduce((m, x) => (x.end > m ? x.end : m), spans[0]!.end), milestone: false };
};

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
  return end === null ? null : { start: s, end: closedPlace(cal, end), milestone: false };
}

/** Période qui respecte juste un plafond ou une date exacte (D-555). */
function hardSpan(cal: WorkCalendar, c: TaskConstraint, days: number, milestone: boolean): TimedTask | null {
  if (c.date === null) return null;
  const at = c.date;
  if (c.type === 'mso' || c.type === 'mfo') {
    const placed = (n: number) => (c.type === 'mso' ? spanFrom : spanUntil)(cal, at, n, milestone);
    const span = placed(days);
    // Ce jour-là ne se prête pas à sa demi-journée (l'autre bout tomberait hors des heures de la personne) : la date compte plus, la tâche la prend en entier.
    const day = heldDate(c, cal);
    return span && day && cal.halfOf && dayOfHalf(c.type === 'mso' ? span.start : span.end) !== dayOfHalf(day) ? placed(days + 1) : span;
  }
  if (c.type === 'fnlt' || milestone) return spanUntil(cal, at, days, milestone);
  // « Commencer au plus tard le » : le dernier jour de travail qui ne dépasse pas la date.
  const start = lastWorkdayAtOrBefore(cal, workedMorning(cal, cal.halfOf ? halfAt(dayOfHalf(at), 0) : at));
  return start === null ? null : spanFrom(cal, start, days, milestone);
}

export function reschedule(a: RescheduleInput): ReschedulePlan {
  if (a.calendar === null) return { status: 'no_calendar' };
  const inHalves = rescheduleInHalves(a, reschedule);
  if (inHalves) return inHalves;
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
    const d = own.get(id) ?? rollup(team, datedBelow.get(id) ?? []);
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
  const written = new Map(dates);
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
    const step = task.grain ?? 1;
    const children = kids.get(id) ?? [];
    if (children.length > 0) {
      // Tâche récapitulative calculée (D-329 (2)) : sa barre va du début le plus tôt à la fin la plus tardive de ses sous-tâches, jamais écrite. Un lien
      // « fin → fin » ou « début → fin » posé sur elle, qui ne contraint pas ses sous-tâches, est dit s'il n'est pas tenu.
      const roll = rollup(team, children.map((k) => dates.get(k)!))!;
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
    let real = actualSpan(task, d, cal, d.milestone ? 0 : Math.max(step, countWorkdays(cal, d.start, d.end)));
    // D-337 : reste d'une tâche commencée, non finie, reporté après le jour d'état (la fin seule bouge : le début réel est acquis).
    let late = false;
    if (real !== null && resume !== null && !real.milestone && task.category !== 'done' && !(isIsoDate(task.actualEnd) && task.actualEnd >= real.start)) {
      const days = Math.max(step, countWorkdays(cal, d.start, d.end));
      const remaining = Math.max(1, Math.ceil((days * (1 - Math.min(99, Math.max(0, task.percentComplete ?? 0)) / 100)) / step)) * step;
      const from = calResume(cal);
      const end = from === null ? null : remaining === 1 ? from : shiftWorkdays(cal, from, remaining - 1);
      // Seulement si la fin est passée : une fin à venir a pu être posée par un report d'avant, et la durée ainsi allongée ne dit plus le reste à faire.
      // Sans cette borne, chaque recalcul repousserait encore la même tâche.
      if (end !== null && resume >= real.end) {
        real = { start: real.start, end: closedPlace(cal, end), milestone: false };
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
    const resumeDay = resume !== null && fixedReason(task) === null ? shiftWorkdays(cal, resume, d.milestone ? step : 1) : null;
    const lateFloor = resumeDay !== null && anchorOf(d) < resumeDay ? resumeDay : null;
    const why = fixedReason(task);
    // D-555 : la contrainte ne compte pas pour une tâche qui ne bouge pas (commencée, finie, non modifiable).
    const constraint = why === null ? (task.constraint ?? null) : null;
    const startFloor = constraint?.type === 'snet' ? constraint.date : null;
    const endFloor = constraint?.type === 'fnet' ? constraint.date : null;
    // « Le plus tard possible » : sa date écrite n'est pas un début au plus tôt (sinon elle ne reculerait jamais) ; elle est replacée à la fin du calcul.
    const notBefore = constraint?.type === 'alap' ? null : task.notBefore;
    const floors = [notBefore, startFloor, projectStart, lateFloor].filter((f): f is string => isIsoDate(f));
    // Aucune borne (ni lien entrant, ni contrainte, ni début du projet) : la tâche reste où elle est.
    const bounded = linksIn.length > 0 || floors.length > 0 || endFloor !== null;
    const ceiling = constraint !== null && isCeiling(constraint.type) ? constraint : null;
    if (!bounded && ceiling === null) continue;
    /** Toutes les bornes respectées par ces dates ? `null` : une date hors de 2000 à 2999. */
    const fits = (t: TimedTask): boolean | null => {
      for (const e of linksIn) {
        const g = linkGap(linkCalendar(e, calOf(e.pred), cal), e.type, e.lag, dates.get(e.pred)!, t);
        if (g === null) return null;
        if (g < 0) return false;
      }
      return floors.every((f) => anchorOf(t) >= f) && (endFloor === null || t.end >= endFloor || (t === d && task.endHeld === true));
    };
    // Placement à k jours de travail de la tâche : le jour qui la porte est calé sur un jour de travail, puis sa durée en jours de travail est gardée
    // (comme Microsoft Project : une tâche écrite à partir d'un samedi garde ses 5 jours de travail).
    const days = d.milestone ? 0 : Math.max(step, countWorkdays(cal, d.start, d.end));
    const base = isWorkday(cal, anchorOf(d)) ? anchorOf(d) : shiftWorkdays(cal, anchorOf(d), d.milestone ? step : 1);
    const placed = (k: number): TimedTask | null => {
      const s0 = base === null ? null : shiftWorkdays(cal, base, d.milestone ? k * step : k);
      return s0 === null ? null : spanFrom(cal, s0, days, d.milestone);
    };
    const asWritten = fits(d);
    // Sans aucune borne basse (seulement un plafond), la tâche part de sa place : la recherche descendrait sans fin.
    const k = !bounded ? null : smallestK((x) => {
      const t = placed(x);
      return t === null ? null : fits(t);
    });
    const target = !bounded ? d : k === null ? null : placed(k);
    const lateBy = (t: TimedTask) => workdayGap(cal, anchorOf(d), anchorOf(t)) ?? 0;
    if (why !== null) {
      if (asWritten !== true) fixed.push({ id, reason: why, days: target ? Math.max(lateBy(target), 1) : 0 });
      continue;
    }
    if (ceiling !== null) {
      const exact = ceiling.type === 'mso' || ceiling.type === 'mfo';
      const keepsPlace = asWritten === true && target !== null && anchorOf(target) >= anchorOf(d);
      const wanted = keepsPlace ? d : target;
      const held = exact || wanted === null || constraintBreach(ceiling, wanted, cal) !== null ? hardSpan(cal, ceiling, days, d.milestone) : null;
      if (held !== null) {
        // Liens, début du projet et travail en retard que la contrainte ne laisse pas tenir : dits en jours de travail, jamais appliqués.
        let missing = 0;
        for (const e of linksIn) {
          const g = linkGap(linkCalendar(e, calOf(e.pred), cal), e.type, e.lag, dates.get(e.pred)!, held);
          if (g !== null && -g > missing) missing = -g;
        }
        for (const f of [projectStart, lateFloor]) if (f !== null && anchorOf(held) < f) missing = Math.max(missing, workdayGap(cal, anchorOf(held), f) ?? 0);
        if (missing > 0) fixed.push({ id, reason: 'constraint', days: missing });
        if (held.start === d.start && held.end === d.end) continue;
        dates.set(id, held);
        moves.push({ id, constrained: true, days: lateBy(held), before: { start: d.start, end: d.end }, start: held.start, end: held.end });
        continue;
      }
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
  // D-555 : « le plus tard possible », en remontant l'ordre des liens (une tâche après toutes celles qui la suivent).
  const leaves = (id: string): string[] => (kids.has(id) ? kids.get(id)!.flatMap(leaves) : [id]);
  /** Période d'une tâche si `moved` prenait la période `t` (une tâche récapitulative suit ses sous-tâches). */
  const spanIf = (id: string, moved: string, t: TimedTask): TimedTask =>
    id === moved ? t : kids.has(id) ? rollup(team, kids.get(id)!.map((x) => spanIf(x, moved, t)))! : dates.get(id)!;
  const latest = finishOf();
  for (const id of [...topo].reverse()) {
    const task = byId.get(id)!;
    if (task.constraint?.type !== 'alap' || kids.has(id) || fixedReason(task) !== null || isIsoDate(task.actualStart) || latest === null) continue;
    const now = dates.get(id)!;
    const cal = calOf(id);
    // Date limite déjà dépassée : la reculer encore aggraverait le retard, elle reste où elle est.
    if (isIsoDate(task.deadline) && task.deadline < now.end) continue;
    const limit = isIsoDate(task.deadline) && task.deadline < latest ? task.deadline : latest;
    const out = [id, ...ancestors.get(id)!].flatMap((p) => edges.filter((e) => e.pred === p));
    // Une contrainte entre deux tâches : `succ` tenu par le lien `e` ; déjà manqué, il ne doit pas l'être davantage.
    const checks = out.flatMap((e) =>
      (e.type === 'fs' || e.type === 'ss' ? leaves(e.succ) : [e.succ]).map((succId) => {
        const gap = (t: TimedTask) => linkGap(linkCalendar(e, calOf(e.pred), calOf(succId)), e.type, e.lag, spanIf(e.pred, id, t), spanIf(succId, id, t));
        return { gap, floor: Math.min(0, gap(now) ?? 0) };
      }),
    );
    // Une tâche en jours entiers y reste, sauf si ce qui la précède l'a déjà mise à l'après-midi.
    const step = cal.halfOf && !now.milestone && halfOfPlace(now.start) === 1 ? 1 : (task.grain ?? 1);
    const days = now.milestone ? 0 : Math.max(task.grain ?? 1, countWorkdays(cal, now.start, now.end));
    const at = (k: number): TimedTask | null => {
      const s = k === 0 ? now.start : lagged(cal, now.start, k * step);
      return k === 0 ? now : s === null ? null : spanFrom(cal, s, days, now.milestone);
    };
    // Plus petit recul qui ne convient plus, moins un.
    const over = smallestK((k) => {
      if (k <= 0) return false;
      const t = at(k);
      return t === null || t.end > limit || checks.some((c) => (c.gap(t) ?? -Infinity) < c.floor);
    });
    const best = over === null ? null : at(over - 1);
    if (best === null || (best.start === now.start && best.end === now.end)) continue;
    dates.set(id, best);
    const from = written.get(id)!;
    const i = moves.findIndex((m) => m.id === id);
    if (i >= 0) moves.splice(i, 1);
    if (best.start !== from.start || best.end !== from.end)
      moves.push({ id, constrained: true, days: workdayGap(cal, anchorOf(from), anchorOf(best)) ?? 0, before: { start: from.start, end: from.end }, start: best.start, end: best.end });
  }
  const rank = new Map(topo.map((id, i) => [id, i]));
  moves.sort((x, y) => rank.get(x.id)! - rank.get(y.id)!);
  for (const id of topo) if (kids.has(id)) dates.set(id, rollup(team, kids.get(id)!.map((k) => dates.get(k)!))!);
  return { status: 'ok', moves, fixed, ignoredLinks, finishBefore, finishAfter: finishOf() };
}
