/**
 * Module backend « team » : le mode équipe (D-531). Ce fichier assemble les lots, une ligne par lot ; chacun ne modifie que son dossier.
 * Méthodes d'API : `team.*` (contrat : src/core/contracts/api/team.ts, D-536).
 */
import type { BackendModule } from '../types';
import { changesMigrations, CHANGES_STATION_TABLES } from './changes/migrations';
import { connectTeam, openTeam } from './here';
import { createMembersHandlers } from './members/handlers';
import { membersMigrations } from './members/migrations';
import { createReviewHandlers } from './review/handlers';
import { REVIEW_STATION_TABLES, reviewMigrations } from './review/migrations';
import { myRights } from './rights/gate';
import { createRightsHandlers } from './rights/handlers';
import { settleTeamExchange } from './transport/exchange';
import { createTransportHandlers } from './transport/handlers';

export const teamModule: BackendModule = {
  id: 'team',
  migrations: [...changesMigrations, ...membersMigrations, ...reviewMigrations],
  onSessionStart: openTeam,
  onWorkspaceReady: connectTeam,
  teamRightsOf: myRights,
  beforeClose: settleTeamExchange,
  createHandlers: (ctx) => ({ ...createMembersHandlers(ctx), ...createRightsHandlers(ctx), ...createTransportHandlers(ctx), ...createReviewHandlers(ctx) }),
  replication: { stationTables: [...CHANGES_STATION_TABLES, 'team_self', 'team_acts', 'team_invitations', ...REVIEW_STATION_TABLES], stationEventKinds: ['team'] },
};
