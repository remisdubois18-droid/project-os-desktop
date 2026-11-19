/**
 * Module backend « changes » — responsable : chantier BAO-15 — Changements (UC-19).
 * Module sans table, sans migration et sans méthode d'API : il contrôle seulement le bloc `modules.changes` d'une
 * définition de méthode (`validateMethodBlock`). Cumul des impacts et dates réelles sont calculés à l'écran à partir
 * de lectures existantes (`items`, `links.list`, `history.list`), chacune contrôlée par les droits du compte.
 */
import { validateChangesBlock } from '../../../core/changes/config';
import type { BackendModule } from '../types';

export const changesModule: BackendModule = {
  id: 'changes',
  validateMethodBlock: (block, definition) => validateChangesBlock(block, definition),
  migrations: [],
};
