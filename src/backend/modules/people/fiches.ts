/** Fiches de personnes qui ne sont plus citées (FDP-09, D-469) ; contrat : `src/core/people/port.ts`. */
import { nameMatcher } from '../../../core/people/everything';
import type { PeopleFichesPort } from '../../../core/people/port';
import type { PurgedEventData } from '../../../core/trash';
import { quoteIdent } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';
import { readPeople } from './read';
import { cellTexts, scanPages, scanTables } from './scan';

/** Tables qui décrivent la fiche elle-même : y figurer n'est pas être cité. Effacées avec elle. */
const OWN_BY_ID = ['people_aliases', 'resources_capacities', 'resources_rates', 'resources_known_people'] as const;
/** Lignes du Journal qui règlent la fiche (capacité, taux) : elles la décrivent, et perdent leur contenu avec elle. */
const OWN_EVENT_KINDS: ReadonlySet<unknown> = new Set(['resource_capacity', 'resource_rate']);
const OWN: ReadonlySet<string> = new Set(['people', 'people_distinct', 'actors', ...OWN_BY_ID]);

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
      for (const p of readPeople(s.db).people) {
        if (!ids.has(p.id) || p.me) continue;
        const matcher = nameMatcher([p.name, ...p.aliases.map((a) => a.name)]);
        for (const e of own) {
          // Par le nom aussi : une fiche fusionnée avait un autre identifiant.
          if (e.entity_id === p.id || cellTexts(e.data).some((x) => matcher.test(x.text))) s.db.run("UPDATE events SET changes = '[]', data = ? WHERE seq = ?", token, e.seq);
        }
        for (const table of OWN_BY_ID) s.db.run(`DELETE FROM ${quoteIdent(table)} WHERE person_id = ?`, p.id);
        for (const name of [p.name, ...p.aliases.map((a) => a.name)]) s.db.run('DELETE FROM people_distinct WHERE name_a = ? OR name_b = ?', name, name);
        n += s.db.run('DELETE FROM people WHERE id = ?', p.id).changes;
      }
      return n;
    },
  };
}
