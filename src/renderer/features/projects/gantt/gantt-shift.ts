/**
 * Repoussement des successeurs dans la vue Gantt (GANTT-LIENS, D-258), sans React : table des types de lien de SVAR, lecture d'un décalage saisi,
 * période relue pour la souris, plan d'écriture des successeurs (`planSuccessorShift` du noyau, puis `planSpan` sur les clés réelles des rôles), et les
 * suites de la relecture de BAO-3 (relectures, phrases). Aucune écriture ici : `gantt-write.ts` écrit.
 */
import type { ChangeNotice, Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { effectiveTiming, isMilestoneType, isValidLag, shifted, spanFrom, spanUntil, type DependencyType } from '../../../../core/domain/link-timing';
import { halvesChange, halvesOf, type DayHalves } from '../../../../core/domain/day-halves';
import { planSuccessorShift, type MovedTask, type ShiftLink } from '../../../../core/domain/successor-shift';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import { withPauses } from '../../../../core/domain/task-pauses';
import { shiftTree } from '../../../../core/domain/parent-links';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { countWorkdays, type WorkCalendar } from '../../../../core/domain/workdays';
import { limitWarnings } from '../scheduling-text';
import { planRefresh } from '../views/plan-refresh';
import * as M from './gantt-messages';
import { dropDay, shiftDays } from './gantt-dates';
import { planSpan, type DatePlan, type GanttModel } from './gantt-model';
import type { RowDays } from './gantt-row-days';
import type { ShiftWrite } from './gantt-write';

/** Types de lien de SVAR (bouts tirés à la souris) → types du produit. Table unique, dans les deux sens. */
export const SVAR_TO_TYPE = { e2s: 'fs', s2s: 'ss', e2e: 'ff', s2e: 'sf' } as const satisfies Record<string, DependencyType>;
export const TYPE_TO_SVAR = { fs: 'e2s', ss: 's2s', ff: 'e2e', sf: 's2e' } as const satisfies Record<DependencyType, keyof typeof SVAR_TO_TYPE>;
export const typeOfSvar = (t: unknown): DependencyType | null => (typeof t === 'string' && Object.hasOwn(SVAR_TO_TYPE, t) ? SVAR_TO_TYPE[t as keyof typeof SVAR_TO_TYPE] : null);

/** Décalage saisi : entier de −365 à 365 (« − » typographique et « + » acceptés, vide = 0) ; `null` sinon. */
export function parseLag(text: string): number | null {
  const t = text.trim().replace(/\s+/g, '').replace(/^−/, '-');
  if (t === '') return 0;
  if (!/^[+-]?\d+$/.test(t)) return null;
  const n = Number(t);
  return isValidLag(n) ? n : null;
}

/** Changement de l'espace de travail (même filtre que la vue). */
export const workspaceChanged = (n: readonly ChangeNotice[]): boolean => n.some((x) => x.entityKind === 'workspace');

/** Relecture des jours des personnes : comme les jours du Planning (`planRefresh`), et quand l'espace de travail change. */
export const dueDaysRefresh =
  (projectId: string) =>
  (n: readonly ChangeNotice[]): boolean =>
    planRefresh(projectId)(n) || workspaceChanged(n);

/** Geste ignoré : écriture en cours, ou élément introuvable ; la phrase à dire (jamais un silence). */
export const gestureBlocked = (busy: boolean, found: boolean): string | null => (busy ? M.BUSY : !found ? M.ITEM_GONE : null);

/** Période d'un élément pour un geste de souris : relue sur l'élément le plus récent (comme le clavier), jamais sur la ligne du modèle. */
export function mouseSpan(def: MethodDefinition, item: Item, milestone: boolean): { start: string; end: string } | null {
  const span = planningSpan(def, item);
  if (!span) return null;
  return { start: milestone ? span.end : span.start, end: span.end };
}

const both = (span: { start: string; end: string }, move: (iso: string) => string): { start: string; end: string } => ({ start: move(span.start), end: move(span.end) });

/**
 * Période à écrire quand l'élément est placé à `to`. Un jalon se place par sa fin, un seul jour ; s'il porte aussi un début, celui-ci est recompté à
 * rebours pour garder le même nombre de jours de travail (comme dans le Calendrier).
 */
export function writtenSpan(def: MethodDefinition, item: Item, days: WorkCalendar, to: { start: string; end: string } | null): { start: string; end: string } | null {
  const span = planningSpan(def, item);
  if (to === null || !span || span.start === span.end || !isMilestoneType(def, item.typeKey)) return to;
  const cal = withPauses(days, item.pauses);
  const back = spanUntil(cal, to.end, countWorkdays(cal, span.start, span.end), false);
  return back && { start: back.start, end: to.end };
}

/** Déplacer un élément de `n` jours de travail, durée gardée (`shifted`, sans les jours où il est arrêté) ; jours non lus : jours du calendrier (la vue le dit). */
export function shiftPlan(def: MethodDefinition, item: Item, days: WorkCalendar | null, n: number): DatePlan {
  const cal = days && withPauses(days, item.pauses);
  const span = planningSpan(def, item);
  if (!span) return planSpan(def, item, null);
  return planSpan(def, item, cal ? writtenSpan(def, item, cal, shifted(cal, { ...span, milestone: isMilestoneType(def, item.typeKey) }, n)) : both(span, (d) => shiftDays(d, n)));
}

/** Déposer la barre `diff` cases plus loin : elle commence au jour de travail visé (`dropDay`), durée gardée. */
export function dropPlan(def: MethodDefinition, item: Item, days: WorkCalendar | null, diff: number): DatePlan {
  const cal = days && withPauses(days, item.pauses);
  const milestone = isMilestoneType(def, item.typeKey);
  const span = mouseSpan(def, item, milestone);
  if (!span) return planSpan(def, item, null);
  if (!cal || diff === 0) return planSpan(def, item, both(planningSpan(def, item) ?? span, (d) => shiftDays(d, diff)));
  const day = dropDay(cal, span.start, diff);
  return planSpan(def, item, day === null ? null : writtenSpan(def, item, cal, spanFrom(cal, day, countWorkdays(cal, span.start, span.end), milestone)));
}

export interface ShiftContext {
  def: MethodDefinition;
  model: Pick<GanttModel, 'planTasks' | 'cpmLinks'>;
  rowDays: ReadonlyMap<string, RowDays>;
  /** Jours de l'équipe ; `null` : non lus (aucun repoussement). */
  team: WorkCalendar | null;
  projectItemIds: ReadonlySet<string>;
  currentItem: (id: string) => Item | undefined;
  refOf: (id: string) => string;
}

export type SuccessorWrites =
  | { ok: true; writes: (ShiftWrite & { ref: string; days: number })[]; kept: { ref: string; why: M.KeptWhy | { text: string } }[]; note: string | null }
  | { ok: false; why: string };

/** Liens du calcul avec un lien ajouté ou changé (type et décalage absents pour le défaut). */
export function withLink(links: readonly ShiftLink[], pred: string, succ: string, timing: { type?: DependencyType; lag?: number }): ShiftLink[] {
  const t = effectiveTiming(timing);
  const link: ShiftLink = { pred, succ, ...(t.type !== 'fs' ? { type: t.type } : {}), ...(t.lag !== 0 ? { lag: t.lag } : {}) };
  const rest = links.filter((l) => !(l.pred === pred && l.succ === succ && !l.external));
  return [...rest, link];
}

/**
 * Écritures des successeurs à repousser quand `moved` prend ses nouvelles dates (geste) ou quand un lien est ajouté ou changé (`via`). Les clés
 * réelles des rôles sont lues par `planSpan` sur l'élément le plus récent, décalé de `days` jours de travail **de son calendrier**. Dépendances en
 * boucle : refus, rien à écrire. Le nombre n'est pas borné ici (D-1366) : le Gantt demande avant un grand geste, les autres écrans montrent leur
 * proposition. Un lien posé sur un parent vaut pour ses sous-éléments (`shiftTree`), comme au recalcul.
 */
export function successorWrites(
  ctx: ShiftContext,
  moved: MovedTask | readonly MovedTask[],
  links: readonly ShiftLink[] = ctx.model.cpmLinks,
  via?: { pred: string; succ: string },
): SuccessorWrites {
  // Dates fraîches (relance 1) : l'élément le plus récent (`currentItem`) plutôt que la ligne du modèle, qui peut être périmée après un geste.
  const parentOf = new Map(ctx.model.planTasks.map((t) => [t.id, ctx.currentItem(t.id)?.parentId ?? null]));
  const parents = new Set(parentOf.values());
  const tasks = ctx.model.planTasks.map((t) => {
    const fresh = ctx.currentItem(t.id);
    const days = ctx.rowDays.get(t.id)?.calendar ?? ctx.team;
    const span = fresh ? planningSpan(ctx.def, fresh) : null;
    return { ...t, ...(span ? { start: span.start, end: span.end } : {}), ...(fresh ? { halves: halvesOf(fresh) } : {}), started: !!fresh?.actualStart, calendar: days && (parents.has(t.id) ? days : withPauses(days, fresh?.pauses)), mention: ctx.rowDays.get(t.id)?.mention ?? null };
  });
  const tree = shiftTree(parentOf, links, new Set(ctx.model.planTasks.filter((t) => t.category !== 'cancelled').map((t) => t.id)));
  const plan = planSuccessorShift({ moved, tasks, links: tree.links, bars: tree.bars, calendar: ctx.team, projectItemIds: ctx.projectItemIds, max: Number.POSITIVE_INFINITY, ...(via ? { via: { succs: tree.withBelow(via.succ) } } : {}) });
  if (plan.status === 'cycle') return { ok: false, why: M.SHIFT_CYCLE };
  if (plan.status !== 'ok') return { ok: true, writes: [], kept: [], note: M.SHIFT_NO_CALENDAR };
  const w = shiftWritesOf(ctx.def, plan.shifts, ctx.currentItem, ctx.rowDays, ctx.team!);
  const writes = w.writes.map((x) => ({ item: x.item, fields: x.fields, before: x.before, ...(x.halves ? { halves: x.halves } : {}), ref: ctx.refOf(x.step.id), days: x.step.days }));
  const kept: { ref: string; why: M.KeptWhy | { text: string } }[] = [...plan.kept.map((k) => ({ ref: ctx.refOf(k.id), why: k.reason })), ...w.kept.map((k) => ({ ref: ctx.refOf(k.step.id), why: { text: k.why } }))];
  // Une suivante repoussée peut dépasser sa date limite, qui prévient sans retenir : c'est dit avec le repoussement.
  const limits = plan.shifts.flatMap((s) => {
    const item = ctx.currentItem(s.id);
    return item ? limitWarnings(item.ref, schedulingOf(item), s, ctx.rowDays.get(s.id)?.calendar ?? ctx.team) : [];
  });
  return { ok: true, writes, kept, note: [...limits, daysNote(plan.shifts)].filter(Boolean).join(' ') || null };
}

/**
 * Aide commune (CH-12, BAO-15 demande 5) : écritures des pas d'un plan de décalage — chaque élément relu (`itemOf`), ses clés réelles de dates lues par
 * `planSpan`, déplacées de `days` jours de travail **de son calendrier** (`rowDays`, sinon l'équipe) par `shiftPlan`. Un élément introuvable
 * (`M.ITEM_GONE`) ou que `planSpan` refuse (sa raison) est gardé, dans l'ordre des pas. Appelée par le Gantt (`successorWrites`) et par le report d'une
 * demande de changement (`reportWrites`), qui mettent chacun leurs références. Un pas compté en demi-journées (D-1368) porte sa place exacte.
 */
export function shiftWritesOf<S extends { id: string; days: number; start: string; end: string; halves?: DayHalves }>(
  def: MethodDefinition,
  steps: readonly S[],
  itemOf: (id: string) => Item | undefined,
  rowDays: ReadonlyMap<string, RowDays>,
  team: WorkCalendar,
): { writes: (ShiftWrite & { item: Item; step: S })[]; kept: { step: S; item: Item | undefined; why: string }[] } {
  const writes: (ShiftWrite & { item: Item; step: S })[] = [];
  const kept: { step: S; item: Item | undefined; why: string }[] = [];
  for (const step of steps) {
    const item = itemOf(step.id);
    if (!item) {
      kept.push({ step, item, why: M.ITEM_GONE });
      continue;
    }
    const cal = rowDays.get(step.id)?.calendar ?? team;
    const p = step.halves ? planSpan(def, item, writtenSpan(def, item, cal, { start: step.start, end: step.end })) : shiftPlan(def, item, cal, step.days);
    if (!p.ok) {
      kept.push({ step, item, why: p.why });
      continue;
    }
    writes.push({ item, fields: p.fields, before: p.before, ...halvesChange(item, step.halves), step });
  }
  return { writes, kept };
}

/** Aide commune (CH-12) : phrase « Jours comptés : … » des mentions des pas (repli sur les jours de l'équipe), sans doublon ; `null` sans mention. */
export function daysNote(steps: readonly { mention?: string | null }[]): string | null {
  const mentions = [...new Set(steps.map((s) => s.mention).filter((m): m is string => !!m))];
  return mentions.length > 0 ? `Jours comptés : ${mentions.join(' ; ')}.` : null;
}

/** Phrase d'un geste composé : l'annonce du geste, puis les éléments repoussés, les éléments non déplacés et la mention des jours. */
export function shiftText(base: string, w: Extract<SuccessorWrites, { ok: true }>, written: readonly { ref: string; days: number }[]): string {
  return [base, M.shiftedSentence(written), M.keptSentence(w.kept), w.note ?? ''].filter((x) => x !== '').join(' ');
}
