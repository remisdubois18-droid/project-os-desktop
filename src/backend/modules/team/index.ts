/**
 * Module backend « team » : le mode équipe (D-531). Ce fichier assemble les lots, une ligne par lot ; chacun ne modifie que son dossier.
 * Méthodes d'API : `team.*` (contrat : src/core/contracts/api/team.ts, D-536).
 */
import { PORTFOLIO_SHARING_SERVICE, TEAM_CRITERIA_SERVICE, type PortfolioSharingOf, type TeamCriteriaOf } from '../../../core/portfolio/sharing';
import { TEAM_PLACES_SERVICE, type TeamPlacesOf } from '../../../core/team/places';
import type { BackendModule } from '../types';
import { changesMigrations, CHANGES_STATION_TABLES } from './changes/migrations';
import { filesMigrations, FILES_STATION_TABLES } from './files/migrations';
import { connectTeam, openTeam } from './here';
import { createLifeHandlers } from './life/handlers';
import { LIFE_STATION_TABLES, lifeMigrations } from './life/migrations';
import { leavePresence, startPresence } from './life/presence';
import { createMembersHandlers } from './members/handlers';
import { membersMigrations } from './members/migrations';
import { portfolioSharing, teamCriteria } from './portfolio-sharing';
import { createReviewHandlers } from './review/handlers';
import { REVIEW_STATION_TABLES, reviewMigrations } from './review/migrations';
import { myRights, namesOf, placesOf } from './rights/gate';
import { createRightsHandlers } from './rights/handlers';
import { lastExchangeAt, settleTeamExchange } from './transport/exchange';
import { createTransportHandlers } from './transport/handlers';

export const teamModule: BackendModule = {
  id: 'team',
  migrations: [...changesMigrations, ...membersMigrations, ...reviewMigrations, ...filesMigrations, ...lifeMigrations],
  onSessionStart: (session, modules) => {
    openTeam(session, modules);
    session.service<TeamPlacesOf>(TEAM_PLACES_SERVICE, (s) => (projectId) => placesOf(s, projectId, lastExchangeAt(s)));
    session.service<PortfolioSharingOf>(PORTFOLIO_SHARING_SERVICE, (s) => () => portfolioSharing(s));
    session.service<TeamCriteriaOf>(TEAM_CRITERIA_SERVICE, (s) => () => teamCriteria(s));
  },
  onWorkspaceReady: (session, ctx) => {
    connectTeam(session, ctx);
    startPresence(session, ctx);
  },
  teamRightsOf: myRights,
  teamNamesOf: namesOf,
  beforeClose: async (session, hurry) => void (await Promise.all([leavePresence(session), settleTeamExchange(session, hurry)])),
  createHandlers: (ctx) => ({ ...createMembersHandlers(ctx), ...createRightsHandlers(ctx), ...createTransportHandlers(ctx), ...createLifeHandlers(ctx), ...createReviewHandlers(ctx) }),
  replication: { stationTables: [...CHANGES_STATION_TABLES, 'team_self', 'team_acts', 'team_invitations', ...REVIEW_STATION_TABLES, ...FILES_STATION_TABLES, ...LIFE_STATION_TABLES], stationEventKinds: ['team'] },
};
