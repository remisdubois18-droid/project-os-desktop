/**
 * Évaluation des expressions de calcul (UC-11) et des champs calculés. Fonctions pures et déterministes :
 * mêmes données → même résultat. Aucune date courante, aucun code arbitraire.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Expression, FieldDef, Scalar } from '../contracts/method';
import { conditionFields, evaluateCondition } from './conditions';
import { addDays, dayNumber, isIsoDate } from './dates';
import { addDecimal, fifteenDigits, roundDecimal } from './decimal';

export type ExprValue = string | number | boolean | null;

function scalarOf(v: FieldValue | undefined): ExprValue {
  if (v === undefined || v === null) return null;
  if (Array.isArray(v)) return v.length ? v.join(', ') : null;
  return v;
}

const num = (v: ExprValue): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Un nombre écrit dans un texte n'a jamais plus de quinze chiffres. */
const written = (v: string | number | boolean): string => String(typeof v === 'number' && Number.isFinite(v) ? fifteenDigits(v) : v);

export function evaluateExpression(expr: Expression, values: FieldValues, title = ''): ExprValue {
  if ('value' in expr) return expr.value;
  if ('field' in expr && !('op' in expr)) return expr.field === 'title' ? title : scalarOf(values[expr.field]);
  switch (expr.op) {
    case 'add':
    case 'sub':
    case 'mul':
    case 'div':
    case 'min':
    case 'max': {
      const args = expr.args.map((a) => num(evaluateExpression(a, values, title)));
      if (args.some((a) => a === null)) return null;
      const n = args as number[];
      if (expr.op === 'min') return Math.min(...n);
      if (expr.op === 'max') return Math.max(...n);
      return n.slice(1).reduce((acc, x) => {
        if (expr.op === 'add') return addDecimal(acc, x);
        if (expr.op === 'sub') return addDecimal(acc, -x);
        if (expr.op === 'mul') return acc * x;
        return x === 0 ? NaN : acc / x;
      }, n[0]!);
    }
    case 'concat': {
      const parts = expr.args.map((a) => evaluateExpression(a, values, title));
      return parts.every((p) => p === null) ? null : parts.map((p) => (p === null ? '' : written(p))).join('');
    }
    case 'coalesce': {
      for (const a of expr.args) {
        const v = evaluateExpression(a, values, title);
        if (v !== null && v !== '') return v;
      }
      return null;
    }
    case 'round': {
      const v = num(evaluateExpression(expr.arg, values, title));
      return v === null ? null : roundDecimal(v, expr.digits ?? 0);
    }
    case 'days_between': {
      const a = evaluateExpression(expr.from, values, title);
      const b = evaluateExpression(expr.to, values, title);
      if (!isIsoDate(a) || !isIsoDate(b)) return null;
      return dayNumber(b) - dayNumber(a);
    }
    case 'add_days': {
      const d = evaluateExpression(expr.date, values, title);
      const n = num(evaluateExpression(expr.days, values, title));
      // Intégration g42 : aucune borne arbitraire (elle changeait le résultat de formules existantes) ; seule une date invalide rend null.
      if (!isIsoDate(d) || n === null) return null;
      const out = addDays(d, Math.trunc(n));
      return isIsoDate(out) ? out : null; // jamais une date invalide dans un champ calculé (audit SM-34, A-3)
    }
    case 'if':
      return evaluateCondition(expr.condition, { title, state: null, fields: values }).ok
        ? evaluateExpression(expr.then, values, title)
        : evaluateExpression(expr.else, values, title);
    case 'lookup': {
      const v = values[expr.field];
      if (typeof v !== 'string') return (expr.default ?? null) as Scalar;
      return (Object.prototype.hasOwnProperty.call(expr.table, v) ? expr.table[v] : expr.default ?? null) as Scalar;
    }
  }
}

/** Champs référencés par une expression (validation, ordre de calcul, détection de cycles). */
export function expressionFields(expr: Expression): string[] {
  if ('value' in expr) return [];
  if ('field' in expr && !('op' in expr)) return [expr.field];
  switch (expr.op) {
    case 'round':
      return expressionFields(expr.arg);
    case 'days_between':
      return [...expressionFields(expr.from), ...expressionFields(expr.to)];
    case 'add_days':
      return [...expressionFields(expr.date), ...expressionFields(expr.days)];
    case 'if': {
      const cond = conditionFields(expr.condition);
      return [...cond, ...expressionFields(expr.then), ...expressionFields(expr.else)];
    }
    case 'lookup':
      return [expr.field];
    default:
      return expr.args.flatMap(expressionFields);
  }
}

/**
 * Ordre de calcul des champs calculés (dépendances d'abord). Retourne `cycle` si des formules
 * dépendent les unes des autres en boucle.
 */
export function formulaOrder(fields: FieldDef[]): { order: FieldDef[]; cycle: string[] | null } {
  const computed = new Map(fields.filter((f) => f.formula).map((f) => [f.key, f]));
  const order: FieldDef[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  let cycle: string[] | null = null;
  const visit = (key: string, path: string[]) => {
    if (cycle) return;
    const s = state.get(key);
    if (s === 'done') return;
    if (s === 'visiting') {
      cycle = [...path.slice(path.indexOf(key)), key];
      return;
    }
    state.set(key, 'visiting');
    const def = computed.get(key)!;
    for (const dep of expressionFields(def.formula!)) if (computed.has(dep)) visit(dep, [...path, key]);
    state.set(key, 'done');
    order.push(def);
  };
  for (const key of computed.keys()) visit(key, []);
  return { order: cycle ? [] : order, cycle };
}

/** Convertit un résultat de calcul vers le type du champ ; null si incompatible. */
function coerce(def: FieldDef, v: ExprValue): FieldValue {
  if (v === null) return null;
  switch (def.type) {
    case 'number':
      return typeof v === 'number' && Number.isFinite(v) ? fifteenDigits(v) : null;
    case 'boolean':
      return typeof v === 'boolean' ? v : null;
    case 'date':
      return isIsoDate(v) ? v : null;
    case 'enum':
      return typeof v === 'string' && (def.options ?? []).some((o) => o.key === v) ? v : null;
    case 'text':
    case 'longtext':
      return written(v);
    default:
      return null;
  }
}

/** Recalcule tous les champs calculés d'un objet (valeurs vides retirées). */
export function applyFormulas(fields: FieldDef[], values: FieldValues, title = ''): FieldValues {
  const { order, cycle } = formulaOrder(fields);
  if (cycle) return values;
  const out: FieldValues = { ...values };
  for (const def of order) {
    const v = coerce(def, evaluateExpression(def.formula!, out, title));
    if (v === null) delete out[def.key];
    else out[def.key] = v;
  }
  return out;
}

export const COMPUTABLE_TYPES: FieldDef['type'][] = ['number', 'text', 'longtext', 'date', 'boolean', 'enum'];
