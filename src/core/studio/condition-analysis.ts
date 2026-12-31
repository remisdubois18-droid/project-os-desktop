/**
 * Analyse statique des conditions déclaratives (UC-12) : détecte les conditions qui ne peuvent
 * jamais être vraies pour un type d'objet donné (champ absent, valeur hors options, type de valeur
 * incompatible, bornes hors limites, contradictions évidentes au sein d'un « et »).
 *
 * L'analyse est volontairement prudente : elle ne signale que les impossibilités certaines.
 * Une condition signalée « possible » peut malgré tout échouer à l'exécution.
 */
import type { Condition, FieldDef, Scalar, WorkflowStateDef } from '../contracts/method';
import { conditionFields, plainCondition } from '../domain/conditions';
import { isListField } from '../domain/fields';
import { joinReasons } from '../domain/text';
import { expressionConditions } from '../domain/expression-value';
import { calcRefusal } from './formula-text';

export interface ConditionScope {
  /** Libellé du type analysé (messages). */
  typeLabel: string;
  /** Champs du type analysé. */
  fields: FieldDef[];
  /** États du workflow (pour les conditions sur `state`). */
  states: WorkflowStateDef[];
  /** État de départ de la transition : la valeur de `state` au moment de l'évaluation. */
  fromState: string | null;
}

/** Contraintes cumulées sur un champ dans une conjonction. */
interface FieldConstraints {
  filled: boolean;
  empty: boolean;
  eq: Scalar[];
  neq: Scalar[];
  inSets: Scalar[][];
  lower: { value: number | string; strict: boolean }[];
  upper: { value: number | string; strict: boolean }[];
}

function fieldLabel(field: string, scope: ConditionScope): string {
  if (field === 'title') return 'Titre';
  if (field === 'state') return 'Statut';
  return scope.fields.find((f) => f.key === field)?.label ?? field;
}

function showValue(value: Scalar, field: string, scope: ConditionScope): string {
  if (value === null) return 'vide';
  if (field === 'state' && typeof value === 'string') return scope.states.find((s) => s.key === value)?.label ?? value;
  const def = scope.fields.find((f) => f.key === field);
  if (def?.options && typeof value === 'string') return def.options.find((o) => o.key === value)?.label ?? value;
  return String(value);
}

type ValueKind = 'text' | 'number' | 'boolean' | 'list' | 'state';

function kindOf(field: string, scope: ConditionScope): ValueKind | null {
  if (field === 'title') return 'text';
  if (field === 'state') return 'state';
  const def = scope.fields.find((f) => f.key === field);
  if (!def) return null;
  switch (def.type) {
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'multienum':
    case 'people':
    case 'references':
    case 'file':
      return 'list';
    default:
      return 'text';
  }
}

/** Valeurs possibles d'un champ à options (ou d'un état), sinon `null` (domaine ouvert). */
function domainOf(field: string, scope: ConditionScope): string[] | null {
  if (field === 'state') return scope.states.map((s) => s.key);
  const def = scope.fields.find((f) => f.key === field);
  if (def && (def.type === 'enum' || def.type === 'multienum')) return (def.options ?? []).map((o) => o.key);
  return null;
}

/** Vérifie qu'une valeur comparée est compatible avec le champ (hors `null`, qui signifie « vide »). */
function valueProblem(field: string, value: Scalar, scope: ConditionScope, ordered: boolean): string | null {
  if (value === null) return null;
  const kind = kindOf(field, scope);
  const label = fieldLabel(field, scope);
  if (kind === null) return null;
  if (ordered) {
    if (kind === 'boolean' || kind === 'list' || kind === 'state') return `« ${label} » ne peut pas être comparé par ordre de grandeur.`;
    if (kind === 'number' && typeof value !== 'number') return `« ${label} » est un nombre : la valeur « ${String(value)} » ne peut pas être comparée.`;
    if (kind === 'text' && typeof value !== 'string') return `« ${label} » est un texte : la valeur ${String(value)} ne peut pas être comparée.`;
    return null;
  }
  if (kind === 'number' && typeof value !== 'number') return `« ${label} » est un nombre : il ne peut jamais valoir « ${String(value)} ».`;
  if (kind === 'boolean' && typeof value !== 'boolean') return `« ${label} » est une réponse Oui ou Non : elle ne peut jamais valoir « ${String(value)} ».`;
  if ((kind === 'text' || kind === 'list' || kind === 'state') && typeof value !== 'string') {
    return `« ${label} » ne peut jamais valoir ${String(value)}.`;
  }
  const domain = domainOf(field, scope);
  if (domain && typeof value === 'string' && !domain.includes(value)) {
    return field === 'state'
      ? `Le statut « ${value} » n’existe pas dans les statuts.`
      : `« ${label} » ne propose pas l’option « ${value} ».`;
  }
  return null;
}

/** Conditions simples d'une condition, dans l'ordre d'écriture. */
function leaves(c: Condition): Condition[] {
  if (c.op === 'all' || c.op === 'any') return c.conditions.flatMap(leaves);
  // Un calcul comparé peut contenir des « Si… » : leurs conditions citent aussi des choix.
  if (c.op === 'compare') return [c.left, c.right].flatMap(expressionConditions).flatMap(leaves);
  return c.op === 'not' ? leaves(c.condition) : [c];
}

/** Statut ou choix cité et absent de la méthode ; `words` : « le statut « bloquee » », « le choix « rouge » de « Couleur » ». */
export interface GoneValue {
  field: string;
  value: string;
  words: string;
}
export function goneValues(condition: Condition, scope: Pick<ConditionScope, 'fields' | 'states'>): GoneValue[] {
  return leaves(condition).flatMap((c) => {
    if (c.op === 'filled' || c.op === 'linked' || !('field' in c) || 'otherField' in c) return [];
    const s: ConditionScope = { ...scope, typeLabel: '', fromState: null };
    const domain = domainOf(c.field, s);
    if (!domain) return [];
    return (c.op === 'in' ? c.values : 'value' in c ? [c.value] : [])
      // Une valeur vide n'est pas une valeur retirée : rien n'est encore choisi.
      .filter((v): v is string => typeof v === 'string' && v !== '' && !domain.includes(v))
      .map((value) => ({ field: c.field, value, words: c.field === 'state' ? `le statut « ${value} »` : `le choix « ${value} » de « ${fieldLabel(c.field, s)} »` }));
  });
}

/** Champs cités et absents de la liste donnée. */
export function unknownFields(condition: Condition, fields: readonly FieldDef[]): string[] {
  const known = (key: string) => key === 'title' || key === 'state' || fields.some((f) => f.key === key);
  return conditionFields(condition).filter((k) => !known(k));
}

function cmp(a: number | string, b: number | string): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

function emptyConstraints(): FieldConstraints {
  return { filled: false, empty: false, eq: [], neq: [], inSets: [], lower: [], upper: [] };
}

/** Vérifie la cohérence des contraintes cumulées sur un champ. */
function contradiction(field: string, c: FieldConstraints, scope: ConditionScope): string | null {
  const label = fieldLabel(field, scope);
  const def = scope.fields.find((f) => f.key === field);
  const isList = !!def && isListField(def);
  const eqValues = c.eq.filter((v) => v !== null);
  const wantsEmpty = c.empty || c.eq.some((v) => v === null);
  if (wantsEmpty && (c.filled || eqValues.length > 0 || c.lower.length > 0 || c.upper.length > 0)) {
    return `« ${label} » ne peut pas être à la fois vide et renseigné.`;
  }
  if (!isList) {
    const distinct = [...new Set(eqValues.map((v) => JSON.stringify(v)))];
    if (distinct.length > 1) {
      return `« ${label} » ne peut pas valoir à la fois ${eqValues.map((v) => showValue(v, field, scope)).join(' et ')}.`;
    }
    const eq = eqValues[0];
    if (eq !== undefined) {
      if (c.neq.some((v) => v === eq)) return `« ${label} » ne peut pas être à la fois égal et différent de ${showValue(eq, field, scope)}.`;
      for (const set of c.inSets) {
        if (!set.includes(eq)) return `« ${label} » doit valoir ${showValue(eq, field, scope)}, qui ne fait pas partie des valeurs attendues.`;
      }
    }
    if (c.inSets.length > 1) {
      const [first, ...rest] = c.inSets;
      const common = (first ?? []).filter((v) => rest.every((s) => s.includes(v)));
      if (common.length === 0) return `« ${label} » doit appartenir à des listes de valeurs sans élément commun.`;
    }
  }
  // Bornes : plus grande borne inférieure contre plus petite borne supérieure.
  const typed = [...c.lower, ...c.upper].map((b) => typeof b.value);
  if (new Set(typed).size <= 1) {
    for (const lo of c.lower) {
      for (const hi of c.upper) {
        const d = cmp(lo.value, hi.value);
        if (d > 0 || (d === 0 && (lo.strict || hi.strict))) {
          return `« ${label} » ne peut pas être à la fois ${lo.strict ? '>' : '≥'} ${String(lo.value)} et ${hi.strict ? '<' : '≤'} ${String(hi.value)}.`;
        }
      }
    }
    if (eqValues.length === 1 && !isList) {
      const v = eqValues[0]!;
      if (typeof v === 'number' || typeof v === 'string') {
        for (const lo of c.lower) {
          const d = cmp(v, lo.value);
          if (typeof v === typeof lo.value && (d < 0 || (d === 0 && lo.strict))) return `« ${label} » doit valoir ${String(v)}, ce qui contredit la borne ${lo.strict ? '>' : '≥'} ${String(lo.value)}.`;
        }
        for (const hi of c.upper) {
          const d = cmp(v, hi.value);
          if (typeof v === typeof hi.value && (d > 0 || (d === 0 && hi.strict))) return `« ${label} » doit valoir ${String(v)}, ce qui contredit la borne ${hi.strict ? '<' : '≤'} ${String(hi.value)}.`;
        }
      }
    }
  }
  // Bornes déclarées par le champ numérique (min / max).
  if (def?.type === 'number') {
    for (const lo of c.lower) {
      if (typeof lo.value === 'number' && def.max !== undefined && (lo.value > def.max || (lo.value === def.max && lo.strict))) {
        return `« ${label} » ne dépasse jamais ${def.max} (maximum du champ) : la condition ${lo.strict ? '>' : '≥'} ${lo.value} est impossible.`;
      }
    }
    for (const hi of c.upper) {
      if (typeof hi.value === 'number' && def.min !== undefined && (hi.value < def.min || (hi.value === def.min && hi.strict))) {
        return `« ${label} » ne descend jamais sous ${def.min} (minimum du champ) : la condition ${hi.strict ? '<' : '≤'} ${hi.value} est impossible.`;
      }
    }
    for (const v of eqValues) {
      if (typeof v === 'number' && ((def.min !== undefined && v < def.min) || (def.max !== undefined && v > def.max))) {
        return `« ${label} » ne peut pas valoir ${v} (hors des bornes du champ).`;
      }
    }
  }
  return null;
}

/**
 * Explique pourquoi un ensemble de conditions (toutes requises) ne peut jamais être vrai
 * pour le type et l'état de départ décrits par `scope`. Retourne une liste vide si rien
 * d'impossible n'est démontré.
 */
export function impossibleReasons(conditions: Condition[] | undefined, scope: ConditionScope): string[] {
  if (!conditions || conditions.length === 0) return [];
  const reasons: string[] = [];
  const constraints = new Map<string, FieldConstraints>();
  const get = (field: string) => {
    let c = constraints.get(field);
    if (!c) constraints.set(field, (c = emptyConstraints()));
    return c;
  };
  const known = (field: string) => field === 'title' || field === 'state' || scope.fields.some((f) => f.key === field);

  const visit = (cond: Condition): void => {
    switch (cond.op) {
      case 'all':
        cond.conditions.forEach(visit);
        return;
      case 'any': {
        const branches = cond.conditions.map((c) => impossibleReasons([c], scope));
        if (branches.every((b) => b.length > 0)) {
          reasons.push(`Aucune des alternatives (« ou ») ne peut être remplie : ${joinReasons(branches.map((b) => b[0]!))}`);
        }
        return;
      }
      case 'not': {
        const inner = cond.condition;
        if (inner.op === 'filled') {
          if (!known(inner.field)) return; // champ absent : toujours vide, « non renseigné » est vrai
          if (inner.field === 'title') reasons.push('Le titre est toujours renseigné : la condition « Titre non renseigné » est impossible.');
          else if (inner.field === 'state' && scope.fromState !== null) reasons.push('Le statut est toujours renseigné lors d’une transition.');
          else get(inner.field).empty = true;
        }
        return;
      }
      case 'compare': {
        const plain = plainCondition(cond);
        if (plain) return visit(plain);
        // La valeur d'un calcul n'est pas jugée d'avance : seulement les champs qu'il lit et la sorte de ce qu'il compare.
        const gone = conditionFields(cond).find((f) => !known(f));
        const refused = gone === undefined ? calcRefusal(cond, scope.fields) : `Le champ « ${gone} » n’existe pas pour le type « ${scope.typeLabel} » : la comparaison est toujours fausse.`;
        if (refused) reasons.push(refused);
        return;
      }
      case 'filled':
        if (!known(cond.field)) {
          reasons.push(`Le champ « ${cond.field} » n’existe pas pour le type « ${scope.typeLabel} » : il ne sera jamais renseigné.`);
          return;
        }
        get(cond.field).filled = true;
        return;
      case 'eq':
      case 'neq':
      case 'gt':
      case 'gte':
      case 'lt':
      case 'lte': {
        const ordered = cond.op !== 'eq' && cond.op !== 'neq';
        if ('otherField' in cond) {
          // Comparaison entre deux champs : toujours fausse si l'un des deux est vide.
          for (const f of [cond.field, cond.otherField]) {
            if (!known(f)) {
              reasons.push(`Le champ « ${f} » n’existe pas pour le type « ${scope.typeLabel} » : la comparaison est toujours fausse.`);
              return;
            }
          }
          const a = fieldLabel(cond.field, scope);
          const b = fieldLabel(cond.otherField, scope);
          if (cond.field === cond.otherField && ['neq', 'gt', 'lt'].includes(cond.op)) {
            reasons.push(`« ${a} » ne peut pas être comparé strictement à lui-même.`);
            return;
          }
          const ka = kindOf(cond.field, scope);
          const kb = kindOf(cond.otherField, scope);
          if (ordered && (ka !== kb || ka === 'boolean' || ka === 'list' || ka === 'state')) {
            reasons.push(`« ${a} » et « ${b} » ne peuvent pas être comparés par ordre de grandeur.`);
            return;
          }
          if (cond.field !== 'title' && cond.field !== 'state') get(cond.field).filled = true;
          if (cond.otherField !== 'title' && cond.otherField !== 'state') get(cond.otherField).filled = true;
          return;
        }
        if (!known(cond.field)) {
          // Un champ absent est toujours vide : seuls « = vide » et « ≠ valeur » peuvent être vrais.
          const alwaysTrue = (cond.op === 'eq' && cond.value === null) || (cond.op === 'neq' && cond.value !== null);
          if (!alwaysTrue) {
            reasons.push(`Le champ « ${cond.field} » n’existe pas pour le type « ${scope.typeLabel} ».`);
          }
          return;
        }
        if (cond.op !== 'neq') {
          const problem = valueProblem(cond.field, cond.value, scope, ordered);
          if (problem) {
            reasons.push(problem);
            return;
          }
        }
        const c = get(cond.field);
        if (cond.op === 'eq') c.eq.push(cond.value);
        else if (cond.op === 'neq') {
          if (cond.value === null) c.filled = true;
          else c.neq.push(cond.value);
        }
        else if (cond.value === null) reasons.push(`« ${fieldLabel(cond.field, scope)} » ne peut pas être comparé à une valeur vide.`);
        else if (cond.op === 'gt' || cond.op === 'gte') c.lower.push({ value: cond.value as number | string, strict: cond.op === 'gt' });
        else c.upper.push({ value: cond.value as number | string, strict: cond.op === 'lt' });
        return;
      }
      case 'in': {
        if (!known(cond.field)) {
          if (!cond.values.includes(null)) reasons.push(`Le champ « ${cond.field} » n’existe pas pour le type « ${scope.typeLabel} ».`);
          return;
        }
        const possible = cond.values.filter((v) => valueProblem(cond.field, v, scope, false) === null);
        if (possible.length === 0) {
          reasons.push(
            cond.values.length === 0
              ? `La liste de valeurs attendues pour « ${fieldLabel(cond.field, scope)} » est vide.`
              : `Aucune des valeurs attendues pour « ${fieldLabel(cond.field, scope)} » n’est possible.`,
          );
          return;
        }
        get(cond.field).inSets.push(possible);
        return;
      }
    }
  };
  conditions.forEach(visit);

  // Le statut vaut l'état de départ au moment de la transition.
  if (scope.fromState !== null) {
    const c = constraints.get('state');
    if (c) {
      c.eq.push(scope.fromState);
      const r = contradiction('state', c, scope);
      if (r) reasons.push(`Au départ de « ${showValue(scope.fromState, 'state', scope)} », ${lowerFirst(r)}`);
      constraints.delete('state');
    }
  }
  for (const [field, c] of constraints) {
    const r = contradiction(field, c, scope);
    if (r) reasons.push(r);
  }
  return reasons;
}

function lowerFirst(s: string): string {
  return s.length > 0 && s[0] !== '«' ? s[0]!.toLowerCase() + s.slice(1) : s;
}
