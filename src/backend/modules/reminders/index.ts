/**
 * Module backend « reminders » (D-602) : rappels posés par la personne. Contrat : `api/reminders.ts`. Personnels : aucun événement, et
 * jamais dans le fichier d'un projet. L'effacement définitif d'un élément ou d'un projet retire les siens.
 */
import type { RemindersApi } from '../../../core/contracts/api';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { cutText } from '../../../core/domain/text';
import { AUTO_REMINDERS_MAX, REMINDER_NOTE_MAX } from '../../../core/reminders/personal';
import { remindersMigrations } from './migrations';
import { RemindersService } from './service';

function createRemindersHandlers(ctx: ModuleContext): Handlers<keyof RemindersApi & string> {
  const svc = () => new RemindersService(ctx.requireSession());
  return {
    'reminder.list': (p) => svc().list(p.itemId),
    'reminder.create': (p) => svc().create(p),
    'reminder.restore': (p) => svc().restore(p),
    'reminder.update': (p) => svc().update(p),
    'reminder.remove': (p) => svc().remove(p.id, p.rev),
    'reminder.markNotified': (p) => svc().markNotified(p.ids),
  };
}

export const remindersModule: BackendModule = {
  id: 'reminders',
  migrations: remindersMigrations,
  createHandlers: createRemindersHandlers,
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'personal_reminders', 'item_id', itemIds)),
  purgeProjectData: (session, projectId) => session.db.run('DELETE FROM personal_reminders WHERE project_id = ?', projectId).changes,
  /** Geste « me prévenir » des automatismes (D-603) : un rappel dont l'heure est venue. */
  itemGestures: {
    remind: {
      // Sans élément, un rappel ne dirait pas de quel projet il vient : son nom ouvre le texte.
      run: (session, e) => new RemindersService(session).create({ itemId: e.itemId, note: e.itemId === null ? cutText(`${session.projects.get(e.projectId).name} : ${e.text}`, REMINDER_NOTE_MAX) : e.text, when: { kind: 'at', at: session.now() } }, AUTO_REMINDERS_MAX).id,
      undo: (session, id) => new RemindersService(session).withdraw(id),
    },
  },
  replication: { stationTables: ['personal_reminders'] },
};
