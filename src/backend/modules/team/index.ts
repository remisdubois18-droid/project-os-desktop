/**
 * Module backend « team » : le mode équipe (D-531). Ce fichier assemble les lots, une ligne par lot ; chacun ne modifie que son dossier.
 * Méthodes d'API : `team.*` (contrat : src/core/contracts/api/team.ts, D-536).
 */
import type { BackendModule } from '../types';
import { changesMigrations, CHANGES_STATION_TABLES } from './changes/migrations';
import { openTeamChanges, teamChangesOf } from './changes/service';
import { createMembersHandlers } from './members/handlers';
import { myRights } from './rights/gate';
import { membersMigrations } from './members/migrations';
import { createRightsHandlers } from './rights/handlers';
import { teamLawOf } from './rights/law';
import { settleTeamExchange } from './transport/exchange';
import { createTransportHandlers } from './transport/handlers';

export const teamModule: BackendModule = {
  id: 'team',
  migrations: [...changesMigrations, ...membersMigrations],
  onSessionStart: (session, modules) => {
    openTeamChanges(session, modules);
    teamChangesOf(session).useLaw(teamLawOf(session));
  },
  teamRightsOf: myRights,
  beforeClose: settleTeamExchange,
  createHandlers: (ctx) => ({ ...createMembersHandlers(ctx), ...createRightsHandlers(ctx), ...createTransportHandlers(ctx) }),
  replication: { stationTables: [...CHANGES_STATION_TABLES, 'team_self', 'team_acts', 'team_invitations'], stationEventKinds: ['team'] },
};
