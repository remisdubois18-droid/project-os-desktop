/** Gestes d'un déploiement, côté écran (D-780) : lance `rollout-run.ts`, dit ce qui a été fait, ce qui ne l'a pas été, et propose « Annuler ». */
import { useState } from 'react';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import type { RolloutGrid } from '../../../core/rollout/config';
import { toIsoDate } from '../../../core/domain/dates';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { notSavedSentence, undoNotSavedSentence } from '../../api/atomic';
import { toApiError, withBatch } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { publishUndoable } from '../projects/status-repeat/status-events';
import type { StatusUndoInfo } from '../projects/status-repeat/status-repeat-run';
import { undoWithGesture } from '../projects/status-repeat/status-repeat-screen';
import { loadTeamCalendar } from '../projects/views/use-plan-days';
import { undoAdded } from '../projects/tasks/add-titles';
import type { Skipped } from '../projects/tasks/task-gestures';
import type { ProjectContext } from '../types';
import { addRows, blockRows, finishItems, noteStep, setWave, shiftRows, unblockRows, undoRollout, type NewRow, type RolloutResult, type StepChange, type StillReady } from './rollout-run';
import { shiftWords } from './shift-moved';

const listed = (list: readonly Skipped[]): string => `${list.slice(0, 3).map((s) => `${s.ref} (${s.why.replace(/\.$/, '')})`).join(', ')}${list.length > 3 ? '…' : '.'}`;
const leftOut = (list: readonly Skipped[]): string => (list.length === 0 ? '' : `${plural(list.length, 'ligne laissée de côté', 'lignes laissées de côté')} : ${listed(list)}`);
const keptText = (list: readonly Skipped[]): string => (list.length === 0 ? '' : `Statut inchangé pour ${plural(list.length, 'ligne', 'lignes')} : ${listed(list)}`);

export interface RolloutGestures {
  busy: boolean;
  /** Raison du dernier refus : rien n'a été écrit. */
  error: string;
  clearError(): void;
  step(items: readonly Item[], stepKey: string, change: StepChange, follow: boolean, said: string): Promise<boolean>;
  wave(items: readonly Item[], waveId: string | null, said: string): Promise<boolean>;
  shift(items: readonly Item[], days: number): Promise<boolean>;
  block(items: readonly Item[], reason: string): Promise<boolean>;
  unblock(items: readonly Item[]): Promise<boolean>;
  finish(items: readonly Item[], ids: StillReady['ids']): Promise<boolean>;
  add(rows: readonly NewRow[], fields: FieldValues): Promise<boolean>;
}

export function useRollout(ctx: ProjectContext, grid: RolloutGrid): RolloutGestures {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const undo = async (r: RolloutResult, next: ReadonlyMap<string, Promise<StatusUndoInfo | null>>) => {
    try {
      // Avant d'ouvrir le lot : une création encore en cours attendrait sa fin.
      const made = new Map(await Promise.all([...next].map(async ([id, info]) => [id, await info] as const)));
      const back = await withBatch(async (inBatch) => {
        const done = await undoRollout(inBatch, r.undo);
        return { ...done, said: await undoWithGesture(inBatch, projectId, done.restoredIds.map((id) => made.get(id) ?? null)) };
      });
      if (back.restoredIds.length > 0) toast.success(['C’est annulé.', ...back.said, leftOut(back.skipped)].filter(Boolean).join(' '));
      else toast.error('Rien n’a été annulé', [leftOut(back.skipped)]);
    } catch (e) {
      toast.error('Rien n’a été annulé', [undoNotSavedSentence(toApiError(e).message)]);
    }
  };

  /** Un geste à la fois. Un refus reste dans la fenêtre, avec ce qui est saisi. */
  const guarded = async (fn: () => Promise<boolean>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      return await fn();
    } catch (e) {
      const err = toApiError(e);
      setError(err.reasons.join(' ') || notSavedSentence(refusalText(err)));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const tell = (r: RolloutResult, said: (what: string) => string): boolean => {
    if (r.changed.length === 0) {
      setError(leftOut(r.skipped) || 'Rien n’a changé.');
      return false;
    }
    const next = new Map(r.moved.flatMap((i) => (i.state === null ? [] : [[i.id, publishUndoable({ projectId, itemId: i.id, state: i.state })] as const])));
    const what = r.changed.length === 1 ? `« ${r.changed[0]!.title} »` : plural(r.changed.length, 'ligne', 'lignes');
    toast.success([said(what), leftOut(r.skipped), keptText(r.kept)].filter(Boolean).join(' '), { actions: [{ label: 'Annuler', run: () => void undo(r, next) }], about: r.changed.map((i) => i.id) });
    return true;
  };
  const stateOf = (item: Item | undefined) => (item ? (findState(findWorkflow(def, item.typeKey), item.state)?.label ?? '') : '');
  const today = () => toIsoDate(new Date());

  return {
    busy,
    error,
    clearError: () => setError(''),
    step: (items, stepKey, change, follow, said) => guarded(async () => tell(await noteStep(withBatch, def, grid, items, stepKey, change, follow, today()), (what) => `${what} : ${said}.`)),
    wave: (items, waveId, said) => guarded(async () => tell(await setWave(withBatch, def, grid, items, waveId), (what) => `${what} : ${said}.`)),
    shift: (items, days) =>
      guarded(async () => {
        const team = await loadTeamCalendar(projectId);
        return tell(await shiftRows(withBatch, def, items, days, team?.calendar ?? null), (what) => `${what} : ${shiftWords(days, team !== null)}.`);
      }),
    block: (items, reason) => guarded(async () => tell(await blockRows(withBatch, def, grid, items, reason), (what) => `${what} : blocage signalé.`)),
    unblock: (items) => guarded(async () => tell(await unblockRows(withBatch, def, grid, items, today()), (what) => `${what} : blocage levé.`)),
    finish: (items, ids) =>
      guarded(async () => {
        const r = await finishItems(withBatch, def, items, { projectId, ids });
        return tell(r, (what) => `${what} : ${stateOf(r.changed[0]).toLocaleLowerCase('fr')}.`);
      }),
    add: (rows, fields) =>
      guarded(async () => {
        const made = await addRows(withBatch, projectId, grid, rows, fields);
        const back = () =>
          void undoAdded(withBatch, made)
            .then((r) => (r.removed > 0 ? toast.success(['C’est annulé.', leftOut(r.skipped)].filter(Boolean).join(' ')) : toast.error('Rien n’a été annulé', [leftOut(r.skipped)])))
            .catch((e: unknown) => toast.error('Rien n’a été annulé', [undoNotSavedSentence(toApiError(e).message)]));
        toast.success(`${plural(made.length, 'ligne ajoutée', 'lignes ajoutées')}.`, { actions: [{ label: 'Annuler', run: back }], about: made.map((i) => i.id) });
        return true;
      }),
  };
}
