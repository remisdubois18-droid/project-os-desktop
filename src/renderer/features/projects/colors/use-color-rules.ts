/**
 * Règles de couleur d'un endroit (D-1092, D-1165), gardées dans les préférences de la personne (`lists:<projet>`, `lists:all-tasks`). L'écran change
 * pendant le réglage ; l'écriture se fait à la fermeture de la fenêtre.
 */
import { useMemo, useState } from 'react';
import { readyColors, type ReadyColor } from '../../../../core/domain/color-rules';
import { filledRules, type RuleField } from '../../../../core/domain/filter-rules';
import type { LabelColorKey } from '../../../../core/domain/labels';
import type { ColorRule } from '../../../../core/ui/layout';
import { usePrefs } from '../../../shell/menu/usePreferences';
import { changeColors } from '../tasks/list-views';
import type { RulesInfo } from '../views/use-filter-fields';

const NONE: readonly ColorRule[] = [];

export interface ColorRules {
  /** Règles qui jouent dans cette vue, dans l'ordre. */
  legend: readonly ReadyColor[];
  rules: readonly ColorRule[];
  info: Pick<RulesInfo, 'fields' | 'currentName'>;
  /** Les choix se gardent d'une ouverture à l'autre. */
  keeps: boolean;
  /** Les couleurs gardées sont lues : avant, les régler les effacerait. */
  ready: boolean;
  /** Montre sans écrire. */
  show: (rules: readonly ColorRule[]) => void;
  save: (rules: readonly ColorRule[]) => Promise<void>;
}

export interface ItemColors extends ColorRules {
  of: (itemId: string) => LabelColorKey | undefined;
  byId: ReadonlyMap<string, LabelColorKey>;
  /** Éléments qui prennent une couleur, filtre non compris, sans les cartes archivées. */
  count: number;
  /** Où valent ces couleurs, dans la fenêtre de réglage ; absent : « ce projet ». */
  where?: string;
}

/** `place` : l'identifiant du projet, ou `ALL_TASKS_LISTS`. */
export function useColorRules(place: string, info: ColorRules['info']): ColorRules & { fields: ReadonlyMap<string, RuleField> } {
  const prefs = usePrefs();
  // Ce que l'écran vient de choisir passe devant la lecture, qui arrive après l'écriture.
  const [local, setLocal] = useState<{ place: string; rules: readonly ColorRule[] } | null>(null);
  const rules = local?.place === place ? local.rules : (prefs?.lists?.(place)?.colors ?? NONE);
  const fields = useMemo(() => new Map(info.fields.map((f) => [f.key, f])), [info.fields]);
  // `currentName` change à chaque rendu ; la liste des personnes est déjà dans `fields`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const legend = useMemo(() => readyColors(rules, fields, info.currentName), [rules, fields]);
  const show = (next: readonly ColorRule[]) => setLocal({ place, rules: next });
  return {
    fields,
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
      if (prefs && !prefs.cannotSaveReason) await changeColors({ projectId: place, save: prefs.save }, kept);
    },
  };
}
