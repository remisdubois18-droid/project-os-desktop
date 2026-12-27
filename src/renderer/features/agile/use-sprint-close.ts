/** Clore un sprint, côté écran (D-710) : lance `closeSprint` dans un lot, dit ce qui a été fait et propose « Annuler ». */
import { useState } from 'react';
import type { AgileConfig } from '../../../core/agile/config';
import type { MethodDefinition } from '../../../core/contracts/method';
import { notSavedSentence, undoNotSavedSentence } from '../../api/atomic';
import { toApiError, withBatch } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import { publishUndoable } from '../projects/status-repeat/status-events';
import type { StatusUndoInfo } from '../projects/status-repeat/status-repeat-run';
import { undoWithGesture } from '../projects/status-repeat/status-repeat-screen';
import { skippedLine } from '../projects/tasks/use-task-gestures';
import { closedSentence } from './agile-texts';
import { closeSprint, undoClose, type CloseDone, type CloseRequest } from './sprint-run';

export interface SprintClose {
  busy: boolean;
  /** Raison du dernier refus ; rien n'a été écrit. */
  error: string;
  run(request: Omit<CloseRequest, 'projectId'>, destination: string): Promise<boolean>;
}

export function useSprintClose(projectId: string, def: MethodDefinition, config: AgileConfig): SprintClose {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const undo = async (done: CloseDone, next: Promise<StatusUndoInfo | null> | null) => {
    try {
      const made = await next;
      const r = await withBatch(async (inBatch) => {
        const back = await undoClose((fn) => fn(inBatch), config, projectId, done.undo);
        // L'action suivante d'un sprint qui se répète ne part que si le sprint est bien rouvert.
        const said = await undoWithGesture(inBatch, projectId, back.restoredIds.includes(done.sprint.id) ? [made] : []);
        return { ...back, said };
      });
      if (r.restored > 0) toast.success(['C’est annulé.', ...r.said, skippedLine(r.skipped)].filter(Boolean).join(' '));
      else toast.error('Rien n’a été annulé', [skippedLine(r.skipped)]);
    } catch (e) {
      toast.error('Rien n’a été annulé', [undoNotSavedSentence(toApiError(e).message)]);
    }
  };

  return {
    busy,
    error,
    run: async (request, destination) => {
      if (busy) return false;
      setBusy(true);
      setError('');
      try {
        const done = await closeSprint(withBatch, def, config, { ...request, projectId });
        const next = request.to !== null && done.sprint.state !== null ? publishUndoable({ projectId, itemId: done.sprint.id, state: done.sprint.state }) : null;
        const text = closedSentence({ name: done.sprint.title, closed: request.to !== null, moved: done.moved.length, destination: done.created ? `« ${done.created.title} »` : destination });
        toast.success([text, skippedLine(done.skipped)].filter(Boolean).join(' '), { actions: [{ label: 'Annuler', run: () => void undo(done, next) }], about: [done.sprint.id, ...done.moved.map((i) => i.id)] });
        return true;
      } catch (e) {
        const err = toApiError(e);
        setError(err.reasons.join(' ') || notSavedSentence(refusalText(err)));
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}
