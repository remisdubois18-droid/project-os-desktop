/**
 * Module backend « income » (D-795) : sans table ni migration, il contrôle le bloc `modules.income` d'une définition de méthode. Financements et
 * sommes à recevoir restent des éléments du noyau.
 */
import { validateIncomeBlock } from '../../../core/income/config';
import type { BackendModule } from '../types';

export const incomeModule: BackendModule = {
  id: 'income',
  validateMethodBlock: (block, definition) => validateIncomeBlock(block, definition),
  migrations: [],
};
