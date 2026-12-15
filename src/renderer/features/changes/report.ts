/**
 * Report d'une demande de changement approuvée au planning (BAO-15, étape 3 ; UC-19, UC-16), sans React : entrée du plan, écritures, trace et
 * annulation. Aucune règle de décalage ici (CH-12) :
 * - le plan est `planChangeReport` (`core/changes/report-plan.ts`), qui appelle le plan de GANTT-LIENS (`planSuccessorShift`) en boucle ;
 * - l'entrée vient du modèle du Gantt (`buildGanttModel` : périodes, jalons, catégories, dépendances), les jours de chaque élément de `rowDaysOf`
 *   (personne en charge, sinon l'équipe avec la mention) ;
 * - les clés réelles des dates sont lues par `planMove` du Gantt, décalées par `shiftWorkdays` du calendrier de l'élément : aide commune
 *   `shiftWritesOf` (`gantt-shift.ts`), la même que `successorWrites` (CH-12, BAO-15 demande 5) ;
 * - l'écriture est `writeShift` et l'annulation `undoChange` (`gantt-write.ts`) : un élément à la fois, avec son `rev` (un élément changé entre
 *   l'aperçu et la confirmation est refusé par le serveur : le report s'arrête et le dit) ; un seul « Annuler », à rebours, chaque élément relu.
 *   L'écran passe le report entier (dates et traces) et son « Annuler » chacun dans un seul lot (DATA-01, D-351) : un refus ou une coupure
 *   n'écrit rien.
 *
 * Trace : après les écritures, un lien `changes.reported` de la demande vers chaque élément repoussé (`links.create`) ; « Annuler » les retire
 * (`links.delete`) **seulement si ce droit est lu permis** (relance 1) : sans lui, aucun appel, aucun refus au Journal, les traces restent et c'est dit. Un second report de la même demande est refusé à l'écran tant que ces liens existent (limite écrite : deux postes peuvent reporter
 * la même demande avant synchronisation).
 */
import { compareOptions, planChangeReport, type OptionApprover, type OptionsComparison, type ReportInput, type ReportPlan, type ReportStep } from '../../../core/changes/report-plan';
import type { ChangeRow, ImpactValue } from '../../../core/changes/impacts';
import type { FieldValue, Item, Link } from '../../../core/contracts/entities';
import { findWorkflow } from '../../../core/domain/method-model';
import { RACI_KINDS, computeRaciMatrix, resolveStakeholdersConfig } from '../../../core/stakeholders';
import { callIfAllowed } from '../../components/permissions';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { DueDaysOf } from '../../../core/domain/automation-steps';
import type { ShiftTask } from '../../../core/domain/successor-shift';
import type { WorkCalendar } from '../../../core/domain/workdays';
import type { WorkcalOrigin } from '../../../core/contracts/api/workcal';
import { assigneeOf } from '../../../core/reminders/compute';
import { buildGanttModel } from '../projects/gantt/gantt-model';
import { rowDaysOf, type RowDays } from '../projects/gantt/gantt-row-days';
import { shiftWritesOf } from '../projects/gantt/gantt-shift';
import { undoChange, writeShift, type GanttCall, type ShiftUndo, type ShiftWrite } from '../projects/gantt/gantt-write';
import * as G from '../projects/gantt/gantt-messages';
import { REPORTED_LINK } from './load';
import { budgetReportSetup, envelopeValueOf } from './report-budget';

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

/** Entrée commune du plan (éléments, dépendances, jours) tirée du modèle du Gantt : la même pour l'aperçu seul et la comparaison des options. */
function planInputOf(d: ReportData, rowDays: ReadonlyMap<string, RowDays>): Omit<ReportInput, 'approved' | 'delay' | 'affected'> {
  const model = buildGanttModel({ def: d.def, viewItems: d.items, kept: [], projectItems: d.items, links: d.dependencies, phases: null });
  const tasks: ShiftTask[] = model.planTasks.map((t) => ({ ...t, calendar: rowDays.get(t.id)?.calendar ?? null, mention: rowDays.get(t.id)?.mention ?? null }));
  return { tasks, links: model.cpmLinks, calendar: d.team?.calendar ?? null, projectItemIds: new Set(d.items.map((i) => i.id)) };
}

/** Plan du report d'une demande : entrée tirée du modèle du Gantt (tous les éléments du projet). */
export function reportPlanOf(d: ReportData, change: { approved: boolean; delay: ImpactValue }, affected: readonly string[], rowDays: ReadonlyMap<string, RowDays>): ReportPlan {
  return planChangeReport({ ...planInputOf(d, rowDays), approved: change.approved, delay: change.delay, affected });
}

/* ------------------------------------------------ Comparer deux options (mandat D-288, tranche s21-options : S21 ; UC-15, UC-16) */

/** Genre du lien « A » de la matrice RACI (règle existante BAO-12 : « Approuve et rend compte »). */
export const APPROVER_LINK = RACI_KINDS.A;

/** Liens « A » de la matrice RACI du projet, lus sans trace ; `null` sans le droit de les lire (rien n'est appelé, aucun refus inscrit). */
export function loadApproverLinks(projectId: string): Promise<Link[] | null> {
  return callIfAllowed('links.list', { projectId, kind: APPROVER_LINK }, projectId);
}

/**
 * Rôle qui approuve une demande : la lettre « A » de la matrice RACI (`computeRaciMatrix`, règle existante, jamais recopiée) — les parties
 * prenantes qui portent « A » sur la demande ; `not_covered` si la méthode n'a pas de matrice ou si elle ne couvre pas ce type de demande ;
 * `unread` sans les liens ; `none` sans « A ».
 */
export function approverOf(def: MethodDefinition, items: readonly Item[], links: readonly Link[] | null | undefined, change: Pick<Item, 'id' | 'typeKey'>): OptionApprover {
  const config = resolveStakeholdersConfig(def).config;
  if (!config?.raci || !config.raci.activityTypes.includes(change.typeKey)) return { kind: 'not_covered' };
  if (!links) return { kind: 'unread' };
  const matrix = computeRaciMatrix(def, config, items, links, { scope: 'all' });
  const row = matrix.rows.find((r) => r.activity.id === change.id);
  if (!row) return { kind: 'not_covered' };
  const names = row.cells.filter((c) => c.letters.some((l) => l.letter === 'A')).map((c) => matrix.columns.find((col) => col.id === c.stakeholderId)?.title || '(partie prenante sans nom)');
  return names.length > 0 ? { kind: 'named', names } : { kind: 'none' };
}

/** Libellé de la transition qui approuve une demande (vers un statut de catégorie « terminé ») ; à défaut, le libellé de ce statut. */
export function approveLabelOf(def: MethodDefinition, typeKey: string): string | null {
  const wf = findWorkflow(def, typeKey);
  if (!wf) return null;
  const done = wf.states.filter((s) => s.category === 'done');
  const t = (wf.transitions ?? []).find((x) => done.some((s) => s.key === x.to) && (!x.typeKeys || x.typeKeys.includes(typeKey)));
  return t?.label ?? done.find((s) => s.key === t?.to)?.label ?? done[0]?.label ?? null;
}

/** Ce que la comparaison lit en plus de l'aperçu seul : fiche du projet (enveloppe), droit de la relever, liens « A » de la matrice RACI. */
export interface CompareData extends ReportData {
  project: { fields: Readonly<Record<string, FieldValue>> };
  canRaise: boolean;
  approvers: readonly Link[] | null | undefined;
}

/**
 * Deux options côte à côte (`compareOptions`) avec la même entrée que l'aperçu seul (`planInputOf`) et le même réglage du budget
 * (`budgetReportSetup`) : mêmes chiffres. Ne fait aucun appel : tout est reçu, déjà lu.
 */
export function compareOf(d: CompareData, rows: readonly [ChangeRow, ChangeRow], affects: readonly Link[]): OptionsComparison {
  const setup = budgetReportSetup(d.def);
  const byId = new Map(d.items.map((i) => [i.id, i]));
  const option = (r: ChangeRow) => ({
    id: r.id,
    ref: r.ref,
    title: r.title,
    status: r.status,
    delay: r.delay,
    cost: r.cost,
    affected: affects.filter((l) => l.fromId === r.id).map((l) => l.toId),
    approver: approverOf(d.def, d.items, d.approvers, byId.get(r.id) ?? { id: r.id, typeKey: r.typeKey }),
  });
  return compareOptions({
    ...planInputOf(d, reportRowDays(d)),
    options: [option(rows[0]), option(rows[1])],
    budget: { lineTypes: setup.types.length, envelopeField: setup.envelopeField, envelopeValue: envelopeValueOf(setup, d.project), canRaise: d.canRaise },
  });
}

export type ReportWrite = ShiftWrite & { ref: string; title: string; days: number; direct: boolean };

/** Écritures d'un plan sur les clés réelles des dates ; un élément qu'on ne peut pas écrire est gardé avec la raison (aide commune du Gantt, CH-12). */
export function reportWrites(
  def: MethodDefinition,
  steps: readonly ReportStep[],
  itemOf: (id: string) => Item | undefined,
  rowDays: ReadonlyMap<string, RowDays>,
  team: WorkCalendar,
): { writes: ReportWrite[]; kept: { ref: string; why: { text: string } }[] } {
  const w = shiftWritesOf(def, steps, itemOf, rowDays, team);
  return {
    writes: w.writes.map(({ item, fields, before, step }) => ({ item, fields, before, ref: item.ref, title: item.title, days: step.days, direct: step.direct })),
    // Jamais l'identifiant interne à l'écran : un élément introuvable se dit « Un élément » avec la phrase existante du Gantt (relance 1).
    kept: w.kept.map((k) => ({ ref: k.item?.ref ?? 'Un élément', why: { text: k.why } })),
  };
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
