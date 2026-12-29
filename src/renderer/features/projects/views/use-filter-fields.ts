/** Informations sur lesquelles le filtre d'une vue peut porter (D-920) : la liste de la fenêtre « Filtrer », et ce qu'il faut lire pour elles. */
import { useMemo } from 'react';
import { isPersonField, namesIn } from '../../../../core/domain/fields';
import { rulesWords, readyRules, ruleCount, filledRules, type RuleField } from '../../../../core/domain/filter-rules';
import { itemFilterFields } from '../../../../core/domain/item-filter-fields';
import { findType } from '../../../../core/domain/method-model';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { usePeople } from '../../../components/people-context';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { rulesReader, type FilterEnv, type KanbanFilter } from './kanban-filter';
import { useModuleColumnValues } from './module-columns';

/** Ce que la barre du filtre dit et propose des conditions. */
export interface RulesInfo {
  fields: readonly RuleField[];
  /** Les conditions qui jouent ici, en mots ; vide : aucune. */
  words: string;
  /** Conditions remplies qui portent sur une information que cette vue n'a pas. */
  elsewhere: number;
  currentName: (name: string) => string;
}

export function useFilterFields(a: { ctx: ProjectContext; typeKeys: readonly string[]; labels: readonly { id: string; name: string }[] | null; filter: KanbanFilter; today: string; currentName: (name: string) => string }): { info: RulesInfo; holds: NonNullable<FilterEnv['holds']> } {
  const { ctx, labels, filter, today, currentName } = a;
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const people = usePeople();
  const types = a.typeKeys.join(' ');
  const fields = useMemo(() => {
    const typeKeys = types.split(' ');
    const cited = new Set<string>((people ?? []).map((p) => p.name));
    for (const i of ctx.items) if (typeKeys.includes(i.typeKey)) for (const f of findType(def, i.typeKey)?.fields ?? []) if (isPersonField(f)) for (const n of namesIn(i.fields[f.key])) cited.add(n.trim());
    return itemFilterFields({ def, typeKeys, labels, items: ctx.items, people: [...cited].sort((x, y) => x.localeCompare(y, 'fr')), computed: !copy });
  }, [def, types, labels, ctx.items, people, copy]);
  const byKey = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);
  const filled = filledRules(filter.rules);
  const computed = useModuleColumnValues(ctx, (filled?.groups ?? []).flatMap((g) => g.rules.map((r) => r.field)).filter((k) => isModuleColumn(k) && byKey.has(k)));
  const ready = readyRules(filled, byKey);
  return {
    info: {
      fields,
      words: ready ? rulesWords(ready, byKey, currentName) : '',
      elsewhere: ruleCount(filled) - ruleCount(filled && { ...filled, groups: filled.groups.map((g) => ({ ...g, rules: g.rules.filter((r) => byKey.has(r.field)) })) }),
      currentName,
    },
    holds: rulesReader({ def, items: ctx.items, fields: byKey, today, cells: computed.data, currentName }),
  };
}
