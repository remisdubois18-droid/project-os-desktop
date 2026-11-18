/**
 * **Lecteur serveur unique** de la liste des personnes (RES-PERS) : toute lecture des tables `people` et `people_aliases` passe ici. Le
 * module l'inscrit à l'ouverture de l'espace sous la clé `PEOPLE_DIRECTORY_SERVICE` (`session.service`) : la charge du projet et la charge
 * partagée le retrouvent par cette clé, sans importer ce module.
 */
import type { PeopleState, PersonRecord } from '../../../core/contracts/api/people';
import { EMPTY_PEOPLE, type PeopleDirectory } from '../../../core/people';
import type { Db } from '../../db/sqlite';

export interface PersonRow {
  id: string;
  name: string;
  account_id: string | null;
}
export interface AliasRow {
  alias: string;
  person_id: string;
  confirmed_at: string;
  confirmed_by: string;
}

/** La liste telle qu'elle est enregistrée, triée par nom (français), alias dans l'ordre des fusions. */
export function readPeople(db: Db): PeopleState {
  const aliases = db.all<AliasRow>('SELECT alias, person_id, confirmed_at, confirmed_by FROM people_aliases ORDER BY person_id, position, alias');
  const people: PersonRecord[] = db
    .all<PersonRow>('SELECT id, name, account_id FROM people')
    .map((p) => ({
      id: p.id,
      name: p.name,
      accountId: p.account_id,
      aliases: aliases.filter((a) => a.person_id === p.id).map((a) => ({ name: a.alias, confirmedAt: a.confirmed_at, confirmedBy: a.confirmed_by })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr') || (a.id < b.id ? -1 : 1));
  return { people };
}

export function directoryOf(state: PeopleState): PeopleDirectory {
  return { people: state.people.map((p) => ({ id: p.id, name: p.name, accountId: p.accountId, aliases: p.aliases.map((a) => a.name) })) };
}

/** La liste pour un calcul qui regroupe par personne. Jamais d'erreur : une liste illisible vaut une liste vide (aucun regroupement). */
export function readPeopleDirectory(db: Db): PeopleDirectory {
  try {
    return directoryOf(readPeople(db));
  } catch {
    return EMPTY_PEOPLE;
  }
}
