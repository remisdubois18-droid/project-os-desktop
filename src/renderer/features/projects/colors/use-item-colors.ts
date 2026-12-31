/** Couleurs d'un projet choisies par la personne (D-1092) : la même règle colore la liste, le Kanban, le Planning et le Calendrier. */
import { useMemo } from 'react';
import { itemColors } from '../../../../core/domain/color-rules';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { pushTo } from '../../../../core/domain/grouping';
import type { ProjectContext } from '../../types';
import { useModuleColumnValues } from '../views/module-columns';
import { useColorRules, type ColorRules, type ItemColors } from './use-color-rules';

export type { ItemColors } from './use-color-rules';

export function useItemColors(a: { ctx: ProjectContext; info: ColorRules['info']; typeKeys: readonly string[]; assignments: readonly { itemId: string; labelId: string }[] | undefined; archived: ReadonlySet<string>; today: string }): ItemColors {
  const { ctx, info, assignments, archived, today } = a;
  const { fields, ...own } = useColorRules(ctx.project.id, info);
  const { legend } = own;
  const { currentName } = info;
  const computed = useModuleColumnValues(ctx, [...new Set(legend.flatMap((r) => r.rules.groups.flatMap((g) => g.rules.map((x) => x.field).filter(isModuleColumn))))]);
  const def = ctx.method.definition;
  const types = a.typeKeys.join(' ');
  // Garde la même table tant que rien ne change : le Planning ne refait ses barres que pour une couleur nouvelle.
  const byId = useMemo(() => {
    const typeKeys = types.split(' ');
    const labels = new Map<string, string[]>();
    for (const x of assignments ?? []) pushTo(labels, x.itemId, x.labelId);
    return itemColors(ctx.items.filter((i) => typeKeys.includes(i.typeKey)), legend, { def, fields, labelIdsOf: (id) => labels.get(id) ?? [], cells: computed.data, today, currentName });
    // `currentName` change à chaque rendu ; la liste des personnes est déjà dans `fields`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.items, types, legend, def, fields, assignments, computed.data, today]);
  return { ...own, of: (id) => byId.get(id), byId, count: [...byId.keys()].filter((id) => !archived.has(id)).length };
}
