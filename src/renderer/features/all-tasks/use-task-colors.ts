/** Couleurs de « Toutes les tâches » (D-1165) : des règles propres à la page, sur les informations communes aux projets, les mêmes dans ses quatre affichages. */
import { useCallback, useMemo } from 'react';
import { taskColors } from '../../../core/domain/all-tasks-list';
import type { RuleField } from '../../../core/domain/filter-rules';
import { ALL_TASKS_LISTS } from '../../../core/ui/layout';
import { useColorRules, type ItemColors } from '../projects/colors/use-color-rules';
import type { ProjectTasks } from './data';

export function useTaskColors(projects: readonly ProjectTasks[] | undefined, info: { fields: readonly RuleField[]; currentName: (name: string) => string }, today: string): ItemColors {
  const { fields, ...own } = useColorRules(ALL_TASKS_LISTS, info);
  const { currentName } = info;
  const byId = useMemo(() => taskColors(projects ?? [], own.legend, fields, { today, currentName }), [projects, own.legend, fields, today, currentName]);
  // Stable tant que les couleurs ne changent pas : une frise de mille lignes ne se redessine pas à chaque frappe.
  const of = useCallback((id: string) => byId.get(id), [byId]);
  return { ...own, of, byId, count: byId.size, where: 'dans les quatre affichages de « Toutes les tâches »' };
}
