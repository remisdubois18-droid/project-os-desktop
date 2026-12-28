/** Module « rollout » (D-779) : le bloc `modules.rollout` d'une méthode. Aucune table : les lignes et les vagues sont des éléments du projet. */
import { validateRolloutBlock } from '../../../core/rollout/config';
import type { BackendModule } from '../types';

export const rolloutModule: BackendModule = {
  id: 'rollout',
  migrations: [],
  validateMethodBlock: (block, definition) => validateRolloutBlock(block, definition),
};
