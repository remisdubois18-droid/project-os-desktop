/**
 * Aperçu du report d'une demande de changement approuvée au planning (BAO-15, étape 3 ; UC-19, UC-16). Noyau pur : aucune base, aucune horloge,
 * aucune exception ; il n'écrit rien (l'écran écrit par `items.update`, un élément à la fois, avec l'aide du Gantt, et garde un seul « Annuler »).
 *
 * Règles (fiche BAO-15, résultat attendu 8 ; écrites au guide) :
 * - seule une demande **approuvée** (catégorie `done`, règle unique `impacts.ts`) dont l'impact sur le délai est un nombre **entier positif** est
 *   reportée ; impact nul, négatif, vide, décimal ou non réglé : rien ne bouge, et le statut le dit (D-258 appliquée par analogie : seulement repousser) ;
 * - l'impact est compté en **jours de travail** (question 5 au propriétaire, proposition prudente) ;
 * - chaque élément concerné (lien `changes.affects`), non terminé, non annulé et daté, est repoussé (début et échéance ensemble ; un jalon d'un bloc) de
 *   ce nombre de jours de travail **de son calendrier** (personne en charge, sinon l'équipe, résolu à l'écran et passé en données) ;
 * - un élément concerné **découpé en sous-éléments** suit leurs dates : ce sont ses sous-éléments encore à faire qui sont repoussés, jamais ses dates
 *   propres (D-1465, même règle que le Gantt) ; s'ils sont tous finis, rien ne bouge et c'est dit ;
 * - ses successeurs suivent la règle de GANTT-LIENS : `planSuccessorShift` (`core/domain/successor-shift.ts`), importé tel quel, **appelé en boucle**
 *   sur chaque élément concerné repoussé (le plan ne prend qu'une tâche bougée) ; un élément atteint plusieurs fois prend **le plus grand
 *   repoussement** (chaque plan respecte ses liens et un écart de lien croît avec le repoussement du successeur : le plus grand les respecte tous) ;
 *   aucun second calcul de décalage (CH-12) : le décalage d'un élément concerné est `shifted` (`link-timing.ts`) ;
 * - **borne de `SHIFT_MAX` (200) éléments repoussés sur le total du report** : au-delà, aucun plan, rien n'est écrit ;
 * - dépendances en boucle : refus (règle de GANTT-LIENS) ; jours de l'équipe non lus : aucun repoussement ;
 * - les jalons d'étape (`phases.overview`) ne sont pas des éléments : jamais déplacés (question 3 au propriétaire).
 */
import type { DayHalves } from '../domain/day-halves';
import { shifted } from '../domain/link-timing';
import { planSuccessorShift, SHIFT_MAX, type KeptReason, type MovedTask, type ShiftLink, type ShiftTask } from '../domain/successor-shift';
import type { FieldValue } from '../contracts/entities';
import { countWorkdays, type WorkCalendar } from '../domain/workdays';
import type { ChangeStatus, ImpactValue } from './impacts';
import { budgetReportAmount, envelopeRaiseOf, savingAmount, type EnvelopeRaise } from './report-budget';

export { SHIFT_MAX as REPORT_MAX };

export interface ReportInput {
  /** La demande est approuvée (`isApprovedChange`). */
  approved: boolean;
  /** Impact sur le délai de la demande, tel que le cumul le lit (`ChangeRow.delay`). */
  delay: ImpactValue;
  /** Éléments concernés (cibles des liens `changes.affects` de la demande), dans l'ordre des liens. */
  affected: readonly string[];
  /** Éléments du projet (période prévue, catégorie, calendrier de la personne en charge ; `null` : l'équipe). */
  tasks: readonly ShiftTask[];
  /** Dépendances (`depends_on`) du projet, comme le Gantt les passe au plan. */
  links: readonly ShiftLink[];
  /** Parents et leurs sous-éléments (`shiftTree`) : leur barre suit les éléments repoussés. */
  bars?: ReadonlyMap<string, readonly string[]>;
  /** Jours de l'équipe ; `null` : non lus, aucun repoussement. */
  calendar: WorkCalendar | null;
  projectItemIds?: ReadonlySet<string>;
  max?: number;
}

export interface ReportStep {
  id: string;
  /** Jours de travail de l'élément dont il est repoussé (> 0). */
  days: number;
  start: string;
  end: string;
  /** Repli sur les jours de l'équipe faute de lire ceux de la personne : la mention de la ligne. */
  mention: string | null;
  /** Élément concerné par la demande (sinon : successeur repoussé). */
  direct: boolean;
  /** Élément concerné dont il est un sous-élément (D-1465) ; absent : concerné lui-même, ou successeur. */
  within?: string;
  /** Ses demi-journées après le report (D-1368) ; absent : aucune à changer. */
  halves?: DayHalves | undefined;
}

export type ReportRefusal = 'not_approved' | 'unset' | 'unrated' | 'zero' | 'negative' | 'not_integer' | 'no_affected';

/**
 * `absent` : élément concerné qui n'est plus dans le projet (un lien « concerne » n'en sort jamais) : supprimé, ou hors de la copie tenue sur ce poste ;
 * `below_done` : élément concerné découpé dont tous les sous-éléments sont finis.
 */
export type ReportKeptReason = KeptReason | 'absent' | 'below_done';

export type ReportPlan =
  | { status: 'ok'; days: number; steps: ReportStep[]; kept: { id: string; reason: ReportKeptReason }[] }
  | { status: ReportRefusal }
  | { status: 'no_calendar' }
  | { status: 'cycle'; ids: string[] }
  | { status: 'too_many'; max: number };

/** Nombre de jours de travail à reporter, ou la raison de ne rien reporter. */
export function reportDays(approved: boolean, delay: ImpactValue): { ok: true; days: number } | { ok: false; status: ReportRefusal } {
  if (!approved) return { ok: false, status: 'not_approved' };
  if (delay.kind === 'unset') return { ok: false, status: 'unset' };
  if (delay.kind === 'empty') return { ok: false, status: 'unrated' };
  const v = delay.value;
  if (!Number.isFinite(v) || !Number.isInteger(v)) return { ok: false, status: 'not_integer' };
  if (v === 0) return { ok: false, status: 'zero' };
  if (v < 0) return { ok: false, status: 'negative' };
  return { ok: true, days: v };
}

/**
 * Dates d'un élément concerné repoussé de `n` jours de travail de `cal` (jalon : d'un bloc, à sa date) ; `null` hors de 2000 à 2999. Le décalage est
 * `shifted` (`link-timing.ts`, aide commune, CH-12, BAO-15 demande 5) ; seule la remise en ordre de deux dates inversées est ici.
 */
function pushed(cal: WorkCalendar, t: ShiftTask & { start: string; end: string }, n: number): { start: string; end: string; halves?: DayHalves } | null {
  const [s, e] = t.start <= t.end ? [t.start, t.end] : [t.end, t.start];
  const next = shifted(cal, { start: s, end: e, milestone: t.milestone, halves: t.halves }, n);
  return next === null ? null : { start: next.start, end: next.end, ...(next.halves ? { halves: next.halves } : {}) };
}

const dated = (t: ShiftTask): t is ShiftTask & { start: string; end: string } => typeof t.start === 'string' && typeof t.end === 'string';

export function planChangeReport(a: ReportInput): ReportPlan {
  const n = reportDays(a.approved, a.delay);
  if (!n.ok) return { status: n.status };
  const affected = [...new Set(a.affected)];
  if (affected.length === 0) return { status: 'no_affected' };
  if (a.calendar === null) return { status: 'no_calendar' };
  const team = a.calendar;
  const max = a.max ?? SHIFT_MAX;
  const byId = new Map<string, ShiftTask>();
  for (const t of a.tasks) if (!byId.has(t.id)) byId.set(t.id, t);

  const steps = new Map<string, ReportStep>();
  const kept: { id: string; reason: ReportKeptReason }[] = [];
  const keep = (id: string, reason: ReportKeptReason) => {
    if (!kept.some((k) => k.id === id)) kept.push({ id, reason });
  };
  const take = (s: ReportStep) => {
    const known = steps.get(s.id);
    if (!known) steps.set(s.id, s);
    else if (s.days > known.days) steps.set(s.id, { ...s, direct: known.direct || s.direct, ...(known.within === undefined ? {} : { within: known.within }) });
  };

  // 1. Les éléments concernés, chacun de n jours de travail de son calendrier ; un élément découpé, par ses sous-éléments encore à faire (D-1465).
  const moved: MovedTask[] = [];
  const pushOne = (t: ShiftTask, within?: string) => {
    if (moved.some((m) => m.id === t.id)) return;
    if (!dated(t)) return keep(t.id, 'no_dates');
    const next = pushed(t.calendar ?? team, t, n.days);
    if (next === null) return keep(t.id, 'out_of_range');
    moved.push({ id: t.id, ...next });
    take({ id: t.id, days: n.days, ...next, mention: t.mention ?? null, direct: true, ...(within === undefined ? {} : { within }) });
  };
  const split: string[] = [];
  for (const id of affected) {
    const t = byId.get(id);
    if (!t) {
      keep(id, a.projectItemIds && !a.projectItemIds.has(id) ? 'absent' : 'outside_view');
      continue;
    }
    if (t.category === 'done' || t.category === 'cancelled') {
      keep(id, t.category);
      continue;
    }
    const below = (a.bars?.get(id) ?? []).flatMap((x) => byId.get(x) ?? []);
    // Sans sous-élément daté, il est à ses propres dates, comme dans le Gantt.
    if (below.some(dated)) split.push(id);
    else pushOne(t);
  }
  // Après les éléments nommés par la demande : l'un d'eux peut être un sous-élément d'un autre.
  for (const id of split) {
    const open = a.bars!.get(id)!.flatMap((x) => byId.get(x) ?? []).filter((t) => t.category !== 'done' && t.category !== 'cancelled');
    if (open.length === 0) keep(id, 'below_done');
    for (const t of open) pushOne(t, id);
  }

  // 2. Leurs successeurs : le plan de GANTT-LIENS, en boucle sur chaque élément concerné repoussé ; le plus grand repoussement l'emporte.
  const follow = (from: MovedTask | readonly MovedTask[]): Exclude<ReportPlan, { status: 'ok' }> | null => {
    const plan = planSuccessorShift({ moved: from, tasks: a.tasks, links: a.links, ...(a.bars ? { bars: a.bars } : {}), calendar: team, max, ...(a.projectItemIds ? { projectItemIds: a.projectItemIds } : {}) });
    if (plan.status === 'cycle') return { status: 'cycle', ids: plan.ids };
    if (plan.status === 'too_many') return { status: 'too_many', max };
    if (plan.status === 'no_calendar') return { status: 'no_calendar' };
    for (const s of plan.shifts) take({ ...s, direct: false });
    for (const k of plan.kept) keep(k.id, k.reason);
    return null;
  };
  for (const m of moved) {
    const refusal = follow(m);
    if (refusal) return refusal;
  }
  // Le début d'un élément découpé ne recule que si ses premiers sous-éléments reculent tous : ce qui le suit se lit une fois déplacés tous les éléments
  // que la demande déplace. Eux seuls : une suivante déjà repoussée n'est pas encore à sa place.
  if (moved.length > 1) {
    const refusal = follow([...steps.values()].filter((s) => s.direct).map(({ id, start, end, halves }) => ({ id, start, end, ...(halves ? { halves } : {}) })));
    if (refusal) return refusal;
  }

  // 3. Borne sur le total du report.
  if (steps.size > max) return { status: 'too_many', max };
  return { status: 'ok', days: n.days, steps: [...steps.values()], kept: kept.filter((k) => !steps.has(k.id)) };
}

/* ------------------------------------------------ Comparer deux options d'une demande urgente (mandat D-288, tranche s21-options : S21 ; UC-15, UC-16) */

/**
 * Rôle qui approuve une option, tel que l'écran l'a lu par la **règle existante** (matrice RACI, lettre « A » : `computeRaciMatrix`, jamais recopiée
 * ici) : `named` (personnes nommées), `none` (aucun « A » pour cette demande), `not_covered` (la matrice ne couvre pas ce type de demande),
 * `unread` (liens non lus).
 */
export type OptionApprover = { kind: 'decider'; name: string } | { kind: 'named'; names: string[] } | { kind: 'none' } | { kind: 'not_covered' } | { kind: 'unread' };

/** Une option : une demande de changement du projet (ses impacts, ses éléments concernés, son statut lu de la décision existante). */
export interface OptionInput {
  id: string;
  ref: string;
  title: string;
  status: ChangeStatus;
  delay: ImpactValue;
  cost: ImpactValue;
  /** Éléments concernés (liens `changes.affects`). */
  affected: readonly string[];
  approver: OptionApprover;
}

export interface CompareInput extends Omit<ReportInput, 'approved' | 'delay' | 'affected'> {
  options: readonly [OptionInput, OptionInput];
  /** Budget, comme l’aperçu du report au budget le lit : types de ligne qui suivent le prévu, champ d’enveloppe et sa valeur. */
  budget: { lineTypes: number; envelopeField: string | null; envelopeValue: FieldValue | undefined };
}

/** Ce qui manque pour décider d'une option, dans l'ordre : délai, coût, rôle qui approuve. */
export type OptionMissing =
  | 'delay_unset'
  | 'delay_unrated'
  | 'delay_not_integer'
  | 'no_affected'
  | 'no_calendar'
  | 'plan_refused'
  | 'cost_unset'
  | 'cost_unrated'
  | 'no_line_type'
  | 'approver'
  | 'approver_unread';

/** Effet au budget d'une option si elle était approuvée : hausse (ligne nouvelle, enveloppe), économie (jamais une ligne), ou rien. */
export type OptionBudget =
  | { kind: 'raise'; amount: number; lineTypes: number; envelope: EnvelopeRaise }
  | { kind: 'saving'; amount: number }
  | { kind: 'none'; status: 'unset' | 'unrated' | 'zero' };

/** Fin du projet (fin la plus tardive des éléments datés non annulés) avant et après l'option ; `days` en jours de travail de l'équipe. */
export interface OptionEnd {
  before: string | null;
  after: string | null;
  days: number | null;
}

/** Décision d'une option, lue du statut de la demande (transition existante) : jamais prise ici. */
/**
 * `other_approved` : demande encore en attente alors que l'autre option est approuvée. La paire n'étant pas gardée, rien ne prouve qu'elles
 * soient deux options d'une même demande : la page le dit au conditionnel, jamais « non retenue » (relance 1, R2).
 */
export type OptionDecision = 'open' | 'retained' | 'not_retained' | 'other_approved' | 'unknown';

export interface OptionComparison {
  id: string;
  ref: string;
  title: string;
  status: ChangeStatus;
  decision: OptionDecision;
  /** Plan du report si l'option était approuvée : `planChangeReport` tel quel (mêmes chiffres que l'aperçu seul). */
  plan: ReportPlan;
  /** Jalons repoussés (éléments jalons du plan). */
  milestones: ReportStep[];
  end: OptionEnd;
  budget: OptionBudget;
  approver: OptionApprover;
  missing: OptionMissing[];
}

export type OptionsDecision =
  | { kind: 'open' }
  | { kind: 'retained'; retained: string; other: string; otherTraced: boolean }
  | { kind: 'both' }
  | { kind: 'neither' };

export interface OptionsComparison {
  options: [OptionComparison, OptionComparison];
  decision: OptionsDecision;
}

/** Fin la plus tardive des éléments datés non annulés, les dates de `moved` remplaçant les leurs ; un parent finit avec ses sous-éléments (D-1237). */
function projectEnd({ tasks, bars }: Pick<ReportInput, 'tasks' | 'bars'>, moved: ReadonlyMap<string, string>): string | null {
  const datedIds = new Set(tasks.filter(dated).map((t) => t.id));
  let end: string | null = null;
  for (const t of tasks) {
    if (t.category === 'cancelled' || !dated(t) || bars?.get(t.id)?.some((id) => datedIds.has(id))) continue;
    const e = moved.get(t.id) ?? (t.start <= t.end ? t.end : t.start);
    if (end === null || e > end) end = e;
  }
  return end;
}

function optionEnd(input: Pick<ReportInput, 'tasks' | 'bars'>, plan: ReportPlan, cal: WorkCalendar | null): OptionEnd {
  const before = projectEnd(input, new Map());
  if (before === null) return { before, after: null, days: null };
  if (plan.status === 'zero' || plan.status === 'negative') return { before, after: before, days: 0 };
  if (plan.status !== 'ok' || cal === null) return { before, after: null, days: null };
  const after = projectEnd(input, new Map(plan.steps.map((s) => [s.id, s.end])));
  if (after === null || after <= before) return { before, after: before, days: 0 };
  // Un élément repoussé sur un jour travaillé de sa personne seule (samedi) déplace la fin sans jour de l'équipe : la date est dite quand même.
  return { before, after, days: countWorkdays(cal, before, after) - countWorkdays(cal, before, before) };
}

function optionBudget(cost: ImpactValue, b: CompareInput['budget']): OptionBudget {
  const a = budgetReportAmount(true, cost);
  // Budget qui ne suit pas le prévu : l'aperçu seul ne propose rien (`budgetPreviewOf` rend `null`), l'enveloppe ne bouge pas.
  if (a.ok) return { kind: 'raise', amount: a.amount, lineTypes: b.lineTypes, envelope: b.lineTypes === 0 ? { kind: 'nothing' } : envelopeRaiseOf(b.envelopeField, b.envelopeValue, a.amount) };
  const saving = savingAmount(true, cost);
  if (saving !== null) return { kind: 'saving', amount: saving };
  return { kind: 'none', status: a.status === 'unset' || a.status === 'unrated' ? a.status : 'zero' };
}

function optionMissing(o: OptionInput, plan: ReportPlan, budget: OptionBudget): OptionMissing[] {
  const out: OptionMissing[] = [];
  if (plan.status === 'unset') out.push('delay_unset');
  else if (plan.status === 'unrated') out.push('delay_unrated');
  else if (plan.status === 'not_integer') out.push('delay_not_integer');
  else if (plan.status === 'no_affected') out.push('no_affected');
  else if (plan.status === 'no_calendar') out.push('no_calendar');
  else if (plan.status === 'cycle' || plan.status === 'too_many') out.push('plan_refused');
  if (budget.kind === 'none' && budget.status === 'unset') out.push('cost_unset');
  else if (budget.kind === 'none' && budget.status === 'unrated') out.push('cost_unrated');
  else if (budget.kind === 'raise' && budget.lineTypes === 0) out.push('no_line_type');
  if (o.approver.kind === 'unread') out.push('approver_unread');
  else if (o.approver.kind !== 'named' && o.approver.kind !== 'decider') out.push('approver');
  return out;
}

function optionsDecision(a: OptionInput, b: OptionInput): OptionsDecision {
  const ra = a.status === 'approved';
  const rb = b.status === 'approved';
  if (ra && rb) return { kind: 'both' };
  if (ra) return { kind: 'retained', retained: a.id, other: b.id, otherTraced: b.status === 'excluded' };
  if (rb) return { kind: 'retained', retained: b.id, other: a.id, otherTraced: a.status === 'excluded' };
  if (a.status === 'excluded' && b.status === 'excluded') return { kind: 'neither' };
  return { kind: 'open' };
}

function optionDecision(o: OptionInput, all: OptionsDecision): OptionDecision {
  if (o.status === 'approved') return 'retained';
  if (o.status === 'excluded') return 'not_retained';
  if (all.kind === 'retained' && all.other === o.id) return 'other_approved';
  return o.status === 'unknown' ? 'unknown' : 'open';
}

/**
 * Deux options côte à côte, **sans rien écrire** : pour chacune, le plan du report et l'effet au budget **comme si elle était approuvée** (les
 * calculs de l'aperçu d'une option seule, réemployés : `planChangeReport`, `budgetReportAmount`, `envelopeRaiseOf`, `savingAmount` ; CH-12), les
 * jalons repoussés, la fin du projet avant et après (jours de travail de l'équipe), le rôle qui approuve (reçu) et ce qui manque pour décider.
 * La décision est lue du statut des demandes (transition existante), jamais déduite : une option approuvée est « retenue » ; une option dont
 * la demande est rejetée ou annulée est « non retenue » (tracée par ce statut et son motif) ; une option encore en attente face à une option
 * approuvée est `other_approved` (la paire n'est pas gardée : rien ne prouve qu'elles soient deux options d'une même demande, la page le dit
 * au conditionnel). Pur.
 */
export function compareOptions(input: CompareInput): OptionsComparison {
  const { options, budget, ...rest } = input;
  const decision = optionsDecision(options[0], options[1]);
  const one = (o: OptionInput): OptionComparison => {
    const plan = planChangeReport({ ...rest, approved: true, delay: o.delay, affected: o.affected });
    const milestoneIds = new Set(input.tasks.filter((t) => t.milestone).map((t) => t.id));
    const b = optionBudget(o.cost, budget);
    return {
      id: o.id,
      ref: o.ref,
      title: o.title,
      status: o.status,
      decision: optionDecision(o, decision),
      plan,
      milestones: plan.status === 'ok' ? plan.steps.filter((s) => milestoneIds.has(s.id)) : [],
      end: optionEnd(input, plan, input.calendar),
      budget: b,
      approver: o.approver,
      missing: optionMissing(o, plan, b),
    };
  };
  return { options: [one(options[0]), one(options[1])], decision };
}
