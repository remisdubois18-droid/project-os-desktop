/**
 * Module backend « sitelog » (D-1340) : sans table ni migration, il contrôle le bloc `modules.sitelog` d'une définition de méthode.
 * Une journée de chantier reste un élément du noyau.
 */
import { validateSitelogBlock } from '../../../core/sitelog/config';
import type { BackendModule } from '../types';

export const sitelogModule: BackendModule = {
  id: 'sitelog',
  validateMethodBlock: (block, definition) => validateSitelogBlock(block, definition),
  migrations: [],
};
