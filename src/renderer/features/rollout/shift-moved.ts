/** Décaler les lignes restées à leurs dates quand leur vague a changé de date (D-864) : toutes les vagues déplacées ensemble, dans un seul lot. */
import type { Item } from '../../../core/contracts/entities';
import { waveDay, waveSpan, type MovedWave } from '../../../core/rollout/waves';
import { withBatch } from '../../api/client';
import { plural } from '../../components/text';
import type { Skipped } from '../projects/tasks/task-gestures';
import { loadTeamCalendar } from '../projects/views/use-plan-days';
import { shiftRows, undoRollout, type RolloutResult } from './rollout-run';

/** « dates prévues reculées de 7 jours », et ce qui n'a pas pu être lu. */
export const shiftWords = (days: number, daysRead: boolean): string =>
  `dates prévues ${days < 0 ? 'avancées' : 'reculées'} de ${plural(Math.abs(days), 'jour', 'jours')}${daysRead ? '' : ', sans tenir compte des jours de travail, qui n’ont pas pu être lus'}`;

export interface ShiftedWaves {
  changed: Item[];
  skipped: Skipped[];
  undo: RolloutResult['undo'];
  /** Vagues qui ont encore changé de date entre-temps : leurs lignes n'ont pas bougé. */
  stale: string[];
  daysRead: boolean;
}

export async function shiftMovedWaves(moved: readonly MovedWave[]): Promise<ShiftedWaves> {
  const teams = new Map<string, Awaited<ReturnType<typeof loadTeamCalendar>>>();
  for (const id of new Set(moved.map((w) => w.projectId))) teams.set(id, await loadTeamCalendar(id));
  return withBatch(async (inBatch) => {
    const out: ShiftedWaves = { changed: [], skipped: [], undo: [], stale: [], daysRead: [...teams.values()].every((t) => t !== null) };
    for (const w of moved) {
      const { method } = await inBatch('projects.get', { id: w.projectId });
      const def = method.definition;
      if (waveDay(waveSpan(def, await inBatch('items.get', { id: w.id }))) !== w.day) {
        out.stale.push(w.title);
        continue;
      }
      const rows: Item[] = [];
      for (const id of w.rowIds) rows.push(await inBatch('items.get', { id }));
      const r = await shiftRows((fn) => fn(inBatch), def, rows, w.days, teams.get(w.projectId)?.calendar ?? null);
      out.changed.push(...r.changed);
      out.skipped.push(...r.skipped);
      out.undo.push(...r.undo);
    }
    return out;
  });
}

export const undoShift = (undo: RolloutResult['undo']): ReturnType<typeof undoRollout> => withBatch((inBatch) => undoRollout(inBatch, undo));
