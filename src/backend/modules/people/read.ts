/**
 * **Lecteur serveur unique** de la liste des personnes (RES-PERS) : toute lecture des tables `people`, `people_aliases`, `people_distinct`
 * (refus mémorisés, RES-PERS2) passe ici. Le
 * module l'inscrit à l'ouverture de l'espace sous la clé `PEOPLE_DIRECTORY_SERVICE` (`session.service`) : la charge du projet et la charge
 * partagée le retrouvent par cette clé, sans importer ce module.
 */
import type { PeopleState, PersonDistinctRecord, PersonRecord } from '../../../core/contracts/api/people';
import { directoryOf, EMPTY_PEOPLE, type PeopleDirectory } from '../../../core/people';
import type { Db } from '../../db/sqlite';
import { pushTo } from '../../../core/domain/grouping';

export interface PersonRow {
  id: string;
  name: string;
  me: number;
  profile: number;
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
  const skills = new Map<string, string[]>();
  for (const r of db.all<{ person_id: string; skill: string }>('SELECT person_id, skill FROM people_skills')) pushTo(skills, r.person_id, r.skill);
  const people: PersonRecord[] = db
    .all<PersonRow>('SELECT id, name, me, profile FROM people')
    .map((p) => ({
      id: p.id,
      name: p.name,
      aliases: aliases.filter((a) => a.person_id === p.id).map((a) => ({ name: a.alias, confirmedAt: a.confirmed_at, confirmedBy: a.confirmed_by })),
      me: p.me === 1,
      ...(p.profile === 1 ? { profile: true as const } : {}),
      ...(skills.has(p.id) ? { skills: skills.get(p.id)!.sort((a, b) => a.localeCompare(b, 'fr')) } : {}),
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
    const dir = directoryOf(readPeople(db));
    const absorbed = db.all<{ person_id: string; absorbed_id: string }>('SELECT person_id, absorbed_id FROM people_aliases WHERE absorbed_id IS NOT NULL');
    const origins = db.all<{ person_id: string; alias: string; came_with: string }>('SELECT person_id, alias, came_with FROM people_aliases WHERE came_with IS NOT NULL');
    if (absorbed.length + origins.length === 0) return dir;
    const listed = new Set(dir.people.map((p) => p.id));
    return { ...dir, people: dir.people.map((p) => {
      const ids = absorbed.filter((a) => a.person_id === p.id && !listed.has(a.absorbed_id)).map((a) => a.absorbed_id);
      const cameWith = new Map(origins.filter((o) => o.person_id === p.id).map((o) => [o.alias, o.came_with]));
      return { ...p, ...(ids.length > 0 ? { absorbed: ids } : {}), ...(cameWith.size > 0 ? { cameWith } : {}) };
    }) };
  } catch {
    return EMPTY_PEOPLE;
  }
}
