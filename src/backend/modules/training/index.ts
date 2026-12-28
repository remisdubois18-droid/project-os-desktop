/**
 * Module backend « training » (D-801) : sans table ni migration, il contrôle le bloc `modules.training` d'une définition de méthode.
 * Formations, sessions et inscriptions restent des éléments du noyau.
 */
import { validateTrainingBlock } from '../../../core/training/config';
import type { BackendModule } from '../types';

export const trainingModule: BackendModule = {
  id: 'training',
  validateMethodBlock: (block, definition) => validateTrainingBlock(block, definition),
  migrations: [],
};
