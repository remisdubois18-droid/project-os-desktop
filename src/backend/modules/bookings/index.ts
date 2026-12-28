/**
 * Module backend « bookings » (D-806 à D-808 ; UC-16, UC-18) : matériel et salles communs à tous les projets, et leurs réservations.
 * Migrations : `bookings.NNNN_nom`. Méthodes d'API : `bookings.*` (contrat : src/core/contracts/api/bookings.ts).
 *
 * **Hors du fichier d'un projet** : une salle n'est pas à lui, et une réservation sans elle ne dirait rien. Dans une équipe, les deux tables
 * s'échangent avec tous ses membres (`TEAM_TABLES`) : une salle prise l'est pour tout le monde, même pour qui n'a pas le projet.
 */
import type { BookingsApi } from '../../../core/contracts/api';
import { validateBookingsBlock } from '../../../core/bookings';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { clearColumnWhere, owned } from '../../util/purge-rows';
import { bookingsMigrations } from './migrations';
import { BookingsService } from './service';

function createBookingsHandlers(ctx: ModuleContext): Handlers<keyof BookingsApi & string> {
  const svc = () => ctx.requireSession().service('bookings', (s) => new BookingsService(s));
  return {
    'bookings.things': (p) => svc().things(p.includeRetired),
    'bookings.addThing': (p) => svc().addThing(p),
    'bookings.updateThing': (p) => svc().updateThing(p),
    'bookings.retireThing': (p) => svc().retireThing(p.id, p.retired),
    'bookings.list': (p) => svc().list(p),
    'bookings.free': (p) => svc().free(p, p.except),
    'bookings.save': (p) => svc().save(p),
    'bookings.cancel': (p) => svc().cancel(p.id),
  };
}

export const bookingsModule: BackendModule = {
  id: 'bookings',
  migrations: bookingsMigrations,
  createHandlers: createBookingsHandlers,
  validateMethodBlock: (block) => validateBookingsBlock(block),
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM bookings_slots WHERE project_id = ? LIMIT 1', projectId),
  /** La salle reste réservée pour le projet : seul le lien vers l'élément effacé part. */
  purgeItemData: (session, { itemIds }) => {
    clearColumnWhere(session.db, 'bookings_slots', 'item_id', itemIds);
    return owned();
  },
  purgeProjectData: (session, projectId) => Number(session.db.run('DELETE FROM bookings_slots WHERE project_id = ?', projectId).changes),
  replication: { stationTables: ['bookings_things', 'bookings_slots'] },
};
