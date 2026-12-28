/**
 * Module backend « compliance » (D-799) : sans table ni migration, il contrôle le bloc `modules.compliance` d'une définition de méthode.
 * Exigences et preuves restent des éléments du noyau.
 */
import { validateComplianceBlock } from '../../../core/compliance/config';
import type { BackendModule } from '../types';

export const complianceModule: BackendModule = {
  id: 'compliance',
  validateMethodBlock: (block, definition) => validateComplianceBlock(block, definition),
  migrations: [],
};
