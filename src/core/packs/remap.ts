/**
 * Remappage des clés de champs citées par un élément inséré (ADR G-2, revue A3L-12) : conditions (`field`,
 * `otherField`, conditions imbriquées) et formules (`field`, `lookup.field`, conditions des `if`). Aucune aide du
 * Studio ne le fait ; fonctions pures, proposables ensuite à la coordination.
 *
 * Choix d'un champ cible pour chaque champ du pack (`planFields`) : **réutilisation** d'un champ du type cible de même
 * nature (voir `planFields` pour l'ordre de préférence), sinon **copie** en gardant la clé du pack si elle est libre,
 * suffixée `_N` sinon (clés réservées et `category` évités). Un champ écarté n'est jamais cité : ni par une formule
 * copiée, ni par une condition (revue R2-G-1). Rien d'existant n'est modifié.
 */
import { RESERVED_FIELD_KEYS, type Condition, type Expression, type FieldDef, type ObjectTypeDef, type TransitionDef, type WorkflowDef } from '../contracts/method';
import { conditionFields } from '../domain/conditions';
import { expressionFields } from '../domain/expressions';
import { formulaInputs } from '../studio/expression-editing';
import { GUARD_FORBIDDEN_KEYS } from '../domain/input-guard';
import { isLinkField } from '../domain/link-fields';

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
    case 'linked':
      return c; // clés du type lié, pas de l'objet remappé
    case 'compare':
      return { ...c, left: remapExpression(c.left, map), right: remapExpression(c.right, map) };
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
  if (f.visibleWhen) next.visibleWhen = remapCondition(f.visibleWhen, map);
  if (f.requiredWhen) next.requiredWhen = remapCondition(f.requiredWhen, map);
  if (f.optionsFrom) next.optionsFrom = map.get(f.optionsFrom) ?? f.optionsFrom;
  return next;
}

/** Champs dont dépend un champ : sa formule, ses conditions d'affichage et d'obligation, la liste dont dépend la sienne (D-595). */
export function citedByField(f: FieldDef): string[] {
  return [
    ...(f.formula ? expressionFields(f.formula) : []),
    ...[f.visibleWhen, f.requiredWhen].flatMap((c) => (c ? conditionFields(c) : [])),
    ...(f.optionsFrom ? [f.optionsFrom] : []),
  ];
}

/** Champs que cite une transition : ses conditions, les champs demandés et ceux qu'elle met à jour (D-596). */
export function citedByTransition(t: TransitionDef): string[] {
  return [...(t.conditions ?? []).flatMap(conditionFields), ...(t.ask ?? []).map((a) => a.field), ...(t.set ?? []).map((e) => e.field)];
}

export function remapWorkflow(w: WorkflowDef, map: KeyMap): WorkflowDef {
  if (!w.transitions) return w;
  return { ...w, transitions: w.transitions.map((t) => remapTransition(t, map)) };
}

export function remapTransition(t: TransitionDef, map: KeyMap): TransitionDef {
  const field = <T extends { field: string }>(x: T): T => ({ ...x, field: map.get(x.field) ?? x.field });
  return {
    ...t,
    ...(t.conditions ? { conditions: t.conditions.map((c) => remapCondition(c, map)) } : {}),
    ...(t.ask ? { ask: t.ask.map(field) } : {}),
    ...(t.set ? { set: t.set.map(field) } : {}),
  };
}

/* ------------------------------------------------------------------------ Champs supposés */

/**
 * Clés de champs citées par les transitions d'un workflow (pseudo-champs exclus). `fields` : champs disponibles ;
 * `category` n'est une clé de champ que si l'un d'eux porte cette clé (règle du noyau).
 */
export function workflowFieldKeys(w: WorkflowDef, fields: readonly FieldDef[] = []): string[] {
  const keys = (w.transitions ?? []).flatMap(citedByTransition);
  const realCategory = fields.some((f) => f.key === CATEGORY);
  return [...new Set(keys.filter((k) => !PSEUDO_FIELDS.has(k) && (k !== CATEGORY || realCategory)))];
}

/**
 * Fermeture des champs nécessaires : les champs demandés, puis ceux dont ils dépendent (`citedByField`, champs
 * intermédiaires compris). Ordre : celui des champs de la source.
 */
export function fieldClosure(keys: readonly string[], fields: readonly FieldDef[]): FieldDef[] {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const needed = new Set<string>();
  const visit = (k: string) => {
    if (needed.has(k) || !byKey.has(k)) return;
    needed.add(k);
    for (const dep of citedByField(byKey.get(k)!)) visit(dep);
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
  if (isLinkField(source) && target.refType !== source.refType) return false;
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

/** Clé libre pour une copie : la clé du pack **telle quelle** si elle est libre, sinon `clé_2`, `clé_3`… (revue R1-G-3). */
function freeKey(key: string, taken: ReadonlySet<string>, avoidCategory: boolean): string {
  // `category` n'est pas une clé réservée du noyau, mais un vrai champ de cette clé change le sens des conditions qui
  // testent la catégorie de l'état (règle du noyau) : on ne l'apporte pas à un type qui n'en a pas (revue R2-G-3).
  // Jamais une clé que la garde d'entrée refuse à l'écriture du brouillon (SM-04, ARB-R-20).
  const reserved = new Set<string>([...RESERVED_FIELD_KEYS, ...GUARD_FORBIDDEN_KEYS, ...(avoidCategory ? ['category'] : [])]);
  if (!taken.has(key) && !reserved.has(key)) return key;
  for (let i = 2; ; i++) {
    const candidate = `${key}_${i}`;
    if (!taken.has(candidate) && !reserved.has(candidate)) return candidate;
  }
}

/**
 * Plan d'insertion de champs du pack dans un type : réutilisation ou copie, puis réécriture des formules copiées.
 *
 * Réutilisation (revue R1-G-1) : **un même champ cible n'est repris qu'une fois par plan**, par ordre de préférence,
 * sur tous les champs du pack à la fois : (1) même clé et même libellé ; (2) copie faite par une insertion précédente
 * (clé `clé_N`, même libellé) ; (3) même clé, libellé différent. Chaque fois : même nature (`sameNature`). Une version
 * suivante du pack retrouve donc ses copies, et deux champs du pack n'aboutissent jamais au même champ.
 * Copie : la clé du pack est **gardée telle quelle** si elle est libre (le motif des clés est déjà garanti par le
 * format), suffixée `_N` sinon, hors clés réservées du noyau. `newField` / `uniqueFieldKey` ne servent plus ici : ils
 * normalisent la clé à partir d'un libellé (troncature à 40 caractères, `__`, `_` final), ce qui empêchait de retrouver
 * les copies (R1-G-3).
 * `typeKeys` : types de la méthode cible (un champ « référence » vers un type absent n'est pas inséré).
 */
export function planFields(source: readonly FieldDef[], target: ObjectTypeDef | null, typeKeys: readonly string[]): FieldPlan {
  const map = new Map<string, string>();
  const reused: string[] = [];
  const skipped: FieldPlan['skipped'] = [];
  const pending: FieldDef[] = [];
  const existing = [...(target?.fields ?? [])];
  const candidates = source.filter((f) => {
    if (isLinkField(f) && (!f.refType || !typeKeys.includes(f.refType))) {
      skipped.push({ key: f.key, label: f.label, reason: `le type référencé « ${f.refType ?? '?'} » n’existe pas dans cette méthode` });
      return false;
    }
    return true;
  });
  const takenTargets = new Set<string>();
  const ranks: ((x: FieldDef, f: FieldDef) => boolean)[] = [
    (x, f) => x.key === f.key && x.label === f.label,
    (x, f) => new RegExp(`^${f.key}_\\d+$`).test(x.key) && x.label === f.label,
    (x, f) => x.key === f.key,
  ];
  for (const rank of ranks) {
    for (const f of candidates) {
      if (map.has(f.key)) continue;
      const found = existing.find((x) => !takenTargets.has(x.key) && rank(x, f) && sameNature(x, f));
      if (found) {
        map.set(f.key, found.key);
        takenTargets.add(found.key);
      }
    }
  }
  for (const f of candidates) if (map.has(f.key)) reused.push(f.key);
  const avoidCategory = !existing.some((x) => x.key === 'category');
  for (const f of candidates) {
    if (map.has(f.key)) continue;
    const key = freeKey(f.key, new Set([...existing, ...pending].map((x) => x.key)), avoidCategory);
    map.set(f.key, key);
    pending.push({ ...f, key });
  }
  // Une copie qui cite un champ écarté (formule, condition, liste) n'est pas insérée (elle garderait une clé sans rapport), et ainsi
  // de suite pour les copies qui en dépendent (revue R2-G-1).
  const dropped = new Set(skipped.map((x) => x.key));
  for (let changed = true; changed; ) {
    changed = false;
    for (const f of pending) {
      const source = candidates.find((c) => map.get(c.key) === f.key);
      if (!source || dropped.has(source.key)) continue;
      const cited = citedByField(source).filter((k) => dropped.has(k));
      if (cited.length === 0) continue;
      dropped.add(source.key);
      skipped.push({ key: source.key, label: f.label, reason: `${source.formula && expressionFields(source.formula).some((k) => dropped.has(k)) ? 'sa formule cite' : 'ses réglages citent'} un champ non inséré (${cited.join(', ')})` });
      map.delete(source.key);
      changed = true;
    }
  }
  const kept = pending.filter((f) => [...map.values()].includes(f.key));
  // `f.key` est déjà la clé de la copie : seules les clés citées sont remplacées.
  const added = kept.map((f) => ({ ...remapField(f, map), key: f.key }));
  return { map, reused, added, skipped };
}
