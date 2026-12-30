/** Vues de liste enregistrées par la personne (D-561, D-921), rangées dans `ui_preferences` : le module « ui » et l'effacement d'une fiche les réécrivent. */
import { readDocument, type ColorRule, type ListsLayout } from '../../core/ui/layout';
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

/** Un projet effacé pour de bon (D-379) : ses vues dans « Toutes les tâches » partent, et son identifiant quitte les conditions des autres. */
export function forgetProjectInLists(s: WorkspaceSession, projectId: string): number {
  return changeSavedLists(s, (view) => {
    const { filter, project } = view.display;
    if (project === projectId) return null;
    if (!filter?.rules?.groups.some((g) => g.rules.some((r) => r.values.includes(projectId)))) return view;
    const groups = filter.rules.groups.map((g) => ({ ...g, rules: g.rules.map((r) => ({ ...r, values: r.values.filter((v) => v !== projectId) })) }));
    return { ...view, display: { ...view.display, filter: { ...filter, rules: { ...filter.rules, groups } } } };
  });
}
