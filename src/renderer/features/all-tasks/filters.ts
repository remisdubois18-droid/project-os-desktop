/** Filtres de « Toutes les tâches » (D-614, D-920) : les listes de la ligne d'outils, les conditions, et leur forme dans une vue enregistrée (D-923). */
import type { FilterRules, StoredFilter } from '../../../core/contracts/filter-rules';
import { dueMatches, type DueFilter } from '../../../core/domain/all-tasks';
import { taskValue } from '../../../core/domain/all-tasks-list';
import { filledRules, readyRules, rulesHold, type RuleField } from '../../../core/domain/filter-rules';
import { projectPrefix } from '../../../core/domain/qualified-ref';
import { searchFold } from '../../../core/domain/search-text';
import type { ListDisplay } from '../../../core/ui/layout';
import type { ProjectTasks } from './data';

export interface Filters {
  project: string;
  person: string;
  due: DueFilter;
  text: string;
  byProject: boolean;
  rules: FilterRules | null;
}
export const NO_FILTER: Filters = { project: '', person: '', due: 'all', text: '', byProject: false, rules: null };
export const NOBODY = '\u0000';

export interface FilterReads {
  today: string;
  fields: ReadonlyMap<string, RuleField>;
  currentName: (name: string) => string;
}

export function filtered(projects: readonly ProjectTasks[], f: Filters, { today, fields, currentName }: FilterReads): ProjectTasks[] {
  const words = searchFold(f.text).split(/\s+/).filter(Boolean);
  const rules = readyRules(f.rules, fields);
  return projects.flatMap((p) => {
    if (f.project && p.project.id !== f.project) return [];
    const tasks = p.tasks.filter((t) => {
      if (f.person && (f.person === NOBODY ? t.person !== null : t.person !== f.person)) return false;
      if (!dueMatches(f.due, t.due, t.late, today)) return false;
      if (rules && !rulesHold(rules, fields, (key) => taskValue(p, t, fields.get(key)!), { today, currentName })) return false;
      if (words.length === 0) return true;
      const text = searchFold(`${projectPrefix(p.project)} ${t.item.ref} ${t.item.title}`);
      return words.every((w) => text.includes(w));
    });
    return tasks.length > 0 ? [{ ...p, tasks }] : [];
  });
}

/** Ce qu'une vue enregistrée garde des filtres. */
export function storedOf(f: Filters): Pick<ListDisplay, 'filter' | 'project'> {
  const rules = filledRules(f.rules);
  const text = f.text.trim();
  const filter: StoredFilter | null =
    text || f.person || f.due !== 'all' || rules
      ? { text, labelIds: [], noLabel: false, people: f.person && f.person !== NOBODY ? [f.person] : [], noPerson: f.person === NOBODY, due: f.due === 'all' ? [] : [f.due], done: 'all', mine: false, ...(rules ? { rules } : {}) }
      : null;
  return { filter, ...(f.project ? { project: f.project } : {}) };
}

const DUES: readonly DueFilter[] = ['late', 'week', 'none'];
/** Filtres d'une vue enregistrée ; le rangement du Kanban par projet n'en fait pas partie. */
export function filtersOf({ filter, project }: Pick<ListDisplay, 'filter' | 'project'>): Omit<Filters, 'byProject'> {
  return {
    project: project ?? '',
    person: filter?.noPerson ? NOBODY : (filter?.people[0] ?? ''),
    due: DUES.find((d) => d === filter?.due[0]) ?? 'all',
    text: filter?.text ?? '',
    rules: filter?.rules ?? null,
  };
}
