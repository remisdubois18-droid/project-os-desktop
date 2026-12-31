/**
 * Éditeur guidé des formules de champs calculés (UC-11) : catalogue des opérations exécutables par le
 * noyau (`core/domain/expressions.ts`), squelettes, inférence du type de résultat, diagnostics en français
 * et aperçu sur des valeurs d'exemple. Aucun code n'est exécuté : seules les opérations déclaratives du
 * contrat de méthode sont proposées, et l'aperçu utilise le moteur de calcul du noyau.
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import { isCalcOp, type CalcOp, type Expression, type FieldDef, type Scalar } from '../contracts/method';
import { conditionFields } from '../domain/conditions';
import { isIsoDate } from '../domain/dates';
import { COMPUTABLE_TYPES, applyFormulas, evaluateExpression, expressionFields } from '../domain/expressions';
import { displayValue, isEmpty } from '../domain/fields';

/** Calculs proposés, rangés par famille : c'est aussi l'ordre de la liste à l'écran. */
export const EXPRESSION_GROUPS = [
  { label: 'Valeurs', kinds: ['value', 'field'] },
  { label: 'Nombres', kinds: ['add', 'sub', 'mul', 'div', 'min', 'max', 'round', 'round_up', 'floor', 'abs', 'pow', 'count_filled'] },
  { label: 'Dates', kinds: ['days_between', 'workdays', 'add_days', 'year', 'month'] },
  { label: 'Textes', kinds: ['concat', 'left'] },
  { label: 'Choix', kinds: ['if', 'lookup', 'coalesce', 'if_error'] },
] as const;
export type ExpressionKind = (typeof EXPRESSION_GROUPS)[number]['kinds'][number];
export const EXPRESSION_KINDS: readonly ExpressionKind[] = EXPRESSION_GROUPS.flatMap((g): ExpressionKind[] => [...g.kinds]);

export const EXPRESSION_KIND_LABELS: Record<ExpressionKind, string> = {
  value: 'Valeur fixe',
  field: 'Valeur d’un champ',
  add: 'Addition',
  sub: 'Soustraction',
  mul: 'Multiplication',
  div: 'Division',
  min: 'Minimum',
  max: 'Maximum',
  round: 'Arrondi',
  days_between: 'Nombre de jours entre deux dates',
  add_days: 'Date décalée de N jours',
  concat: 'Texte assemblé',
  coalesce: 'Première valeur renseignée',
  if: 'Si… alors… sinon',
  lookup: 'Correspondance d’une option',
  abs: 'Valeur absolue',
  floor: 'Partie entière',
  round_up: 'Arrondi supérieur',
  pow: 'Puissance',
  year: 'Année d’une date',
  month: 'Mois d’une date',
  left: 'Début d’un texte',
  count_filled: 'Nombre de cases remplies',
  if_error: 'Remplacer un calcul sans résultat',
  workdays: 'Jours de travail entre deux dates',
};

export const EXPRESSION_KIND_HELP: Record<ExpressionKind, string> = {
  value: 'Un nombre, un texte, une date ou oui/non saisi une fois pour toutes.',
  field: 'La valeur d’un autre champ du même élément (ou son titre).',
  add: 'Somme des valeurs (nombres). Vide si une valeur est vide.',
  sub: 'La valeur 1 moins les suivantes (nombres).',
  mul: 'Produit des valeurs (nombres).',
  div: 'La valeur 1 divisée par les suivantes ; une division par zéro donne un résultat vide.',
  min: 'Plus petite des valeurs, ou première des dates. Vide si une valeur est vide.',
  max: 'Plus grande des valeurs, ou dernière des dates. Vide si une valeur est vide.',
  round: 'Arrondi à un nombre de décimales.',
  days_between: 'Nombre de jours de la première date à la seconde (négatif si la seconde est antérieure).',
  add_days: 'Une date à laquelle on ajoute un nombre de jours (négatif pour reculer).',
  concat: 'Les valeurs mises bout à bout sous forme de texte.',
  coalesce: 'La première valeur non vide, dans l’ordre.',
  if: 'Une valeur si la condition est remplie, une autre sinon.',
  lookup: 'Une valeur associée à chaque option d’un champ liste (ex. « Forte » → 3).',
  abs: 'Le nombre sans son signe : −5 donne 5.',
  floor: 'L’entier juste en dessous : 2,7 donne 2.',
  round_up: 'Arrondi à la valeur au-dessus : 2,1 donne 3.',
  pow: 'Un nombre multiplié par lui-même plusieurs fois : 3 puissance 2 donne 9.',
  year: 'L’année d’une date, en nombre.',
  month: 'Le mois d’une date, de 1 à 12.',
  left: 'Les premiers signes d’un texte, ou du nom d’un choix.',
  count_filled: 'Combien de ces valeurs sont remplies.',
  if_error: 'La valeur calculée ; à sa place, une autre si elle est vide ou impossible (division par zéro).',
  workdays: 'Du lundi au vendredi, sans les jours fériés de France ; le premier et le dernier jour comptent. Les congés de l’équipe ne sont pas retirés.',
};

export function expressionKind(e: Expression): ExpressionKind {
  if ('value' in e) return 'value';
  if (!('op' in e)) return 'field';
  return e.op;
}

/** Type de valeur manipulé par une expression, pour guider et contrôler la saisie. */
export type ValueKind = 'number' | 'text' | 'date' | 'boolean' | 'any';

export const VALUE_KIND_LABELS: Record<ValueKind, string> = {
  number: 'un nombre',
  text: 'un texte',
  date: 'une date',
  boolean: 'oui/non',
  any: 'une valeur',
};

/** Une valeur d'un calcul de D-1420 : son nom à l'écran, son type. `optional` : peut rester de côté. */
export interface CalcSlot {
  name: string;
  /** Sujet du message quand la valeur n'est pas du bon type. */
  what: string;
  kind: ValueKind;
  optional?: true;
}
const oneNumber: CalcSlot[] = [{ name: 'nombre', what: 'La valeur', kind: 'number' }];
const oneDate: CalcSlot[] = [{ name: 'date', what: 'La valeur', kind: 'date' }];
/** Valeurs attendues, dans l'ordre ; `count_filled` et `if_error` acceptent toute sorte de valeur. */
export const CALC_SLOTS: Record<Exclude<CalcOp, 'count_filled'>, readonly CalcSlot[]> = {
  abs: oneNumber,
  floor: oneNumber,
  round_up: [...oneNumber, { name: 'décimales', what: 'Le nombre de décimales', kind: 'number', optional: true }],
  pow: [...oneNumber, { name: 'puissance', what: 'La puissance', kind: 'number' }],
  year: oneDate,
  month: oneDate,
  left: [
    { name: 'texte', what: 'Le texte', kind: 'any' },
    { name: 'nombre de signes', what: 'Le nombre de signes', kind: 'number', optional: true },
  ],
  if_error: [
    { name: 'calcul', what: 'Le calcul', kind: 'any' },
    { name: 'à la place', what: 'La valeur de remplacement', kind: 'any' },
  ],
  workdays: [
    { name: 'date de début', what: 'La date de début', kind: 'date' },
    { name: 'date de fin', what: 'La date de fin', kind: 'date' },
    { name: 'compter les jours fériés', what: '« Compter les jours fériés »', kind: 'boolean', optional: true },
  ],
};

export interface ExpressionContext {
  /** Champ calculé édité. */
  self: FieldDef;
  /** Champs du même type (y compris `self`). */
  fields: FieldDef[];
}

/** Type de valeur fourni par un champ (le titre est un texte). */
export function fieldValueKind(key: string, fields: readonly FieldDef[]): ValueKind | null {
  if (key === 'title') return 'text';
  const f = fields.find((x) => x.key === key);
  if (!f) return null;
  switch (f.type) {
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

/** Type attendu du résultat pour un type de champ calculé. */
export function expectedKind(field: FieldDef): ValueKind {
  switch (field.type) {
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

function scalarKind(v: Scalar): ValueKind {
  if (v === null) return 'any';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'boolean') return 'boolean';
  return isIsoDate(v) ? 'date' : 'text';
}

function common(kinds: ValueKind[]): ValueKind {
  const known = [...new Set(kinds.filter((k) => k !== 'any'))];
  if (known.length === 1) return known[0]!;
  // Une date constante ou un texte se mélangent sans erreur dans un résultat texte.
  if (known.length === 2 && known.includes('date') && known.includes('text')) return 'text';
  return 'any';
}

/** « Minimum » et « Maximum » portent sur des dates dès que l'une de leurs valeurs en est une. */
const comparesDates = (args: readonly Expression[], fields: readonly FieldDef[]): boolean => args.some((a) => resultKind(a, fields) === 'date');

/** Type de résultat d'une expression (inférence statique, prudente). */
export function resultKind(e: Expression, fields: readonly FieldDef[]): ValueKind {
  if ('value' in e) return scalarKind(e.value);
  if (!('op' in e)) return fieldValueKind(e.field, fields) ?? 'any';
  switch (e.op) {
    case 'add':
    case 'sub':
    case 'mul':
    case 'div':
    case 'round':
    case 'days_between':
    case 'abs':
    case 'floor':
    case 'round_up':
    case 'pow':
    case 'year':
    case 'month':
    case 'count_filled':
    case 'workdays':
      return 'number';
    case 'min':
    case 'max':
      return comparesDates(e.args, fields) ? 'date' : 'number';
    case 'add_days':
      return 'date';
    case 'concat':
    case 'left':
      return 'text';
    case 'coalesce':
    case 'if_error':
      return common(e.args.map((a) => resultKind(a, fields)));
    case 'if':
      return common([resultKind(e.then, fields), resultKind(e.else, fields)]);
    case 'lookup':
      return common([...Object.values(e.table), ...(e.default !== undefined ? [e.default] : [])].map(scalarKind));
  }
}

function firstField(fields: readonly FieldDef[], kind: ValueKind, exclude: string, skip = 0): Expression | null {
  const candidates = fields.filter((f) => f.key !== exclude && (kind === 'any' || fieldValueKind(f.key, fields) === kind));
  const f = candidates[skip] ?? candidates[0];
  return f ? { field: f.key } : null;
}

function constantFor(kind: ValueKind): Expression {
  switch (kind) {
    case 'number':
      return { value: 0 };
    case 'boolean':
      return { value: true };
    case 'date':
      return { value: '2026-01-01' };
    default:
      return { value: '' };
  }
}

/** Opérande par défaut d'un emplacement : un champ du bon type s'il en existe, sinon une constante. */
export function defaultOperand(kind: ValueKind, ctx: ExpressionContext, skip = 0): Expression {
  return firstField(ctx.fields, kind, ctx.self.key, skip) ?? constantFor(kind === 'any' ? expectedKind(ctx.self) : kind);
}

/**
 * Squelette d'une opération. Les opérandes existants de `previous` sont repris quand c'est possible
 * (changer « Addition » en « Multiplication » garde les deux opérandes).
 */
export function skeleton(kind: ExpressionKind, ctx: ExpressionContext, previous?: Expression): Expression {
  const prevArgs: Expression[] = previous
    ? 'value' in previous || !('op' in previous)
      ? [previous]
      : 'args' in previous
        ? previous.args
        : previous.op === 'round'
          ? [previous.arg]
          : previous.op === 'days_between'
            ? [previous.from, previous.to]
            : previous.op === 'add_days'
              ? [previous.date, previous.days]
              : previous.op === 'if'
                ? [previous.then, previous.else]
                : []
    : [];
  const arg = (i: number, kind: ValueKind) => {
    const p = prevArgs[i];
    return p && (kind === 'any' || resultKind(p, ctx.fields) === kind || resultKind(p, ctx.fields) === 'any') ? p : defaultOperand(kind, ctx, i);
  };
  switch (kind) {
    case 'value':
      return constantFor(expectedKind(ctx.self));
    case 'field':
      return defaultOperand(expectedKind(ctx.self), ctx);
    case 'add':
    case 'sub':
    case 'mul':
    case 'div':
    case 'min':
    case 'max': {
      const operand: ValueKind = (kind === 'min' || kind === 'max') && expectedKind(ctx.self) === 'date' ? 'date' : 'number';
      return { op: kind, args: [arg(0, operand), arg(1, operand)] };
    }
    case 'round':
      return { op: 'round', arg: arg(0, 'number'), digits: 0 };
    case 'days_between':
      return { op: 'days_between', from: arg(0, 'date'), to: arg(1, 'date') };
    case 'add_days':
      return { op: 'add_days', date: arg(0, 'date'), days: arg(1, 'number') };
    case 'concat':
      return { op: 'concat', args: [arg(0, 'any'), { value: ' ' }, arg(1, 'any')] };
    case 'coalesce':
      return { op: 'coalesce', args: [arg(0, 'any'), constantFor(expectedKind(ctx.self))] };
    case 'if': {
      const f = ctx.fields.find((x) => x.key !== ctx.self.key && !x.formula) ?? ctx.fields.find((x) => x.key !== ctx.self.key);
      return {
        op: 'if',
        condition: { op: 'filled', field: f?.key ?? 'title' },
        then: arg(0, expectedKind(ctx.self)),
        else: constantFor(expectedKind(ctx.self)),
      };
    }
    case 'lookup': {
      const enumField = ctx.fields.find((x) => x.type === 'enum' && x.key !== ctx.self.key);
      const table: Record<string, Scalar> = {};
      for (const o of enumField?.options ?? []) table[o.key] = expectedKind(ctx.self) === 'number' ? 0 : o.label;
      return { op: 'lookup', field: enumField?.key ?? '', table };
    }
    case 'count_filled':
      return { op: kind, args: [arg(0, 'any'), arg(1, 'any')] };
    case 'pow':
      return { op: kind, args: [arg(0, 'number'), prevArgs[1] ? arg(1, 'number') : { value: 2 }] };
    case 'round_up':
      return { op: kind, args: [arg(0, 'number'), { value: 0 }] };
    case 'left':
      return { op: kind, args: [previous ? arg(0, 'any') : defaultOperand('text', ctx), { value: 3 }] };
    case 'if_error':
      return { op: kind, args: [arg(0, 'any'), constantFor(expectedKind(ctx.self))] };
    case 'workdays':
      return { op: kind, args: [arg(0, 'date'), arg(1, 'date')] };
    default:
      return { op: kind, args: [arg(0, CALC_SLOTS[kind][0]!.kind)] };
  }
}

/** Formule initiale proposée quand un champ devient calculé. */
export function initialFormula(ctx: ExpressionContext): Expression {
  const kind = expectedKind(ctx.self);
  if (kind === 'number') {
    const n = ctx.fields.filter((f) => f.key !== ctx.self.key && f.type === 'number');
    if (n.length >= 2) return skeleton('add', ctx);
    const d = ctx.fields.filter((f) => f.key !== ctx.self.key && f.type === 'date');
    if (d.length >= 2) return skeleton('days_between', ctx);
  }
  return skeleton('field', ctx);
}

/* ------------------------------------------------------------------ Diagnostics */

export interface ExpressionIssue extends Issue {
  severity: 'error' | 'warning';
}

function label(key: string, fields: readonly FieldDef[]): string {
  if (key === 'title') return 'Titre';
  return fields.find((f) => f.key === key)?.label ?? key;
}

function describeOperand(e: Expression, fields: readonly FieldDef[]): string {
  if ('value' in e) return e.value === null ? 'la valeur vide' : `la valeur « ${String(e.value)} »`;
  if (!('op' in e)) return `« ${label(e.field, fields)} »`;
  return `le résultat de « ${EXPRESSION_KIND_LABELS[e.op]} »`;
}

/**
 * Diagnostics immédiats d'une formule, en français. Les erreurs rendent le résultat toujours vide ou
 * incohérent ; les avertissements signalent un cas probable d'oubli. `path` est relatif à la formule
 * (`args[1]`, `then`…), pour situer l'élément dans l'éditeur.
 */
export function checkExpression(formula: Expression, ctx: ExpressionContext): ExpressionIssue[] {
  const issues: ExpressionIssue[] = [];
  const { fields, self } = ctx;
  const known = (k: string) => k === 'title' || fields.some((f) => f.key === k);

  const expectOperand = (e: Expression, kind: ValueKind, path: string, what: string) => {
    const got = resultKind(e, fields);
    if (kind !== 'any' && got !== 'any' && got !== kind) {
      issues.push({
        severity: 'error',
        path,
        message: `${what} doit être ${VALUE_KIND_LABELS[kind]} : ${describeOperand(e, fields)} est ${VALUE_KIND_LABELS[got]}.`,
      });
    }
  };

  // Combien de SIERREUR entourent l'endroit lu.
  let planned = 0;
  const visit = (e: Expression, path: string) => {
    const at = (p: string) => (path ? `${path}.${p}` : p);
    if ('value' in e) return;
    if (!('op' in e)) {
      if (e.field === self.key) issues.push({ severity: 'error', path, message: `Le champ « ${self.label} » ne peut pas se calculer à partir de lui-même.` });
      else if (!known(e.field)) issues.push({ severity: 'error', path, message: `Champ inconnu : « ${e.field} ». Choisissez un champ du même type d’élément.` });
      return;
    }
    const name = EXPRESSION_KIND_LABELS[e.op];
    if (isCalcOp(e.op) && 'args' in e) {
      const slots = e.op === 'count_filled' ? [] : CALC_SLOTS[e.op];
      e.args.forEach((a, i) => {
        if (slots[i]) expectOperand(a, slots[i].kind, at(`args[${i}]`), `${slots[i].what} de « ${name} »`);
        // SIERREUR dit quoi mettre quand son calcul est impossible : une division par zéro y est prévue.
        const covered = e.op === 'if_error' && i === 0;
        if (covered) planned += 1;
        visit(a, at(`args[${i}]`));
        if (covered) planned -= 1;
      });
      return;
    }
    switch (e.op) {
      case 'add':
      case 'sub':
      case 'mul':
      case 'div':
      case 'min':
      case 'max':
        if (e.args.length < 2 && e.op !== 'min' && e.op !== 'max') {
          issues.push({ severity: 'warning', path, message: `« ${name} » n’a qu’une valeur : ajoutez-en une seconde.` });
        }
        const operand: ValueKind = (e.op === 'min' || e.op === 'max') && comparesDates(e.args, fields) ? 'date' : 'number';
        e.args.forEach((a, i) => {
          expectOperand(a, operand, at(`args[${i}]`), `La valeur ${i + 1} de « ${name} »`);
          if (planned > 0) {
            // Rien à signaler.
          } else if (e.op === 'div' && i > 0 && 'value' in a && a.value === 0) {
            issues.push({ severity: 'error', path: at(`args[${i}]`), message: 'Division par zéro : le résultat serait toujours vide.' });
          } else if (e.op === 'div' && i > 0 && !('value' in a)) {
            // Chantier G : un diviseur variable peut valoir 0 ; signalé sans bloquer (résultat vide dans ce cas).
            issues.push({ severity: 'warning', path: at(`args[${i}]`), message: 'Division par zéro possible : si ce diviseur vaut 0, le résultat est vide.' });
          }
          visit(a, at(`args[${i}]`));
        });
        return;
      case 'concat':
      case 'coalesce':
        if (e.args.length === 0) issues.push({ severity: 'error', path, message: `« ${name} » demande au moins une valeur.` });
        e.args.forEach((a, i) => visit(a, at(`args[${i}]`)));
        return;
      case 'round':
        expectOperand(e.arg, 'number', at('arg'), 'La valeur à arrondir');
        visit(e.arg, at('arg'));
        return;
      case 'days_between':
        expectOperand(e.from, 'date', at('from'), 'La date de départ');
        expectOperand(e.to, 'date', at('to'), 'La date d’arrivée');
        visit(e.from, at('from'));
        visit(e.to, at('to'));
        return;
      case 'add_days':
        expectOperand(e.date, 'date', at('date'), 'La date à décaler');
        expectOperand(e.days, 'number', at('days'), 'Le nombre de jours');
        visit(e.date, at('date'));
        visit(e.days, at('days'));
        return;
      case 'if':
        for (const f of conditionFields(e.condition)) {
          if (!known(f) && f !== 'state') issues.push({ severity: 'error', path: at('condition'), message: `La condition utilise un champ inconnu : « ${f} ».` });
          if (f === 'state') {
            issues.push({ severity: 'warning', path: at('condition'), message: 'Le statut n’est pas connu lors du calcul : une condition sur le statut est toujours évaluée comme vide.' });
          }
        }
        visit(e.then, at('then'));
        visit(e.else, at('else'));
        return;
      case 'lookup': {
        const target = fields.find((f) => f.key === e.field);
        if (!target) {
          issues.push({ severity: 'error', path, message: 'Choisissez le champ liste dont les options sont converties.' });
          return;
        }
        if (target.type !== 'enum') {
          issues.push({ severity: 'error', path, message: `« ${target.label} » n’est pas un champ liste à un choix : la correspondance est impossible.` });
          return;
        }
        const missing = (target.options ?? []).filter((o) => !Object.prototype.hasOwnProperty.call(e.table, o.key));
        if (missing.length > 0 && e.default === undefined) {
          issues.push({
            severity: 'warning',
            path,
            message: `Sans correspondance pour ${missing.map((o) => `« ${o.label} »`).join(', ')} et sans valeur par défaut, le résultat sera vide pour ces options.`,
          });
        }
        return;
      }
    }
  };
  visit(formula, '');

  if (!COMPUTABLE_TYPES.includes(self.type)) {
    issues.push({ severity: 'error', path: '', message: `Un champ de type « ${self.type} » ne peut pas être calculé.` });
  } else {
    const got = resultKind(formula, fields);
    const want = expectedKind(self);
    const compatible = got === 'any' || got === want || want === 'text' || (want === 'date' && got === 'text' && 'value' in formula && isIsoDate(formula.value));
    if (!compatible) {
      issues.push({
        severity: 'error',
        path: '',
        message: `Le champ « ${self.label} » attend ${VALUE_KIND_LABELS[want]}, mais la formule donne ${VALUE_KIND_LABELS[got]} : le résultat serait toujours vide.`,
      });
    }
    if (self.type === 'enum') {
      const options = new Set((self.options ?? []).map((o) => o.key));
      const constants: Scalar[] = [];
      const collect = (e: Expression) => {
        if ('value' in e) constants.push(e.value);
        else if ('op' in e && e.op === 'if') {
          collect(e.then);
          collect(e.else);
        } else if ('op' in e && e.op === 'lookup') constants.push(...Object.values(e.table), ...(e.default !== undefined ? [e.default] : []));
        else if ('op' in e && (e.op === 'coalesce' || e.op === 'if_error')) e.args.forEach(collect);
      };
      collect(formula);
      for (const c of constants) {
        if (typeof c === 'string' && c !== '' && !options.has(c)) {
          issues.push({ severity: 'error', path: '', message: `« ${c} » n’est pas une option de « ${self.label} » : ce résultat serait vide.` });
        }
      }
    }
  }
  return issues;
}

/* ------------------------------------------------------------------ Aperçu */

export interface FormulaPreview {
  /** Valeur calculée, convertie comme le fera le noyau à l'enregistrement. */
  value: FieldValue;
  /** Valeur affichée (format français). */
  display: string;
  /** Explication si le résultat est vide. */
  explanation: string | null;
  /** Champs saisissables dont dépend la formule (directement ou via d'autres champs calculés). */
  inputs: FieldDef[];
}

/** Champs d'entrée (non calculés) dont dépend la formule, dans l'ordre des champs du type. */
export function formulaInputs(formula: Expression, ctx: ExpressionContext): FieldDef[] {
  const needed = new Set<string>();
  const walk = (keys: string[], seen: Set<string>) => {
    for (const k of keys) {
      if (seen.has(k)) continue;
      seen.add(k);
      const f = ctx.fields.find((x) => x.key === k);
      if (f?.formula && f.key !== ctx.self.key) walk(expressionFields(f.formula), seen);
      else if (f && f.key !== ctx.self.key) needed.add(k);
    }
  };
  walk(expressionFields(formula), new Set());
  return ctx.fields.filter((f) => needed.has(f.key));
}

/**
 * Calcule la formule sur des valeurs d'exemple avec le moteur du noyau (`applyFormulas`), exactement
 * comme à l'enregistrement d'un élément.
 */
export function previewFormula(formula: Expression, ctx: ExpressionContext, sample: FieldValues, title = 'Exemple'): FormulaPreview {
  const fields = ctx.fields.map((f) => (f.key === ctx.self.key ? { ...f, formula } : f));
  const self = fields.find((f) => f.key === ctx.self.key)!;
  const inputs = formulaInputs(formula, { self, fields });
  let value: FieldValue = null;
  try {
    value = applyFormulas(fields, sample, title)[self.key] ?? null;
  } catch {
    value = null;
  }
  let explanation: string | null = null;
  if (value === null) {
    const empty = inputs.filter((f) => isEmpty(sample[f.key]));
    if (empty.length > 0) {
      explanation = `Résultat vide : ${empty.map((f) => `« ${f.label} »`).join(', ')} ${empty.length > 1 ? 'ne sont pas renseignés' : 'n’est pas renseigné'} dans l’exemple.`;
    } else {
      const raw = evaluateExpression(formula, sample, title);
      explanation =
        raw === null || (typeof raw === 'number' && !Number.isFinite(raw))
          ? 'Résultat vide : le calcul n’aboutit pas avec ces valeurs (division par zéro, date invalide ou option sans correspondance).'
          : `Résultat vide : la valeur calculée (${String(raw)}) n’est pas compatible avec un champ de type « ${ctx.self.type} ».`;
    }
  }
  return { value, display: displayValue(self, value), explanation, inputs };
}
