/**
 * Déplacement d'une carte du tableau commun (D-614) : un composant par projet, car les gestes et leurs fenêtres suivent la méthode du
 * projet. Le statut passe par `useTaskGestures`, comme dans les listes et Mon travail : règles, motif, champs demandés, « Annuler ».
 */
import { useEffect, useRef, useState } from 'react';
import { COMMON_LABELS, planMove, type CommonColumn } from '../../../core/domain/all-tasks';
import { followsStatusOf } from '../../../core/domain/board-status';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { itemReadOnlyReason } from '../../../core/domain/project-writable';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { call, toApiError } from '../../api/client';
import { useToast } from '../../components/toast';
import { Button, Modal } from '../../components/ui';
import { afterRefusal, useUndoOwner, type UndoOutcome } from '../../components/undo/last-gestures';
import { CHANGED_SINCE } from '../projects/tasks/task-gestures';
import { useTaskGestures } from '../projects/tasks/use-task-gestures';
import type { ProjectTasks, Task } from './data';

/** Rend `false` quand la carte est restée en place ; `true` si elle a bougé, ou si une question est posée. */
export type MoveTask = (task: Task, to: CommonColumn) => Promise<boolean>;

export const STATUS_KEPT = 'Dans ce projet, déplacer une carte ne change pas son statut : c’est le choix du chef de projet. Changez le statut dans la fiche.';

export function ProjectMover({ data, register }: { data: ProjectTasks; register: (projectId: string, move: MoveTask | null) => void }) {
  const { project, def } = data;
  const toast = useToast();
  const gestures = useTaskGestures(project.id, def);
  const owner = useUndoOwner();
  const [choice, setChoice] = useState<{ task: Task; to: CommonColumn; options: { to: string; label: string }[] } | null>(null);

  const refuse = (task: Task, why: string): false => {
    toast.error(`${qualifiedRef(project, task.item.ref)} n’a pas bougé`, [why]);
    return false;
  };
  /** Ne remet la case que si elle porte encore la valeur écrite. */
  const undoBox = async ({ item }: Task, written: boolean): Promise<UndoOutcome> => {
    try {
      const { done } = await call('board.getDone', { projectId: project.id });
      if (done.some((r) => r.itemId === item.id) !== written) return void toast.error('Rien n’a été annulé', [`${qualifiedRef(project, item.ref)} ${CHANGED_SINCE}.`]);
      await call('board.setDone', { itemId: item.id, done: !written });
      toast.success('C’est annulé.');
    } catch (e) {
      const err = toApiError(e);
      toast.error('Rien n’a été annulé', [err.message]);
      return afterRefusal(err);
    }
  };
  const move: MoveTask = async (task, to) => {
    const { item } = task;
    const readOnly = itemReadOnlyReason(project, def, item.typeKey);
    if (readOnly) return refuse(task, readOnly);
    try {
      const flow = findWorkflow(def, item.typeKey);
      const board = flow && def.views.find((v) => v.kind === 'kanban' && v.typeKeys.includes(item.typeKey));
      // Choix du chef de projet (D-293), relu au moment du geste.
      if (board && task.column !== to && !followsStatusOf((await call('board.get', { projectId: project.id, viewKey: board.key })).statusChoice)) return refuse(task, STATUS_KEPT);
      const plan = planMove(def, item, task.column, to, flow ? await call('items.availableTransitions', { id: item.id }) : []);
      if (plan.kind === 'refused') return refuse(task, plan.why);
      if (plan.kind === 'choose') {
        setChoice({ task, to, options: plan.options });
        return true;
      }
      if (plan.kind === 'state') return await gestures.status([item], plan.label, findState(flow, item.state)?.label);
      if (plan.kind === 'box') {
        await call('board.setDone', { itemId: item.id, done: plan.done });
        toast.success(`« ${item.title} » : ${plan.done ? 'marquée terminée' : 'n’est plus marquée terminée'}.`, { actions: [{ label: 'Annuler', run: () => undoBox(task, plan.done) }], about: [item.id], owner });
      }
      return true;
    } catch (e) {
      return refuse(task, toApiError(e).message);
    }
  };
  const latest = useRef(move);
  latest.current = move;
  useEffect(() => {
    register(project.id, (task, to) => latest.current(task, to));
    return () => register(project.id, null);
  }, [project.id, register]);

  return (
    <>
      {gestures.dialog}
      {choice && (
        <Modal title={`Quel statut pour « ${choice.task.item.title} » ?`} onClose={() => setChoice(null)} footer={<Button onClick={() => setChoice(null)}>Annuler</Button>}>
          <p>
            Le projet {project.name} a plusieurs statuts pour la colonne « {COMMON_LABELS[choice.to]} ».
          </p>
          <div className="all-tasks-choices">
            {choice.options.map((o) => (
              <Button
                key={o.to}
                onClick={() => {
                  const { item } = choice.task;
                  setChoice(null);
                  void gestures.status([item], o.label, findState(findWorkflow(def, item.typeKey), item.state)?.label);
                }}
              >
                {o.label}
              </Button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
