/** Références de projet (UC-19) : instantané et comparaison, en logique pure. */
import type { BaselineComparison, BaselineItem, BaselineMilestone, BaselinePlan, FieldValues, Item, PhaseState } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { transferTypeKey } from '../finance/budget-transfers';
import { jsonEqual } from './canonical';
import { dayNumber, isIsoDate } from './dates';
import { displayValue, itemNames } from './fields';
import { findState, findType, findWorkflow, roleDate } from './method-model';
import { plannedFinish, shownSpans } from './wbs-rollup';

export function snapshotItems(def: MethodDefinition, items: Item[]): BaselineItem[] {
  return items
    .filter((i) => !i.deletedAt)
    .map((i) => ({
      id: i.id,
      ref: i.ref,
      typeKey: i.typeKey,
      title: i.title,
      state: i.state,
      phase: i.phase,
      start: roleDate(findType(def, i.typeKey), i.fields, 'start', 'date'),
      due: roleDate(findType(def, i.typeKey), i.fields, 'due', 'date'),
      fields: i.fields,
      parentId: i.parentId ?? null,
    }));
}

/**
 * Champs d'un élément aux dates de sa référence (D-865). Une référence importée (D-337) porte ses dates dans `start` et `due`, et garde dans `fields`
 * celles du jour de l'import : les premières l'emportent.
 */
export function baselineFields(def: MethodDefinition, b: BaselineItem): FieldValues {
  const type = findType(def, b.typeKey);
  const { start, due, date } = type?.roles ?? {};
  const out: FieldValues = { ...b.fields };
  if (b.start !== roleDate(type, b.fields, 'start', 'date') && start) out[start] = b.start;
  if (b.due !== roleDate(type, b.fields, 'due', 'date')) {
    const key = due ?? date;
    if (key) out[key] = b.due;
  }
  return out;
}

/** Pour lire le planning d'une référence : types de la vue (tous par défaut), et parent d'aujourd'hui pour une référence qui n'a pas gardé son découpage. */
export interface BaselinePlanOptions {
  typeKeys?: readonly string[] | undefined;
  parentNow?: ((id: string) => string | null | undefined) | undefined;
}

/**
 * Planning tel que la référence le montrait (D-1235) : les règles du Gantt (`shownSpans`, `plannedFinish`) sur ses propres éléments, son découpage et
 * ses statuts. Rien de ce qui a été découpé, annulé ou supprimé depuis ne le change.
 */
export function baselinePlan(def: MethodDefinition, baselineItems: readonly BaselineItem[], options: BaselinePlanOptions = {}): BaselinePlan {
  const ids = new Set(baselineItems.map((b) => b.id));
  const items = baselineItems.map((b): Item => {
    const parentId = b.parentId === undefined ? options.parentNow?.(b.id) : b.parentId;
    const { id, ref, typeKey, title, state } = b;
    return { id, ref, typeKey, title, state, fields: baselineFields(def, b), ...(parentId && ids.has(parentId) ? { parentId } : {}) } as Item;
  });
  const typeKeys = options.typeKeys ?? def.objectTypes.map((t) => t.key);
  const spans = shownSpans(def, items, typeKeys);
  const bars = items.flatMap((i) => {
    const span = typeKeys.includes(i.typeKey) && spans.of(i);
    return span ? [{ id: i.id, ...span }] : [];
  });
  return { bars, finish: plannedFinish(def, items, typeKeys) };
}

/** Écarts entre une référence et l'état actuel (dates en jours, périmètre, titre, statut, champs). */
export function compareBaseline(def: MethodDefinition, baselineItems: BaselineItem[], current: Item[], options: BaselinePlanOptions = {}): Omit<BaselineComparison, 'baseline' | 'milestonesCaptured' | 'milestones' | 'budgetCaptured' | 'budget'> {
  const now = snapshotItems(def, current);
  const before = new Map(baselineItems.map((b) => [b.id, b]));
  const after = new Map(now.map((c) => [c.id, c]));
  // Un virement de budget déplace un montant, il n'ajoute aucun travail : il n'entre pas dans le périmètre.
  const transferType = transferTypeKey(def);
  const added = now.filter((c) => !before.has(c.id) && c.typeKey !== transferType).map((c) => ({ id: c.id, ref: c.ref, title: c.title }));
  const removed = baselineItems.filter((b) => !after.has(b.id) && b.typeKey !== transferType).map((b) => ({ id: b.id, ref: b.ref, title: b.title }));
  const changed: BaselineComparison['changed'] = [];
  // Un élément lié supprimé depuis garde le nom qu'il avait dans la référence.
  const names = itemNames([...baselineItems, ...now]);
  for (const b of baselineItems) {
    const c = after.get(b.id);
    if (!c) continue;
    const type = findType(def, b.typeKey);
    const wf = findWorkflow(def, b.typeKey);
    const changes: BaselineComparison['changed'][number]['changes'] = [];
    const dateDiff = (field: 'start' | 'due', label: string) => {
      if (b[field] === c[field]) return;
      const days = b[field] && c[field] ? dayNumber(c[field]!) - dayNumber(b[field]!) : undefined;
      changes.push({ field, label, baseline: b[field], current: c[field], ...(days !== undefined ? { days } : {}) });
    };
    dateDiff('start', 'Début');
    dateDiff('due', 'Échéance');
    if (b.title !== c.title) changes.push({ field: 'title', label: 'Titre', baseline: b.title, current: c.title });
    if (b.state !== c.state) {
      changes.push({ field: 'state', label: 'Statut', baseline: findState(wf, b.state)?.label ?? b.state, current: findState(wf, c.state)?.label ?? c.state });
    }
    const dateKeys = new Set([type?.roles?.start, type?.roles?.due, type?.roles?.date].filter(Boolean));
    for (const f of type?.fields ?? []) {
      if (dateKeys.has(f.key) || f.formula) continue;
      const bv = b.fields[f.key] ?? null;
      const cv = c.fields[f.key] ?? null;
      if (!jsonEqual(bv, cv)) changes.push({ field: `fields.${f.key}`, label: f.label, baseline: displayValue(f, bv, names), current: displayValue(f, cv, names) });
    }
    if (changes.length) changed.push({ id: b.id, ref: b.ref, title: c.title, changes });
  }
  return { added, removed, changed, plan: baselinePlan(def, baselineItems, options) };
}

const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): boolean => typeof v === 'string';
const isTextOrNone = (v: unknown): boolean => v == null || typeof v === 'string';
const isDayOrNone = (v: unknown): boolean => v == null || (typeof v === 'string' && isIsoDate(v));

/** Vrai si `compareBaseline` et `compareMilestones` savent lire cet instantané enregistré ; jalons absents d'une référence ancienne. */
export function isBaselineSnapshot(snapshot: unknown): boolean {
  if (!isRecord(snapshot) || !Array.isArray(snapshot.items) || (snapshot.milestones != null && !Array.isArray(snapshot.milestones))) return false;
  return (
    snapshot.items.every((i) => isRecord(i) && [i.id, i.ref, i.typeKey, i.title].every(isText) && isTextOrNone(i.state) && isDayOrNone(i.start) && isDayOrNone(i.due) && isRecord(i.fields)) &&
    ((snapshot.milestones ?? []) as unknown[]).every((m) => isRecord(m) && isText(m.phaseKey) && isText(m.label) && isDayOrNone(m.plannedEnd))
  );
}

/** Dates prévues des jalons de sortie de phase au moment de la référence (écart EC-27). */
export function snapshotMilestones(phases: PhaseState[]): BaselineMilestone[] {
  return phases.map((p) => ({ phaseKey: p.key, label: p.label, plannedEnd: p.plannedEnd }));
}

/** Jalons dont la date prévue a changé (écart en jours quand les deux dates existent) ; phases nouvelles comprises. */
export function compareMilestones(baseline: BaselineMilestone[], current: PhaseState[]): BaselineComparison['milestones'] {
  const before = new Map(baseline.map((m) => [m.phaseKey, m]));
  const out: BaselineComparison['milestones'] = [];
  for (const p of current) {
    const b = before.get(p.key);
    const was = b?.plannedEnd ?? null;
    if (was === p.plannedEnd) continue;
    const days = was && p.plannedEnd ? dayNumber(p.plannedEnd) - dayNumber(was) : undefined;
    out.push({ phaseKey: p.key, label: p.label, baseline: was, current: p.plannedEnd, ...(days !== undefined ? { days } : {}) });
  }
  for (const m of baseline) {
    if (!current.some((p) => p.key === m.phaseKey) && m.plannedEnd !== null) out.push({ phaseKey: m.phaseKey, label: m.label, baseline: m.plannedEnd, current: null });
  }
  return out;
}

