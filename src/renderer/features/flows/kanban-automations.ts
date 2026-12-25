/** Ce que le Kanban du projet fait déjà tout seul (règles, boutons, répétitions, D-112), dit dans la rubrique « Automatismes ». */
import type { AutomationState } from '../../../core/contracts/api/automations';
import type { RulesState } from '../../../core/contracts/api/rules';
import type { MethodDefinition } from '../../../core/contracts/method';
import { plural } from '../../../core/domain/text';

export interface KanbanAutomations {
  text: string;
  /** Premier tableau qui en a. */
  viewKey: string;
}

/** Sans ce qui est archivé, ni ce qui reste d'un tableau que la méthode n'a plus ; `null` : rien à dire. */
export function kanbanAutomations(def: MethodDefinition, a: AutomationState, r: RulesState): KanbanAutomations | null {
  const boards = def.views.filter((v) => v.kind === 'kanban').map((v) => v.key);
  const live = (list: readonly { viewKey: string; archivedAt: string | null }[]) => list.filter((x) => x.archivedAt === null && boards.includes(x.viewKey));
  const rules = live(r.rules);
  const buttons = live(a.buttons);
  const repeats = live([...a.dueRepeats, ...a.cardRepeats]);
  const viewKey = boards.find((key) => [...rules, ...buttons, ...repeats].some((x) => x.viewKey === key));
  if (viewKey === undefined) return null;
  const parts = [
    ...(rules.length > 0 ? [plural(rules.length, 'règle', 'règles')] : []),
    ...(buttons.length > 0 ? [plural(buttons.length, 'bouton', 'boutons')] : []),
    ...(repeats.length > 0 ? [plural(repeats.length, 'répétition', 'répétitions')] : []),
  ];
  return { text: `Le Kanban de ce projet a aussi ${new Intl.ListFormat('fr').format(parts)}.`, viewKey };
}
