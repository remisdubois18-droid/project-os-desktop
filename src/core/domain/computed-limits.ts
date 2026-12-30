/**
 * Valeurs calculées hors des limites de leur champ (D-619) : texte trop long, nombre sous son minimum… Une formule ne connaît pas ces limites.
 * Une écriture nouvelle est refusée avec le nom du champ. Une valeur déjà enregistrée ainsi (méthode changée de version avec une ancienne
 * application) est laissée vide : elle ne rend jamais l'élément illisible, ni impossible à modifier. Une valeur saisie n'est jamais écartée ici.
 */
import type { FieldValues } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { FieldDef } from '../contracts/method';
import { applyFormulas } from './expressions';
import { normalizeFieldValue } from './fields';
import { definitionsFor } from './signed-amount';

/** Champs calculés dont la valeur sort des limites, avec la raison. */
export function outOfLimits(defs: readonly FieldDef[], values: FieldValues): (Issue & { field: string })[] {
  return definitionsFor(defs, values).flatMap((d) => {
    const issue = d.formula ? normalizeFieldValue(d, values[d.key]).issue : undefined;
    return issue ? [{ field: d.key, path: `fields.${d.key}`, message: `${issue} Cette valeur est calculée : corrigez les champs dont elle dépend.` }] : [];
  });
}

/** Valeurs sans ces champs ; le même objet s'il n'y a rien à écarter. */
export function withoutFields(values: FieldValues, fields: readonly string[]): FieldValues {
  return fields.some((f) => f in values) ? Object.fromEntries(Object.entries(values).filter(([k]) => !fields.includes(k))) : values;
}

/**
 * Valeurs à lire par une condition ou un contrôle de la méthode : un calcul laissé vide parce qu'il sort de ses limites y garde sa vraie
 * valeur, sinon la valeur la plus hors limites échapperait au contrôle fait pour elle. Jamais enregistrées ni affichées.
 */
export function valuesForRules(defs: FieldDef[], values: FieldValues, title: string): FieldValues {
  if (!defs.some((d) => d.formula && !(d.key in values))) return values;
  const full = applyFormulas(defs, values, title);
  const over = outOfLimits(defs, full).filter((i) => !(i.field in values));
  return over.length > 0 ? { ...values, ...Object.fromEntries(over.map((i) => [i.field, full[i.field]!])) } : values;
}

/** Après une modification : refusé si elle fait sortir un calcul de ses limites ; laissé vide s'il en sortait déjà avant elle. */
export function settleComputed(defs: FieldDef[], before: { fields: FieldValues; title: string }, after: FieldValues): { values: FieldValues; issues: Issue[] } {
  const over = outOfLimits(defs, after);
  if (over.length === 0) return { values: after, issues: [] };
  const already = new Set(outOfLimits(defs, applyFormulas(defs, before.fields, before.title)).map((i) => i.field));
  return {
    values: withoutFields(after, over.map((i) => i.field).filter((f) => already.has(f))),
    issues: over.filter((i) => !already.has(i.field)).map(({ path, message }) => ({ path, message })),
  };
}
