/**
 * Repoussement des successeurs dans la vue Gantt (GANTT-LIENS, D-258), sans React : table des types de lien de SVAR, lecture d'un décalage saisi,
 * période relue pour la souris, plan d'écriture des successeurs (`planSuccessorShift` du noyau, puis `planMove` sur les clés réelles des rôles), et les
 * suites de la relecture de BAO-3 (relectures, phrases). Aucune écriture ici : `gantt-write.ts` écrit.
 */
import type { ChangeNotice, Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { effectiveTiming, isValidLag, shiftWorkdays, type DependencyType } from '../../../../core/domain/link-timing';
import { planSuccessorShift, type ShiftLink } from '../../../../core/domain/successor-shift';
import { planningSpan } from '../../../../core/domain/workday-spans';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import { planRefresh } from '../views/use-plan-days';
import * as M from './gantt-messages';
import { planMove, type GanttModel } from './gantt-model';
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

/** Changement d'un compte ou des droits (même filtre que la vue). */
export const accessChanged = (n: readonly ChangeNotice[]): boolean => n.some((x) => x.entityKind.startsWith('access') || x.entityKind === 'workspace');

/**
 * Relecture des jours des personnes (suite de BAO-3) : comme les jours du Planning (`planRefresh`), **et** quand les droits ou le compte changent
 * (`accessChanged` : passage en équipe, compte choisi, droit `workcal.people`), comme les droits de la vue.
 */
export const dueDaysRefresh =
  (projectId: string) =>
  (n: readonly ChangeNotice[]): boolean =>
    planRefresh(projectId)(n) || accessChanged(n);

/** Phrase sous le diagramme quand le compte de l'écran n'a pas pu être lu (`readScreenScope` rend `accountKey: null`) ; rien tant qu'il n'est pas lu. */
export const accountUnreadSentence = (read: { accountKey: string | null } | null | undefined): string | null => (read && read.accountKey === null ? M.ACCOUNT_UNREAD : null);

/** Geste ignoré : écriture en cours, ou élément introuvable ; la phrase à dire (jamais un silence). */
export const gestureBlocked = (busy: boolean, found: boolean): string | null => (busy ? M.BUSY : !found ? M.ITEM_GONE : null);

/** Période d'un élément pour un geste de souris : relue sur l'élément le plus récent (comme le clavier), jamais sur la ligne du modèle. */
export function mouseSpan(def: MethodDefinition, item: Item, milestone: boolean): { start: string; end: string } | null {
  const span = planningSpan(def, item);
  if (!span) return null;
  return { start: milestone ? span.end : span.start, end: span.end };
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
 * réelles des rôles sont lues par `planMove` sur l'élément le plus récent, décalé de `days` jours de travail **de son calendrier**. Dépendances en
 * boucle ou trop d'éléments : refus, rien à écrire.
 */
export function successorWrites(
  ctx: ShiftContext,
  moved: { id: string; start: string; end: string },
  links: readonly ShiftLink[] = ctx.model.cpmLinks,
  via?: { pred: string; succ: string },
): SuccessorWrites {
  // Dates fraîches (relance 1) : l'élément le plus récent (`currentItem`) plutôt que la ligne du modèle, qui peut être périmée après un geste.
  const tasks = ctx.model.planTasks.map((t) => {
    const fresh = ctx.currentItem(t.id);
    const span = fresh ? planningSpan(ctx.def, fresh) : null;
    return { ...t, ...(span ? { start: span.start, end: span.end } : {}), calendar: ctx.rowDays.get(t.id)?.calendar ?? null, mention: ctx.rowDays.get(t.id)?.mention ?? null };
  });
  const plan = planSuccessorShift({ moved, tasks, links, calendar: ctx.team, projectItemIds: ctx.projectItemIds, ...(via ? { via } : {}) });
  if (plan.status === 'cycle') return { ok: false, why: M.SHIFT_CYCLE };
  if (plan.status === 'too_many') return { ok: false, why: M.SHIFT_TOO_MANY(plan.max) };
  if (plan.status === 'no_calendar') return { ok: true, writes: [], kept: [], note: M.SHIFT_NO_CALENDAR };
  const w = shiftWritesOf(ctx.def, plan.shifts, ctx.currentItem, ctx.rowDays, ctx.team!);
  const writes = w.writes.map((x) => ({ item: x.item, fields: x.fields, before: x.before, ref: ctx.refOf(x.step.id), days: x.step.days }));
  const kept: { ref: string; why: M.KeptWhy | { text: string } }[] = [...plan.kept.map((k) => ({ ref: ctx.refOf(k.id), why: k.reason })), ...w.kept.map((k) => ({ ref: ctx.refOf(k.step.id), why: { text: k.why } }))];
  return { ok: true, writes, kept, note: daysNote(plan.shifts) };
}

/**
 * Aide commune (CH-12, BAO-15 demande 5) : écritures des pas d'un plan de décalage — chaque élément relu (`itemOf`), ses clés réelles de dates lues par
 * `planMove`, décalées de `days` jours de travail **de son calendrier** (`rowDays`, sinon l'équipe) par `shiftWorkdays`. Un élément introuvable
 * (`M.ITEM_GONE`) ou que `planMove` refuse (sa raison) est gardé, dans l'ordre des pas. Appelée par le Gantt (`successorWrites`) et par le report d'une
 * demande de changement (`reportWrites`), qui mettent chacun leurs références.
 */
export function shiftWritesOf<S extends { id: string; days: number }>(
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
    const p = planMove(def, item, (iso) => shiftWorkdays(cal, iso, step.days));
    if (!p.ok) {
      kept.push({ step, item, why: p.why });
      continue;
    }
    writes.push({ item, fields: p.fields, before: p.before, step });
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
