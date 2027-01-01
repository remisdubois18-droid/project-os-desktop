/**
 * Module backend « sitelog » (D-1340, D-1560) : sans table ni migration, il contrôle le bloc `modules.sitelog` d'une définition de méthode, écrit la
 * page à remplir sur un téléphone et reprend ses notes. Une journée de chantier reste un élément du noyau.
 */
import type { SitelogApi } from '../../../core/contracts/api';
import { validateSitelogBlock } from '../../../core/sitelog/config';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { SiteNotesService } from './service';

function createHandlers(ctx: ModuleContext): Handlers<keyof SitelogApi & string> {
  const svc = () => ctx.requireSession().service('sitelog', (s) => new SiteNotesService(s, (method, params) => ctx.app.call(method, params)));
  return {
    'sitelog.exportSheet': (p) => svc().exportSheet(p),
    'sitelog.readNotes': (p) => svc().readNotes(p),
    'sitelog.importNotes': (p) => svc().importNotes(p),
    'sitelog.twins': (p) => svc().twins(p.projectId),
    'sitelog.keepTwins': (p) => svc().keepTwins(p),
  };
}

export const sitelogModule: BackendModule = {
  id: 'sitelog',
  validateMethodBlock: (block, definition) => validateSitelogBlock(block, definition),
  migrations: [],
  createHandlers,
};
