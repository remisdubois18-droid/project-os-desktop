/**
 * Constructeur de conditions du Studio (UC-10) : représentation « à plat » éditable
 * (champ / opérateur / valeur, combinées par « et » ou « ou ») et conversion vers le format
 * déclaratif du contrat de méthode. Toute condition du contrat reste lisible ; celles qui ne
 * tiennent pas dans la forme à plat (imbrications) sont signalées comme « avancées ».
 */
import type { CalcOp, Condition, Expression, FieldDef, LinkedCondition, Scalar } from '../contracts/method';
import { formatDateFr, isIsoDate } from '../domain/dates';

export const BUILDER_OPERATORS = ['filled', 'empty', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in'] as const;
export type BuilderOperator = (typeof BUILDER_OPERATORS)[number];
export const COMPARE_OPS: BuilderOperator[] = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte'];

export const OPERATOR_LABELS: Record<BuilderOperator, string> = {
  filled: 'est renseigné',
  empty: 'n’est pas renseigné',
  eq: 'est égal à',
  neq: 'est différent de',
  gt: 'est supérieur à',
  gte: 'est supérieur ou égal à',
  lt: 'est inférieur à',
  lte: 'est inférieur ou égal à',
  in: 'fait partie de',
};

export interface BuilderRow {
  field: string;
  op: BuilderOperator;
  /** Valeur pour eq, neq, gt, gte, lt, lte. */
  value?: Scalar;
  /** Champ comparé (à la place de `value`) pour eq, neq, gt, gte, lt, lte. */
  otherField?: string;
  /** Calcul (D-1421), à la place du champ (`left`) ou de la valeur (`right`) ; les deux sont donnés, `field` reste vide. */
  calc?: { left: Expression; right: Expression };
  /** Valeurs pour `in`. */
  values?: Scalar[];
  /** Message d'explication personnalisé en cas d'échec. */
  message?: string;
}

export interface ConditionBuilder {
  combinator: 'and' | 'or';
  rows: BuilderRow[];
}

function rowFrom(c: Condition): BuilderRow | null {
  const withMessage = (row: BuilderRow): BuilderRow => (c.message ? { ...row, message: c.message } : row);
  switch (c.op) {
    case 'filled':
      return withMessage({ field: c.field, op: 'filled' });
    case 'not':
      if (c.condition.op === 'filled' && !c.condition.message) return withMessage({ field: c.condition.field, op: 'empty' });
      return null;
    case 'eq':
    case 'neq':
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
      return withMessage('otherField' in c ? { field: c.field, op: c.op, otherField: c.otherField } : { field: c.field, op: c.op, value: c.value });
    case 'in':
      return withMessage({ field: c.field, op: 'in', values: [...c.values] });
    case 'compare':
      return withMessage({ field: '', op: c.sign, calc: { left: c.left, right: c.right } });
    default:
      return null;
  }
}

/**
 * Convertit les conditions d'une transition (toutes requises) en forme éditable.
 * Retourne `null` si la structure est trop complexe pour le constructeur à plat.
 */
export function toBuilder(conditions: Condition[] | undefined): ConditionBuilder | null {
  const list = conditions ?? [];
  if (list.length === 1 && list[0]!.op === 'any' && !list[0]!.message) {
    const rows = list[0]!.conditions.map(rowFrom);
    return rows.every((r): r is BuilderRow => r !== null) ? { combinator: 'or', rows } : null;
  }
  const rows = list.map(rowFrom);
  return rows.every((r): r is BuilderRow => r !== null) ? { combinator: 'and', rows } : null;
}

function conditionFrom(row: BuilderRow): Condition {
  // Le message n'est pas rogné : la saisie se fait caractère par caractère.
  const msg = row.message?.trim() ? { message: row.message } : {};
  switch (row.op) {
    case 'filled':
      return { op: 'filled', field: row.field, ...msg };
    case 'empty':
      return { op: 'not', condition: { op: 'filled', field: row.field }, ...msg };
    case 'in':
      return { op: 'in', field: row.field, values: row.values ?? [], ...msg };
    default:
      if (row.calc) return { op: 'compare', left: row.calc.left, sign: row.op, right: row.calc.right, ...msg };
      if (row.otherField) return { op: row.op, field: row.field, otherField: row.otherField, ...msg };
      return { op: row.op, field: row.field, value: row.value ?? null, ...msg };
  }
}

/** Forme éditable → conditions du contrat (`undefined` si aucune ligne). */
export function fromBuilder(builder: ConditionBuilder): Condition[] | undefined {
  if (builder.rows.length === 0) return undefined;
  const conds = builder.rows.map(conditionFrom);
  if (builder.combinator === 'or' && conds.length > 1) return [{ op: 'any', conditions: conds }];
  return conds;
}

/** Opérateurs pertinents pour un type de champ (`title` et `state` compris). */
export function operatorsFor(field: FieldDef | 'title' | 'state' | undefined): BuilderOperator[] {
  if (field === 'title') return ['filled', 'eq', 'neq', 'in'];
  if (field === 'state') return ['eq', 'neq', 'in'];
  if (!field) return ['filled', 'empty'];
  switch (field.type) {
    case 'number':
    case 'date':
      return ['filled', 'empty', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte'];
    case 'boolean':
      return ['eq', 'neq', 'filled', 'empty'];
    case 'enum':
    case 'multienum':
      return ['filled', 'empty', 'eq', 'neq', 'in'];
    case 'longtext':
    case 'reference':
    case 'references':
    case 'file':
    case 'url':
      return ['filled', 'empty'];
    default:
      return ['filled', 'empty', 'eq', 'neq', 'in'];
  }
}

/** Valeur par défaut raisonnable lorsqu'on choisit un opérateur pour un champ. */
export function defaultRowFor(fieldKey: string, def: FieldDef | undefined, op: BuilderOperator, stateKeys: string[] = []): BuilderRow {
  const firstOption = fieldKey === 'state' ? stateKeys[0] : def?.options?.[0]?.key;
  if (op === 'filled' || op === 'empty') return { field: fieldKey, op };
  if (op === 'in') return { field: fieldKey, op, values: firstOption ? [firstOption] : [] };
  const value: Scalar = def?.type === 'number' ? 0 : def?.type === 'boolean' ? true : firstOption ?? '';
  return { field: fieldKey, op, value };
}

/**
 * La ligne, changée en comparaison d'un calcul (D-1421). Ce qui est déjà choisi reste : son champ à gauche, sa valeur ou son autre champ à
 * droite ; sans nombre ni date à gauche, le premier champ qui se calcule.
 */
export function calcRow(row: BuilderRow, fields: readonly FieldDef[]): BuilderRow {
  const usable = fields.filter((f) => f.type === 'number' || f.type === 'date');
  const own = usable.find((f) => f.key === row.field);
  const start = own ?? usable[0];
  const right: Expression = own && row.otherField ? { field: row.otherField } : { value: own && row.value != null ? row.value : start?.type === 'date' ? '2026-01-01' : 0 };
  return {
    field: '',
    op: COMPARE_OPS.includes(row.op) ? row.op : 'gt',
    calc: { left: { field: start?.key ?? 'title' }, right },
    ...(row.message ? { message: row.message } : {}),
  };
}

export interface DescribeContext {
  fields: FieldDef[];
  stateLabels?: Record<string, string>;
}

function fieldName(field: string, ctx: DescribeContext): string {
  if (field === 'title') return 'Titre';
  if (field === 'state') return 'Statut';
  return ctx.fields.find((f) => f.key === field)?.label ?? field;
}

function valueText(field: string, value: Scalar, ctx: DescribeContext): string {
  if (value === null) return 'vide';
  if (field === 'state' && typeof value === 'string') return `« ${ctx.stateLabels?.[value] ?? value} »`;
  const def = ctx.fields.find((f) => f.key === field);
  if (def?.options && typeof value === 'string') return `« ${def.options.find((o) => o.key === value)?.label ?? value} »`;
  if (typeof value === 'boolean') return value ? 'oui' : 'non';
  return typeof value === 'string' ? `« ${value} »` : String(value);
}

function describeLinked(c: LinkedCondition, _ctx: DescribeContext): string {
  const via = 'link' in c.via ? `par le lien « ${c.via.link} »` : `par leur champ « ${c.via.reference} »`;
  const states = c.states ? ` au statut ${c.states.join(' ou ')}` : '';
  const what = `éléments « ${c.typeKey} » reliés ${via}${states}`;
  if (c.require === 'none') return `aucun des ${what}`;
  if (c.require === 'min') return `au moins ${c.count} des ${what}`;
  return `tous les ${what} ont « ${c.field} » renseigné`;
}

/** Description lisible en français d'une condition du contrat. */
export function describeCondition(c: Condition, ctx: DescribeContext): string {
  switch (c.op) {
    case 'all':
      return c.conditions.map((x) => describeCondition(x, ctx)).join(' et ');
    case 'any':
      return `(${c.conditions.map((x) => describeCondition(x, ctx)).join(' ou ')})`;
    case 'not':
      if (c.condition.op === 'filled') return `${fieldName(c.condition.field, ctx)} n’est pas renseigné`;
      return `non (${describeCondition(c.condition, ctx)})`;
    case 'filled':
      return `${fieldName(c.field, ctx)} est renseigné`;
    case 'linked':
      return describeLinked(c, ctx);
    case 'compare':
      return `${describeExpression(c.left, ctx)} ${OPERATOR_LABELS[c.sign]} ${describeExpression(c.right, ctx)}`;
    case 'in':
      return `${fieldName(c.field, ctx)} fait partie de ${c.values.map((v) => valueText(c.field, v, ctx)).join(', ') || '(aucune valeur)'}`;
    default:
      if ('otherField' in c) return `${fieldName(c.field, ctx)} ${OPERATOR_LABELS[c.op]} ${fieldName(c.otherField, ctx)}`;
      return `${fieldName(c.field, ctx)} ${OPERATOR_LABELS[c.op]} ${valueText(c.field, c.value, ctx)}`;
  }
}

export function describeConditions(conditions: Condition[] | undefined, ctx: DescribeContext): string {
  if (!conditions || conditions.length === 0) return 'sans condition';
  return conditions.map((c) => describeCondition(c, ctx)).join(' et ');
}

const EXPR_OPS: Record<string, string> = {
  add: ' + ',
  sub: ' − ',
  mul: ' × ',
  div: ' ÷ ',
};

/** Calculs de D-1420, en mots. */
const CALC_WORDS: Record<Exclude<CalcOp, 'if_error'>, string> = {
  abs: 'valeur absolue',
  floor: 'partie entière',
  round_up: 'arrondi supérieur',
  pow: 'puissance',
  year: 'année',
  month: 'mois',
  left: 'début',
  count_filled: 'cases remplies',
  workdays: 'jours de travail',
};

/** Description lisible d'une formule de champ calculé (lecture seule dans le Studio). */
export function describeExpression(e: Expression, ctx: DescribeContext): string {
  if ('value' in e) return e.value === null ? 'vide' : typeof e.value === 'boolean' ? (e.value ? 'oui' : 'non') : typeof e.value === 'number' ? String(e.value).replace('.', ',') : `« ${isIsoDate(e.value) ? formatDateFr(e.value) : e.value} »`;
  if (!('op' in e)) return fieldName(e.field, ctx);
  switch (e.op) {
    case 'add':
    case 'sub':
    case 'mul':
    case 'div':
      return `(${e.args.map((a) => describeExpression(a, ctx)).join(EXPR_OPS[e.op])})`;
    case 'min':
    case 'max':
      return `${e.op === 'min' ? 'minimum' : 'maximum'}(${e.args.map((a) => describeExpression(a, ctx)).join(', ')})`;
    case 'concat':
      return e.args.map((a) => describeExpression(a, ctx)).join(' ⧺ ');
    case 'coalesce':
      return `premier renseigné parmi (${e.args.map((a) => describeExpression(a, ctx)).join(', ')})`;
    case 'round':
      return `arrondi(${describeExpression(e.arg, ctx)}${e.digits ? `, ${e.digits} décimales` : ''})`;
    case 'days_between':
      return `jours entre ${describeExpression(e.from, ctx)} et ${describeExpression(e.to, ctx)}`;
    case 'add_days':
      return `${describeExpression(e.date, ctx)} + ${describeExpression(e.days, ctx)} jours`;
    case 'if':
      return `si ${describeCondition(e.condition, ctx)} alors ${describeExpression(e.then, ctx)} sinon ${describeExpression(e.else, ctx)}`;
    case 'lookup':
      return `correspondance de ${fieldName(e.field, ctx)} (${Object.entries(e.table)
        .map(([k, v]) => `${ctx.fields.find((f) => f.key === e.field)?.options?.find((o) => o.key === k)?.label ?? k} → ${String(v)}`)
        .join(', ')})`;
    case 'if_error':
      return `${describeExpression(e.args[0]!, ctx)}, ou ${describeExpression(e.args[1]!, ctx)} si le calcul ne donne rien`;
    default:
      return `${CALC_WORDS[e.op]}(${e.args.map((a) => describeExpression(a, ctx)).join(' ; ')})`;
  }
}
