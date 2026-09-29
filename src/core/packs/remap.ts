/**
 * Remappage des clés de champs citées par un élément inséré (ADR G-2, revue A3L-12) : conditions (`field`,
 * `otherField`, conditions imbriquées) et formules (`field`, `lookup.field`, conditions des `if`). Aucune aide du
 * Studio ne le fait ; fonctions pures, proposables ensuite à la coordination.
 *
 * Choix d'un champ cible pour chaque champ du pack (`planFields`) : **réutilisation** d'un champ du type cible de même
 * clé et de même nature (même type, options du pack toutes présentes, même type référencé), sinon **copie** sous une
 * clé nouvelle (`newField`, donc `uniqueFieldKey`). Rien d'existant n'est modifié.
 */
import type { Condition, Expression, FieldDef, ObjectTypeDef, TransitionDef, WorkflowDef } from '../contracts/method';
import { conditionFields } from '../domain/conditions';
import { expressionFields } from '../domain/expressions';
import { newField } from '../studio/editing';
import { formulaInputs } from '../studio/expression-editing';

/** Pseudo-champs des conditions, jamais remappés : titre et statut. */
const PSEUDO_FIELDS = new Set(['title', 'state']);
/**
 * `category` (catégorie de l'état) est un pseudo-champ **seulement s'il n'existe pas de vrai champ de cette clé**
 * (règle du noyau, `domain/conditions.ts`) : un champ `category` du pack figure dans la table et est remappé.
 */
const CATEGORY = 'category';

export type KeyMap = ReadonlyMap<string, string>;
const mapKey = (k: string, map: KeyMap) => (PSEUDO_FIELDS.has(k) ? k : map.get(k) ?? k);

export function remapCondition(c: Condition, map: KeyMap): Condition {
  switch (c.op) {
    case 'all':
    case 'any':
      return { ...c, conditions: c.conditions.map((x) => remapCondition(x, map)) };
    case 'not':
      return { ...c, condition: remapCondition(c.condition, map) };
    default:
      return 'otherField' in c ? { ...c, field: mapKey(c.field, map), otherField: mapKey(c.otherField, map) } : { ...c, field: mapKey(c.field, map) };
  }
}

export function remapExpression(e: Expression, map: KeyMap): Expression {
  if ('value' in e) return e;
  if (!('op' in e)) return { field: mapKey(e.field, map) };
  switch (e.op) {
    case 'round':
      return { ...e, arg: remapExpression(e.arg, map) };
    case 'days_between':
      return { ...e, from: remapExpression(e.from, map), to: remapExpression(e.to, map) };
    case 'add_days':
      return { ...e, date: remapExpression(e.date, map), days: remapExpression(e.days, map) };
    case 'if':
      return { ...e, condition: remapCondition(e.condition, map), then: remapExpression(e.then, map), else: remapExpression(e.else, map) };
    case 'lookup':
      return { ...e, field: mapKey(e.field, map) };
    default:
      return { ...e, args: e.args.map((a) => remapExpression(a, map)) };
  }
}

export function remapField(f: FieldDef, map: KeyMap): FieldDef {
  const next: FieldDef = { ...f, key: map.get(f.key) ?? f.key };
  if (f.formula) next.formula = remapExpression(f.formula, map);
  return next;
}

export function remapWorkflow(w: WorkflowDef, map: KeyMap): WorkflowDef {
  if (!w.transitions) return w;
  return { ...w, transitions: w.transitions.map((t) => remapTransition(t, map)) };
}

export function remapTransition(t: TransitionDef, map: KeyMap): TransitionDef {
  return t.conditions ? { ...t, conditions: t.conditions.map((c) => remapCondition(c, map)) } : t;
}

/* ------------------------------------------------------------------------ Champs supposés */

/**
 * Clés de champs citées par les conditions d'un workflow (pseudo-champs exclus). `fields` : champs disponibles ;
 * `category` n'est une clé de champ que si l'un d'eux porte cette clé (règle du noyau).
 */
export function workflowFieldKeys(w: WorkflowDef, fields: readonly FieldDef[] = []): string[] {
  const keys = (w.transitions ?? []).flatMap((t) => (t.conditions ?? []).flatMap(conditionFields));
  const realCategory = fields.some((f) => f.key === CATEGORY);
  return [...new Set(keys.filter((k) => !PSEUDO_FIELDS.has(k) && (k !== CATEGORY || realCategory)))];
}

/**
 * Fermeture des champs nécessaires : les champs demandés, puis ceux dont dépendent leurs formules (champs calculés
 * intermédiaires compris). Ordre : celui des champs de la source.
 */
export function fieldClosure(keys: readonly string[], fields: readonly FieldDef[]): FieldDef[] {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const needed = new Set<string>();
  const visit = (k: string) => {
    if (needed.has(k) || !byKey.has(k)) return;
    needed.add(k);
    const f = byKey.get(k)!;
    if (f.formula) for (const dep of expressionFields(f.formula)) visit(dep);
  };
  keys.forEach(visit);
  return fields.filter((f) => needed.has(f.key));
}

/** Champs à renseigner pour les champs calculés d'un ensemble (liste des saisies, par `formulaInputs`). */
export function enteredInputs(fields: readonly FieldDef[]): FieldDef[] {
  const out = new Map<string, FieldDef>();
  for (const f of fields) {
    if (!f.formula) continue;
    for (const x of formulaInputs(f.formula, { self: f, fields: [...fields] })) out.set(x.key, x);
  }
  return [...out.values()];
}

/* ------------------------------------------------------------------ Correspondance des champs */

/**
 * Même nature : même type ; calculé des deux côtés ou saisi des deux côtés (un champ saisi ne remplace jamais un
 * champ calculé du pack, ni l'inverse) ; options du pack présentes dans la cible ; même type référencé.
 */
export function sameNature(target: FieldDef, source: FieldDef): boolean {
  if (target.type !== source.type) return false;
  if (!!target.formula !== !!source.formula) return false;
  if (source.type === 'enum' || source.type === 'multienum') {
    const keys = new Set((target.options ?? []).map((o) => o.key));
    if (!(source.options ?? []).every((o) => keys.has(o.key))) return false;
  }
  if (source.type === 'reference' && target.refType !== source.refType) return false;
  return true;
}

export interface FieldPlan {
  /** Clé du pack → clé dans le type cible. */
  map: Map<string, string>;
  /** Champs du pack réutilisés (clé du pack). */
  reused: string[];
  /** Copies à ajouter au type cible (clés déjà remappées, formules comprises). */
  added: FieldDef[];
  /** Champs non insérés, avec la raison. */
  skipped: { key: string; label: string; reason: string }[];
}

/** Copies précédentes d'un champ du pack dans le type : `clé`, puis `clé_2`, `clé_3`… (suffixes de `uniqueFieldKey`). */
function previousCopy(existing: readonly FieldDef[], f: FieldDef): FieldDef | undefined {
  const same = existing.find((x) => x.key === f.key);
  if (same && sameNature(same, f)) return same;
  const suffixed = new RegExp(`^${f.key}_\\d+$`);
  return existing.find((x) => suffixed.test(x.key) && x.label === f.label && sameNature(x, f));
}

/**
 * Plan d'insertion de champs du pack dans un type : réutilisation ou copie, puis réécriture des formules copiées.
 * Réutilisation : champ de même clé et de même nature, ou copie faite par une insertion précédente (même libellé,
 * clé suffixée) — une version suivante du pack retrouve donc les champs déjà copiés. Copie : la clé du pack est
 * **gardée si elle est libre** dans le type (`newField` sur la clé, donc `uniqueFieldKey`), suffixée sinon.
 * `typeKeys` : types de la méthode cible (un champ « référence » vers un type absent n'est pas inséré).
 */
export function planFields(source: readonly FieldDef[], target: ObjectTypeDef | null, typeKeys: readonly string[]): FieldPlan {
  const map = new Map<string, string>();
  const reused: string[] = [];
  const skipped: FieldPlan['skipped'] = [];
  const pending: FieldDef[] = [];
  const existing = [...(target?.fields ?? [])];
  for (const f of source) {
    if (f.type === 'reference' && (!f.refType || !typeKeys.includes(f.refType))) {
      skipped.push({ key: f.key, label: f.label, reason: `le type référencé « ${f.refType ?? '?'} » n’existe pas dans cette méthode` });
      continue;
    }
    const found = previousCopy(existing, f);
    if (found) {
      map.set(f.key, found.key);
      reused.push(f.key);
      continue;
    }
    // Copie : clé du pack si libre, sinon suffixée (aide du Studio `newField`, qui s'appuie sur `uniqueFieldKey`).
    const fresh = newField([...existing, ...pending], f.key, f.type);
    const copy: FieldDef = { ...f, key: fresh.key };
    map.set(f.key, fresh.key);
    pending.push(copy);
  }
  const added = pending.map((f) => (f.formula ? { ...f, formula: remapExpression(f.formula, map) } : f));
  return { map, reused, added, skipped };
}
