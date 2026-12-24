/**
 * Module backend « team » : le mode équipe (D-531). Ce fichier assemble les lots, une ligne par lot ; chacun ne modifie que son dossier.
 * Méthodes d'API : `team.*` (contrat : src/core/contracts/api/team.ts, D-536).
 */
import type { BackendModule } from '../types';
import { createMembersHandlers } from './members/handlers';
import { membersMigrations } from './members/migrations';
import { createRightsHandlers } from './rights/handlers';
import { settleTeamExchange } from './transport/exchange';
import { createTransportHandlers } from './transport/handlers';

export const teamModule: BackendModule = {
  id: 'team',
  migrations: [...membersMigrations],
  beforeClose: settleTeamExchange,
  createHandlers: (ctx) => ({ ...createMembersHandlers(ctx), ...createRightsHandlers(ctx), ...createTransportHandlers(ctx) }),
  replication: { stationTables: ['team_self', 'team_acts', 'team_invitations'], stationEventKinds: ['team'] },
};
