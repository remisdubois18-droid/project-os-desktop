/**
 * Saisie guidée des formules (UC-11) : aides pures pour composer une expression déclarative du contrat
 * (`Expression`) sans écrire de JSON, l'analyser (champ inconnu, type incompatible, division par zéro possible)
 * et en calculer un aperçu sur des valeurs d'exemple avec le moteur du noyau (`applyFormulas`).
 *
 * Aucune évaluation de code : seules les opérations du contrat existent, et l'aperçu passe par le même moteur que
 * les projets. Les analyses complètent la validation du noyau (`validateMethodDefinition`) sans la remplacer : une
 * erreur de type rend la valeur calculée toujours vide, une alerte signale un cas limite (division par zéro).
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Condition, Expression, FieldDef, FieldType, Scalar } from '../contracts/method';
import { conditionFields } from '../domain/conditions';
import { isIsoDate } from '../domain/dates';
import { applyFormulas, COMPUTABLE_TYPES, evaluateExpression, expressionFields, formulaOrder, type ExprValue } from '../domain/expressions';

/* ---------------------------------------------------------------- Genres d'expression */

export const EXPRESSION_KINDS = [
  'field',
  'value',
  'add',
  'sub',
  'mul',
  'div',
  'min',
  'max',
  'round',
  'days_between',
  'add_days',
  'concat',
  'coalesce',
  'if',
  'lookup',
] as const;
export type ExpressionKind = (typeof EXPRESSION_KINDS)[number];

export const EXPRESSION_KIND_LABELS: Record<ExpressionKind, string> = {
  field: 'Valeur d’un champ',
  value: 'Constante',
  add: 'Addition',
  sub: 'Soustraction',
  mul: 'Multiplication',
  div: 'Division',
  min: 'Minimum',
  max: 'Maximum',
  round: 'Arrondi',
  days_between: 'Nombre de jours entre deux dates',
  add_days: 'Date décalée de n jours',
  concat: 'Texte assemblé',
  coalesce: 'Premier renseigné',
  if: 'Si… alors… sinon',
  lookup: 'Correspondance d’une option',
};

export function kindOf(e: Expression): ExpressionKind {
  if ('value' in e) return 'value';
  if (!('op' in e)) return 'field';
  return e.op;
}

/** Opérations à liste d'opérandes (`args`). */
const LIST_KINDS = new Set<ExpressionKind>(['add', 'sub', 'mul', 'div', 'min', 'max', 'concat', 'coalesce']);
export const isListKind = (k: ExpressionKind): k is 'add' | 'sub' | 'mul' | 'div' | 'min' | 'max' | 'concat' | 'coalesce' => LIST_KINDS.has(k);

/* ----------------------------------------------------------------------------- Types */

/** Type d'une valeur calculée ; `any` : inconnu ou vide (compatible avec tout). */
export type ValueType = 'number' | 'text' | 'date' | 'boolean' | 'any';

export const VALUE_TYPE_LABELS: Record<ValueType, string> = {
  number: 'un nombre',
  text: 'un texte',
  date: 'une date',
  boolean: 'oui / non',
  any: 'une valeur',
};

/** Type de valeur porté par un champ (une option de liste est une clé texte). */
export function fieldValueType(type: FieldType): ValueType {
  switch (type) {
    case 'number':
      return 'number';
    case 'date':
      return 'date';
    case 'boolean':
      return 'boolean';
    default:
      return 'text';
  }
}

function scalarType(v: Scalar): ValueType {
  if (v === null) return 'any';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'boolean') return 'boolean';
  return isIsoDate(v) ? 'date' : 'text';
}

/** Type commun de plusieurs types (`any` ignoré) ; `any` s'ils diffèrent. */
function commonType(types: ValueType[]): ValueType {
  const known = [...new Set(types.filter((t) => t !== 'any'))];
  return known.length === 1 ? known[0]! : 'any';
}

/** Une date écrite comme constante reste compatible avec un texte (et inversement pour le texte libre). */
function compatible(actual: ValueType, expected: ValueType): boolean {
  if (actual === 'any' || expected === 'any' || actual === expected) return true;
  return expected === 'text' && actual === 'date';
}

/* ------------------------------------------------------------------------- Chemins */

/** Étape d'un chemin dans une expression : propriété (`arg`, `from`, `then`…) ou indice d'opérande. */
export type ExpressionPath = (string | number)[];

/** Sous-expressions directes, avec leur chemin relatif et un libellé français. */
export function childSlots(e: Expression): { path: ExpressionPath; label: string }[] {
  switch (kindOf(e)) {
    case 'round':
      return [{ path: ['arg'], label: 'Valeur à arrondir' }];
    case 'days_between':
      return [
        { path: ['from'], label: 'Date de départ' },
        { path: ['to'], label: 'Date d’arrivée' },
      ];
    case 'add_days':
      return [
        { path: ['date'], label: 'Date' },
        { path: ['days'], label: 'Nombre de jours' },
      ];
    case 'if':
      return [
        { path: ['then'], label: 'Alors' },
        { path: ['else'], label: 'Sinon' },
      ];
    default:
      if ('args' in e) return e.args.map((_, i) => ({ path: ['args', i], label: `Opérande ${i + 1}` }));
      return [];
  }
}

export function getAt(e: Expression, path: ExpressionPath): Expression | undefined {
  let cur: unknown = e;
  for (const step of path) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string | number, unknown>)[step];
  }
  return cur as Expression | undefined;
}

/** Remplace la sous-expression au chemin donné (copie ; l'entrée n'est pas modifiée). */
export function setAt(e: Expression, path: ExpressionPath, sub: Expression): Expression {
  if (path.length === 0) return sub;
  const [step, ...rest] = path;
  const obj = e as unknown as Record<string, unknown>;
  const child = obj[step as string];
  if (rest.length === 0) return { ...obj, [step as string]: sub } as unknown as Expression;
  if (Array.isArray(child)) {
    const list = [...child] as Expression[];
    const [index, ...deeper] = rest;
    list[index as number] = setAt(list[index as number]!, deeper, sub);
    return { ...obj, [step as string]: list } as unknown as Expression;
  }
  return { ...obj, [step as string]: setAt(child as Expression, rest, sub) } as unknown as Expression;
}

/* ------------------------------------------------------------------------- Création */

export interface BuildContext {
  /** Champs du type (dont le champ calculé lui-même). */
  fields: FieldDef[];
  /** Clé du champ calculé édité : jamais proposé comme opérande. */
  selfKey?: string;
}

/** Champs utilisables comme opérandes : tout champ du type sauf le champ calculé lui-même. */
export function operandFields(ctx: BuildContext, wanted?: ValueType[]): FieldDef[] {
  return ctx.fields.filter((f) => f.key !== ctx.selfKey && (!wanted || wanted.includes(fieldValueType(f.type))));
}

function constantOf(type: ValueType): Expression {
  if (type === 'number') return { value: 0 };
  if (type === 'boolean') return { value: true };
  if (type === 'text') return { value: '' };
  return { value: null };
}

function firstField(ctx: BuildContext, type: ValueType): Expression {
  const f = operandFields(ctx, type === 'any' ? undefined : [type])[0];
  return f ? { field: f.key } : constantOf(type);
}

/**
 * Nouvelle expression d'un genre donné, pré-remplie de façon neutre. `previous` (l'expression remplacée) est
 * reprise comme premier opérande quand c'est possible : passer de « Durée » à « Arrondi » donne arrondi(Durée).
 */
export function newExpressionOfKind(kind: ExpressionKind, ctx: BuildContext, expected: ValueType = 'any', previous?: Expression): Expression {
  const prev = previous && kindOf(previous) !== 'value' ? previous : undefined;
  switch (kind) {
    case 'value':
      return constantOf(expected === 'any' ? 'number' : expected);
    case 'field':
      return firstField(ctx, expected);
    case 'add':
    case 'sub':
    case 'div':
    case 'min':
    case 'max':
      return { op: kind, args: [prev ?? firstField(ctx, 'number'), { value: kind === 'div' ? 1 : 0 }] };
    case 'mul':
      return { op: kind, args: [prev ?? firstField(ctx, 'number'), { value: 1 }] };
    case 'concat':
      return { op: kind, args: [prev ?? { field: 'title' }, { value: '' }] };
    case 'coalesce':
      return { op: kind, args: [prev ?? firstField(ctx, expected), constantOf(expected === 'any' ? 'number' : expected)] };
    case 'round':
      return { op: 'round', arg: prev ?? firstField(ctx, 'number') };
    case 'days_between': {
      const dates = operandFields(ctx, ['date']);
      const from: Expression = dates[0] ? { field: dates[0].key } : { value: null };
      const to: Expression = dates[1] ? { field: dates[1].key } : from;
      return { op: 'days_between', from, to };
    }
    case 'add_days':
      return { op: 'add_days', date: prev ?? firstField(ctx, 'date'), days: { value: 0 } };
    case 'if': {
      const f = operandFields(ctx)[0];
      const condition: Condition = { op: 'filled', field: f?.key ?? 'title' };
      return { op: 'if', condition, then: prev ?? constantOf(expected === 'any' ? 'number' : expected), else: constantOf(expected === 'any' ? 'number' : expected) };
    }
    case 'lookup': {
      const f = operandFields(ctx).find((x) => x.type === 'enum');
      return { op: 'lookup', field: f?.key ?? '', table: {} };
    }
  }
}

/** Ajoute un opérande à une opération à liste. */
export function addOperand(e: Expression, ctx: BuildContext): Expression {
  if (!('args' in e)) return e;
  const kind = kindOf(e);
  const operand: Expression = kind === 'concat' ? { value: '' } : kind === 'coalesce' ? { value: null } : firstField(ctx, 'number');
  return { ...e, args: [...e.args, operand] };
}

/** Retire un opérande (le contrat exige au moins un opérande). */
export function removeOperand(e: Expression, index: number): Expression {
  if (!('args' in e) || e.args.length <= 1) return e;
  return { ...e, args: e.args.filter((_, i) => i !== index) };
}

/** Rend un champ calculé : formule initiale compatible avec son type ; « obligatoire » et valeur par défaut retirés. */
export function makeComputed(field: FieldDef, fields: FieldDef[]): FieldDef {
  const { required: _required, defaultValue: _default, ...rest } = field;
  const ctx: BuildContext = { fields, selfKey: field.key };
  // Une liste reçoit une de ses options (constante à remplacer) ; les autres types, un champ compatible.
  const formula: Expression =
    field.type === 'enum' ? { value: field.options?.[0]?.key ?? null } : newExpressionOfKind('field', ctx, fieldValueType(field.type));
  return { ...rest, formula };
}

/** Rend un champ saisissable : la formule est retirée. */
export function makeEntered(field: FieldDef): FieldDef {
  const { formula: _formula, ...rest } = field;
  return rest;
}

export const canBeComputed = (field: FieldDef): boolean => COMPUTABLE_TYPES.includes(field.type);

/* ------------------------------------------------------------------------- Analyse */

export interface FormulaIssue {
  /** `error` : la valeur sera toujours vide ou la méthode est invalide ; `warning` : cas limite à connaître. */
  severity: 'error' | 'warning';
  /** Chemin de la sous-expression concernée (vide : la formule entière). */
  path: ExpressionPath;
  message: string;
}

const OP_NAMES: Partial<Record<ExpressionKind, string>> = {
  add: 'l’addition',
  sub: 'la soustraction',
  mul: 'la multiplication',
  div: 'la division',
  min: 'le minimum',
  max: 'le maximum',
  round: 'l’arrondi',
};

function labelOf(fields: FieldDef[], key: string): string {
  if (key === 'title') return 'Titre';
  return fields.find((f) => f.key === key)?.label ?? key;
}

/** Type d'une expression, en consignant les problèmes rencontrés. */
function typeOf(e: Expression, fields: FieldDef[], selfKey: string | undefined, path: ExpressionPath, issues: FormulaIssue[]): ValueType {
  const expect = (sub: Expression, subPath: ExpressionPath, wanted: ValueType, role: string): void => {
    const t = typeOf(sub, fields, selfKey, subPath, issues);
    if (!compatible(t, wanted)) {
      issues.push({ severity: 'error', path: subPath, message: `${role} attend ${VALUE_TYPE_LABELS[wanted]}, pas ${VALUE_TYPE_LABELS[t]} : le résultat sera toujours vide.` });
    }
  };
  const kind = kindOf(e);
  switch (kind) {
    case 'value':
      return scalarType((e as { value: Scalar }).value);
    case 'field': {
      const key = (e as { field: string }).field;
      if (key === 'title') return 'text';
      if (key === selfKey) {
        issues.push({ severity: 'error', path, message: 'Le champ ne peut pas se calculer à partir de lui-même.' });
        return 'any';
      }
      const f = fields.find((x) => x.key === key);
      if (!f) {
        issues.push({ severity: 'error', path, message: key ? `Champ inconnu : ${key}.` : 'Choisissez un champ.' });
        return 'any';
      }
      return fieldValueType(f.type);
    }
    case 'add':
    case 'sub':
    case 'mul':
    case 'div':
    case 'min':
    case 'max': {
      const args = (e as { args: Expression[] }).args;
      args.forEach((a, i) => expect(a, [...path, 'args', i], 'number', `L’opérande ${i + 1} de ${OP_NAMES[kind]}`));
      if (kind === 'div') {
        args.slice(1).forEach((a, j) => {
          const i = j + 1;
          if ('value' in a) {
            if (a.value === 0) issues.push({ severity: 'error', path: [...path, 'args', i], message: 'Division par zéro : le résultat sera toujours vide.' });
          } else {
            issues.push({
              severity: 'warning',
              path: [...path, 'args', i],
              message: `Division par zéro possible : si le diviseur ${'field' in a && !('op' in a) ? `« ${labelOf(fields, a.field)} » ` : ''}vaut 0, le résultat est vide.`,
            });
          }
        });
      }
      return 'number';
    }
    case 'round':
      expect((e as { arg: Expression }).arg, [...path, 'arg'], 'number', 'L’arrondi');
      return 'number';
    case 'concat':
      (e as { args: Expression[] }).args.forEach((a, i) => typeOf(a, fields, selfKey, [...path, 'args', i], issues));
      return 'text';
    case 'coalesce': {
      const types = (e as { args: Expression[] }).args.map((a, i) => typeOf(a, fields, selfKey, [...path, 'args', i], issues));
      const t = commonType(types);
      if (t === 'any' && types.filter((x) => x !== 'any').length > 1) {
        issues.push({ severity: 'warning', path, message: '« Premier renseigné » mélange des valeurs de types différents : vérifiez le type du résultat.' });
      }
      return t;
    }
    case 'days_between': {
      const x = e as { from: Expression; to: Expression };
      expect(x.from, [...path, 'from'], 'date', 'La date de départ');
      expect(x.to, [...path, 'to'], 'date', 'La date d’arrivée');
      return 'number';
    }
    case 'add_days': {
      const x = e as { date: Expression; days: Expression };
      expect(x.date, [...path, 'date'], 'date', 'La date à décaler');
      expect(x.days, [...path, 'days'], 'number', 'Le nombre de jours');
      return 'date';
    }
    case 'if': {
      const x = e as { condition: Condition; then: Expression; else: Expression };
      for (const key of conditionFields(x.condition)) {
        if (key === 'state') {
          issues.push({ severity: 'warning', path, message: 'Le statut n’est pas connu du calcul : la condition le considère comme vide.' });
        } else if (key !== 'title' && !fields.some((f) => f.key === key)) {
          issues.push({ severity: 'error', path, message: `La condition utilise un champ inconnu : ${key}.` });
        }
      }
      const a = typeOf(x.then, fields, selfKey, [...path, 'then'], issues);
      const b = typeOf(x.else, fields, selfKey, [...path, 'else'], issues);
      if (a !== 'any' && b !== 'any' && !compatible(a, b) && !compatible(b, a)) {
        issues.push({ severity: 'warning', path, message: `« Alors » donne ${VALUE_TYPE_LABELS[a]} et « Sinon » ${VALUE_TYPE_LABELS[b]} : l’un des deux cas sera incompatible avec le champ.` });
        return 'any';
      }
      return commonType([a, b]);
    }
    case 'lookup': {
      const x = e as { field: string; table: Record<string, Scalar>; default?: Scalar };
      const f = fields.find((y) => y.key === x.field);
      if (!f) issues.push({ severity: 'error', path, message: x.field ? `Champ inconnu : ${x.field}.` : 'Choisissez le champ à options dont on fait correspondre les valeurs.' });
      else if (f.type !== 'enum') issues.push({ severity: 'error', path, message: `La correspondance porte sur un champ « Liste (un choix) » ; « ${f.label} » n’en est pas un.` });
      else {
        const options = f.options ?? [];
        for (const k of Object.keys(x.table)) {
          if (!options.some((o) => o.key === k)) issues.push({ severity: 'error', path, message: `La table cite une option inconnue de « ${f.label} » : ${k}.` });
        }
        const missing = options.filter((o) => !Object.prototype.hasOwnProperty.call(x.table, o.key));
        if (missing.length > 0) {
          issues.push({
            severity: 'warning',
            path,
            message: `Sans correspondance pour ${missing.map((o) => `« ${o.label} »`).join(', ')} : ${x.default !== undefined && x.default !== null ? `la valeur par défaut (${String(x.default)}) s’applique` : 'le résultat est vide'}.`,
          });
        }
      }
      return commonType([...Object.values(x.table).map(scalarType), ...(x.default !== undefined ? [scalarType(x.default)] : [])]);
    }
  }
}

/** Type du résultat d'une expression (sans les problèmes). */
export function resultType(e: Expression, fields: FieldDef[]): ValueType {
  return typeOf(e, fields, undefined, [], []);
}

/**
 * Analyse de la formule d'un champ calculé : champs inconnus, types incompatibles avec les opérations ou avec le
 * type du champ, division par zéro possible (alerte non bloquante), options de correspondance, boucle de calcul.
 */
export function analyzeFormula(field: FieldDef, fields: FieldDef[]): FormulaIssue[] {
  if (!field.formula) return [];
  const issues: FormulaIssue[] = [];
  if (!canBeComputed(field)) issues.push({ severity: 'error', path: [], message: `Un champ de ce type ne peut pas être calculé.` });
  const t = typeOf(field.formula, fields, field.key, [], issues);
  const expected = fieldValueType(field.type);
  if (!compatible(t, expected) && !(field.type === 'longtext' || field.type === 'text')) {
    issues.push({ severity: 'error', path: [], message: `La formule donne ${VALUE_TYPE_LABELS[t]} alors que le champ attend ${VALUE_TYPE_LABELS[expected]} : la valeur sera toujours vide.` });
  }
  if (field.type === 'enum') {
    const options = new Set((field.options ?? []).map((o) => o.key));
    const constants = collectResultConstants(field.formula).filter((v): v is string => typeof v === 'string');
    const unknown = [...new Set(constants.filter((v) => !options.has(v)))];
    if (unknown.length > 0) issues.push({ severity: 'warning', path: [], message: `Valeur(s) hors des options du champ : ${unknown.join(', ')} (le résultat sera vide dans ce cas).` });
  }
  const others = fields.map((f) => (f.key === field.key ? field : f));
  const { cycle } = formulaOrder(others);
  if (cycle && cycle.includes(field.key)) issues.push({ severity: 'error', path: [], message: `Boucle de calcul : ${cycle.map((k) => labelOf(fields, k)).join(' → ')}.` });
  return issues;
}

/** Constantes susceptibles d'être le résultat (branches de `if`, table de correspondance, constante directe). */
function collectResultConstants(e: Expression): Scalar[] {
  if ('value' in e) return [e.value];
  if (!('op' in e)) return [];
  if (e.op === 'if') return [...collectResultConstants(e.then), ...collectResultConstants(e.else)];
  if (e.op === 'coalesce') return e.args.flatMap(collectResultConstants);
  if (e.op === 'lookup') return [...Object.values(e.table), ...(e.default !== undefined ? [e.default] : [])];
  return [];
}

/* -------------------------------------------------------------------------- Aperçu */

/**
 * Champs à renseigner pour l'aperçu d'une formule : champs saisis dont elle dépend, y compris à travers d'autres
 * champs calculés (`title` compris s'il est utilisé). Ordre : celui des champs du type, `title` en premier.
 */
export function formulaInputs(fields: FieldDef[], fieldKey: string): string[] {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const needed = new Set<string>();
  const seen = new Set<string>();
  const visit = (key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    const f = byKey.get(key);
    if (key !== fieldKey && (!f || !f.formula)) {
      needed.add(key);
      return;
    }
    if (f?.formula) for (const dep of expressionFields(f.formula)) visit(dep);
  };
  visit(fieldKey);
  const ordered = fields.filter((f) => needed.has(f.key)).map((f) => f.key);
  return needed.has('title') ? ['title', ...ordered] : ordered;
}

export interface FormulaPreview {
  /** Valeur que le logiciel enregistrerait (moteur du noyau, conversion au type du champ comprise). */
  value: FieldValue;
  /** Résultat brut de l'expression, avant conversion. */
  raw: ExprValue;
  /** Explication quand le résultat est vide. */
  note: string | null;
}

/** Aperçu du résultat sur des valeurs d'exemple, calculé par le moteur du noyau (`applyFormulas`). */
export function previewFormula(fields: FieldDef[], fieldKey: string, sample: FieldValues, title = ''): FormulaPreview {
  const field = fields.find((f) => f.key === fieldKey);
  if (!field?.formula) return { value: null, raw: null, note: 'Ce champ n’a pas de formule.' };
  const { cycle } = formulaOrder(fields);
  if (cycle) return { value: null, raw: null, note: 'Calcul impossible : les champs calculés dépendent les uns des autres en boucle.' };
  const inputs: FieldValues = { ...sample };
  for (const f of fields) if (f.formula) delete inputs[f.key];
  const computed = applyFormulas(fields, inputs, title);
  const value = computed[fieldKey] ?? null;
  const raw = evaluateExpression(field.formula, computed, title);
  let note: string | null = null;
  if (value === null) {
    if (typeof raw === 'number' && Number.isNaN(raw)) note = 'Division par zéro : la valeur calculée est vide.';
    else if (raw === null) note = 'Une valeur utilisée est vide : la valeur calculée est vide.';
    else note = `Le résultat (${String(raw)}) n’est pas compatible avec le type du champ : la valeur calculée est vide.`;
  }
  return { value, raw, note };
}
