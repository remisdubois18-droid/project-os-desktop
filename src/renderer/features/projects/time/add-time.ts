/**
 * Ajout d'un temps passé à une journée (D-562) : un seul lot. Le temps déjà saisi est relu au moment d'ajouter, jamais repris de l'écran
 * (qui peut montrer une autre semaine) ; le minuteur s'arrête avec l'enregistrement, ou pas du tout.
 */
import { roundAmount } from '../../../../core/finance/format';
import { ApiError, withBatch } from '../../../api/client';

export interface AddedTime {
  projectId: string;
  itemId: string;
  day: string;
  /** Dans l'unité lue à l'écran : si elle a changé depuis, rien n'est écrit. */
  quantity: number;
  unit: string;
  personId: string;
  stopTimer: boolean;
}

export function addTime(t: AddedTime, invoke?: Parameters<typeof withBatch>[1]): Promise<void> {
  return withBatch(async (inBatch) => {
    const now = await inBatch('timesheets.week', { projectId: t.projectId, weekOf: t.day });
    if (now.unit !== t.unit) throw new ApiError('CONFLICT', 'L’unité des temps de ce projet vient de changer. Fermez cette fenêtre, puis recommencez.');
    const before = now.rows.find((r) => r.itemId === t.itemId)?.cells.find((c) => c.day === t.day)?.quantity ?? 0;
    await inBatch('timesheets.set', { projectId: t.projectId, entries: [{ itemId: t.itemId, day: t.day, quantity: roundAmount(before + t.quantity) }], expectedPersonId: t.personId });
    if (t.stopTimer) await inBatch('myday.clearTimer', { itemId: t.itemId });
  }, invoke);
}
