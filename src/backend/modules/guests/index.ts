/**
 * Module backend « guests » (D-1110) : sans table ni migration, il contrôle le bloc `modules.guests` d'une définition de méthode. Les temps du
 * programme et les invités restent des éléments du noyau : ils s'effacent, se masquent et se cherchent comme les autres.
 */
import { validateGuestsBlock } from '../../../core/guests/config';
import type { BackendModule } from '../types';

export const guestsModule: BackendModule = {
  id: 'guests',
  validateMethodBlock: (block, definition) => validateGuestsBlock(block, definition),
  migrations: [],
};
