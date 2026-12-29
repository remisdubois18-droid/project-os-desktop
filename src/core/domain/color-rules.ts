/**
 * Couleurs selon une condition (D-1092, UC-16) : une présentation choisie par la personne, la même dans toutes les vues d'un projet. La première
 * règle remplie donne sa couleur. Une règle incomplète, ou qui porte sur une information que la vue n'a pas, ne colore rien. Fonctions pures.
 */
import type { FilterRules } from '../contracts/filter-rules';
import type { Item, ModuleColumnValues } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { ColorRule } from '../ui/layout';
import { filledRules, readyRules, ruleCount, rulesHold, rulesWords, type RuleField } from './filter-rules';
import { itemFilterValue } from './item-filter-fields';
import type { LabelColorKey } from './labels';
import { isModuleColumn } from './view-columns';

/** Règle prête à jouer dans une vue, et ce qu'elle dit. */
export interface ReadyColor {
  color: LabelColorKey;
  rules: FilterRules;
  words: string;
}

/** Une règle dont une condition manque ici ne joue pas du tout : ses autres conditions seules diraient autre chose. */
export function readyColors(rules: readonly ColorRule[], fields: ReadonlyMap<string, RuleField>, currentName?: (name: string) => string): ReadyColor[] {
  return rules.flatMap((r) => {
    const filled = filledRules(r.rules);
    const ready = readyRules(filled, fields);
    return ready && ruleCount(ready) === ruleCount(filled) ? [{ color: r.color, rules: ready, words: rulesWords(ready, fields, currentName) }] : [];
  });
}

export interface ColorReads {
  def: MethodDefinition;
  fields: ReadonlyMap<string, RuleField>;
  labelIdsOf: (itemId: string) => readonly string[];
  cells?: ModuleColumnValues | null | undefined;
  today: string;
  currentName?: ((name: string) => string) | undefined;
}

/** Couleur de chaque élément coloré. */
export function itemColors(items: readonly Item[], ready: readonly ReadyColor[], reads: ColorReads): Map<string, LabelColorKey> {
  const out = new Map<string, LabelColorKey>();
  // Une colonne calculée pas encore lue ne colore rien : sa valeur est inconnue, pas vide.
  const known = ready.filter((r) => r.rules.groups.every((g) => g.rules.every((x) => !isModuleColumn(x.field) || reads.cells?.[x.field] !== undefined)));
  if (known.length === 0) return out;
  for (const item of items) {
    const valueOf = (key: string) => itemFilterValue(reads.def, item, reads.fields.get(key)!, reads);
    const hit = known.find((r) => rulesHold(r.rules, reads.fields, valueOf, reads));
    if (hit) out.set(item.id, hit.color);
  }
  return out;
}
