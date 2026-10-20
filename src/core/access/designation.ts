/**
 * Désignation d'un compte sur une action (UC-08, D-UC08-ACC, décision Q-DES (b) du 2026-10-19) : est désignée une
 * personne citée dans tout champ « personne » d'un élément de type action. Fonctions pures, sans état ni appelant à ce
 * jour (fiche `uc08-visibilite` v14, tranche ACC-1a) : ACC-2 et RO les branchent. Non exportées par `./index` (import
 * direct de ce module).
 *
 * - Les champs qui désignent dépendent de la méthode **du projet** (types porteurs du trait `action`, champs de type
 *   `person` de ces types) : ils sont calculés à chaque appel, jamais figés en constante.
 * - La comparaison est celle d'une règle « @moi » après `bindMe` (`decision.ts`), c'est-à-dire l'égalité stricte de `eq`
 *   (`core/domain/conditions.ts` : `a === b`, ou `includes` pour une valeur tableau), **sans normalisation** : ni casse,
 *   ni espaces (« tia » ne désigne pas « Tia », « Tia » suivi d'une espace non plus).
 */
import type { FieldValues } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';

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
      type.fields.filter((f) => f.type === 'person').map((f) => f.key),
    );
  }
  return out;
}

/**
 * Vrai si `accountName` figure, à l'égalité stricte, dans un des champs qui désignent (`designationFieldsOf(method)`)
 * du type de l'élément.
 *
 * L'argument a la forme que rend `TargetLookup.item` (`targets.ts`) : seuls `typeKey` et `subject.fields` sont lus.
 * L'appelant passe l'élément **enregistré**, `lookup.item(target.objectId)`, jamais `target.subject` (pour une cible
 * `proposal` d'une création ou `newItem`, `subject` porte les valeurs proposées). Une cible sans `objectId` n'est
 * jamais une action désignée : c'est à l'appelant de ne pas appeler cette fonction dans ce cas.
 *
 * Un nom de compte vide ne désigne jamais (un champ vide ne désigne personne).
 */
export function designatedOn(
  item: { typeKey: string; subject: { fields: FieldValues } },
  accountName: string,
  method: MethodDefinition,
): boolean {
  if (accountName === '') return false;
  const keys = designationFieldsOf(method).get(item.typeKey);
  if (!keys) return false;
  const fields = item.subject.fields;
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
    const value = fields[key];
    if (Array.isArray(value) ? value.includes(accountName) : value === accountName) return true;
  }
  return false;
}
