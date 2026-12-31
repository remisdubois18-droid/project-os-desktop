/**
 * Module backend « visits » (D-791, D-1131) : sans table ni migration, il contrôle le bloc `modules.visits` d'une définition de méthode, écrit la
 * page à emporter en visite et reprend ses notes. Réserves et visites restent des éléments du noyau.
 */
import type { VisitsApi } from '../../../core/contracts/api';
import { validateVisitsBlock } from '../../../core/visits/config';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { VisitNotesService } from './service';

function createHandlers(ctx: ModuleContext): Handlers<keyof VisitsApi & string> {
  const svc = () => ctx.requireSession().service('visits', (s) => new VisitNotesService(s, (method, params) => ctx.app.call(method, params)));
  return {
    'visits.exportSheet': (p) => svc().exportSheet(p),
    'visits.readNotes': (p) => svc().readNotes(p),
    'visits.importNotes': (p) => svc().importNotes(p),
    'visits.twins': (p) => svc().twins(p.projectId),
    'visits.keepTwins': (p) => svc().keepTwins(p),
  };
}

export const visitsModule: BackendModule = {
  id: 'visits',
  validateMethodBlock: (block, definition) => validateVisitsBlock(block, definition),
  migrations: [],
  createHandlers,
};
