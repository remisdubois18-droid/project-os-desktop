/**
 * « Recalculer le planning » dans la vue Gantt (D-323 ; audit du 2026-12-11, FUN-05), sans React : entrée du recalcul du noyau (`reschedule.ts`) lue
 * sur les éléments les plus récents, puis plan d'écriture sur les clés réelles des rôles (`planSpan`). Aucune écriture ici : la vue montre le
 * résultat, puis l'écrit en un seul lot (`writeShift` avec `atomic`) et un seul « Annuler ».
 *
 * Deux façons de recalculer, au choix de la personne à chaque fois :
 * - par défaut, **seulement repousser** (même règle que les gestes du Gantt, D-258) : la date écrite de chaque tâche est son début au plus tôt, comme
 *   une contrainte « Ne pas commencer avant » de Microsoft Project ; une tâche n'est jamais avancée ;
 * - **dès que possible** : chaque tâche qui a des prédécesseurs se place dès que ses liens le permettent, plus tôt s'il le faut (comportement par
 *   défaut de Microsoft Project), jamais avant la première date du planning (tenue pour le début du projet) ; une tâche sans prédécesseur reste à sa date.
 *
 * Une tâche dont les dates ne peuvent pas être écrites (type sans date modifiable, élément introuvable) est vérifiée **avant** le calcul et tenue
 * fixe : ses successeurs partent de ses dates réelles (relecture indépendante : jamais de successeur écrit d'après une date qui ne l'est pas).
 */
import type { Item } from '../../../../core/contracts/entities';
import { reschedule, type FixedReason, type RescheduleTask } from '../../../../core/domain/reschedule';
import { halvesChange, halvesOf, halvesText, sameHalves, WHOLE_DAYS, type HalvesChange } from '../../../../core/domain/day-halves';
import { withParentLinks } from '../../../../core/domain/parent-links';
import { withPauses } from '../../../../core/domain/task-pauses';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import * as M from './gantt-messages';
import { planSpan } from './gantt-model';
import { daysNote, type ShiftContext, writtenSpan } from './gantt-shift';
import type { ShiftWrite } from './gantt-write';

export type RescheduleMode = 'push' | 'asap';

export interface RescheduleLine {
  id: string;
  ref: string;
  days: number;
  before: { start: string; end: string };
  after: { start: string; end: string };
  /** Dates alignées sur l'avancement réel (D-333). */
  actual?: true;
  /** Travail en retard reporté après aujourd'hui (D-337). */
  late?: true;
  /** Placée par sa contrainte de date (D-555). */
  constrained?: true;
  /** Demi-journées d'avant et d'après (D-1368) ; absent : des journées entières des deux côtés. */
  halves?: HalvesChange;
}

export type RescheduleProposal =
  | {
      ok: true;
      mode: RescheduleMode;
      writes: (ShiftWrite & { ref: string; days: number })[];
      lines: RescheduleLine[];
      /** Tâches non déplacées : raison du recalcul (`FixedReason`) ou refus du plan d'écriture (texte). */
      kept: { ref: string; why: FixedReason | { text: string }; days: number }[];
      ignoredLinks: number;
      finishBefore: string | null;
      finishAfter: string | null;
      note: string | null;
    }
  | { ok: false; why: string };

/**
 * `late` (D-337, « Replanifier le travail inachevé » de Microsoft Project) : le jour du poste `today` sert de jour d'état ; le reste d'une tâche
 * commencée en retard et le début d'une tâche non commencée en retard sont reportés au premier jour de travail qui suit (`reschedule.ts`).
 */
export function proposeReschedule(ctx: ShiftContext & { parentIds: ReadonlySet<string> }, mode: RescheduleMode, late: { today: string } | null = null): RescheduleProposal {
  if (ctx.team === null) return { ok: false, why: M.RESCHEDULE_NO_CALENDAR };
  // Dates fraîches : l'élément le plus récent plutôt que la ligne du modèle (comme `successorWrites`).
  const fresh = new Map<string, Item | undefined>(ctx.model.planTasks.map((t) => [t.id, ctx.currentItem(t.id)]));
  // Parent dans le Planning : un lien posé sur lui contraint ses sous-tâches (D-329 (2)).
  const parentOf = (item: Item | undefined): string | null => (item?.parentId && fresh.has(item.parentId) ? item.parentId : null);
  // « Dès que possible » : seule une tâche placée par un lien (le sien ou celui d'un parent) peut avancer ; les autres restent à leur date.
  // Un lien ne place que s'il compte au calcul : ses deux bouts y sont, non annulés, avec des dates (pour un parent, celles de ses sous-tâches suffisent).
  const parents = new Map([...fresh].map(([id, item]) => [id, parentOf(item)]));
  const counted = new Set<string>();
  for (const t of ctx.model.planTasks) {
    const item = fresh.get(t.id);
    if (t.category === 'cancelled' || !(item ? planningSpan(ctx.def, item) : t.start && t.end)) continue;
    const seen = new Set<string>();
    for (let id: string | null = t.id; id !== null && !seen.has(id); id = parents.get(id) ?? null) seen.add(id);
    for (const id of seen) counted.add(id);
  }
  for (const t of ctx.model.planTasks) if (t.category === 'cancelled') counted.delete(t.id);
  const known = ctx.model.cpmLinks.filter((l) => !l.external && counted.has(l.pred) && counted.has(l.succ));
  const placed = new Set(withParentLinks(parents, known, counted).map((l) => l.succ));
  const tasks: RescheduleTask[] = ctx.model.planTasks.map((t) => {
    const item = fresh.get(t.id);
    const span = item ? planningSpan(ctx.def, item) : { start: t.start, end: t.end };
    const start = span?.start ?? null;
    const end = span?.end ?? null;
    const days = ctx.rowDays.get(t.id)?.calendar ?? ctx.team!;
    const writable = !!item && start !== null && end !== null && planSpan(ctx.def, item, { start, end }).ok;
    return {
      id: t.id,
      start,
      end,
      milestone: t.milestone,
      category: t.category,
      calendar: ctx.parentIds.has(t.id) ? days : withPauses(days, item?.pauses),
      hasChildren: ctx.parentIds.has(t.id),
      parentId: parentOf(item),
      locked: !writable,
      notBefore: mode === 'push' || !placed.has(t.id) ? (t.milestone ? end : start) : null,
      // Contrainte de date et date limite (D-555) : sans effet sur un parent, dont la barre suit ses sous-éléments.
      ...(item && !ctx.parentIds.has(t.id) ? schedulingOf(item) : {}),
      // Avancement réel (D-333) : le réel fait foi (dates alignées, successeurs repoussés d'après lui).
      actualStart: ctx.parentIds.has(t.id) ? null : (item?.actualStart ?? null),
      actualEnd: ctx.parentIds.has(t.id) ? null : (item?.actualEnd ?? null),
      percentComplete: ctx.parentIds.has(t.id) ? 0 : (item?.percentComplete ?? 0),
    };
  });
  // « Dès que possible » : la première date du planning tient lieu de début du projet (aucune tâche ne passe avant).
  const firstDay = tasks.reduce<string | null>((m, t) => (t.category === 'cancelled' || !t.start || !t.end ? m : [t.start, t.end].reduce((x, y) => (x === null || y < x ? y : x), m)), null);
  const plan = reschedule({ tasks, links: ctx.model.cpmLinks, calendar: ctx.team, projectStart: mode === 'asap' ? firstDay : null, statusDate: late?.today ?? null });
  if (plan.status === 'no_calendar') return { ok: false, why: M.RESCHEDULE_NO_CALENDAR };
  if (plan.status === 'cycle') return { ok: false, why: M.rescheduleCycle(plan.ids.map(ctx.refOf)) };
  const writes: Extract<RescheduleProposal, { ok: true }>['writes'] = [];
  const lines: RescheduleLine[] = [];
  const kept: Extract<RescheduleProposal, { ok: true }>['kept'] = plan.fixed.map((f) => ({ ref: ctx.refOf(f.id), why: f.reason, days: f.days }));
  for (const m of plan.moves) {
    const item = fresh.get(m.id)!;
    const p = planSpan(ctx.def, item, writtenSpan(ctx.def, item, ctx.rowDays.get(m.id)?.calendar ?? ctx.team, { start: m.start, end: m.end }));
    // Vérifié avant le calcul : un refus ici serait une incohérence ; il est dit, jamais écrit à moitié.
    if (!p.ok) return { ok: false, why: `${ctx.refOf(m.id)} : ${p.why}` };
    writes.push({ item, fields: p.fields, before: p.before, ref: ctx.refOf(m.id), days: m.days, ...halvesChange(item, m.halves) });
    const [was, now] = [halvesOf(item) ?? WHOLE_DAYS, m.halves ?? WHOLE_DAYS];
    lines.push({ id: m.id, ref: ctx.refOf(m.id), days: m.days, before: m.before, after: { start: m.start, end: m.end }, ...(halvesText(was) || halvesText(now) ? { halves: { before: was, after: now } } : {}), ...(m.actual ? { actual: true as const } : {}), ...(m.late ? { late: true as const } : {}), ...(m.constrained ? { constrained: true as const } : {}) });
  }
  const mentions = plan.moves.map((m) => ({ mention: ctx.rowDays.get(m.id)?.mention ?? null }));
  return { ok: true, mode, writes, lines, kept, ignoredLinks: plan.ignoredLinks, finishBefore: plan.finishBefore, finishAfter: plan.finishAfter, note: daysNote(mentions) };
}

/** Même proposition ? (mêmes tâches aux mêmes dates) : sinon le planning a changé depuis qu'elle a été montrée. */
export const sameProposal = (a: RescheduleProposal, b: RescheduleProposal): boolean =>
  a.ok && b.ok
    ? a.lines.length === b.lines.length && a.lines.every((l, i) => l.id === b.lines[i]!.id && l.after.start === b.lines[i]!.after.start && l.after.end === b.lines[i]!.after.end && sameHalves(l.halves?.after, b.lines[i]!.halves?.after))
    : !a.ok && !b.ok && a.why === b.why;
