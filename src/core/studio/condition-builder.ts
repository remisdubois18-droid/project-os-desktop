/**
 * Constructeur de conditions du Studio (UC-10) : représentation « à plat » éditable
 * (champ / opérateur / valeur, combinées par « et » ou « ou ») et conversion vers le format
 * déclaratif du contrat de méthode. Toute condition du contrat reste lisible ; celles qui ne
 * tiennent pas dans la forme à plat (imbrications) sont signalées comme « avancées ».
 */
import type { Condition, FieldDef, Scalar } from '../contracts/method';

export const BUILDER_OPERATORS = ['filled', 'empty', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in'] as const;
export type BuilderOperator = (typeof BUILDER_OPERATORS)[number];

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
      return withMessage({ field: c.field, op: c.op, value: c.value });
    case 'in':
      return withMessage({ field: c.field, op: 'in', values: [...c.values] });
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
    case 'in':
      return `${fieldName(c.field, ctx)} fait partie de ${c.values.map((v) => valueText(c.field, v, ctx)).join(', ') || '(aucune valeur)'}`;
    default:
      return `${fieldName(c.field, ctx)} ${OPERATOR_LABELS[c.op]} ${valueText(c.field, c.value, ctx)}`;
  }
}

export function describeConditions(conditions: Condition[] | undefined, ctx: DescribeContext): string {
  if (!conditions || conditions.length === 0) return 'sans condition';
  return conditions.map((c) => describeCondition(c, ctx)).join(' et ');
}
