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
 * - ses successeurs suivent la règle de GANTT-LIENS : `planSuccessorShift` (`core/domain/successor-shift.ts`), importé tel quel, **appelé en boucle**
 *   sur chaque élément concerné repoussé (le plan ne prend qu'une tâche bougée) ; un élément atteint plusieurs fois prend **le plus grand
 *   repoussement** (chaque plan respecte ses liens et un écart de lien croît avec le repoussement du successeur : le plus grand les respecte tous) ;
 *   aucun second calcul de décalage (CH-12) : le décalage d'un élément concerné est `shifted` (`successor-shift.ts`, sur `shiftWorkdays`) ;
 * - **borne de `SHIFT_MAX` (200) éléments repoussés sur le total du report** : au-delà, aucun plan, rien n'est écrit ;
 * - dépendances en boucle : refus (règle de GANTT-LIENS) ; jours de l'équipe non lus : aucun repoussement ;
 * - les jalons d'étape (`phases.overview`) ne sont pas des éléments : jamais déplacés (question 3 au propriétaire).
 */
import { planSuccessorShift, shifted, SHIFT_MAX, type KeptReason, type ShiftLink, type ShiftTask } from '../domain/successor-shift';
import type { WorkCalendar } from '../domain/workdays';
import type { ImpactValue } from './impacts';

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
}

export type ReportRefusal = 'not_approved' | 'unset' | 'unrated' | 'zero' | 'negative' | 'not_integer' | 'no_affected';

export type ReportPlan =
  | { status: 'ok'; days: number; steps: ReportStep[]; kept: { id: string; reason: KeptReason }[] }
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
 * `shifted` de GANTT-LIENS (`successor-shift.ts`, aide commune, CH-12, BAO-15 demande 5) ; seule la remise en ordre de deux dates inversées est ici.
 */
function pushed(cal: WorkCalendar, t: ShiftTask & { start: string; end: string }, n: number): { start: string; end: string } | null {
  const [s, e] = t.start <= t.end ? [t.start, t.end] : [t.end, t.start];
  const next = shifted(cal, { start: s, end: e, milestone: t.milestone }, n);
  return next === null ? null : { start: next.start, end: next.end };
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
  const kept: { id: string; reason: KeptReason }[] = [];
  const keep = (id: string, reason: KeptReason) => {
    if (!kept.some((k) => k.id === id)) kept.push({ id, reason });
  };
  const take = (s: ReportStep) => {
    const known = steps.get(s.id);
    if (!known) steps.set(s.id, s);
    else if (s.days > known.days) steps.set(s.id, { ...s, direct: known.direct || s.direct });
  };

  // 1. Les éléments concernés, chacun de n jours de travail de son calendrier.
  const moved: { id: string; start: string; end: string }[] = [];
  for (const id of affected) {
    const t = byId.get(id);
    if (!t) {
      keep(id, a.projectItemIds && !a.projectItemIds.has(id) ? 'other_project' : 'outside_view');
      continue;
    }
    if (t.category === 'done' || t.category === 'cancelled') {
      keep(id, t.category);
      continue;
    }
    if (!dated(t)) {
      keep(id, 'no_dates');
      continue;
    }
    const next = pushed(t.calendar ?? team, t, n.days);
    if (next === null) {
      keep(id, 'out_of_range');
      continue;
    }
    moved.push({ id, ...next });
    take({ id, days: n.days, start: next.start, end: next.end, mention: t.mention ?? null, direct: true });
  }

  // 2. Leurs successeurs : le plan de GANTT-LIENS, en boucle sur chaque élément concerné repoussé ; le plus grand repoussement l'emporte.
  for (const m of moved) {
    const plan = planSuccessorShift({ moved: m, tasks: a.tasks, links: a.links, calendar: team, max, ...(a.projectItemIds ? { projectItemIds: a.projectItemIds } : {}) });
    if (plan.status === 'cycle') return { status: 'cycle', ids: plan.ids };
    if (plan.status === 'too_many') return { status: 'too_many', max };
    if (plan.status === 'no_calendar') return { status: 'no_calendar' };
    for (const s of plan.shifts) take({ ...s, direct: false });
    for (const k of plan.kept) keep(k.id, k.reason);
  }

  // 3. Borne sur le total du report.
  if (steps.size > max) return { status: 'too_many', max };
  return { status: 'ok', days: n.days, steps: [...steps.values()], kept: kept.filter((k) => !steps.has(k.id)) };
}
