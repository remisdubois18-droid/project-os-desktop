/** Fiches de personnes qui ne sont plus citées (FDP-09, D-469) ; contrat : `src/core/people/port.ts`. */
import { nameMatcher } from '../../../core/people/everything';
import type { PeopleFichesPort } from '../../../core/people/port';
import type { PurgedEventData } from '../../../core/trash';
import { NO_RESOURCES_PEOPLE, RESOURCES_PEOPLE_SERVICE, type ResourcesPeoplePort } from '../../../core/resources';
import { readDocument } from '../../../core/ui/layout';
import { changeListColors, changeSavedLists } from '../../workspace/saved-lists';
import type { WorkspaceSession } from '../../workspace/session';
import { readPeople } from './read';
import { cellTexts, scanPages, scanTables } from './scan';

/** Taux propres à un projet et note montrée : ils décrivent la fiche, et partent avec elle quand elle est effacée. */
const OWN_BY_ID = ['resources_project_rates', 'team_shown_notes'] as const;
/** Taux et notes fermés d'un projet partagé (D-544) : les temps eux-mêmes citent la personne. Effacés avec elle là où l'on est responsable. */
const SEALED_BY_ID = ['sealed_rates', 'sealed_notes', 'sealed_keys'] as const;
/** Lignes du Journal qui règlent la fiche (capacité, taux) : elles la décrivent, et perdent leur contenu avec elle. */
const OWN_EVENT_KINDS: ReadonlySet<unknown> = new Set(['resource_capacity', 'resource_rate']);
/**
 * Tables qui décrivent la fiche elle-même : y figurer n'est pas être cité. Effacées avec elle (`removeCard`).
 * `ui_preferences` : une recherche enregistrée au nom d'une personne (D-600) est un raccourci, pas une citation ; elle part avec la fiche.
 */
const OWN: ReadonlySet<string> = new Set(['people', 'people_distinct', 'people_skills', 'actors', 'ui_preferences', 'people_aliases', 'resources_capacities', 'resources_rates', 'resources_known_people', ...OWN_BY_ID, ...SEALED_BY_ID]);

/** Retire les recherches et les vues de liste enregistrées qui portent un de ces noms (nom, mots, responsable) ; un document illisible reste comme il est. */
function forgetSearches(s: WorkspaceSession, names: readonly string[]): void {
  const matcher = nameMatcher([...names]);
  for (const row of s.db.all<{ account_key: string; data: string }>("SELECT account_key, data FROM ui_preferences WHERE scope = 'searches'")) {
    const doc = readDocument('searches', row.data);
    if (doc?.format !== 'project-os/ui-searches') continue;
    const searches = doc.searches.filter((x) => !cellTexts(JSON.stringify(x)).some((t) => matcher.test(t.text)));
    if (searches.length === doc.searches.length) continue;
    s.db.run("UPDATE ui_preferences SET data = ?, rev = rev + 1, updated_at = ? WHERE account_key = ? AND scope = 'searches'", JSON.stringify({ ...doc, searches }), s.now(), row.account_key);
  }
  changeListColors(s, (rule) => (cellTexts(JSON.stringify(rule)).some((t) => matcher.test(t.text)) ? null : rule));
  changeSavedLists(s, (view) => (cellTexts(JSON.stringify(view)).some((t) => matcher.test(t.text)) ? null : view));
}

/** Retire une fiche, ses autres écritures et ce que l'Espace de travail gardait d'elle seule (taux, capacité). */
export function removeCard(s: WorkspaceSession, id: string): number {
  const cited = s.db.get('SELECT 1 AS x FROM people_cited WHERE person_id = ?', id) !== undefined;
  s.service<ResourcesPeoplePort>(RESOURCES_PEOPLE_SERVICE, () => NO_RESOURCES_PEOPLE).personRemoved(id, cited);
  s.db.run('DELETE FROM people_aliases WHERE person_id = ?', id);
  s.db.run('DELETE FROM people_skills WHERE person_id = ?', id);
  return s.db.run('DELETE FROM people WHERE id = ?', id).changes;
}

export function peopleFiches(s: WorkspaceSession): PeopleFichesPort {
  return {
    cited(among) {
      const people = readPeople(s.db)
        .people.filter((p) => !p.me && (among === undefined || among.has(p.id)))
        .map((p) => ({ id: p.id, names: [p.name, ...p.aliases.map((a) => a.name)] }));
      const found = new Set<string>();
      if (people.length === 0) return found;
      const each = people.map((p) => ({ id: p.id, matcher: nameMatcher(p.names) }));
      const any = nameMatcher(people.flatMap((p) => p.names));
      const ids = new Set(people.map((p) => p.id));
      for (const t of scanTables(s.db)) {
        if (OWN.has(t.name)) continue;
        const byId = t.columns.includes('person_id');
        // L'auteur d'un événement reste au Journal après l'effacement (sa ligne n'est jamais retirée) : ce n'est pas être cité.
        const text = t.name === 'events' ? ['changes', 'data'] : t.text;
        for (const rows of scanPages(s.db, t)) {
          for (const row of rows) {
            if (t.name === 'events' && OWN_EVENT_KINDS.has(row.entity_kind)) continue;
            if (byId && ids.has(row.person_id as string)) found.add(row.person_id as string);
            for (const c of text) {
              for (const { text: value } of cellTexts(row[c])) {
                if (!any.test(value)) continue;
                for (const p of each) if (!found.has(p.id) && p.matcher.test(value)) found.add(p.id);
              }
            }
          }
          if (found.size === people.length) return found;
        }
      }
      return found;
    },

    erase(ids, purgeId) {
      const own = s.db.all<{ seq: number; entity_id: string; data: string | null }>("SELECT seq, entity_id, data FROM events WHERE entity_kind IN ('resource_capacity', 'resource_rate')");
      const token = JSON.stringify({ purged: purgeId } satisfies PurgedEventData);
      let n = 0;
      const erased: string[] = [];
      for (const p of readPeople(s.db).people) {
        if (!ids.has(p.id) || p.me) continue;
        erased.push(p.name, ...p.aliases.map((a) => a.name));
        const matcher = nameMatcher([p.name, ...p.aliases.map((a) => a.name)]);
        for (const e of own) {
          // Par le nom aussi : une fiche fusionnée avait un autre identifiant.
          if (e.entity_id === p.id || cellTexts(e.data).some((x) => matcher.test(x.text))) s.db.run("UPDATE events SET changes = '[]', data = ? WHERE seq = ?", token, e.seq);
        }
        for (const table of SEALED_BY_ID) {
          for (const { id } of s.db.all<{ id: string }>(`SELECT DISTINCT project_id AS id FROM ${table} WHERE person_id = ?`, p.id)) {
            if (s.teamRightsOf?.(s, id)?.owner !== false) s.db.run(`DELETE FROM ${table} WHERE project_id = ? AND person_id = ?`, id, p.id);
          }
        }
        for (const table of OWN_BY_ID) s.db.run(`DELETE FROM ${table} WHERE person_id = ?`, p.id);
        for (const name of [p.name, ...p.aliases.map((a) => a.name)]) s.db.run('DELETE FROM people_distinct WHERE name_a = ? OR name_b = ?', name, name);
        n += removeCard(s, p.id);
      }
      if (erased.length > 0) forgetSearches(s, erased);
      return n;
    },
  };
}
