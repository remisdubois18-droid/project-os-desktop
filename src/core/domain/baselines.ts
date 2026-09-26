/** Références de projet (UC-19) : instantané et comparaison, en logique pure. */
import type { BaselineComparison, BaselineItem, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { jsonEqual } from './canonical';
import { dayNumber, isIsoDate } from './dates';
import { displayValue } from './fields';
import { findState, findType, findWorkflow } from './method-model';

function roleDate(def: MethodDefinition, item: Item, ...roles: ('start' | 'due' | 'date')[]): string | null {
  const type = findType(def, item.typeKey);
  for (const r of roles) {
    const key = type?.roles?.[r];
    const v = key ? item.fields[key] : undefined;
    if (isIsoDate(v)) return v;
  }
  return null;
}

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
      start: roleDate(def, i, 'start', 'date'),
      due: roleDate(def, i, 'due', 'date'),
      fields: i.fields,
    }));
}

/** Écarts entre une référence et l'état actuel (dates en jours, périmètre, titre, statut, champs). */
export function compareBaseline(def: MethodDefinition, baselineItems: BaselineItem[], current: Item[]): Omit<BaselineComparison, 'baseline'> {
  const now = snapshotItems(def, current);
  const before = new Map(baselineItems.map((b) => [b.id, b]));
  const after = new Map(now.map((c) => [c.id, c]));
  const added = now.filter((c) => !before.has(c.id)).map((c) => ({ id: c.id, ref: c.ref, title: c.title }));
  const removed = baselineItems.filter((b) => !after.has(b.id)).map((b) => ({ id: b.id, ref: b.ref, title: b.title }));
  const changed: BaselineComparison['changed'] = [];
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
      if (!jsonEqual(bv, cv)) changes.push({ field: `fields.${f.key}`, label: f.label, baseline: displayValue(f, bv), current: displayValue(f, cv) });
    }
    if (changes.length) changed.push({ id: b.id, ref: b.ref, title: c.title, changes });
  }
  return { added, removed, changed };
}
