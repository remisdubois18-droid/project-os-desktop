/**
 * Lissage (nivellement) de la charge d'un projet (BAO-26, étape 4 ; UC-18, R-12 « aucun seuil de charge imposé ») : noyau pur, sans base, sans horloge,
 * sans exception. Il **propose** de repousser des éléments pour que la charge de chaque personne tienne dans sa capacité ; il n'écrit rien (l'écran
 * applique les propositions cochées par `items.update`, une seule action annulable).
 *
 * Entrée : la charge calculée (`computeWorkloadDetailed`, sa partie `summary`, telle que l'onglet « Charge » la lit), les éléments et leurs liens de
 * dépendance, le calendrier de l'équipe et, par élément, celui de la personne responsable, et le résolveur des jours de la charge
 * (`workloadDaysResolver` : calendrier de chaque ressource et capacité d'une période réduite des jours non travaillés). Rien n'est recompté autrement :
 * - une période d'une ressource est en surcharge quand sa charge dépasse sa capacité (celle de la cellule quand elle est réduite, sinon la capacité
 *   saisie), exactement comme dans la charge ;
 * - repousser un élément de `k` jours de travail avance son début de `k` jours de **son** calendrier (`shifted`, la durée en jours de
 *   travail est gardée) ; sa charge est répartie de nouveau par `distributeLoadDetailed` avec le calendrier de chaque ressource qui la porte (BAO-5 :
 *   chaque part sous sa personne) ;
 * - les tâches qui suivent sont repoussées par le plan de GANTT-LIENS (`planSuccessorShift`), jamais par un second calcul ;
 * - marges : `criticalPath` (marge totale, pour l'ordre « la moins critique d'abord ») ;
 * - un lien posé sur un parent vaut pour ses sous-éléments (`shiftTree`, `withParentLinks`) et un parent dure le temps de ses sous-éléments : comme dans
 *   le Gantt, ses dates propres ne comptent ni pour un lien, ni pour la fin du projet (D-1237).
 *
 * Règles (fiche BAO-26, écrites à l'écran et au guide) : seulement repousser, jamais avancer ; jamais un élément terminé, annulé, un jalon, un élément
 * sans début ou sans fin, d'un autre projet (les liens externes ne sont pas suivis : un lien vers un autre projet qui ne serait plus respecté refuse le
 * repoussement), qui a des sous-éléments (BAO-2 : feuilles seules) ; d'abord dans la marge libre (aucune autre tâche ne bouge), puis dans la marge
 * totale (des suivantes sont repoussées, la fin du projet ne bouge pas) ; au-delà, proposé à part (« repousse la fin du projet », question 3), calculé
 * après les autres ; un repoussement n'est retenu que s'il réduit la surcharge visée sans créer ni aggraver une autre surcharge ; au plus `LEVEL_MAX`
 * éléments déplacés. Même entrée, même proposition (ordres fixés partout).
 *
 * Élément déjà commencé (réponse 7 du propriétaire, D-274 : « Oui dans le cas ou cela n’impacte pas les autres taches ou la deadline du projet ») :
 * début avant `today`, **ou** état de catégorie `active` (choix de la coordination) ; proposé **seulement dans sa marge libre** (aucune suivante
 * repoussée, fin du projet connue et inchangée) ; une suivante commencée, comme un jalon, n'est jamais repoussée.
 *
 * Choix partiel (D-1237) : une proposition calculée après une autre peut avoir besoin d'elle. `initial` donne les cases cochées au départ, qui tiennent
 * seules ; `levelingUnheld` dit quels liens un autre choix ne tiendrait plus, et quelles propositions cocher avec.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import type { WorkloadConfig, WorkloadPeriod, WorkloadPeriodKind, WorkloadSummary } from '../contracts/api/finance';
import { criticalPath } from '../domain/critical-path';
import { isIsoDate } from '../domain/dates';
import { unheldLinks } from '../domain/link-holds';
import { shifted, type TimedTask } from '../domain/link-timing';
import { halvesOf, type DayHalves } from '../domain/day-halves';
import { barSpan, shiftTree, withParentLinks } from '../domain/parent-links';
import { planSuccessorShift, type ShiftLink } from '../domain/successor-shift';
import { withPauses, type TaskPause } from '../domain/task-pauses';
import type { WorkCalendar } from '../domain/workdays';
import { roundAmount } from '../finance/format';
import { findType, stateCategory } from '../domain/method-model';
import { planningSpan } from '../domain/workday-spans';
import { distributeLoadDetailed, isOverload, periodOf, workloadDateKeys, type ResourceDays } from '../finance/workload';
import { constraintBreach, schedulingOf, type TaskConstraint } from '../domain/task-constraint';
import { overloadReason, remainingText, type LevelExclusion, type LevelMargin } from './messages';

export type { LevelExclusion, LevelMargin } from './messages';

/** Borne d'un lissage : éléments déplacés au plus (élément proposé et suivantes repoussées comptés). */
export const LEVEL_MAX = 50;
/** Repoussement cherché au plus, en jours de travail de l'élément (environ six mois). */
export const LEVEL_HORIZON = 130;

export interface LevelTask {
  id: string;
  ref: string;
  title: string;
  /** Période prévue (`planningSpan`) ; `null` : sans dates. */
  start: string | null;
  end: string | null;
  /** Début **et** fin écrits (pas une seule date reprise des deux côtés). */
  bothDates: boolean;
  milestone: boolean;
  category: StateCategory | null;
  /** Un début réel est noté : commencé, même si son statut ne le dit pas. */
  started?: boolean;
  /** A des sous-éléments (BAO-2) : jamais proposé, jamais repoussé. */
  parent: boolean;
  /** Son parent : un lien posé sur le parent vaut pour lui (D-1237) ; absent : aucun. */
  parentId?: string | null;
  /** Les dates de la charge sont celles du planning (rôles début et échéance) : sinon, jamais déplacé. */
  loadDates: boolean;
  /** Jours de la personne responsable ; `null` : ceux de l'équipe. */
  calendar: WorkCalendar | null;
  /** Contrainte de date (D-555) : l'élément n'est jamais repoussé au-delà de ce qu'elle permet. */
  constraint?: TaskConstraint | null;
  /** Date limite (D-555) : comptée dans la marge. */
  deadline?: string | null;
  /** Commence l'après-midi, finit à midi (D-1368). */
  halves?: DayHalves | undefined;
  /** Arrêts (D-1555), déjà comptés dans `calendar` ; lus pour les jours de chaque personne affectée. */
  pauses?: readonly TaskPause[] | undefined;
}
/** Période d'un élément pendant le lissage. */
interface LevelSpan {
  start: string;
  end: string;
  halves?: DayHalves | undefined;
}

export interface LevelingInput {
  /** Charge du projet, telle que la rend `computeWorkloadDetailed(...).summary` (l'onglet « Charge »). */
  workload: WorkloadSummary;
  /** Éléments du projet (supprimés exclus). */
  tasks: readonly LevelTask[];
  /** Liens de dépendance (pred → succ), externes marqués. */
  links: readonly ShiftLink[];
  /** Jours de l'équipe ; `null` : non lus, aucun lissage. */
  calendar: WorkCalendar | null;
  /** Jours d'une ressource de la charge (`workloadDaysResolver`) : son calendrier et la capacité d'une période. */
  days: (resource: string | null) => Pick<ResourceDays, 'calendar' | 'capacity'>;
  /** Jour de l'écran : un élément commencé avant n'est proposé que dans sa marge libre ; absent : seul l'état (catégorie `active`) dit commencé. */
  today?: string | null;
  max?: number;
  horizon?: number;
  /** D-1052, lissage entre projets : seules les surcharges de cette personne sont visées ; les autres ne doivent pas s'aggraver. */
  only?: string;
  /** D-1052 : fin du projet de chaque élément, quand les éléments viennent de plusieurs projets ; absent : la fin commune. */
  finishOf?: (id: string) => string | null;
}

export interface LevelMove {
  id: string;
  ref: string;
  title: string;
  /** Jours de travail de l'élément dont il est repoussé (> 0). */
  days: number;
  before: LevelSpan;
  after: LevelSpan;
}

export interface LevelProposal extends LevelMove {
  margin: LevelMargin;
  /** Surcharge réduite : ressource et période. */
  resource: string;
  period: string;
  reason: string;
  /** Tâches qui suivent, repoussées avec lui (marge totale ou fin repoussée). */
  followers: LevelMove[];
  /** Élément déjà commencé, repoussé dans sa marge libre seulement (`LEVEL_STARTED_NOTE`). */
  started: boolean;
}

export interface LevelOverload {
  resource: string;
  period: string;
  periodLabel: string;
  load: number;
  capacity: number;
  text: string;
  /** Éléments de la période qui ne peuvent pas être repoussés, et pourquoi. */
  kept: { id: string; ref: string; reason: LevelExclusion }[];
}

export type LevelingResult =
  | { status: 'not_configured' }
  | { status: 'no_calendar' }
  | {
      status: 'ok';
      /** Surcharges avant le lissage. */
      before: number;
      /** Propositions dans les marges, puis celles qui repoussent la fin. */
      proposals: LevelProposal[];
      /** Cochées au départ (`id`) : celles qui restent dans les marges et tiennent sans aucune de celles qui repoussent la fin. */
      initial: string[];
      /** Surcharges qui restent même si toutes les propositions sont appliquées. */
      remaining: LevelOverload[];
      /** La borne `max` a arrêté le lissage. */
      bounded: boolean;
    };

/**
 * Éléments du lissage tirés des éléments du projet : période du planning (`planningSpan`), début et fin écrits (rôles du type), catégorie d'état,
 * sous-éléments (BAO-2), et si la charge suit ces dates (`workloadDateKeys` : champ du bloc de charge, sinon rôle). `milestoneOf` : la règle du Gantt
 * (`isMilestoneType`) ; `calendarOf` : jours de la personne responsable, `null` pour ceux de l'équipe.
 */
export function levelTasksOf(
  def: MethodDefinition,
  items: readonly Item[],
  config: Pick<WorkloadConfig, 'types'> | undefined,
  milestoneOf: (typeKey: string) => boolean,
  calendarOf: (item: Item) => WorkCalendar | null,
): LevelTask[] {
  const live = items.filter((i) => !i.deletedAt);
  const parents = new Set(live.flatMap((i) => (i.parentId ? [i.parentId] : [])));
  const keys = config ? workloadDateKeys(def, config) : new Map<string, { start: string | undefined; end: string | undefined }>();
  const pausedCalendar = (i: Item, parent: boolean): WorkCalendar | null => {
    const cal = calendarOf(i);
    return cal && withPauses(cal, parent ? undefined : i.pauses);
  };
  return live.map((i) => {
    const type = findType(def, i.typeKey);
    const span = planningSpan(def, i);
    const startKey = type?.roles?.start;
    const dueKey = type?.roles?.due;
    const bothDates = !!startKey && !!dueKey && isIsoDate(i.fields[startKey]) && isIsoDate(i.fields[dueKey]);
    const k = keys.get(i.typeKey);
    return {
      id: i.id,
      ref: i.ref,
      title: i.title,
      start: span?.start ?? null,
      end: span?.end ?? null,
      bothDates,
      milestone: milestoneOf(i.typeKey),
      category: stateCategory(def, i.typeKey, i.state),
      ...(i.actualStart ? { started: true } : {}),
      parent: parents.has(i.id),
      ...(i.parentId ? { parentId: i.parentId } : {}),
      loadDates: !k || (k.start === startKey && k.end === dueKey),
      calendar: pausedCalendar(i, parents.has(i.id)),
      ...(i.constraintType ? { constraint: schedulingOf(i).constraint } : {}),
      ...(i.deadline ? { deadline: i.deadline } : {}),
      halves: halvesOf(i),
      ...(i.pauses && !parents.has(i.id) ? { pauses: i.pauses } : {}),
    };
  });
}

/**
 * Élément qui ne peut pas être repoussé (règles de la fiche BAO-26, dans cet ordre) : terminé, annulé, jalon, sans début ou sans fin, avec des
 * sous-éléments, ou dont la charge ne suit pas les dates du planning. Une seule règle : le lissage d'un projet et la simulation d'un arbitrage entre
 * projets (mandat D-288, tranche l4-2, `core/portfolio/workload-scenario.ts`) l'emploient. `dated` : l'élément a une période (début et fin lisibles).
 */
export function levelExclusion(t: Pick<LevelTask, 'category' | 'milestone' | 'bothDates' | 'parent' | 'loadDates'>, dated: boolean): Exclude<LevelExclusion, 'not_scheduled' | 'no_room'> | null {
  if (t.category === 'done') return 'done';
  if (t.category === 'cancelled') return 'cancelled';
  if (t.milestone) return 'milestone';
  if (!t.bothDates || !dated) return 'no_dates';
  if (t.parent) return 'parent';
  if (!t.loadDates) return 'load_dates';
  return null;
}

const EPS = 1e-9;

type Shares = Map<string, number>;
interface Part {
  resource: string | null;
  load: number;
  shares: Shares;
}

const cellKey = (resource: string | null, period: string) => `${resource ?? ''}\u0000${period}`;
const periodStartOf = (kind: WorkloadPeriodKind, key: string): string => (kind === 'week' ? key : `${key}-01`);
const byRef = (a: { ref: string; id: string }, b: { ref: string; id: string }) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function proposeLeveling(a: LevelingInput): LevelingResult {
  const w = a.workload;
  if (!w.configured || w.period === null) return { status: 'not_configured' };
  if (a.calendar === null) return { status: 'no_calendar' };
  const team = a.calendar;
  const kind = w.period;
  const unit = w.unit;
  const max = a.max ?? LEVEL_MAX;
  const horizon = a.horizon ?? LEVEL_HORIZON;

  // Tâches (première occurrence d'un identifiant), dates en cours de la simulation.
  const taskById = new Map<string, LevelTask>();
  for (const t of a.tasks) if (!taskById.has(t.id)) taskById.set(t.id, t);
  const dates = new Map<string, LevelSpan>();
  for (const t of taskById.values()) {
    const d = datedOf(t);
    if (d) dates.set(t.id, d);
  }
  const calOf = (id: string): WorkCalendar => taskById.get(id)?.calendar ?? team;
  // Déjà commencés (réponse 7, D-274) : début d'avant le lissage avant le jour de l'écran, ou état de catégorie `active` ; l'un ou l'autre suffit.
  const today = a.today && isIsoDate(a.today) ? a.today : null;
  const started = new Set<string>();
  for (const t of taskById.values()) if (t.category === 'active' || t.started || (today !== null && dates.has(t.id) && dates.get(t.id)!.start < today)) started.add(t.id);

  // Charge par cellule et parts de chaque élément, lues dans la charge calculée (aucun second calcul des éléments qui ne bougent pas).
  const load = new Map<string, number>();
  const parts = new Map<string, Part[]>();
  const entered = new Map<string | null, number | null>();
  const cellCapacity = new Map<string, number>();
  const periodLabels = new Map<string, string>(w.periods.map((p) => [p.key, p.label]));
  for (const r of w.resources) {
    entered.set(r.resource, r.capacity);
    for (const c of r.cells) {
      if (c.capacity !== undefined) cellCapacity.set(cellKey(r.resource, c.period), c.capacity);
      let sum = 0;
      for (const x of c.contributions) {
        const share = x.exact ?? x.load;
        sum += share;
        const list = parts.get(x.itemId) ?? [];
        let part = list.find((p) => p.resource === r.resource);
        if (!part) {
          part = { resource: r.resource, load: 0, shares: new Map() };
          list.push(part);
          parts.set(x.itemId, list);
        }
        part.shares.set(c.period, (part.shares.get(c.period) ?? 0) + share);
      }
      // La somme des parts non arrondies, comme l'onglet « Charge » : arrondies, elles inventaient ou cachaient une surcharge d'un centième (PN-13).
      load.set(cellKey(r.resource, c.period), roundAmount(sum) === c.load ? sum : c.load);
    }
  }
  for (const list of parts.values()) for (const p of list) p.load = Math.round([...p.shares.values()].reduce((s, v) => s + v, 0) * 1e6) / 1e6;

  const periodOfKey = (key: string): WorkloadPeriod => periodOf(kind, periodStartOf(kind, key));
  const labelOf = (key: string): string => periodLabels.get(key) ?? periodOfKey(key).label;
  /** Capacité d'une cellule : celle de la charge si la période y est, sinon la capacité saisie réduite par les jours de la ressource. */
  const capacityOf = (resource: string | null, period: string): number | null => {
    const cap = entered.get(resource) ?? null;
    if (cap === null || resource === null) return null;
    const k = cellKey(resource, period);
    if (cellCapacity.has(k)) return cellCapacity.get(k)!;
    if (periodLabels.has(period)) return cap;
    return a.days(resource).capacity(cap, kind, periodOfKey(period));
  };
  const loadOf = (resource: string | null, period: string) => load.get(cellKey(resource, period)) ?? 0;
  const over = (resource: string | null, period: string, l: number): boolean => isOverload(roundAmount(l), capacityOf(resource, period));

  /** Surcharges en cours, dans l'ordre : période, puis ressource. */
  const overloads = (): { resource: string; period: string }[] => {
    const out: { resource: string; period: string }[] = [];
    for (const [k, l] of load) {
      const [res, period] = k.split('\u0000') as [string, string];
      if (res !== '' && over(res, period, l)) out.push({ resource: res, period });
    }
    return out.sort((x, y) => (x.period < y.period ? -1 : x.period > y.period ? 1 : x.resource.localeCompare(y.resource, 'fr')));
  };
  const before = overloads().length;
  if (before === 0) return { status: 'ok', before: 0, proposals: [], initial: [], remaining: [], bounded: false };

  // Marges du calcul (chemin critique, jours de la personne responsable) : ordre des candidats, la moins critique d'abord.
  const tree = treeOf([...taskById.values()], a.links);
  const cpm = criticalPath({
    tasks: [...taskById.values()].flatMap((t) => {
      if (t.category === 'cancelled') return [];
      const bar = barSpan(tree.bars.get(t.id), (id) => dates.get(id));
      return [{ id: t.id, start: bar?.start ?? t.start, end: bar?.end ?? t.end, milestone: t.milestone && !bar, calendar: t.calendar, deadline: t.deadline ?? null, constraint: t.parent || t.category === 'done' ? null : (t.constraint ?? null), halves: bar ? bar.halves : t.halves }];
    }),
    links: withParentLinks(tree.parentOf, a.links, tree.computed, (id) => dates.get(id)?.start ?? null),
    calendar: team,
  });
  const totalFloat = new Map(cpm.tasks.map((t) => [t.id, t.totalFloat]));
  const finish = cpm.finish;

  const moved = new Set<string>();
  const exclusion = (id: string): LevelExclusion | null => {
    const t = taskById.get(id);
    if (!t) return 'not_scheduled';
    const why = levelExclusion(t, dates.has(id));
    if (why) return why;
    if (!totalFloat.has(id)) return 'not_scheduled';
    return null;
  };

  const workedBy = (resource: string | null, pauses: readonly TaskPause[] | undefined): WorkCalendar | null => {
    const cal = a.days(resource).calendar;
    return cal && withPauses(cal, pauses);
  };
  /** Nouvelles parts d'un élément à de nouvelles dates (chaque part avec le calendrier de sa ressource, comme la charge). */
  const sharesAt = (id: string, d: LevelSpan): Part[] =>
    (parts.get(id) ?? []).map((p) => ({ resource: p.resource, load: p.load, shares: distributeLoadDetailed(kind, p.load, d.start, d.end, workedBy(p.resource, taskById.get(id)?.pauses), d.halves).shares }));

  interface Trial {
    lead: LevelMove;
    followers: LevelMove[];
    margin: LevelMargin;
    newParts: Map<string, Part[]>;
    delta: Map<string, number>;
    gain: number;
    resolves: boolean;
  }

  const moveOf = (id: string, days: number, after: LevelSpan): LevelMove => {
    const t = taskById.get(id)!;
    return { id, ref: t.ref, title: t.title, days, before: { ...dates.get(id)! }, after };
  };

  /** Essaie de repousser `id` de `k` jours de travail pour réduire la surcharge (resource, period) ; `null` si refusé. */
  const trial = (id: string, k: number, target: { resource: string; period: string }, allowed: ReadonlySet<LevelMargin>): Trial | 'stop' | null => {
    const cur = dates.get(id)!;
    const cal = calOf(id);
    const next = shifted(cal, { ...cur, milestone: taskById.get(id)!.milestone }, k);
    if (next === null) return 'stop';
    const { start, end } = next;
    const after: LevelSpan = { start, end, halves: next.halves };
    if (constraintBreach(taskById.get(id)?.constraint ?? null, { start, end }, cal) === 'late') return 'stop';
    const plan = planSuccessorShift({
      moved: { id, ...after },
      tasks: [...taskById.values()].map((t) => ({
        id: t.id,
        start: dates.get(t.id)?.start ?? null,
        end: dates.get(t.id)?.end ?? null,
        milestone: t.milestone,
        category: t.category,
        started: t.started ?? false,
        calendar: t.calendar,
        constraint: t.constraint ?? null,
        halves: dates.get(t.id)?.halves,
      })),
      links: tree.links,
      bars: tree.bars,
      calendar: team,
      max,
    });
    // Boucle, trop d'éléments, ou un lien qui ne serait plus respecté (suivante terminée, sans dates, hors bornes, autre projet) : refusé.
    if (plan.status !== 'ok') return 'stop';
    if (plan.kept.length > 0) return 'stop';
    const followers: LevelMove[] = [];
    for (const s of plan.shifts) {
      const t = taskById.get(s.id);
      // Une suivante qui ne peut pas bouger (jalon, déjà proposée, parent, charge sur d'autres dates, commencée) : refusé.
      if (!t || t.milestone || moved.has(s.id) || t.parent || (!t.loadDates && parts.has(s.id))) return 'stop';
      if (started.has(s.id)) return 'stop';
      followers.push(moveOf(s.id, s.days, { start: s.start, end: s.end, halves: s.halves }));
    }
    const endOf = (one: string): string | null => (a.finishOf ? a.finishOf(one) : finish);
    const pastEnd = [{ id, end }, ...followers.map((f) => ({ id: f.id, end: f.after.end }))].some((x) => (endOf(x.id) ?? x.end) < x.end);
    const margin: LevelMargin = pastEnd ? 'end' : followers.length > 0 ? 'total' : 'free';
    // Les marges croissent avec k : une marge non permise le reste pour un repoussement plus grand.
    if (!allowed.has(margin)) return 'stop';
    // Déjà commencée (réponse 7) : marge libre seulement, et fin du projet connue ; au-delà, refusé (les marges croissent avec k).
    if (started.has(id) && (margin !== 'free' || finish === null)) return 'stop';
    // Charge après le repoussement : parts d'avant retirées, nouvelles parts ajoutées.
    const newParts = new Map<string, Part[]>();
    const delta = new Map<string, number>();
    const add = (res: string | null, period: string, v: number) => delta.set(cellKey(res, period), (delta.get(cellKey(res, period)) ?? 0) + v);
    for (const m of [{ id, after }, ...followers.map((f) => ({ id: f.id, after: f.after }))]) {
      for (const p of parts.get(m.id) ?? []) for (const [period, v] of p.shares) add(p.resource, period, -v);
      const next = sharesAt(m.id, m.after);
      newParts.set(m.id, next);
      for (const p of next) for (const [period, v] of p.shares) add(p.resource, period, v);
    }
    // Aucune autre surcharge créée ni aggravée ; la surcharge visée doit baisser.
    let gain = 0;
    let resolves = false;
    for (const [k2, d] of delta) {
      const [res, period] = k2.split('\u0000') as [string, string];
      const r = res === '' ? null : res;
      const old = loadOf(r, period);
      const now = old + d;
      const wasOver = over(r, period, old);
      const isOver = over(r, period, now);
      if (r === target.resource && period === target.period) {
        if (!(roundAmount(now) < roundAmount(old) - EPS)) return null;
        gain = roundAmount(old - now);
        resolves = !isOver;
        continue;
      }
      if (isOver && (!wasOver || roundAmount(now) > roundAmount(old) + EPS)) return null;
    }
    if (gain <= 0) return null;
    return { lead: moveOf(id, k, after), followers, margin, newParts, delta, gain, resolves };
  };

  /** Le meilleur repoussement d'un candidat : le plus petit qui résout la surcharge, sinon celui qui la réduit le plus (le plus petit à égalité). */
  const bestFor = (id: string, target: { resource: string; period: string }, allowed: ReadonlySet<LevelMargin>): Trial | null => {
    let best: Trial | null = null;
    for (let k = 1; k <= horizon; k += 1) {
      const t = trial(id, k, target, allowed);
      if (t === 'stop') break;
      if (t === null) continue;
      if (t.resolves) return t;
      if (!best || t.gain > best.gain + EPS) best = t;
    }
    return best;
  };

  const proposals: LevelProposal[] = [];
  let bounded = false;
  const blocked = new Map<string, Map<string, LevelExclusion>>();

  const commit = (t: Trial, target: { resource: string; period: string }) => {
    const old = loadOf(target.resource, target.period);
    const cap = capacityOf(target.resource, target.period)!;
    for (const [k2, d] of t.delta) load.set(k2, (load.get(k2) ?? 0) + d);
    for (const m of [t.lead, ...t.followers]) {
      dates.set(m.id, { ...m.after });
      parts.set(m.id, t.newParts.get(m.id) ?? []);
      moved.add(m.id);
    }
    proposals.push({ ...t.lead, margin: t.margin, resource: target.resource, period: target.period, reason: overloadReason(target.resource, labelOf(target.period), old, cap, unit), followers: t.followers, started: started.has(t.lead.id) });
  };

  /** Une passe : chaque surcharge, dans l'ordre, tant qu'un repoussement permis la réduit. */
  const pass = (tiers: readonly ReadonlySet<LevelMargin>[]) => {
    const done = new Set<string>();
    for (;;) {
      const target = overloads().find((o) => !done.has(cellKey(o.resource, o.period)) && (a.only === undefined || o.resource === a.only));
      if (!target) return;
      const key = cellKey(target.resource, target.period);
      const contributors = [...(parts.entries())]
        .filter(([, list]) => list.some((p) => p.resource === target.resource && (p.shares.get(target.period) ?? 0) > 0))
        .map(([id]) => id);
      const kept = new Map<string, LevelExclusion>();
      const candidates: string[] = [];
      for (const id of contributors) {
        const why = moved.has(id) ? null : exclusion(id);
        if (why) kept.set(id, why);
        else if (!moved.has(id)) candidates.push(id);
      }
      // La moins critique d'abord (marge totale la plus grande), puis par référence.
      candidates.sort((x, y) => (totalFloat.get(y)! - totalFloat.get(x)!) || byRef(taskById.get(x)!, taskById.get(y)!));
      let chosen: Trial | null = null;
      for (const allowed of tiers) {
        let partial: Trial | null = null;
        for (const id of candidates) {
          const t = bestFor(id, target, allowed);
          if (!t) continue;
          if (t.resolves) {
            chosen = t;
            break;
          }
          if (!partial) partial = t;
        }
        chosen = chosen ?? partial;
        if (chosen) break;
      }
      if (!chosen) {
        for (const id of candidates) kept.set(id, 'no_room');
        blocked.set(key, kept);
        done.add(key);
        continue;
      }
      if (moved.size + 1 + chosen.followers.length > max) {
        bounded = true;
        return;
      }
      commit(chosen, target);
    }
  };

  pass([new Set<LevelMargin>(['free']), new Set<LevelMargin>(['free', 'total'])]);
  if (!bounded) pass([new Set<LevelMargin>(['free', 'total', 'end'])]);

  const remaining: LevelOverload[] = overloads().map((o) => {
    const l = loadOf(o.resource, o.period);
    const cap = capacityOf(o.resource, o.period)!;
    const kept = [...(blocked.get(cellKey(o.resource, o.period)) ?? new Map<string, LevelExclusion>()).entries()]
      .map(([id, reason]) => ({ id, ref: taskById.get(id)?.ref ?? id, reason }))
      .sort(byRef);
    return { resource: o.resource, period: o.period, periodLabel: labelOf(o.period), load: roundAmount(l), capacity: cap, text: remainingText(o.resource, labelOf(o.period), l, cap, unit), kept };
  });
  // Dans les marges d'abord (cochées), puis ce qui repousse la fin (à part, décoché) ; ordre de calcul gardé dans chaque groupe.
  const ordered = [...proposals.filter((p) => p.margin !== 'end'), ...proposals.filter((p) => p.margin === 'end')];
  return { status: 'ok', before, proposals: ordered, initial: initialChoice(a, ordered), remaining, bounded };
}

const datedOf = (t: Pick<LevelTask, 'start' | 'end' | 'halves'>): LevelSpan | null =>
  !isIsoDate(t.start) || !isIsoDate(t.end) ? null : { ...(t.start <= t.end ? { start: t.start, end: t.end } : { start: t.end, end: t.start }), ...(t.halves ? { halves: t.halves } : {}) };

/** Liens et barres du Gantt (`shiftTree`) pour les éléments du lissage : les annulés sont hors du calcul. */
function treeOf(tasks: readonly LevelTask[], links: readonly ShiftLink[]) {
  const parentOf = new Map<string, string | null>(tasks.map((t) => [t.id, t.parentId ?? null]));
  const computed = new Set(tasks.filter((t) => t.category !== 'cancelled').map((t) => t.id));
  return { parentOf, computed, ...shiftTree(parentOf, links, computed) };
}

/** Un lien qu'un choix partiel ne tiendrait plus. */
export interface UnheldChoice {
  pred: string;
  succ: string;
  /** Jours de travail qui manqueraient. */
  days: number;
  /** Propositions non cochées qui repoussent la tâche qui attend : à cocher avec les autres. */
  add: string[];
  /** Propositions cochées qui repoussent la tâche attendue : à décocher sinon. */
  drop: string[];
}

/** Liens qui tenaient, et ne tiendraient plus si seules les propositions `checked` étaient appliquées. */
export function levelingUnheld(a: Pick<LevelingInput, 'tasks' | 'links' | 'calendar'>, proposals: readonly LevelProposal[], checked: ReadonlySet<string>): UnheldChoice[] {
  if (a.calendar === null) return [];
  const team = a.calendar;
  const tree = treeOf(a.tasks, a.links);
  const byId = new Map(a.tasks.map((t) => [t.id, t]));
  const next = new Map(proposals.filter((p) => checked.has(p.id)).flatMap((p) => [p, ...p.followers].map((m) => [m.id, m.after] as const)));
  const spans = (after: boolean) => (id: string): TimedTask | null => {
    const t = byId.get(id);
    if (!t || !tree.computed.has(id)) return null;
    const own = (x: string) => (after ? next.get(x) : undefined) ?? datedOf(byId.get(x)!);
    const bar = barSpan(tree.bars.get(id), own);
    const span = bar ?? own(id);
    return span && { ...span, milestone: t.milestone && !bar };
  };
  /** Propositions, cochées ou non, qui déplacent cet élément ou l'un de ses sous-éléments. */
  const moving = (id: string, on: boolean): string[] => {
    const ids = new Set([id, ...(tree.bars.get(id) ?? [])]);
    return proposals.filter((p) => checked.has(p.id) === on && [p, ...p.followers].some((m) => ids.has(m.id))).map((p) => p.id);
  };
  return unheldLinks({ links: a.links, before: spans(false), after: spans(true), calendarOf: (id) => byId.get(id)?.calendar ?? team }).map((l) => ({ ...l, add: moving(l.succ, false), drop: moving(l.pred, true) }));
}

/** Cases cochées au départ : jamais une proposition qui repousse la fin, ni une proposition qui a besoin d'elle. */
function initialChoice(a: LevelingInput, proposals: readonly LevelProposal[]): string[] {
  const checked = new Set(proposals.filter((p) => p.margin !== 'end').map((p) => p.id));
  if (checked.size === proposals.length) return [...checked];
  for (;;) {
    const drop = levelingUnheld(a, proposals, checked).flatMap((u) => u.drop);
    if (drop.length === 0) return [...checked];
    for (const id of drop) checked.delete(id);
  }
}
