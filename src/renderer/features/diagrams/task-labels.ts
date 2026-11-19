/**
 * Tâches reliées aux branches d'un schéma (chantier SCHEMAS, T2a), sans React. Le schéma ne range que l'identifiant d'une tâche
 * (`itemId`), jamais son titre : un lecteur du schéma peut ne pas lire la tâche.
 *
 * Les titres viennent des éléments **que la page du projet a déjà lus** pour le compte courant (`ProjectContext.items`, une
 * lecture groupée sous contrôle d'accès, rechargée après chaque écriture : le libellé suit le renommage). L'écran des schémas
 * ne fait donc **aucun appel de plus** : ni lecture par nœud, ni appel « pour voir » qui inscrirait un refus au Journal en
 * équipe. Une tâche illisible, supprimée ou absente reçoit le libellé neutre, sans rien dire de plus.
 */
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';

export const TASK_UNAVAILABLE = 'Tâche non accessible';

export interface LinkableTask {
  id: string;
  label: string;
}

const labelOf = (item: Pick<Item, 'ref' | 'title'>) => `${item.ref} ${item.title}`.trim();

/** Tâches que la branche peut désigner : éléments lus, non supprimés, d'un type qui n'est ni un document ni une réunion. */
export function linkableTasks(items: readonly Item[], method: MethodDefinition): LinkableTask[] {
  const excluded = new Set(method.objectTypes.filter((t) => t.traits.includes('document') || t.traits.includes('meeting')).map((t) => t.key));
  return items.filter((i) => !i.deletedAt && !excluded.has(i.typeKey)).map((i) => ({ id: i.id, label: labelOf(i) }));
}

/** Libellé affichable d'une tâche reliée : son titre si le compte la lit, sinon le libellé neutre. */
export function taskLabeler(tasks: readonly LinkableTask[]): (itemId: string) => string {
  const byId = new Map(tasks.map((t) => [t.id, t.label]));
  return (itemId) => byId.get(itemId) ?? TASK_UNAVAILABLE;
}
