/** Dit, après une date changée hors du planning, quelles suivantes ne tiennent plus, et propose de les repousser (D-635). */
import { useRef } from 'react';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { call, toApiError, withBatch } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { screenOwner } from '../../../components/undo/last-gestures';
import { ONLY_BY_BUTTON, PUSH, pushedNone, successorsLate, successorsUnplanned } from '../calendar-move/calendar-move-messages';
import * as G from '../gantt/gantt-messages';
import { undoChange, type Atomic, type GanttCall } from '../gantt/gantt-write';
import { loadDueDays } from '../views/use-automations';
import { loadTeamCalendar } from '../views/use-plan-days';
import { lateSuccessors, pushSuccessors, type LateReads, type Pushed } from './late-successors';

const READS: LateReads = { call, dueDays: (projectId) => loadDueDays(toIsoDate(new Date()), projectId), team: loadTeamCalendar };
const NOT_PUSHED = 'Les suivantes n’ont pas été repoussées';

/** À appeler avec les éléments dont une date vient d'être enregistrée. */
export function useLateSuccessors(projectId: string, def: MethodDefinition): (ids: readonly string[]) => void {
  const toast = useToast();
  // Deux dates changées coup sur coup : seule la dernière réponse parle.
  const turn = useRef(0);
  const group = `late-successors-${projectId}`;

  const undo = ({ steps, refs, text }: Pushed, byKey?: true) =>
    undoChange(call as unknown as GanttCall, { kind: 'shift', steps }, undefined, withBatch as unknown as Atomic<GanttCall>).then((r) => {
      if (!r.ok) return toast.error(G.undoRefused(r.why));
      return toast.success(r.value ? G.undoReport(r.value.restored, r.value.kept.map((k) => ({ ref: refs.get(k.itemId) ?? '', why: k.why }))) : byKey ? G.undoneWhat(text) : G.announceUndone);
    });
  const push = (ids: readonly string[]) =>
    pushSuccessors(READS, withBatch, projectId, def, ids).then(
      (r) => {
        if (r.failed) toast.error(NOT_PUSHED, [r.text]);
        else if (r.steps.length === 0) toast.info(r.text || pushedNone);
        else toast.success(r.text, { actions: [{ label: G.UNDO, run: (byKey) => undo(r, byKey) }], owner: screenOwner() });
      },
      (e: unknown) => toast.error(NOT_PUSHED, [toApiError(e).message]),
    );

  return (ids) => {
    if (ids.length === 0) return;
    const mine = ++turn.current;
    void lateSuccessors(READS, projectId, def, ids).then(
      ({ refs, why }) => {
        if (mine !== turn.current) return;
        if (refs.length > 0) toast.info(`${successorsLate(refs)} ${ONLY_BY_BUTTON}`, { group, actions: [{ label: PUSH, run: () => void push(ids) }] });
        else if (why) toast.info(successorsUnplanned(why), { group });
      },
      // La date est bien enregistrée ; le Planning montrera un éventuel retard.
      () => undefined,
    );
  };
}
