/**
 * Module backend « activity » — responsable : chantier BAO-21 (« Pour vous » du centre des rappels ; UC-16, UC-37, UC-42).
 * Migrations : identifiants `activity.NNNN_nom`. Méthodes d'API : `activity.*` (contrat : src/core/contracts/api/activity.ts).
 *
 * **Propre au poste** : la table `activity_seen` (marque « vu jusqu'ici », par compte) n'est ni répliquée ni dans le fichier d'un
 * projet, aucune méthode n'est captée ni rejouée, aucun événement. « Pour vous » lui-même est calculé à l'écran depuis `history.list`.
 */
import type { ActivityApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { activityMigrations } from './migrations';
import { ActivityService } from './service';

function createActivityHandlers(ctx: ModuleContext): Handlers<keyof ActivityApi & string> {
  const svc = () => new ActivityService(ctx);
  return {
    'activity.seen': () => svc().seen(),
    'activity.markSeen': (p) => svc().markSeen(p.seq),
  };
}

export const activityModule: BackendModule = {
  id: 'activity',
  migrations: activityMigrations,
  createHandlers: createActivityHandlers,
  replication: { stationTables: ['activity_seen'], uncapturedMethods: ['activity.*'] },
};
