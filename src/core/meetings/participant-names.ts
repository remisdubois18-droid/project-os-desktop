/**
 * Nom sous lequel une personne est inscrite à une réunion (même règle que `ownPersonName`, D-596) : celui de sa fiche quand la saisie en est
 * une autre écriture. Un participant peut être un invité extérieur : un nom inconnu reste tel quel, et ne devient jamais une fiche.
 */
import { sameName } from '../domain/workcal-resolve';
import { closeNames, isDistinctPair, type PeopleDirectory } from '../people';

/** Ce que la règle lit de la liste des personnes : les noms, leurs autres écritures, les paires dites « deux personnes différentes ». */
export interface PeopleNames {
  readonly people: readonly { readonly name: string; readonly aliases?: readonly string[] | undefined }[];
  readonly distinct?: PeopleDirectory['distinct'];
}

/**
 * Nom de la fiche : le même, une autre écriture reconnue, ou la seule fiche qui n'en diffère que par la casse, les accents ou la ponctuation.
 * Sinon le nom tapé, sans ses espaces de bord.
 */
export function participantName(list: PeopleNames, typed: string): string {
  const name = typed.trim();
  const known = list.people.find((p) => sameName(p.name, name)) ?? list.people.find((p) => p.aliases?.some((a) => sameName(a, name)));
  if (known) return known.name.trim();
  const near = list.people.filter((p) => closeNames(p.name, name) === 'writing' && !isDistinctPair({ people: [], distinct: list.distinct ?? [] }, p.name, name));
  return near.length === 1 ? near[0]!.name.trim() : name;
}

/** Même personne dans une réunion : même nom d'inscription, sans tenir compte de la casse. */
const personKey = (list: PeopleNames, name: string): string => participantName(list, name).toLocaleLowerCase('fr');

/** Participant déjà inscrit qui est cette personne ; `undefined` : elle peut être ajoutée. */
export function alreadyListed<T extends { name: string }>(list: PeopleNames, name: string, current: readonly T[]): T | undefined {
  const key = personKey(list, name);
  return current.find((p) => personKey(list, p.name) === key);
}

/** Personnes de `wanted` qui ne sont pas encore dans `current`, chacune une seule fois ; un nom vide est écarté. */
export function missingParticipants<T extends { name: string }>(list: PeopleNames, wanted: readonly T[], current: readonly { name: string }[]): T[] {
  const known = new Set(current.map((p) => personKey(list, p.name)));
  return wanted.filter((p) => {
    const key = personKey(list, p.name);
    if (!key || known.has(key)) return false;
    known.add(key);
    return true;
  });
}
