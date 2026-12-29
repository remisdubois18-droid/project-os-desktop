/**
 * Personne d'une recherche enregistrée (D-600) : elle suit le renommage et la fusion. C'est un raccourci, pas une citation : elle n'empêche pas le
 * retrait. Le titre donné à la recherche et ses mots restent tels que la personne les a écrits.
 */
import { filterCites, mapFilterPeople, mapRulesPeople } from '../../../core/domain/filter-rules';
import { sameName } from '../../../core/domain/workcal-resolve';
import type { PersonNameHolder } from '../../../core/people/fields';
import { readDocument } from '../../../core/ui/layout';
import { changeListColors, changeSavedLists } from '../../workspace/saved-lists';
import type { WorkspaceSession } from '../../workspace/session';

export class SavedSearchNames implements PersonNameHolder {
  readonly ofWorkspace = true;
  readonly what = ['recherche enregistrée', 'recherches enregistrées'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  usage(): number {
    return 0;
  }

  /** Préférences de cet ordinateur : aucun événement, comme les autres écritures de ce module. */
  replace(from: string, to: string): number {
    let n = 0;
    for (const row of this.s.db.all<{ account_key: string; data: string }>("SELECT account_key, data FROM ui_preferences WHERE scope = 'searches'")) {
      const doc = readDocument('searches', row.data);
      if (doc?.format !== 'project-os/ui-searches') continue;
      const cites = doc.searches.filter((x) => x.person?.kind === 'named' && sameName(x.person.name, from) && x.person.name !== to);
      if (cites.length === 0) continue;
      const searches = doc.searches.map((x) => (cites.includes(x) ? { ...x, person: { kind: 'named' as const, name: to } } : x));
      this.s.db.run("UPDATE ui_preferences SET data = ?, rev = rev + 1, updated_at = ? WHERE account_key = ? AND scope = 'searches'", JSON.stringify({ ...doc, searches }), this.s.now(), row.account_key);
      n += cites.length;
    }
    return n;
  }
}

/** Personnes du filtre d'une vue de liste enregistrée (D-921) : mêmes règles qu'une recherche. */
export class SavedListNames implements PersonNameHolder {
  readonly ofWorkspace = true;
  readonly what = ['vue de liste ou couleur enregistrée', 'vues de liste ou couleurs enregistrées'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  usage(): number {
    return 0;
  }

  replace(from: string, to: string): number {
    const colors = changeListColors(this.s, (c) => {
      const rules = mapRulesPeople(c.rules, (p) => (sameName(p, from) ? to : p));
      return rules === c.rules ? c : { ...c, rules };
    });
    return colors + changeSavedLists(this.s, (view) => {
      const filter = view.display.filter;
      if (!filter || !filterCites(filter, (p) => sameName(p, from))) return view;
      const next = mapFilterPeople(filter, (p) => (sameName(p, from) ? to : p));
      return next === filter ? view : { ...view, display: { ...view.display, filter: next } };
    });
  }
}
