/**
 * Regrouper la frise du Planning par un champ « Plusieurs personnes » (D-613), écrit `field:<clé>` : champs proposés, noms cités, mots des
 * titres. Fonctions pures, partagées par l'écran, l'impression et le service ; le rangement lui-même est dans `card-groups.ts`.
 */
import type { MethodDefinition } from '../contracts/method';
import { isPersonField, namesIn } from './fields';
import { findType } from './method-model';

export type PeopleGroupKey = `field:${string}`;
export interface PeopleGroupField {
  key: PeopleGroupKey;
  label: string;
}
export const isPeopleGroup = (by: string): by is PeopleGroupKey => by.startsWith('field:');

/** Noms déjà pris par les autres regroupements de la frise. */
const TAKEN = ['Aucun regroupement', 'Responsable', 'Étiquette', 'Colonne'];

/**
 * Champs « Plusieurs personnes » des types d'une vue, une fois chacun, dans l'ordre de la méthode comme sur le Kanban. Deux choix ne portent
 * jamais le même nom : le type est alors ajouté, « Responsable (Action) ».
 */
export function peopleGroupFields(def: MethodDefinition, typeKeys: readonly string[]): PeopleGroupField[] {
  const found = new Map<string, { label: string; type: string }>();
  for (const t of def.objectTypes) if (typeKeys.includes(t.key)) for (const f of t.fields) if (f.type === 'people' && !found.has(f.key)) found.set(f.key, { label: f.label, type: t.label });
  const labels = [...TAKEN, ...[...found.values()].map((f) => f.label)];
  return [...found].map(([key, f]) => ({ key: `field:${key}`, label: labels.filter((l) => l === f.label).length > 1 ? `${f.label} (${f.type})` : f.label }));
}

/** Personnes citées par un élément : lues seulement si le champ, dans SON type, contient des personnes ; un autre type peut porter la même clé avec un texte. */
export function citedPeople(def: MethodDefinition, item: { typeKey: string; fields: Readonly<Record<string, unknown>> }, key: string): string[] {
  const field = findType(def, item.typeKey)?.fields.find((f) => f.key === key);
  return field && isPersonField(field) ? [...new Set(namesIn(item.fields[key]).map((n) => n.trim()))] : [];
}

/** Libellé au milieu d'une phrase : « participants », mais « MOA et partenaires » garde son sigle. */
export const labelInSentence = (label: string): string => (/^\p{Lu}[\p{Lu}\p{N}]/u.test(label) ? label : `${label.charAt(0).toLocaleLowerCase('fr')}${label.slice(1)}`);

/** Groupe des éléments où personne n'est cité : « Sans participants ». */
export const withoutField = (label: string): string => `Sans ${labelInSentence(label)}`;
