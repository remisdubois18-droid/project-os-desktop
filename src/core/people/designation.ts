/**
 * Désignation d'une personne sur une action (UC-08, décision Q-DES (b) du 2026-10-19) : est désignée une personne citée
 * dans tout champ « personne » d'un élément de type action. Fonctions pures, sans état.
 *
 * - Les champs qui désignent dépendent de la méthode **du projet** (types porteurs du trait `action`, champs de type
 *   `person` ou `people` (D-613) de ces types) : ils sont calculés à chaque appel, jamais figés en constante.
 * - La comparaison est l'égalité stricte (`a === b`, ou `includes` pour une valeur tableau), **sans normalisation** : ni
 *   casse, ni espaces (« tia » ne désigne pas « Tia », « Tia » suivi d'une espace non plus).
 */
import type { FieldValues } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { isPersonField } from '../domain/fields';
import { roleValue, findType } from '../domain/method-model';
import { sameName } from '../domain/workcal-resolve';

/**
 * Champs qui désignent, par type : pour chaque type de `method` qui porte le trait `action`, les clés de ses champs de
 * type `person`, dans l'ordre de la méthode (liste vide si le type n'en a aucun). Un type sans le trait `action` n'y
 * figure pas ; les champs du projet (`projectFields`) non plus.
 */
export function designationFieldsOf(method: MethodDefinition): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, readonly string[]>();
  for (const type of method.objectTypes) {
    if (!type.traits.includes('action')) continue;
    out.set(
      type.key,
      type.fields.filter(isPersonField).map((f) => f.key),
    );
  }
  return out;
}

/**
 * Vrai si `personName` figure, à l'égalité stricte, dans un des champs qui désignent (`designationFieldsOf(method)`)
 * du type de l'élément enregistré (seuls `typeKey` et `subject.fields` sont lus). Un nom vide ne désigne jamais.
 */
export function designatedOn(
  item: { typeKey: string; subject: { fields: FieldValues } },
  personName: string,
  method: MethodDefinition,
): boolean {
  if (personName === '') return false;
  const keys = designationFieldsOf(method).get(item.typeKey);
  if (!keys) return false;
  const fields = item.subject.fields;
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
    const value = fields[key];
    if (Array.isArray(value) ? value.includes(personName) : value === personName) return true;
  }
  return false;
}

/**
 * « Ce qui me concerne » (« Mon travail ») : l'élément est au nom de la personne (rôle « responsable » de son type, quel qu'il soit, comme
 * la recherche et les rapports), ou une action la désigne (`designatedOn`). N'ouvre aucun droit et ne prévient personne : ces règles-là
 * restent celles de `designatedOn`.
 */
export function concernsPerson(item: { typeKey: string; subject: { fields: FieldValues } }, personName: string, method: MethodDefinition): boolean {
  const assignee = roleValue(findType(method, item.typeKey), 'assignee', item.subject.fields);
  return (typeof assignee === 'string' && sameName(assignee, personName)) || designatedOn(item, personName, method);
}
