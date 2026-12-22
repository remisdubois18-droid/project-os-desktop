/**
 * Module backend « activity » (BAO-21, « Pour vous » du centre des rappels ; UC-16, UC-37, UC-42). Contrat : `api/activity.ts`.
 * **Propre au poste** : la marque « vu jusqu'ici » n'est ni répliquée, ni captée, ni dans le fichier d'un projet ; aucun événement.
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
