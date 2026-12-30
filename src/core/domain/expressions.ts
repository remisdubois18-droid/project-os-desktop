/**
 * Évaluation des expressions de calcul (UC-11) et des champs calculés. Fonctions pures et déterministes :
 * mêmes données → même résultat. Aucune date courante, aucun code arbitraire.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Expression, FieldDef, Scalar } from '../contracts/method';
import { conditionFields, evaluateCondition } from './conditions';
import { addDays, dayNumber, formatDateFr, isIsoDate } from './dates';
import { addDecimal, fifteenDigits, roundDecimal } from './decimal';
import { displayValue, TEXT_MAX } from './fields';
import { withoutUnit, writtenNumber } from './number-format';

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

/** Valeur sans champ connu, écrite pour être lue ; `null` : rien à écrire. */
function plainText(v: ExprValue, formula?: Expression): string | null {
  if (v === null || (typeof v === 'number' && !Number.isFinite(v))) return null;
  if (typeof v === 'number') return writtenNumber({ type: 'number', ...(formula ? { formula } : {}) }, v);
  if (typeof v === 'boolean') return displayValue({ key: '', label: '', type: 'boolean' }, v);
  return isIsoDate(v) ? formatDateFr(v) : v;
}

/** Valeur d'un champ écrite dans un texte : comme à l'écran, un nombre sans son unité (la formule écrit souvent la sienne). */
function fieldText(def: FieldDef | undefined, value: FieldValue | undefined): string | null {
  if (!def || scalarOf(value) === null) return plainText(scalarOf(value));
  if (def.type === 'number' && typeof value === 'number') return Number.isFinite(value) ? withoutUnit(def, writtenNumber(def, value)) : null;
  return displayValue(def, value);
}

/**
 * Résultat d'une formule dont le champ est un texte (D-1275) : chaque morceau s'écrit comme à l'écran (nom du choix, date, virgule,
 * Oui ou Non), jamais sa valeur interne. Ce qui ne se calcule pas reste vide. `exact` : valeurs que lisent les conditions et les calculs,
 * où un autre texte calculé garde sa valeur interne.
 */
export function expressionText(expr: Expression, fields: readonly FieldDef[], values: FieldValues, title = '', exact = values): string | null {
  const text = (e: Expression) => expressionText(e, fields, values, title, exact);
  if ('value' in expr) return plainText(expr.value);
  if ('field' in expr && !('op' in expr)) return expr.field === 'title' ? title : fieldText(fields.find((f) => f.key === expr.field), values[expr.field]);
  switch (expr.op) {
    case 'concat': {
      const parts = expr.args.map(text);
      return parts.every((p) => p === null) ? null : parts.join('');
    }
    case 'coalesce':
      return expr.args.map(text).find((t) => t !== null && t !== '') ?? null;
    case 'if':
      return text(evaluateCondition(expr.condition, { title, state: null, fields: exact }).ok ? expr.then : expr.else);
    default:
      return plainText(evaluateExpression(expr, exact, title), expr);
  }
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
    default:
      return null;
  }
}

const isText = (def: FieldDef) => def.type === 'text' || def.type === 'longtext';

/** Texte devenu trop long par les seuls noms de ses choix : coupé, il se voit coupé. Trop long de toute façon, il est refusé comme avant (D-619). */
function fitted(def: FieldDef, text: string | null, exact: string | null): string | null {
  if (def.type !== 'text' || text === null || text.trim().length <= TEXT_MAX || (exact?.trim().length ?? 0) > TEXT_MAX) return text;
  return `${text.trim().slice(0, TEXT_MAX - 1).trimEnd()}…`;
}

const put = (values: FieldValues, key: string, v: FieldValue): void => {
  if (v === null) delete values[key];
  else values[key] = v;
};

/**
 * Recalcule tous les champs calculés d'un objet (valeurs vides retirées). Un calcul qui lit un texte calculé lit sa valeur interne, comme
 * avant D-1275 : seul ce qui s'enregistre et se montre est écrit pour être lu.
 */
export function applyFormulas(fields: FieldDef[], values: FieldValues, title = ''): FieldValues {
  const { order, cycle } = formulaOrder(fields);
  if (cycle) return values;
  const out: FieldValues = { ...values };
  const exact: FieldValues = { ...values };
  for (const def of order) {
    const raw = evaluateExpression(def.formula!, exact, title);
    const v = isText(def) ? (raw === null || (typeof raw === 'number' && !Number.isFinite(raw)) ? null : written(raw)) : coerce(def, raw);
    put(exact, def.key, v);
    put(out, def.key, isText(def) ? fitted(def, expressionText(def.formula!, fields, out, title, exact), v as string | null) : v);
  }
  return out;
}

export const COMPUTABLE_TYPES: FieldDef['type'][] = ['number', 'text', 'longtext', 'date', 'boolean', 'enum'];
