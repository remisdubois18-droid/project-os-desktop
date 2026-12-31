/**
 * Valeur d'une expression de calcul (UC-11). Un calcul contient des conditions (« Si… ») et une condition compare des calculs (D-1421) : ce
 * fichier reçoit les conditions au lieu de les importer, pour que les deux moteurs ne s'importent pas en boucle. `conditions.ts` les réunit.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { CalcOp, Condition, Expression, Scalar } from '../contracts/method';
import { addDays, dayNumber, isIsoDate } from './dates';
import { addDecimal, fifteenDigits, roundDecimal } from './decimal';
import { isEmpty } from './empty';
import { weekdaysBetween } from './weekdays-between';

export type ExprValue = string | number | boolean | null;

export function scalarOf(v: FieldValue | undefined): ExprValue {
  if (v === undefined || v === null) return null;
  if (Array.isArray(v)) return v.length ? v.join(', ') : null;
  return v;
}

export const num = (v: ExprValue): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Un nombre écrit dans un texte n'a jamais plus de quinze chiffres. */
export const written = (v: string | number | boolean): string => String(typeof v === 'number' && Number.isFinite(v) ? fifteenDigits(v) : v);

/** Ce calcul n'a rien donné : vide, ou impossible (division par zéro). */
const failed = (v: ExprValue): boolean => v === null || v === '' || (typeof v === 'number' && !Number.isFinite(v));

/** Début d'un texte ; un caractère accentué ou un signe composé n'est jamais coupé en deux. */
export const start = (text: string, count: number | null): string | null => (count === null || count < 0 ? null : [...text].slice(0, Math.trunc(count)).join(''));

export const LEFT_DEFAULT = 1;

/** Conditions portées par une expression (`if`), à n'importe quelle profondeur. */
export function expressionConditions(e: Expression): Condition[] {
  if ('value' in e || !('op' in e)) return [];
  switch (e.op) {
    case 'round':
      return expressionConditions(e.arg);
    case 'days_between':
      return [...expressionConditions(e.from), ...expressionConditions(e.to)];
    case 'add_days':
      return [...expressionConditions(e.date), ...expressionConditions(e.days)];
    case 'if':
      return [e.condition, ...expressionConditions(e.then), ...expressionConditions(e.else)];
    case 'lookup':
      return [];
    default:
      return e.args.flatMap(expressionConditions);
  }
}

/** Ce que le calcul demande aux conditions. */
export interface ConditionEngine {
  met(condition: Condition, values: FieldValues, title: string): boolean;
  fields(condition: Condition): string[];
}

export interface ExpressionEngine {
  evaluateExpression(expr: Expression, values: FieldValues, title?: string): ExprValue;
  /** Champs référencés par une expression (validation, ordre de calcul, détection de cycles). */
  expressionFields(expr: Expression): string[];
}

export function expressionEngine(conditions: ConditionEngine): ExpressionEngine {
  /** Calculs à valeurs rangées (D-1420). `at(i)` : la i-ème valeur, ou `null` si elle n'est pas écrite. */
  function calculate(op: CalcOp, args: Expression[], values: FieldValues, title: string): ExprValue {
    const at = (i: number): ExprValue => (args[i] ? evaluateExpression(args[i], values, title) : null);
    const n = () => num(at(0));
    switch (op) {
      case 'abs': {
        const v = n();
        return v === null ? null : Math.abs(v);
      }
      case 'floor': {
        const v = n();
        return v === null ? null : Math.floor(fifteenDigits(v));
      }
      case 'round_up': {
        const [v, places] = [n(), args[1] ? num(at(1)) : 0];
        if (v === null || places === null) return null;
        const power = 10 ** Math.min(6, Math.max(0, Math.trunc(places)));
        const up = Math.ceil(fifteenDigits(Math.abs(v) * power)) / power;
        return up === 0 ? 0 : Math.sign(v) * up;
      }
      case 'pow': {
        const [base, exponent] = [n(), num(at(1))];
        return base === null || exponent === null ? null : base ** exponent;
      }
      case 'year':
      case 'month': {
        const d = at(0);
        return isIsoDate(d) ? Number(op === 'year' ? d.slice(0, 4) : d.slice(5, 7)) : null;
      }
      case 'left': {
        const text = at(0);
        return failed(text) ? null : start(written(text!), args[1] ? num(at(1)) : LEFT_DEFAULT);
      }
      case 'count_filled':
        return args.filter((a) => ('field' in a && !('op' in a) && a.field !== 'title' ? !isEmpty(values[a.field]) : !failed(evaluateExpression(a, values, title)))).length;
      case 'if_error': {
        const v = at(0);
        return failed(v) ? at(1) : v;
      }
      case 'workdays':
        return weekdaysBetween(at(0), at(1), at(2) === true);
    }
  }

  function evaluateExpression(expr: Expression, values: FieldValues, title = ''): ExprValue {
    if ('value' in expr) return expr.value;
    if ('field' in expr && !('op' in expr)) return expr.field === 'title' ? title : scalarOf(values[expr.field]);
    switch (expr.op) {
      case 'add':
      case 'sub':
      case 'mul':
      case 'div':
      case 'min':
      case 'max': {
        const read = expr.args.map((a) => evaluateExpression(a, values, title));
        // La première et la dernière de plusieurs dates (D-1420).
        if ((expr.op === 'min' || expr.op === 'max') && read.every(isIsoDate)) return read.sort().at(expr.op === 'min' ? 0 : -1)!;
        const args = read.map(num);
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
        return conditions.met(expr.condition, values, title)
          ? evaluateExpression(expr.then, values, title)
          : evaluateExpression(expr.else, values, title);
      case 'lookup': {
        const v = values[expr.field];
        if (typeof v !== 'string') return (expr.default ?? null) as Scalar;
        return (Object.prototype.hasOwnProperty.call(expr.table, v) ? expr.table[v] : expr.default ?? null) as Scalar;
      }
      default:
        return calculate(expr.op, expr.args, values, title);
    }
  }

  /** Champs référencés par une expression (validation, ordre de calcul, détection de cycles). */
  function expressionFields(expr: Expression): string[] {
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
        const cond = conditions.fields(expr.condition);
        return [...cond, ...expressionFields(expr.then), ...expressionFields(expr.else)];
      }
      case 'lookup':
        return [expr.field];
      default:
        return expr.args.flatMap(expressionFields);
    }
  }

  return { evaluateExpression, expressionFields };
}
