/**
 * Module backend « raid » — responsable : chantier BAO-11 (RAID ; UC-17, UC-15).
 * Aucune table, aucune migration, aucune méthode d'API : le module contrôle seulement le bloc `modules.raid` d'une
 * définition de méthode (`validateMethodBlock`, appelé à la publication, à la validation et à l'import). La vue RAID se
 * calcule à l'écran sur les éléments du projet ; les écritures passent par `items.update`, `links.create` et `links.delete`.
 */
import { validateRaidBlock } from '../../../core/raid/config';
import type { BackendModule } from '../types';

export const raidModule: BackendModule = {
  id: 'raid',
  validateMethodBlock: (block, definition) => validateRaidBlock(block, definition),
  migrations: [],
};
