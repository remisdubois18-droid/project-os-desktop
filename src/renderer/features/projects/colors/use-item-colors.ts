/**
 * Couleurs d'un projet choisies par la personne (D-1092), gardées dans ses préférences (`lists:<projet>`) : la même règle colore la liste, le
 * Kanban, le Planning et le Calendrier. L'écran change pendant le réglage ; l'écriture se fait à la fermeture de la fenêtre.
 */
import { useMemo, useState } from 'react';
import { filledRules } from '../../../../core/domain/filter-rules';
import { itemColors, readyColors, type ReadyColor } from '../../../../core/domain/color-rules';
import type { LabelColorKey } from '../../../../core/domain/labels';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import type { ColorRule } from '../../../../core/ui/layout';
import { usePrefs } from '../../../shell/menu/usePreferences';
import type { ProjectContext } from '../../types';
import { changeColors } from '../tasks/list-views';
import type { RulesInfo } from '../views/use-filter-fields';
import { useModuleColumnValues } from '../views/module-columns';

const NONE: readonly ColorRule[] = [];

export interface ItemColors {
  of: (itemId: string) => LabelColorKey | undefined;
  byId: ReadonlyMap<string, LabelColorKey>;
  /** Éléments qui prennent une couleur, filtre non compris, sans les cartes archivées. */
  count: number;
  /** Règles qui jouent dans cette vue, dans l'ordre. */
  legend: readonly ReadyColor[];
  rules: readonly ColorRule[];
  info: RulesInfo;
  /** Les choix se gardent d'une ouverture à l'autre. */
  keeps: boolean;
  /** Les couleurs gardées sont lues : avant, les régler les effacerait. */
  ready: boolean;
  /** Montre sans écrire. */
  show: (rules: readonly ColorRule[]) => void;
  save: (rules: readonly ColorRule[]) => Promise<void>;
}

export function useItemColors(a: { ctx: ProjectContext; info: RulesInfo; typeKeys: readonly string[]; assignments: readonly { itemId: string; labelId: string }[] | undefined; archived: ReadonlySet<string>; today: string }): ItemColors {
  const { ctx, info, assignments, archived, today } = a;
  const projectId = ctx.project.id;
  const prefs = usePrefs();
  // Ce que l'écran vient de choisir passe devant la lecture, qui arrive après l'écriture.
  const [local, setLocal] = useState<{ projectId: string; rules: readonly ColorRule[] } | null>(null);
  const rules = local?.projectId === projectId ? local.rules : (prefs?.lists?.(projectId)?.colors ?? NONE);
  const fields = useMemo(() => new Map(info.fields.map((f) => [f.key, f])), [info.fields]);
  const { currentName } = info;
  // `currentName` change à chaque rendu ; la liste des personnes est déjà dans `fields`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const legend = useMemo(() => readyColors(rules, fields, currentName), [rules, fields]);
  const computed = useModuleColumnValues(ctx, [...new Set(legend.flatMap((r) => r.rules.groups.flatMap((g) => g.rules.map((x) => x.field).filter(isModuleColumn))))]);
  const def = ctx.method.definition;
  const types = a.typeKeys.join(' ');
  // Garde la même table tant que rien ne change : le Planning ne refait ses barres que pour une couleur nouvelle.
  const byId = useMemo(() => {
    const typeKeys = types.split(' ');
    const labels = new Map<string, string[]>();
    for (const x of assignments ?? []) labels.set(x.itemId, [...(labels.get(x.itemId) ?? []), x.labelId]);
    return itemColors(ctx.items.filter((i) => typeKeys.includes(i.typeKey)), legend, { def, fields, labelIdsOf: (id) => labels.get(id) ?? [], cells: computed.data, today, currentName });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.items, types, legend, def, fields, assignments, computed.data, today]);
  const show = (next: readonly ColorRule[]) => setLocal({ projectId, rules: next });
  return {
    of: (id) => byId.get(id),
    byId,
    count: [...byId.keys()].filter((id) => !archived.has(id)).length,
    legend,
    rules,
    info,
    keeps: prefs?.canSave === true,
    ready: prefs === null || prefs.canSave || prefs.cannotSaveReason !== null,
    show,
    save: async (next) => {
      const kept = next.flatMap((r) => {
        const filled = filledRules(r.rules);
        return filled ? [{ ...r, rules: filled }] : [];
      });
      show(kept);
      if (prefs && !prefs.cannotSaveReason) await changeColors({ projectId, save: prefs.save }, kept);
    },
  };
}
