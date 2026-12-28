/**
 * Module backend « visits » (D-791) : sans table ni migration, il contrôle le bloc `modules.visits` d'une définition de méthode.
 * Réserves et visites restent des éléments du noyau.
 */
import { validateVisitsBlock } from '../../../core/visits/config';
import type { BackendModule } from '../types';

export const visitsModule: BackendModule = {
  id: 'visits',
  validateMethodBlock: (block, definition) => validateVisitsBlock(block, definition),
  migrations: [],
};
