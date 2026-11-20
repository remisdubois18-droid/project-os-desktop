/**
 * Report d'une demande de changement approuvée au planning (BAO-15, étape 3 ; UC-19, UC-16), sans React : entrée du plan, écritures, trace et
 * annulation. Aucune règle de décalage ici (CH-12) :
 * - le plan est `planChangeReport` (`core/changes/report-plan.ts`), qui appelle le plan de GANTT-LIENS (`planSuccessorShift`) en boucle ;
 * - l'entrée vient du modèle du Gantt (`buildGanttModel` : périodes, jalons, catégories, dépendances), les jours de chaque élément de `rowDaysOf`
 *   (personne en charge, sinon l'équipe avec la mention) ;
 * - les clés réelles des dates sont lues par `planMove` du Gantt, décalées par `shiftWorkdays` du calendrier de l'élément (comme `successorWrites`) ;
 * - l'écriture est `writeShift` et l'annulation `undoChange` (`gantt-write.ts`) : un élément à la fois, avec son `rev` (un élément changé entre
 *   l'aperçu et la confirmation est refusé par le serveur : le report s'arrête et le dit) ; un seul « Annuler », à rebours, chaque élément relu.
 *
 * Trace : après les écritures, un lien `changes.reported` de la demande vers chaque élément repoussé (`links.create`) ; « Annuler » les retire
 * (`links.delete`) **seulement si ce droit est lu permis** (relance 1) : sans lui, aucun appel, aucun refus au Journal, les traces restent et c'est dit. Un second report de la même demande est refusé à l'écran tant que ces liens existent (limite écrite : deux postes peuvent reporter
 * la même demande avant synchronisation).
 */
import { planChangeReport, type ReportPlan, type ReportStep } from '../../../core/changes/report-plan';
import type { ImpactValue } from '../../../core/changes/impacts';
import type { Item, Link } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { DueDaysOf } from '../../../core/domain/automation-steps';
import { shiftWorkdays } from '../../../core/domain/link-timing';
import type { ShiftTask } from '../../../core/domain/successor-shift';
import type { WorkCalendar } from '../../../core/domain/workdays';
import type { WorkcalOrigin } from '../../../core/contracts/api/workcal';
import { assigneeOf } from '../../../core/reminders/compute';
import { buildGanttModel, planMove } from '../projects/gantt/gantt-model';
import { rowDaysOf, type RowDays } from '../projects/gantt/gantt-row-days';
import { undoChange, writeShift, type GanttCall, type ShiftUndo, type ShiftWrite } from '../projects/gantt/gantt-write';
import * as G from '../projects/gantt/gantt-messages';
import { REPORTED_LINK } from './load';

export interface ReportData {
  def: MethodDefinition;
  items: readonly Item[];
  /** Dépendances lues (`null` : non lues, aucun successeur suivi). */
  dependencies: readonly Link[] | null;
  team: { calendar: WorkCalendar; origin: WorkcalOrigin } | null;
  /** Jours des personnes (`loadDueDays`) ; `undefined` : pas encore lus (l'équipe, sans mention, comme le Gantt). */
  dueDays: DueDaysOf | null | undefined;
}

/** Jours de chaque élément du projet (personne en charge, sinon l'équipe), comme les lignes du Gantt. */
export function reportRowDays(d: ReportData): Map<string, RowDays> {
  return new Map(d.items.map((i) => [i.id, d.dueDays === undefined ? rowDaysOf(null, null, d.team) : rowDaysOf(assigneeOf(d.def, i), d.dueDays, d.team)]));
}

/** Plan du report d'une demande : entrée tirée du modèle du Gantt (tous les éléments du projet). */
export function reportPlanOf(d: ReportData, change: { approved: boolean; delay: ImpactValue }, affected: readonly string[], rowDays: ReadonlyMap<string, RowDays>): ReportPlan {
  const model = buildGanttModel({ def: d.def, viewItems: d.items, kept: [], projectItems: d.items, links: d.dependencies, phases: null });
  const tasks: ShiftTask[] = model.planTasks.map((t) => ({ ...t, calendar: rowDays.get(t.id)?.calendar ?? null, mention: rowDays.get(t.id)?.mention ?? null }));
  return planChangeReport({
    approved: change.approved,
    delay: change.delay,
    affected,
    tasks,
    links: model.cpmLinks,
    calendar: d.team?.calendar ?? null,
    projectItemIds: new Set(d.items.map((i) => i.id)),
  });
}

export type ReportWrite = ShiftWrite & { ref: string; title: string; days: number; direct: boolean };

/** Écritures d'un plan sur les clés réelles des dates ; un élément qu'on ne peut pas écrire est gardé avec la raison. */
export function reportWrites(
  def: MethodDefinition,
  steps: readonly ReportStep[],
  itemOf: (id: string) => Item | undefined,
  rowDays: ReadonlyMap<string, RowDays>,
  team: WorkCalendar,
): { writes: ReportWrite[]; kept: { ref: string; why: { text: string } }[] } {
  const writes: ReportWrite[] = [];
  const kept: { ref: string; why: { text: string } }[] = [];
  for (const step of steps) {
    const item = itemOf(step.id);
    if (!item) {
      // Jamais l'identifiant interne à l'écran : la phrase existante du Gantt (relance 1).
      kept.push({ ref: 'Un élément', why: { text: G.ITEM_GONE } });
      continue;
    }
    const cal = rowDays.get(step.id)?.calendar ?? team;
    const p = planMove(def, item, (iso) => shiftWorkdays(cal, iso, step.days));
    if (!p.ok) {
      kept.push({ ref: item.ref, why: { text: p.why } });
      continue;
    }
    writes.push({ item, fields: p.fields, before: p.before, ref: item.ref, title: item.title, days: step.days, direct: step.direct });
  }
  return { writes, kept };
}

/** Sous-ensemble de `call` employé ici, celui du Gantt (essais : un faux, ou l'application réelle). */
export type ReportCall = GanttCall;

/** Ce qu'il faut pour annuler un report : les dates écrites (aide du Gantt) et les liens de trace posés. */
export interface ReportUndo {
  shift: ShiftUndo;
  linkIds: string[];
}

export interface ReportOutcome {
  undo: ReportUndo;
  written: { ref: string; days: number }[];
  /** Arrêt en cours : l'élément refusé, la raison, et ce qui n'a pas été écrit. */
  failed: { ref: string; why: string; notWritten: string[] } | null;
  /** Traces qui n'ont pas pu être posées (référence de l'élément et raison). */
  traceFailed: { ref: string; why: string }[];
}

const why = (e: unknown): string => (typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : 'échec inattendu.');

/**
 * Écrit le report : les dates, un élément à la fois (`writeShift`, arrêt au premier refus), puis la trace `changes.reported` de chaque élément écrit.
 * Ne lève jamais.
 */
export async function applyReport(call: ReportCall, a: { projectId: string; changeId: string; writes: readonly ReportWrite[] }, onSaved?: (saved: Item) => void): Promise<ReportOutcome> {
  const r = await writeShift(call, a.writes, onSaved);
  const done = a.writes.slice(0, r.steps.length);
  const linkIds: string[] = [];
  const traceFailed: { ref: string; why: string }[] = [];
  for (const w of done) {
    try {
      const link = await call('links.create', { projectId: a.projectId, fromId: a.changeId, toId: w.item.id, kind: REPORTED_LINK });
      linkIds.push(link.id);
    } catch (e) {
      traceFailed.push({ ref: w.ref, why: why(e) });
    }
  }
  let failed: ReportOutcome['failed'] = null;
  if (r.failed) {
    const at = a.writes.findIndex((w) => w.item.id === r.failed!.itemId);
    failed = { ref: a.writes[at]?.ref ?? r.failed.itemId, why: r.failed.why, notWritten: a.writes.slice(at).map((w) => w.ref) };
  }
  return { undo: { shift: { kind: 'shift', steps: r.steps }, linkIds }, written: done.map((w) => ({ ref: w.ref, days: w.days })), failed, traceFailed };
}

export interface ReportUndoResult {
  /** Compte rendu des dates (aide du Gantt) ; `null` : l'annulation des dates a échoué (raison dans `datesWhy`). */
  restored: number;
  kept: { itemId: string; why: string }[];
  datesWhy: string | null;
  /** Traces qui n'ont pas pu être retirées. */
  linksKept: { linkId: string; why: string }[];
  /** Traces gardées sans appel, faute du droit `links.delete` (relance 1). */
  linksNoRight: number;
}

/**
 * Annule un report : les dates à rebours (`undoChange` du Gantt, chaque élément relu), puis les traces si `rights.unlink` (`links.delete` lu sans
 * trace) ; sans ce droit, `links.delete` n'est jamais appelé. Ne lève jamais.
 */
export async function undoReport(call: ReportCall, undo: ReportUndo, rights: { unlink: boolean }, onSaved?: (saved: Item) => void): Promise<ReportUndoResult> {
  const out: ReportUndoResult = { restored: 0, kept: [], datesWhy: null, linksKept: [], linksNoRight: 0 };
  if (undo.shift.steps.length > 0) {
    const r = await undoChange(call, undo.shift, onSaved);
    if (!r.ok) out.datesWhy = r.why;
    else if (r.value) {
      out.restored = r.value.restored;
      out.kept = r.value.kept;
    }
  }
  if (!rights.unlink) {
    out.linksNoRight = undo.linkIds.length;
    return out;
  }
  for (const id of undo.linkIds) {
    try {
      await call('links.delete', { id });
    } catch (e) {
      out.linksKept.push({ linkId: id, why: why(e) });
    }
  }
  return out;
}

/** Éléments déjà repoussés par le report d'une demande (liens `changes.reported`). */
export const reportedTargets = (links: readonly Link[] | null | undefined, changeId: string): string[] => (links ?? []).filter((l) => l.fromId === changeId && l.kind === REPORTED_LINK).map((l) => l.toId);
