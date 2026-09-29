/**
 * Évaluation déterministe des conditions déclaratives (UC-10, UC-11).
 * Aucune exécution de code arbitraire : seules les opérations du contrat sont reconnues.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Condition, FieldDef, Scalar } from '../contracts/method';
import { isEmpty } from './fields';

export interface ConditionSubject {
  title: string;
  state: string | null;
  fields: FieldValues;
  /** Catégorie de l'état, pour le pseudo-champ `category` (renseignée par l'appelant). */
  category?: string | null;
}

export interface ConditionResult {
  ok: boolean;
  /** Explications des échecs, en français. */
  reasons: string[];
}

export interface ConditionContext {
  /** Définitions de champs (libellés dans les messages). */
  fields?: FieldDef[];
  /** Libellés d'états (pour `state`). */
  stateLabels?: Record<string, string>;
}

function valueOf(subject: ConditionSubject, field: string): FieldValue | undefined {
  if (field === 'title') return subject.title;
  if (field === 'state') return subject.state;
  if (field === 'category' && !(field in subject.fields)) return subject.category ?? null;
  return subject.fields[field];
}

/** Libellés des catégories d'état (pseudo-champ `category` des conditions) ; règle unique, réutilisée par le Studio (demande 9 de G). */
export const CATEGORY_LABELS: Record<string, string> = { todo: 'à faire', active: 'en cours', done: 'terminé', cancelled: 'annulé' };

function labelOf(field: string, ctx: ConditionContext): string {
  if (field === 'title') return 'Titre';
  if (field === 'state') return 'Statut';
  if (field === 'category' && !ctx.fields?.some((f) => f.key === 'category')) return 'Avancement';
  return ctx.fields?.find((f) => f.key === field)?.label ?? field;
}

function show(value: Scalar, field: string, ctx: ConditionContext): string {
  if (value === null) return 'vide';
  if (field === 'state' && typeof value === 'string') return ctx.stateLabels?.[value] ?? value;
  if (field === 'category' && typeof value === 'string' && CATEGORY_LABELS[value]) return CATEGORY_LABELS[value]!;
  const def = ctx.fields?.find((f) => f.key === field);
  if (def?.options && typeof value === 'string') return def.options.find((o) => o.key === value)?.label ?? value;
  return String(value);
}

function compare(a: FieldValue | undefined, b: Scalar): number | null {
  if (a === undefined || a === null || b === null || Array.isArray(a)) return null;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  return null;
}

function eq(a: FieldValue | undefined, b: Scalar): boolean {
  if (b === null) return isEmpty(a);
  if (Array.isArray(a)) return a.includes(String(b));
  return a === b;
}

const OP_TEXT: Record<string, string> = {
  eq: 'être égal à',
  neq: 'être différent de',
  gt: 'être supérieur à',
  gte: 'être supérieur ou égal à',
  lt: 'être inférieur à',
  lte: 'être inférieur ou égal à',
};

export function evaluateCondition(cond: Condition, subject: ConditionSubject, ctx: ConditionContext = {}): ConditionResult {
  const fail = (reason: string): ConditionResult => ({ ok: false, reasons: [cond.message ?? reason] });
  switch (cond.op) {
    case 'all': {
      const results = cond.conditions.map((c) => evaluateCondition(c, subject, ctx));
      const failed = results.filter((r) => !r.ok);
      if (failed.length === 0) return { ok: true, reasons: [] };
      return { ok: false, reasons: cond.message ? [cond.message] : failed.flatMap((r) => r.reasons) };
    }
    case 'any': {
      const results = cond.conditions.map((c) => evaluateCondition(c, subject, ctx));
      if (results.some((r) => r.ok)) return { ok: true, reasons: [] };
      return {
        ok: false,
        reasons: cond.message ? [cond.message] : [`Une des conditions suivantes doit être remplie : ${results.flatMap((r) => r.reasons).join(' ; ')}`],
      };
    }
    case 'not': {
      const r = evaluateCondition(cond.condition, subject, ctx);
      return r.ok ? fail('Une condition d’exclusion est remplie.') : { ok: true, reasons: [] };
    }
    case 'filled':
      return isEmpty(valueOf(subject, cond.field))
        ? fail(`Le champ « ${labelOf(cond.field, ctx)} » doit être renseigné.`)
        : { ok: true, reasons: [] };
    case 'eq':
    case 'neq':
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const left = valueOf(subject, cond.field);
      let right: Scalar;
      let rightText: string;
      if ('otherField' in cond) {
        const other = valueOf(subject, cond.otherField);
        // Comparaison entre champs : fausse si l'un des deux est vide ou multiple.
        if (other === undefined || other === null || Array.isArray(other) || isEmpty(left)) {
          return fail(`« ${labelOf(cond.field, ctx)} » doit ${OP_TEXT[cond.op]} « ${labelOf(cond.otherField, ctx)} ».`);
        }
        right = other;
        rightText = `« ${labelOf(cond.otherField, ctx)} »`;
      } else {
        right = cond.value;
        rightText = show(cond.value, cond.field, ctx);
      }
      let ok: boolean;
      if (cond.op === 'eq' || cond.op === 'neq') {
        const equal = eq(left, right);
        ok = cond.op === 'eq' ? equal : !equal;
      } else {
        const c = compare(left, right);
        ok = c !== null && ((cond.op === 'gt' && c > 0) || (cond.op === 'gte' && c >= 0) || (cond.op === 'lt' && c < 0) || (cond.op === 'lte' && c <= 0));
      }
      return ok ? { ok: true, reasons: [] } : fail(`« ${labelOf(cond.field, ctx)} » doit ${OP_TEXT[cond.op]} ${rightText}.`);
    }
    case 'in': {
      const v = valueOf(subject, cond.field);
      const ok = cond.values.some((x) => eq(v, x));
      return ok
        ? { ok: true, reasons: [] }
        : fail(`« ${labelOf(cond.field, ctx)} » doit valoir : ${cond.values.map((x) => show(x, cond.field, ctx)).join(', ')}.`);
    }
  }
}

export function evaluateAll(conditions: Condition[] | undefined, subject: ConditionSubject, ctx: ConditionContext = {}): ConditionResult {
  if (!conditions || conditions.length === 0) return { ok: true, reasons: [] };
  const reasons = conditions.flatMap((c) => evaluateCondition(c, subject, ctx).reasons);
  return { ok: reasons.length === 0, reasons };
}

/** Clés de champs référencées par une condition (validation de méthode, détection de renommage). */
export function conditionFields(cond: Condition): string[] {
  switch (cond.op) {
    case 'all':
    case 'any':
      return cond.conditions.flatMap(conditionFields);
    case 'not':
      return conditionFields(cond.condition);
    default:
      return 'otherField' in cond ? [cond.field, cond.otherField] : [cond.field];
  }
}
