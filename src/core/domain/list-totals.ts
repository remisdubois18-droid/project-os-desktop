/** Totaux au pied d'une liste (D-1093, UC-16) : un calcul choisi par colonne de nombres, sur les lignes montrées. Fonctions pures. */
import type { FieldDef, MethodDefinition, ViewDef } from '../contracts/method';
import type { ListTotal } from '../ui/layout';
import { addDecimal, roundDecimal } from './decimal';
import { displayValue } from './fields';
import { findType } from './method-model';
import { unitOf } from './number-format';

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

/** Un nombre à compter, et le champ qui dit comment il s'écrit. */
export interface TotalRead {
  field: FieldDef;
  value: number;
  /** Montant converti par la TVA du projet : il diffère de ce que la case écrit. */
  converted?: boolean;
}

export interface TotalCell {
  text: string;
  /** Lignes qui portent un nombre. */
  used: number;
  /** Au moins un montant a été converti (HT ou TTC). */
  converted: boolean;
}

/**
 * `null` : aucune ligne ne porte de nombre. Une ligne vide ne compte pas, ni dans la somme ni dans la moyenne. Des nombres d'unités différentes
 * (« € HT » et « € TTC », euros et jours) ne se mélangent jamais : chaque unité a son résultat (D-1167).
 */
export function listTotal(op: ListTotal, reads: Iterable<TotalRead | null>): TotalCell | null {
  const units = new Map<string, TotalRead[]>();
  let [used, converted] = [0, false];
  for (const read of reads) {
    if (!read) continue;
    used += 1;
    converted ||= read.converted === true;
    const unit = unitOf(read.field);
    const at = units.get(unit);
    if (at) at.push(read);
    else units.set(unit, [read]);
  }
  if (used === 0) return null;
  // Des notes d'échelles différentes : leur somme perd « sur 5 », il faut donc le redire pour les distinguer.
  const named = (list: readonly TotalRead[], unit: string) => (units.size > 1 && op === 'sum' && list[0]!.field.format === 'rating' ? ` (notes ${unit})` : '');
  return { text: [...units].map(([unit, list]) => oneUnit(op, list) + named(list, unit)).join(' · '), used, converted };
}

function oneUnit(op: ListTotal, reads: readonly TotalRead[]): string {
  // Deux méthodes peuvent écrire la même information avec plus ou moins de décimales : la plus précise l'emporte.
  const decimals = reads.every((r) => r.field.decimals !== undefined) ? Math.max(...reads.map((r) => r.field.decimals!)) : undefined;
  const { decimals: _own, ...first } = reads[0]!.field;
  const field: FieldDef = decimals === undefined ? first : { ...first, decimals };
  const values = reads.map((r) => r.value);
  const sum = () => values.reduce(addDecimal, 0);
  const value =
    op === 'sum' ? roundDecimal(sum(), 6)
    : op === 'avg' ? roundDecimal(sum() / values.length, Math.max(2, decimals ?? 0))
    : values.reduce((a, b) => (op === 'min' ? Math.min(a, b) : Math.max(a, b)));
  return displayValue(shownAs(field, op), value);
}

/** Total écrit dans un fichier, avec son calcul : « Somme : 1 234,50 € HT » ; vide : pas de total, ou rien à compter. */
export function totalText(op: ListTotal | null, reads: Iterable<TotalRead | null>): string {
  const total = op && listTotal(op, reads);
  return total ? `${TOTAL_LABELS[op]} : ${total.text}` : '';
}
