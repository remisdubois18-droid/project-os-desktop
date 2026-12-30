/**
 * Module backend « myday » (D-562, D-563) : plan du jour et ses heures (D-1391), tâches personnelles, minuteur et fiches suivies (D-1105). Contrat : `core/contracts/api/myday.ts`.
 * **Propre au poste** : aucune table dans le fichier d'un projet, aucun événement au Journal.
 */
import type { MyDayApi } from '../../../core/contracts/api';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { mydayMigrations } from './migrations';
import { MyDayService } from './service';

function createMyDayHandlers(ctx: ModuleContext): Handlers<keyof MyDayApi & string> {
  const svc = () => ctx.requireSession().service('myday', (s) => new MyDayService(s));
  return {
    'myday.get': async () => svc().get(),
    'myday.addTask': async (p) => svc().addTask(p),
    'myday.updateTask': async (p) => svc().updateTask(p),
    'myday.setTaskDone': async (p) => svc().setTaskDone(p.id, p.done),
    'myday.removeTask': async (p) => svc().removeTask(p.id),
    'myday.plan': async (p) => svc().plan(p.day, p.targets),
    'myday.unplan': async (p) => svc().unplan(p),
    'myday.order': async (p) => svc().order(p.targets),
    'myday.setMinutes': async (p) => svc().setMinutes({ kind: p.kind, id: p.id }, p.minutes),
    'myday.setTime': async (p) => svc().setTime(p),
    'myday.startTimer': async (p) => svc().startTimer(p.itemId),
    'myday.clearTimer': async (p) => svc().clearTimer(p.itemId),
    'myday.follow': async (p) => svc().follow(p.itemId, p.on),
    'myday.seen': async (p) => svc().seen(p.itemId),
    'myday.exportPage': async (p) => svc().exportPage(p),
  };
}

export const mydayModule: BackendModule = {
  id: 'myday',
  migrations: mydayMigrations,
  createHandlers: createMyDayHandlers,
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'myday_plan', 'ref_id', itemIds), deleteRowsWhere(session.db, 'myday_timer', 'item_id', itemIds), deleteRowsWhere(session.db, 'myday_follows', 'item_id', itemIds)),
  replication: { stationTables: ['myday_tasks', 'myday_plan', 'myday_timer', 'myday_follows'] },
};
