/**
 * Module backend « deliverables » (D-574, UC-09) : sans table ni migration, il contrôle le bloc `modules.deliverables` d'une
 * définition de méthode. Un livrable reste un élément du noyau : remises et validations passent par `items.transition`.
 */
import { validateDeliverablesBlock } from '../../../core/deliverables/config';
import type { BackendModule } from '../types';

export const deliverablesModule: BackendModule = {
  id: 'deliverables',
  validateMethodBlock: (block, definition) => validateDeliverablesBlock(block, definition),
  migrations: [],
};
