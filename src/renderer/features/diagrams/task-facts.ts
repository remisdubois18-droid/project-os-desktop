/**
 * Données d'une tâche reliée, montrées sous sa forme (D-723), sans React. Le schéma ne range que le choix (`show`) ; les valeurs viennent des
 * éléments que la page du projet a déjà lus : elles suivent la tâche, et n'entrent ni dans le fichier du schéma, ni dans ses exports.
 */
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { DiagramShownData } from '../../../core/diagrams';
import { toIsoDate } from '../../../core/domain/dates';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { dueDate, isClosedItem } from '../../../core/domain/work-due';
import { assigneeOf } from '../../../core/reminders/work';
import type { TaskFact } from '../../components/diagram/task-fact';
import { formatDate } from '../../components/dates';

export const SHOWN_DATA_LABELS: Readonly<Record<DiagramShownData, string>> = { state: 'Statut', assignee: 'Responsable', due: 'Échéance', progress: 'Avancement' };

function factOf(key: DiagramShownData, item: Item, def: MethodDefinition, today: string): TaskFact | null {
  if (key === 'state') {
    const label = findState(findWorkflow(def, item.typeKey), item.state)?.label;
    return label ? { text: label } : null;
  }
  if (key === 'assignee') {
    const who = assigneeOf(def, item);
    return who ? { text: who } : null;
  }
  if (key === 'progress') return item.percentComplete === undefined ? null : { text: `${item.percentComplete} %` };
  const due = dueDate(def, item);
  if (!due) return null;
  // Sans statut, rien ne dit que la carte est finie : aucun retard n'est annoncé.
  const late = due < today && !isClosedItem(def, item, true);
  return late ? { text: `${formatDate(due)}, en retard`, late } : { text: formatDate(due) };
}

export function taskFacts(items: readonly Item[], def: MethodDefinition, show: readonly DiagramShownData[], today = toIsoDate(new Date())): (itemId: string) => readonly TaskFact[] {
  const byId = new Map(items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  return (itemId) => {
    const item = byId.get(itemId);
    return item ? show.map((key) => factOf(key, item, def, today)).filter((f) => f !== null) : [];
  };
}
