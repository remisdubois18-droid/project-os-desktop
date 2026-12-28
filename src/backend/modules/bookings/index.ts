/**
 * Module backend « bookings » (D-806 à D-808 ; UC-16, UC-18) : matériel et salles communs à tous les projets, et leurs réservations.
 * Migrations : `bookings.NNNN_nom`. Méthodes d'API : `bookings.*` (contrat : src/core/contracts/api/bookings.ts).
 *
 * **Hors du fichier d'un projet** : une salle n'est pas à lui, et une réservation sans elle ne dirait rien. Dans une équipe, les deux tables
 * s'échangent avec tous ses membres (`TEAM_TABLES`) : une salle prise l'est pour tout le monde, même pour qui n'a pas le projet.
 */
import type { BookingsApi } from '../../../core/contracts/api';
import { validateBookingsBlock } from '../../../core/bookings';
import type { WorkspaceSession } from '../../workspace/session';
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

const inTeam = (s: WorkspaceSession): boolean => (s.teamIdOf?.(s) ?? null) !== null;

export const bookingsModule: BackendModule = {
  id: 'bookings',
  migrations: bookingsMigrations,
  createHandlers: createBookingsHandlers,
  validateMethodBlock: (block) => validateBookingsBlock(block),
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM bookings_slots WHERE project_id = ? LIMIT 1', projectId),
  /**
   * La salle reste réservée pour le projet : seul le lien vers l'élément effacé part. Dans une équipe, rien ne part d'ici : le projet vit peut-être
   * encore chez un autre, et son effacement (ou le retrait d'une copie) libérerait ses salles pour tous, ou les montrerait libres ici seulement.
   */
  purgeItemData: (session, { itemIds }) => {
    if (!inTeam(session)) clearColumnWhere(session.db, 'bookings_slots', 'item_id', itemIds);
    return owned();
  },
  purgeProjectData: (session, projectId) => (inTeam(session) ? 0 : Number(session.db.run('DELETE FROM bookings_slots WHERE project_id = ?', projectId).changes)),
  // De l'espace, pas du poste : l'effacement d'un projet viderait sinon lui-même une table du poste qui a une colonne `project_id`.
  tableScopes: { bookings_things: { kind: 'workspace' }, bookings_slots: { kind: 'workspace' } },
};
