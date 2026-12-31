/**
 * « Interrompre la tâche… » dans la fiche (FN-11, D-1555) : même formulaire que le planning. La fin et l'interruption s'écrivent ensemble ; les suivantes
 * qui ne tiennent plus sont dites et proposées au repoussement, comme après une date changée à la main (D-635).
 */
import { useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { assigneeOf } from '../../../core/reminders/compute';
import { call, withBatch } from '../../api/client';
import { useToast } from '../../components/toast';
import { announceFailed } from './gantt/gantt-messages';
import { pausedDays, type RowDays } from './gantt/gantt-row-days';
import { writeShift, type Atomic, type GanttCall } from './gantt/gantt-write';
import { useLateSuccessors } from './tasks/use-late-successors';
import { pausesSaid } from './views/pause-plan';
import { PauseTask, type PausePlanned } from './views/PauseTask';

export function ItemPause({ item, def, readDays }: { item: Item; def: MethodDefinition; readDays: () => Promise<{ row(assignee: string | null): RowDays }> }) {
  const toast = useToast();
  const sayLate = useLateSuccessors(item.projectId, def);
  const [days, setDays] = useState<WorkCalendar | null>(null);
  const [busy, setBusy] = useState(false);
  const read = () => void readDays().then((d) => setDays(pausedDays(d.row(assigneeOf(def, item)), item.pauses).calendar), () => setDays(null));
  const write = async (plan: PausePlanned) => {
    setBusy(true);
    try {
      const r = await writeShift(call as unknown as GanttCall, [{ item, fields: plan.fields, before: plan.before, ...(plan.halves ? { halves: plan.halves } : {}), ...(plan.pauses ? { pauses: plan.pauses } : {}) }], undefined, withBatch as unknown as Atomic<GanttCall>);
      if (r.failed) return void toast.error(announceFailed(r.failed.why));
      toast.success(pausesSaid(item.ref, plan.pauses?.after ?? [], plan));
      sayLate([item.id]);
    } finally {
      setBusy(false);
    }
  };
  return <PauseTask def={def} item={item} calendar={days} busy={busy} onOpen={read} onPlan={(plan) => void write(plan)} />;
}
