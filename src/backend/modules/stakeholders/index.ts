/**
 * Module backend « stakeholders » — responsable : chantier BAO-12 (parties prenantes).
 * Le module ne stocke rien et n'a aucune méthode d'API : une partie prenante est un élément du noyau, la matrice RACI est
 * faite de liens du noyau (`stakeholders.raci_*`), le plan de communication est fait d'éléments. Il existe pour que le bloc
 * `modules.stakeholders` d'une méthode soit contrôlé (`validateMethodBlock` : problèmes à `methods.validate`, refus à la
 * publication et à l'import) : sans module installé, le noyau ne contrôle pas un bloc.
 */
import { validateStakeholdersConfig } from '../../../core/stakeholders';
import type { BackendModule } from '../types';

export const stakeholdersModule: BackendModule = {
  id: 'stakeholders',
  validateMethodBlock: (block, definition) => validateStakeholdersConfig(block, definition).issues,
  migrations: [],
};
