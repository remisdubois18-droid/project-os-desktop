/**
 * Évaluation déterministe des conditions déclaratives (UC-10, UC-11).
 * Aucune exécution de code arbitraire : seules les opérations du contrat sont reconnues.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { CalcCondition, CompareOp, Condition, Expression, FieldDef, LinkedCondition, MethodDefinition, Scalar } from '../contracts/method';
import { describeExpression } from '../studio/condition-builder';
import { fifteenDigits } from './decimal';
import { isEmpty } from './empty';
import { expressionEngine } from './expression-value';
import { findState, findType, findWorkflow } from './method-model';
import { joinReasons } from './text';
import { linkedIds } from './link-fields';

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
  /**
   * Objets liés à l'objet évalué, fournis par l'appelant (le noyau n'accède pas à la base) ; requis par la condition
   * `linked`. Absent, ou résultat `null` : la condition ne peut pas être évaluée ici et échoue (jamais un passage silencieux).
   */
  linked?: LinkedResolver;
}

/** Objets liés d'un type donné, avec de quoi écrire des messages lisibles. */
export interface LinkedResult {
  objects: ConditionSubject[];
  typeLabel: string;
  pluralLabel: string;
  stateLabels: Record<string, string>;
  fields: FieldDef[];
}
export type LinkedResolver = (query: Pick<LinkedCondition, 'typeKey' | 'via' | 'states'>) => LinkedResult | null;

/** Objet candidat à être « lié » : tout objet du projet, supprimés compris (ils sont ignorés). */
export interface LinkedCandidate {
  id: string;
  typeKey: string;
  title: string;
  state: string | null;
  fields: FieldValues;
  deletedAt: string | null;
}
export interface LinkedLink {
  fromId: string;
  toId: string;
  kind: string;
}

/**
 * Résolveur d'objets liés à `sourceId` à partir des objets et liens du projet (règle unique pour les trois appelants de
 * `checkTransition`). Un lien compte dans un sens ou dans l'autre ; un champ « lien » de l'objet lié vers la source
 * est l'autre manière de relier. `links` absent : la voie « lien » est indisponible (`null`), pas « aucun lien ».
 */
export function linkedResolver(
  def: MethodDefinition,
  sourceId: string | null,
  pool: { items: readonly LinkedCandidate[]; links?: readonly LinkedLink[] | undefined },
): LinkedResolver {
  return (q) => {
    const type = findType(def, q.typeKey);
    if (!type) return null;
    const workflow = findWorkflow(def, q.typeKey);
    let ids: Set<string> | null = null;
    if ('link' in q.via) {
      if (!pool.links) return null;
      ids = new Set<string>();
      for (const l of pool.links) {
        if (l.kind !== q.via.link) continue;
        if (l.fromId === sourceId) ids.add(l.toId);
        else if (l.toId === sourceId) ids.add(l.fromId);
      }
    }
    const reference = 'reference' in q.via ? q.via.reference : null;
    const objects = pool.items
      .filter((i) => i.typeKey === q.typeKey && !i.deletedAt && sourceId !== null && i.id !== sourceId)
      .filter((i) => (ids ? ids.has(i.id) : linkedIds(i.fields[reference!]).includes(sourceId!)))
      .filter((i) => !q.states || (i.state !== null && q.states.includes(i.state)))
      .map((i) => ({ title: i.title, state: i.state, fields: i.fields, category: findState(workflow, i.state)?.category ?? null }));
    return {
      objects,
      typeLabel: type.label,
      pluralLabel: type.pluralLabel,
      stateLabels: Object.fromEntries((workflow?.states ?? []).map((st) => [st.key, st.label])),
      fields: type.fields,
    };
  };
}

function evaluateLinked(cond: LinkedCondition, ctx: ConditionContext): ConditionResult {
  const res = ctx.linked?.({ typeKey: cond.typeKey, via: cond.via, states: cond.states });
  if (!res) return { ok: false, reasons: ['Les éléments liés ne peuvent pas être vérifiés ici : la condition n’est évaluée qu’à la transition d’un élément existant.'] };
  const states = cond.states?.map((k) => res.stateLabels[k] ?? k).join(' ou ');
  const where = states ? ` à l’état « ${states} »` : '';
  const objects = (k: number) => `${k === 1 ? 'élément' : 'éléments'} « ${res.typeLabel} »`;
  const out = (n: number, reason: string): ConditionResult => ({ ok: false, reasons: [cond.message ? cond.message.replaceAll('{n}', String(n)) : reason] });
  const n = res.objects.length;
  switch (cond.require) {
    case 'none':
      return n === 0 ? { ok: true, reasons: [] } : out(n, `Il ne doit rester aucun élément « ${res.typeLabel} »${where} lié (${n} trouvé${n > 1 ? 's' : ''}).`);
    case 'min':
      return n >= cond.count ? { ok: true, reasons: [] } : out(n, `Il faut au moins ${cond.count} ${objects(cond.count)}${where} lié${cond.count > 1 ? 's' : ''} (${n} trouvé${n > 1 ? 's' : ''}).`);
    case 'filled': {
      const bad = res.objects.filter((o) => isEmpty(valueOf(o, cond.field)));
      const label = labelOf(cond.field, { fields: res.fields });
      return bad.length === 0
        ? { ok: true, reasons: [] }
        : out(bad.length, `Le champ « ${label} » est à renseigner sur ${bad.length} ${objects(bad.length)}${where} : ${bad.slice(0, 3).map((o) => `« ${o.title} »`).join(', ')}${bad.length > 3 ? '…' : ''}.`);
    }
  }
}

function valueOf(subject: ConditionSubject, field: string): FieldValue | undefined {
  if (field === 'title') return subject.title;
  if (field === 'state') return subject.state;
  // Clés propres seulement (SM-04, ARB-R-20) : `filled('constructor')` ne lit pas l'héritage d'un objet.
  if (field === 'category' && !Object.hasOwn(subject.fields, field)) return subject.category ?? null;
  return Object.hasOwn(subject.fields, field) ? subject.fields[field] : undefined;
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

/** Un calcul contient des conditions (« Si… ») et une condition compare des calculs : les deux s'appellent l'un l'autre. */
export const { evaluateExpression, expressionFields } = expressionEngine({
  met: (cond, values, title) => evaluateCondition(cond, { title, state: null, fields: values }).ok,
  fields: conditionFields,
});

/** Vrai si la condition porte, à n'importe quel niveau, sur les éléments liés. */
export const readsLinked = (cond: Condition): boolean => JSON.stringify(cond).includes('"op":"linked"');

const FLIPPED: Record<CompareOp, CompareOp> = { eq: 'eq', neq: 'neq', gt: 'lt', gte: 'lte', lt: 'gt', lte: 'gte' };
const fieldOf = (e: Expression): string | null => ('field' in e && !('op' in e) ? e.field : null);

/** Un champ comparé à une valeur ou à un champ n'est pas un calcul : même règle, et même résultat, que la condition simple. */
export function plainCondition(cond: CalcCondition): Condition | null {
  const message = cond.message === undefined ? {} : { message: cond.message };
  const [left, right] = [fieldOf(cond.left), fieldOf(cond.right)];
  if (left !== null && right !== null) return { op: cond.sign, field: left, otherField: right, ...message };
  if (left !== null && 'value' in cond.right) return { op: cond.sign, field: left, value: cond.right.value, ...message };
  if (right !== null && 'value' in cond.left) return { op: FLIPPED[cond.sign], field: right, value: cond.left.value, ...message };
  return null;
}

const met = (sign: CompareOp, order: number): boolean =>
  sign === 'eq' ? order === 0 : sign === 'neq' ? order !== 0 : sign === 'gt' ? order > 0 : sign === 'gte' ? order >= 0 : sign === 'lt' ? order < 0 : order <= 0;

/** Comparaison d'un calcul (D-1421) : fausse si un côté ne donne rien, ou si les deux ne sont pas de la même sorte. */
function compareCalcs(cond: CalcCondition, subject: ConditionSubject): boolean {
  const side = (e: Expression): Scalar => {
    const v = evaluateExpression(e, subject.fields, subject.title);
    return typeof v === 'number' ? (Number.isFinite(v) ? fifteenDigits(v) : null) : v === '' ? null : v;
  };
  const [a, b] = [side(cond.left), side(cond.right)];
  if (typeof a === 'boolean' && typeof b === 'boolean') return cond.sign === 'eq' ? a === b : cond.sign === 'neq' && a !== b;
  const order = compare(a, b);
  return order !== null && met(cond.sign, order);
}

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
        reasons: cond.message ? [cond.message] : [`Une des conditions suivantes doit être remplie : ${joinReasons(results.flatMap((r) => r.reasons))}`],
      };
    }
    case 'not': {
      const r = evaluateCondition(cond.condition, subject, ctx);
      return r.ok ? fail('Une condition d’exclusion est remplie.') : { ok: true, reasons: [] };
    }
    case 'linked':
      return evaluateLinked(cond, ctx);
    case 'compare': {
      const plain = plainCondition(cond);
      if (plain) return evaluateCondition(plain, subject, ctx);
      if (compareCalcs(cond, subject)) return { ok: true, reasons: [] };
      const words = (e: Expression) => describeExpression(e, { fields: ctx.fields ?? [] });
      return fail(`Le calcul « ${words(cond.left)} » doit ${OP_TEXT[cond.sign]} « ${words(cond.right)} ».`);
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
    case 'linked':
      return []; // les champs cités (`filled`) sont ceux du type lié, pas de l'objet évalué
    case 'compare':
      return [...expressionFields(cond.left), ...expressionFields(cond.right)];
    default:
      return 'otherField' in cond ? [cond.field, cond.otherField] : [cond.field];
  }
}
