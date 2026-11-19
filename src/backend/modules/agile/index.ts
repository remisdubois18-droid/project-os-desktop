/**
 * Module backend « agile » — responsable : chantier BAO-19 (sprints, totaux de points, vélocité, burndown).
 * Sans méthode d'API, sans table, sans migration, sans écriture : seul le contrôle du bloc `modules.agile` d'une définition de
 * méthode, appelé par `methods.validate`, `methods.publish` (bloquant) et `methods.importDefinition` (avertissements).
 * Totaux, vélocité et burndown sont calculés dans l'interface à partir des lectures existantes (`src/core/agile/**`, purs).
 */
import { validateAgileBlock } from '../../../core/agile/config';
import type { BackendModule } from '../types';

export const agileModule: BackendModule = {
  id: 'agile',
  migrations: [],
  validateMethodBlock: (block, definition) => validateAgileBlock(block, definition),
};
