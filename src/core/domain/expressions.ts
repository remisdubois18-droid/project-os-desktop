/**
 * Évaluation des expressions de calcul (UC-11) et des champs calculés. Fonctions pures et déterministes :
 * mêmes données → même résultat. Aucune date courante, aucun code arbitraire.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Expression, FieldDef } from '../contracts/method';
import { evaluateCondition, evaluateExpression, expressionFields } from './conditions';
import { formatDateFr, isIsoDate } from './dates';
import { fifteenDigits } from './decimal';
import { LEFT_DEFAULT, num, scalarOf, start, written, type ExprValue } from './expression-value';
import { displayValue, TEXT_MAX } from './fields';
import { withoutUnit, writtenNumber } from './number-format';

export { evaluateExpression, expressionFields } from './conditions';
export type { ExprValue } from './expression-value';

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
    case 'if_error':
      return expr.args.map(text).find((t) => t !== null && t !== '') ?? null;
    case 'left': {
      // Le début de ce qui se lit : « Haute » donne « H », jamais le nom interne du choix.
      const shown = text(expr.args[0]!);
      return shown === null ? null : start(shown, expr.args[1] ? num(evaluateExpression(expr.args[1], exact, title)) : LEFT_DEFAULT);
    }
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
