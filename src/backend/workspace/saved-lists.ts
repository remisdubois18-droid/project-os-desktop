/** Vues de liste enregistrées par la personne (D-561, D-921), rangées dans `ui_preferences` : le module « ui » et l'effacement d'une fiche les réécrivent. */
import { readDocument, type ColorRule, type ListsLayout } from '../../core/ui/layout';
import type { FilterRule, FilterRules } from '../../core/contracts/filter-rules';
import type { WorkspaceSession } from './session';

export type SavedList = ListsLayout['lists'][string]['saved'][number];

/** Couleurs d'un projet (D-1092) : mêmes conditions, mêmes personnes qu'une vue enregistrée. `change` rend `null` pour en retirer une. */
export function changeListColors(s: WorkspaceSession, change: (rule: ColorRule) => ColorRule | null): number {
  let n = 0;
  for (const row of listRows(s)) {
    const doc = readDocument(row.scope, row.data);
    if (doc?.format !== 'project-os/ui-lists' || !doc.colors) continue;
    const colors = doc.colors.map(change);
    const changed = colors.filter((c, i) => c !== doc.colors![i]).length;
    if (changed === 0) continue;
    n += changed;
    write(s, row, { ...doc, colors: colors.filter((c) => c !== null) });
  }
  return n;
}

type ListsRow = { account_key: string; scope: string; data: string };
const listRows = (s: WorkspaceSession) => s.db.all<ListsRow>("SELECT account_key, scope, data FROM ui_preferences WHERE scope LIKE 'lists:%'");
const write = (s: WorkspaceSession, row: ListsRow, doc: ListsLayout) => s.db.run('UPDATE ui_preferences SET data = ?, rev = rev + 1, updated_at = ? WHERE account_key = ? AND scope = ?', JSON.stringify(doc), s.now(), row.account_key, row.scope);

/** Réécrit les vues de liste enregistrées, tous projets et « Toutes les tâches » ; `change` rend `null` pour en retirer une. Rend le nombre de vues changées. */
export function changeSavedLists(s: WorkspaceSession, change: (view: SavedList) => SavedList | null): number {
  let n = 0;
  for (const row of listRows(s)) {
    const doc = readDocument(row.scope, row.data);
    if (doc?.format !== 'project-os/ui-lists') continue;
    const before = n;
    const lists = Object.fromEntries(
      Object.entries(doc.lists).map(([key, entry]) => [
        key,
        {
          ...entry,
          saved: entry.saved.flatMap((view) => {
            const next = change(view);
            if (next !== view) n += 1;
            return next ? [next] : [];
          }),
        },
      ]),
    );
    if (n > before) write(s, row, { ...doc, lists });
  }
  return n;
}

const naming = (rules: FilterRules, projectId: string) => rules.groups.some((g) => g.rules.some((r) => r.values.includes(projectId)));
const without = (rules: FilterRules, projectId: string): FilterRules => ({ ...rules, groups: rules.groups.map((g) => ({ ...g, rules: g.rules.map((r) => ({ ...r, values: r.values.filter((v) => v !== projectId) })) })) });

/**
 * Conditions d'une couleur sans un projet effacé (D-1165). Une condition qui ne citait que lui ne peut plus être remplie : reliée par « ou », elle
 * part seule ; reliée par « et », tout ce qui en dépend part, car le reste seul colorerait autre chose. `null` : il ne reste aucune condition.
 */
function colorWithout(rules: FilterRules, projectId: string): FilterRules | null {
  const dead = (r: FilterRule) => r.values.length > 0 && r.values.every((v) => v === projectId);
  const kept = rules.groups.flatMap((g) => {
    if (!g.rules.some(dead)) return [g];
    const left = g.rules.filter((r) => !dead(r));
    return g.match === 'all' || left.length === 0 ? [] : [{ ...g, rules: left }];
  });
  if (kept.length < rules.groups.length && rules.match === 'all') return null;
  const live = kept.some((g) => g.rules.some((r) => r.values.length > 0 || (r.people?.length ?? 0) > 0 || r.op === 'empty' || r.op === 'filled'));
  return live ? without({ ...rules, groups: kept }, projectId) : null;
}

/**
 * Un projet effacé pour de bon (D-379) : ses vues dans « Toutes les tâches » partent, et son identifiant quitte les conditions des autres vues et des
 * couleurs, selon `colorWithout`.
 */
export function forgetProjectInLists(s: WorkspaceSession, projectId: string): number {
  const colors = changeListColors(s, (rule) => {
    if (!naming(rule.rules, projectId)) return rule;
    const rules = colorWithout(rule.rules, projectId);
    return rules && { ...rule, rules };
  });
  return colors + changeSavedLists(s, (view) => {
    const { filter, project } = view.display;
    if (project === projectId) return null;
    if (!filter?.rules || !naming(filter.rules, projectId)) return view;
    return { ...view, display: { ...view.display, filter: { ...filter, rules: without(filter.rules, projectId) } } };
  });
}
