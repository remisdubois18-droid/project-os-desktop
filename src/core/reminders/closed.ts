/**
 * Fermeture d'un élément pour un rappel (D-602) ou un automatisme d'échéance (D-603) : terminé ou annulé, plus rien à rappeler. Une carte
 * sans statuts est terminée quand la case « Terminé » de son Kanban est cochée, comme pour les rappels du tableau (D-69).
 */
import type { MethodDefinition } from '../contracts/method';
import { cardHasDoneBox } from '../domain/board-done';
import { stateCategory } from '../domain/method-model';

export function closedAs(def: MethodDefinition, item: { typeKey: string; state: string | null; boardDone: boolean }): 'done' | 'cancelled' | null {
  const category = stateCategory(def, item.typeKey, item.state);
  if (category === 'done' || category === 'cancelled') return category;
  return item.boardDone && cardHasDoneBox(def, item.typeKey) ? 'done' : null;
}
