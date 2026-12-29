/** Totaux au pied d'une liste (D-1093, UC-16) : un calcul choisi par colonne de nombres, sur les lignes montrées. Fonctions pures. */
import type { Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ViewDef } from '../contracts/method';
import type { ListTotal } from '../ui/layout';
import { addDecimal, roundDecimal } from './decimal';
import { displayValue } from './fields';
import { findType } from './method-model';

export const TOTAL_LABELS: Readonly<Record<ListTotal, string>> = { sum: 'Somme', avg: 'Moyenne', min: 'Plus petit', max: 'Plus grand' };
export const TOTALS = Object.keys(TOTAL_LABELS) as ListTotal[];

/** Champ « nombre » d'une colonne ; `null` : cette colonne n'a pas de total. */
export function totalField(def: MethodDefinition, view: Pick<ViewDef, 'typeKeys'>, column: string): FieldDef | null {
  for (const key of view.typeKeys) {
    const field = findType(def, key)?.fields.find((f) => f.key === column);
    if (field) return field.type === 'number' ? field : null;
  }
  return null;
}

/** Une somme de notes ou de pourcentages n'en est plus une : elle s'écrit comme un simple nombre. */
function shownAs(field: FieldDef, op: ListTotal): FieldDef {
  if (op === 'sum' && (field.format === 'rating' || field.format === 'progress' || field.format === 'percent')) return { key: field.key, label: field.label, type: 'number' };
  // Une moyenne garde deux décimales, même sous une colonne de nombres entiers.
  return op === 'avg' && field.decimals !== undefined ? { ...field, decimals: Math.max(2, field.decimals) } : field;
}

export interface TotalCell {
  text: string;
  /** Lignes qui portent un nombre. */
  used: number;
}

/** `null` : aucune ligne ne porte de nombre. Une ligne vide ne compte pas, ni dans la somme ni dans la moyenne. */
export function listTotal(field: FieldDef, op: ListTotal, items: readonly Item[]): TotalCell | null {
  const values = items.flatMap((i) => {
    const v = i.fields[field.key];
    return typeof v === 'number' && Number.isFinite(v) ? [v] : [];
  });
  if (values.length === 0) return null;
  const sum = () => values.reduce(addDecimal, 0);
  const value =
    op === 'sum' ? roundDecimal(sum(), 6)
    : op === 'avg' ? roundDecimal(sum() / values.length, Math.max(2, field.decimals ?? 0))
    : values.reduce((a, b) => (op === 'min' ? Math.min(a, b) : Math.max(a, b)));
  return { text: displayValue(shownAs(field, op), value), used: values.length };
}
