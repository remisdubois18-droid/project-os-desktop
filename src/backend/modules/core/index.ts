import type { BackendModule } from '../types';
import { createCoreHandlers } from './handlers';
import { coreMigrations } from './migrations';

export const coreModule: BackendModule = {
  id: 'core',
  migrations: coreMigrations,
  createHandlers: (ctx) => createCoreHandlers(ctx),
  /**
   * Déclarations de réplication du noyau (pré-câblage P3-1, D3-2) : tables du contenu de l'espace, qui convergent par le
   * rejeu des opérations (l'historique est réécrit par le rejeu, avec ses propres identifiants) ; `actors` (personnes
   * vues sur ce poste) est propre au poste. Les créations d'entités passent par `session.newEntityId()`.
   */
  replication: {
    replicatedTables: [
      'workspace_meta',
      'method_versions',
      'projects',
      'ref_counters',
      'items',
      'links',
      'proposals',
      'events',
      'project_migrations',
      'project_phases',
      'milestone_decisions',
      'project_baselines',
    ],
    stationTables: ['actors'],
  },
};
