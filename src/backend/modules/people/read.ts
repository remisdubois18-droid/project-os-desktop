/**
 * **Lecteur serveur unique** de la liste des personnes (RES-PERS) : toute lecture des tables `people`, `people_aliases`, `people_distinct`
 * (refus mémorisés, RES-PERS2) et `people_account_links` (historique du lien personne-compte, EQUIPE-DROITS 5) passe ici. Le
 * module l'inscrit à l'ouverture de l'espace sous la clé `PEOPLE_DIRECTORY_SERVICE` (`session.service`) : la charge du projet et la charge
 * partagée le retrouvent par cette clé, sans importer ce module.
 */
import type { PeopleState, PersonAccountLinkRecord, PersonDistinctRecord, PersonRecord } from '../../../core/contracts/api/people';
import { directoryOf, EMPTY_PEOPLE, type PeopleDirectory } from '../../../core/people';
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

export interface DistinctRow {
  name_a: string;
  name_b: string;
  decided_at: string;
  decided_by: string;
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
  const distinct: PersonDistinctRecord[] = db
    .all<DistinctRow>('SELECT name_a, name_b, decided_at, decided_by FROM people_distinct')
    .map((d): PersonDistinctRecord => ({ names: [d.name_a, d.name_b], decidedAt: d.decided_at, decidedBy: d.decided_by }))
    .sort((x, y) => x.names[0].localeCompare(y.names[0], 'fr') || x.names[1].localeCompare(y.names[1], 'fr') || (x.names.join('\u0000') < y.names.join('\u0000') ? -1 : 1));
  return { people, distinct };
}

/** La liste pour un calcul qui regroupe par personne. Jamais d'erreur : une liste illisible vaut une liste vide (aucun regroupement). */
export function readPeopleDirectory(db: Db): PeopleDirectory {
  try {
    return directoryOf(readPeople(db));
  } catch {
    return EMPTY_PEOPLE;
  }
}

export interface AccountLinkRow {
  person_id: string;
  account_id: string;
  by_account_id: string;
  changed_at: string;
  linked: number;
}

/**
 * EQUIPE-DROITS 5 (D-274, réponse 27) — historique du lien personne-compte, plus récent d'abord. Lecture à part : `readPeople` et
 * `readPeopleDirectory` ne la voient pas (ni la charge ni les temps) ; le service ne la rend qu'à qui tient la liste.
 */
export function readAccountLinks(db: Db): PersonAccountLinkRecord[] {
  return db
    .all<AccountLinkRow>('SELECT person_id, account_id, by_account_id, changed_at, linked FROM people_account_links ORDER BY id DESC')
    .map((l) => ({ personId: l.person_id, accountId: l.account_id, byAccountId: l.by_account_id, at: l.changed_at, linked: l.linked === 1 }));
}
