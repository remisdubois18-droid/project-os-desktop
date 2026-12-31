/**
 * « Interrompre la tâche… » dans la fiche (FN-11, D-1555) : même formulaire que le planning. La fin et l'interruption s'écrivent ensemble ; les suivantes
 * qui ne tiennent plus sont dites et proposées au repoussement, comme après une date changée à la main (D-635).
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { halvesOf } from '../../../core/domain/day-halves';
import { planningSpan } from '../../../core/domain/workday-spans';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { assigneeOf } from '../../../core/reminders/compute';
import { call, withBatch } from '../../api/client';
import { useToast } from '../../components/toast';
import { announceFailed } from './gantt/gantt-messages';
import type { RowDays } from './gantt/gantt-row-days';
import { writeShift, type Atomic, type GanttCall } from './gantt/gantt-write';
import { useLateSuccessors } from './tasks/use-late-successors';
import { pausesSaid } from './views/pause-plan';
import { PauseTask, type PausePlanned } from './views/PauseTask';

export function ItemPause({ item, def, readDays }: { item: Item; def: MethodDefinition; readDays: () => Promise<{ row(assignee: string | null): RowDays }> }) {
  const toast = useToast();
  const sayLate = useLateSuccessors(item.projectId, def);
  const [days, setDays] = useState<WorkCalendar | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  // Les jours de la personne en charge, relus si elle change pendant la saisie.
  const who = assigneeOf(def, item);
  const [reading, setReading] = useState(false);
  const live = useRef({ readDays, toast });
  live.current = { readDays, toast };
  useEffect(() => {
    if (!opened) return;
    let gone = false;
    setDays(null);
    setReading(true);
    live.current.readDays().then(
      (d) => void (gone || (setDays(d.row(who).calendar), setReading(false))),
      (e: unknown) => void (gone || (setReading(false), live.current.toast.error(`Les jours de travail n’ont pas pu être lus : ${e instanceof Error ? e.message : String(e)}`))),
    );
    return () => void (gone = true);
  }, [opened, who]);
  const write = async (plan: PausePlanned) => {
    setBusy(true);
    try {
      // La fiche s'enregistre toute seule : la version à jour, si les dates sont encore celles qu'on vient de lire.
      const fresh = await call('items.get', { id: item.id });
      const seen = (i: Item) => JSON.stringify([planningSpan(def, i), halvesOf(i), i.pauses]);
      if (seen(fresh) !== seen(item)) return void toast.error(`Les dates de ${item.ref} viennent de changer : relisez la nouvelle fin, puis recommencez.`);
      const r = await writeShift(call as unknown as GanttCall, [{ item: fresh, fields: plan.fields, before: plan.before, ...(plan.halves ? { halves: plan.halves } : {}), ...(plan.pauses ? { pauses: plan.pauses } : {}) }], undefined, withBatch as unknown as Atomic<GanttCall>);
      if (r.failed) return void toast.error(announceFailed(r.failed.why));
      toast.success(pausesSaid(item.ref, plan.pauses?.after ?? [], plan));
      sayLate([item.id]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return <PauseTask def={def} item={item} calendar={days} busy={busy || reading} onOpen={() => setOpened(true)} onPlan={(plan) => void write(plan)} />;
}
