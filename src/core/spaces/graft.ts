/**
 * Greffe d'éléments d'une méthode fournie dans une autre méthode (D-783). Fonctions pures. Rien de même clé n'est remplacé : ni type,
 * ni statuts, ni vue, ni réglage. Un champ qui désigne un type absent de la méthode d'arrivée n'est pas repris.
 */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { findWorkflow } from '../domain/method-model';

/** Préfixe de référence libre : celui proposé, sinon suivi d'un chiffre. */
function freePrefix(prefix: string, used: ReadonlySet<string>): string {
  if (!used.has(prefix)) return prefix;
  let n = 2;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/** Les types ajoutés à `before` reçoivent un préfixe que personne ne porte déjà ; ceux d'avant ne changent pas. */
export function withFreePrefixes(before: MethodDefinition, after: MethodDefinition): MethodDefinition {
  const kept = new Set(before.objectTypes.map((t) => t.key));
  const used = new Set(before.objectTypes.map((t) => t.refPrefix));
  return {
    ...after,
    objectTypes: after.objectTypes.map((t) => {
      if (kept.has(t.key)) return t;
      const refPrefix = freePrefix(t.refPrefix, used);
      used.add(refPrefix);
      return refPrefix === t.refPrefix ? t : { ...t, refPrefix };
    }),
  };
}

/** Le type sans les champs qui désignent un type inconnu de la méthode d'arrivée, ni leur place dans la fiche. */
function withoutUnknownLinks(type: ObjectTypeDef, known: ReadonlySet<string>): ObjectTypeDef {
  const gone = new Set(type.fields.filter((f) => f.refType !== undefined && !known.has(f.refType)).map((f) => f.key));
  if (gone.size === 0) return type;
  return {
    ...type,
    fields: type.fields.filter((f) => !gone.has(f.key)),
    ...(type.form ? { form: { ...type.form, sections: type.form.sections.map((s) => ({ ...s, fields: s.fields.filter((k) => !gone.has(k)) })) } } : {}),
  };
}

/** Copie de `def` avec les types demandés de `source` et leurs statuts. */
export function graftTypes(def: MethodDefinition, source: MethodDefinition, typeKeys: readonly string[]): MethodDefinition {
  const out = structuredClone(def);
  const wanted = typeKeys.filter((k) => !out.objectTypes.some((t) => t.key === k));
  const known = new Set([...out.objectTypes.map((t) => t.key), ...wanted]);
  for (const key of wanted) {
    const type = source.objectTypes.find((t) => t.key === key);
    if (!type) throw new Error(`Type absent de la méthode d’origine : ${key}`);
    out.objectTypes.push(withoutUnknownLinks(structuredClone(type), known));
    const wf = findWorkflow(source, key);
    if (wf && !out.workflows.some((w) => w.key === wf.key)) out.workflows.push(structuredClone(wf));
  }
  return out;
}

/** Copie de `def` avec les parties du réglage `id` qui lui manquent ; une partie déjà réglée est gardée telle quelle. */
export function graftBlock(def: MethodDefinition, id: string, parts: Readonly<Record<string, unknown>>): MethodDefinition {
  const current = def.modules?.[id];
  const own = typeof current === 'object' && current !== null && !Array.isArray(current) ? (current as Record<string, unknown>) : {};
  return { ...def, modules: { ...(def.modules ?? {}), [id]: { ...structuredClone(parts), ...own } } };
}

/**
 * Phrase du refus quand la méthode `before` se sert déjà, pour autre chose, d'un nom que l'espace attend : un type sans les champs, les
 * statuts ou les usages voulus, ou un jeu de statuts différent. `null` : aucune gêne. `reference` : ce que l'espace pose dans une méthode vide.
 */
export function clashOf(before: MethodDefinition, result: MethodDefinition, reference: MethodDefinition, reused: readonly string[] = []): string | null {
  for (const wanted of reference.objectTypes) {
    const type = result.objectTypes.find((t) => t.key === wanted.key);
    if (!type || reused.includes(type.key)) continue;
    const workflow = findWorkflow(result, type.key);
    const states = new Set((workflow?.states ?? []).map((s) => s.key));
    const statesOk = (findWorkflow(reference, wanted.key)?.states ?? []).every((s) => states.has(s.key));
    if (!before.objectTypes.some((t) => t.key === wanted.key)) {
      if (!statesOk) return statesAlreadyThere(workflow?.label ?? type.label);
      continue;
    }
    const fieldsOk = wanted.fields.every((f) => type.fields.some((x) => x.key === f.key && x.type === f.type && x.refType === f.refType));
    if (!fieldsOk || !statesOk || !wanted.traits.every((x) => type.traits.includes(x))) return typeAlreadyThere(type.label);
  }
  return null;
}

const SET_IN_METHODS = 'ajoutez cette rubrique dans Méthodes.';
export const typeAlreadyThere = (label: string): string => `La méthode a déjà un type « ${label} », réglé autrement : ${SET_IN_METHODS}`;
export const statesAlreadyThere = (label: string): string => `La méthode a déjà des statuts « ${label} », réglés autrement : ${SET_IN_METHODS}`;
