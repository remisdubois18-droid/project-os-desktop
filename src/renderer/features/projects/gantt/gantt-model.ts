/**
 * Modèle de la vue Gantt (BAO-3), sans React : lignes à partir des éléments du Planning, jalons de phase en lecture, dépendances `depends_on`, entrée du
 * calcul du noyau (`criticalPath`) et plans d'écriture des dates. Aucune règle nouvelle de période : `planningSpan` (la même que la frise).
 *
 * - Jalon : un type du trait `milestone`, ou un type qui n'a ni début ni échéance mais une date (rôle `date`). Sa date est la fin de sa période.
 * - Dépendance : `fromId` dépend de `toId` (`entities.ts`) ; pour le calcul et SVAR, `toId` est le prédécesseur et `fromId` le successeur. Type et
 *   décalage (GANTT-LIENS) : portés par la vue du lien et l'entrée du calcul **seulement s'ils diffèrent** de « fin → début, 0 jour ».
 * - Écriture : clés réelles des rôles (`startKeyOf`, `dueKeyOf`) et valeurs réellement écrites, jamais la période complétée par `planningSpan`
 *   (qui remplace un rôle absent par l'autre et remet dans l'ordre deux dates inversées).
 */
import type { Item, Link, PhaseState } from '../../../../core/contracts/entities';
import type { MethodDefinition, StateCategory } from '../../../../core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../../../core/domain/automation-dates';
import type { CriticalPathLink, CriticalPathTask } from '../../../../core/domain/critical-path';
import type { DependencyType } from '../../../../core/domain/link-timing';
import { isIsoDate } from '../../../../core/domain/dates';
import { findType, stateCategory } from '../../../../core/domain/method-model';
import { DEPENDENCY_KIND } from '../../../../core/portfolio/dependencies';
import { assigneeOf } from '../../../../core/reminders/compute';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { END_BEFORE_START, NO_DATE_ROLE, NO_START_ROLE, NO_START_VALUE } from './gantt-messages';

export interface GanttRow {
  id: string;
  ref: string;
  title: string;
  /** Période lue par `planningSpan` (fin comprise). */
  start: string;
  end: string;
  milestone: boolean;
  /** Jalon de phase (`phases.overview`) : en lecture. */
  phase: boolean;
  category: StateCategory | null;
  /** Personne en charge (rôle « responsable », `assigneeOf`) ; `null` : l'équipe. */
  assignee: string | null;
}

/** Jalon de phase : identifiant de ligne réservé, jamais celui d'un élément. */
export const phaseRowId = (key: string): string => `phase:${key}`;
export const isPhaseRow = (id: string): boolean => id.startsWith('phase:');

export function isMilestoneType(def: MethodDefinition, typeKey: string): boolean {
  const type = findType(def, typeKey);
  if (!type) return false;
  if (type.traits.includes('milestone')) return true;
  return type.roles?.start === undefined && type.roles?.due === undefined && type.roles?.date !== undefined;
}

export interface GanttLinkView {
  id: string;
  pred: string;
  succ: string;
  /** GANTT-LIENS : absent = fin → début. */
  type?: DependencyType;
  /** GANTT-LIENS : absent = 0 jour. */
  lag?: number;
}

export interface GanttModel {
  rows: GanttRow[];
  /** Éléments sans date, gardés par le filtre. */
  unplanned: Item[];
  /** Liens dont les deux extrémités sont des lignes montrées (flèches). */
  links: GanttLinkView[];
  /** Liens vers ou depuis un autre projet : mention, hors du calcul. */
  external: { id: string; itemId: string; otherRef: string | null; direction: 'pred' | 'succ' }[];
  /** Entrée du calcul : tous les éléments datés du Planning (indépendamment du filtre d'affichage), annulés exclus. */
  cpmTasks: (CriticalPathTask & { assignee: string | null })[];
  cpmLinks: CriticalPathLink[];
  /** Éléments annulés, hors du calcul. */
  cancelled: Set<string>;
  /**
   * GANTT-LIENS : entrée du plan de repoussement — tous les éléments du Planning (annulés compris, avec leur catégorie : le plan ne déplace ni un
   * terminé ni un annulé), leur période (`planningSpan`) et s'ils sont des jalons.
   */
  planTasks: { id: string; start: string | null; end: string | null; milestone: boolean; category: StateCategory | null }[];
}

export interface GanttModelInput {
  def: MethodDefinition;
  /** Éléments du Planning (types de la vue), tous. */
  viewItems: readonly Item[];
  /** Éléments retenus par le filtre commun (affichés). */
  kept: readonly Item[];
  /** Tous les éléments du projet (pour reconnaître un lien interne au projet). */
  projectItems: readonly Item[];
  links: readonly Link[] | null;
  phases: readonly PhaseState[] | null;
}

const refNumber = (ref: string): number => {
  const m = /(\d+)\s*$/.exec(ref);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
};

export function buildGanttModel(a: GanttModelInput): GanttModel {
  const rows: GanttRow[] = [];
  const unplanned: Item[] = [];
  const sorted = [...a.kept].sort((x, y) => refNumber(x.ref) - refNumber(y.ref) || (x.ref < y.ref ? -1 : x.ref > y.ref ? 1 : 0));
  for (const item of sorted) {
    const span = planningSpan(a.def, item);
    if (!span) {
      unplanned.push(item);
      continue;
    }
    const milestone = isMilestoneType(a.def, item.typeKey);
    rows.push({
      id: item.id,
      ref: item.ref,
      title: item.title,
      start: milestone ? span.end : span.start,
      end: span.end,
      milestone,
      phase: false,
      category: stateCategory(a.def, item.typeKey, item.state),
      assignee: assigneeOf(a.def, item),
    });
  }
  for (const p of a.phases ?? []) {
    if (!p.plannedEnd || !isIsoDate(p.plannedEnd)) continue;
    rows.push({ id: phaseRowId(p.key), ref: p.label, title: '', start: p.plannedEnd, end: p.plannedEnd, milestone: true, phase: true, category: null, assignee: null });
  }

  const shown = new Set(rows.map((r) => r.id));
  const inProject = new Set(a.projectItems.map((i) => i.id));
  const links: GanttLinkView[] = [];
  const external: GanttModel['external'] = [];
  const cpmLinks: CriticalPathLink[] = [];
  for (const l of a.links ?? []) {
    if (l.kind !== DEPENDENCY_KIND) continue;
    const pred = l.toId;
    const succ = l.fromId;
    const timing = { ...(l.dependencyType && l.dependencyType !== 'fs' ? { type: l.dependencyType } : {}), ...(l.lagDays ? { lag: l.lagDays } : {}) };
    const predIn = inProject.has(pred);
    const succIn = inProject.has(succ);
    if (!predIn || !succIn) {
      if (succIn && shown.has(succ)) external.push({ id: l.id, itemId: succ, otherRef: l.toEnd?.ref ?? null, direction: 'pred' });
      if (predIn && shown.has(pred)) external.push({ id: l.id, itemId: pred, otherRef: null, direction: 'succ' });
      cpmLinks.push({ pred, succ, external: true });
      continue;
    }
    cpmLinks.push({ pred, succ, ...timing });
    if (shown.has(pred) && shown.has(succ)) links.push({ id: l.id, pred, succ, ...timing });
  }

  const cancelled = new Set<string>();
  const planTasks: GanttModel['planTasks'] = [];
  const cpmTasks: GanttModel['cpmTasks'] = [];
  for (const item of a.viewItems) {
    const span0 = planningSpan(a.def, item);
    planTasks.push({ id: item.id, start: span0?.start ?? null, end: span0?.end ?? null, milestone: isMilestoneType(a.def, item.typeKey), category: stateCategory(a.def, item.typeKey, item.state) });
    if (stateCategory(a.def, item.typeKey, item.state) === 'cancelled') {
      cancelled.add(item.id);
      continue;
    }
    const span = planningSpan(a.def, item);
    cpmTasks.push({ id: item.id, start: span?.start ?? null, end: span?.end ?? null, milestone: isMilestoneType(a.def, item.typeKey), assignee: assigneeOf(a.def, item) });
  }
  return { rows, unplanned, links, external, cpmTasks, cpmLinks, cancelled, planTasks };
}

/* -------------------------------------------------------------------------------------------------- Plans d'écriture des dates */

export type DatePlan =
  | { ok: true; fields: Record<string, string>; before: Record<string, string | null>; start: string; end: string }
  | { ok: false; why: string };

const written = (v: unknown): string | null => (typeof v === 'string' && isIsoDate(v) ? v : null);

function keysOf(def: MethodDefinition, item: Item) {
  const type = findType(def, item.typeKey);
  const startKey = startKeyOf(type);
  const endKey = dueKeyOf(type);
  return { startKey, endKey, realStart: startKey ? written(item.fields[startKey]) : null, realEnd: endKey ? written(item.fields[endKey]) : null };
}

/**
 * Déplacer toute la barre : chaque date réellement écrite est décalée par `shift` (jours de travail au clavier, jours du calendrier à la souris) ; une
 * date absente reste absente. `shift` rend `null` hors bornes.
 */
export function planMove(def: MethodDefinition, item: Item, shift: (iso: string) => string | null): DatePlan {
  const { startKey, endKey, realStart, realEnd } = keysOf(def, item);
  const fields: Record<string, string> = {};
  const before: Record<string, string | null> = {};
  for (const [key, value] of [[startKey, realStart], [endKey, realEnd]] as const) {
    if (!key || value === null) continue;
    const next = shift(value);
    if (next === null) return { ok: false, why: 'date hors de 2000 à 2999' };
    fields[key] = next;
    before[key] = value;
  }
  if (Object.keys(fields).length === 0) return { ok: false, why: NO_DATE_ROLE };
  const s = (startKey && fields[startKey]) ?? (endKey && fields[endKey])!;
  const e = (endKey && fields[endKey]) ?? s;
  return { ok: true, fields, before, start: s <= e ? s : e, end: s <= e ? e : s };
}

/** Allonger ou raccourcir par la fin : le type doit avoir un début, et le début doit être écrit. La fin ne passe jamais avant le début. */
export function planResizeEnd(def: MethodDefinition, item: Item, shownEnd: string, shift: (iso: string) => string | null): DatePlan {
  const { startKey, endKey, realStart, realEnd } = keysOf(def, item);
  if (!startKey) return { ok: false, why: NO_START_ROLE };
  if (!endKey) return { ok: false, why: NO_DATE_ROLE };
  if (realStart === null) return { ok: false, why: NO_START_VALUE };
  const next = shift(shownEnd);
  if (next === null) return { ok: false, why: 'date hors de 2000 à 2999' };
  if (next < realStart) return { ok: false, why: END_BEFORE_START };
  return { ok: true, fields: { [endKey]: next }, before: { [endKey]: realEnd }, start: realStart, end: next };
}

/** Changer le début (bord gauche à la souris) : le type doit avoir un début ; le début ne passe jamais après la fin. */
export function planResizeStart(def: MethodDefinition, item: Item, shownStart: string, shownEnd: string, shift: (iso: string) => string | null): DatePlan {
  const { startKey, realStart } = keysOf(def, item);
  if (!startKey) return { ok: false, why: NO_START_ROLE };
  const next = shift(shownStart);
  if (next === null) return { ok: false, why: 'date hors de 2000 à 2999' };
  if (next > shownEnd) return { ok: false, why: END_BEFORE_START };
  return { ok: true, fields: { [startKey]: next }, before: { [startKey]: realStart }, start: next, end: shownEnd };
}
