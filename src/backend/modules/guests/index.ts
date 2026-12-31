/**
 * Module backend « guests » (D-1110, D-1406) : sans table ni migration, il contrôle le bloc `modules.guests` d'une définition de méthode, écrit la
 * liste d'accueil à emporter et reprend ses arrivées. Les temps du programme et les invités restent des éléments du noyau : ils s'effacent, se
 * masquent et se cherchent comme les autres.
 */
import type { GuestsApi } from '../../../core/contracts/api';
import { validateGuestsBlock } from '../../../core/guests/config';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { DoorService } from './service';

function createHandlers(ctx: ModuleContext): Handlers<keyof GuestsApi & string> {
  const svc = () => ctx.requireSession().service('guests', (s) => new DoorService(s));
  return {
    'guests.exportDoor': (p) => svc().exportDoor(p),
    'guests.readArrivals': (p) => svc().readArrivals(p),
    'guests.importArrivals': (p) => svc().importArrivals(p),
    'guests.twins': (p) => svc().twins(p.projectId),
    'guests.keepTwins': (p) => svc().keepTwins(p),
  };
}

export const guestsModule: BackendModule = {
  id: 'guests',
  validateMethodBlock: (block, definition) => validateGuestsBlock(block, definition),
  migrations: [],
  createHandlers,
};
