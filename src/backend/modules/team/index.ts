/**
 * Module backend « team » : le mode équipe (D-531). Ce fichier assemble les lots, une ligne par lot ; chacun ne modifie que son dossier.
 * Méthodes d'API : `team.*` (contrat : src/core/contracts/api/team.ts, D-536).
 */
import { PORTFOLIO_SHARING_SERVICE, TEAM_CRITERIA_SERVICE, type PortfolioSharingOf, type TeamCriteriaOf } from '../../../core/portfolio/sharing';
import { WORKDAYS_RIGHT_SERVICE, type WorkdaysRightOf } from '../../../core/domain/workcal-news';
import { SUPPLIERS_RIGHT_SERVICE, type SuppliersRightOf } from '../../../core/suppliers/right';
import { TEAM_HISTORY_SERVICE, type TeamHistory } from '../../../core/team/history';
import { TEAM_WHO_SERVICE, type TeamWho } from '../../../core/team/who';
import { TEAM_PLACES_SERVICE, type TeamPlacesOf } from '../../../core/team/places';
import { TEAM_DOUBLE_SERVICE, type TeamDouble } from '../../../core/domain/team-double';
import { owned } from '../../util/purge-rows';
import type { BackendModule } from '../types';
import { arrivalMigrations } from './changes/arrival';
import { changesMigrations, CHANGES_STATION_TABLES } from './changes/migrations';
import { filesMigrations, FILES_STATION_TABLES } from './files/migrations';
import { connectTeam, openTeam } from './here';
import { headsAtEntry, isReceivedEvent, receivedHeads, teamHistory, whoOf } from './history';
import { createLifeHandlers } from './life/handlers';
import { LIFE_STATION_TABLES, lifeMigrations } from './life/migrations';
import { leavePresence, startPresence } from './life/presence';
import { createMembersHandlers } from './members/handlers';
import { membersMigrations } from './members/migrations';
import { portfolioSharing, teamCriteria } from './portfolio-sharing';
import { createReviewHandlers } from './review/handlers';
import { REVIEW_STATION_TABLES, reviewMigrations } from './review/migrations';
import { doublesOf } from './rights/doubles';
import { myRights, namesOf, placesOf, suppliersRight, workdaysRight } from './rights/gate';
import { createRightsHandlers } from './rights/handlers';
import { lastExchangeAt, settleTeamExchange } from './transport/exchange';
import { teamHere } from './rights/port';
import { SEALED_STATION_TABLES, sealedMigrations } from './sealed/migrations';
import { createTransportHandlers } from './transport/handlers';

export const teamModule: BackendModule = {
  id: 'team',
  migrations: [...changesMigrations, ...arrivalMigrations, ...membersMigrations, ...reviewMigrations, ...filesMigrations, ...lifeMigrations, ...sealedMigrations],
  onSessionStart: (session, modules) => {
    openTeam(session, modules);
    session.service<TeamPlacesOf>(TEAM_PLACES_SERVICE, (s) => (projectId) => placesOf(s, projectId, lastExchangeAt(s)));
    session.service<TeamDouble>(TEAM_DOUBLE_SERVICE, (s) => (projectId) => doublesOf(s).some((d) => d.projectId === projectId));
    session.service<PortfolioSharingOf>(PORTFOLIO_SHARING_SERVICE, (s) => () => portfolioSharing(s));
    session.service<TeamHistory>(TEAM_HISTORY_SERVICE, (s) => ({ writes: (tables) => teamHistory(s, tables), isReceived: (id) => isReceivedEvent(s, id), received: () => receivedHeads(s), knownAtEntry: () => headsAtEntry(s) }));
    session.service<SuppliersRightOf>(SUPPLIERS_RIGHT_SERVICE, (s) => () => suppliersRight(s));
    session.service<WorkdaysRightOf>(WORKDAYS_RIGHT_SERVICE, (s) => () => workdaysRight(s));
    session.service<TeamWho>(TEAM_WHO_SERVICE, whoOf);
    session.service<TeamCriteriaOf>(TEAM_CRITERIA_SERVICE, (s) => () => teamCriteria(s));
  },
  onWorkspaceReady: (session, ctx) => {
    connectTeam(session, ctx);
    startPresence(session, ctx);
  },
  teamRightsOf: myRights,
  teamNamesOf: namesOf,
  teamIdOf: (session) => {
    const here = teamHere(session);
    const isIn = here?.state.listDevices().some((d) => d.device.id === here.deviceId && !d.removed);
    return isIn ? (session.db.get<{ id: string }>("SELECT team_id AS id FROM team_self WHERE status = 'active'")?.id ?? null) : null;
  },
  // Identité stable de la personne de cet ordinateur : son identifiant de membre, le même sur tous les ordinateurs de l'équipe. Sert à savoir à
  // qui est une réservation sans se fier au nom affiché, que deux personnes homonymes peuvent partager (D-855).
  teamMemberIdOf: (session) => {
    const here = teamHere(session);
    const device = here?.state.listDevices().find((d) => d.device.id === here.deviceId && !d.removed);
    return device ? device.device.memberId : null;
  },
  purgeItemData: (session, { projectId, itemIds }) => {
    for (const table of ['sealed_notes', 'team_shown_notes']) for (const id of itemIds) session.db.run(`DELETE FROM ${table} WHERE project_id = ? AND item_id = ?`, projectId, id);
    return owned();
  },
  purgeProjectData: (session, projectId) => ['sealed_keys', 'sealed_notes', 'sealed_rates', 'team_drawn_keys', 'team_shown_notes'].reduce((n, table) => n + Number(session.db.run(`DELETE FROM ${table} WHERE project_id = ?`, projectId).changes), 0),
  beforeClose: async (session, hurry) => void (await Promise.all([leavePresence(session), settleTeamExchange(session, hurry)])),
  createHandlers: (ctx) => ({ ...createMembersHandlers(ctx), ...createRightsHandlers(ctx), ...createTransportHandlers(ctx), ...createLifeHandlers(ctx), ...createReviewHandlers(ctx) }),
  replication: { stationTables: [...CHANGES_STATION_TABLES, 'team_self', 'team_acts', 'team_invitations', 'team_sheets', ...REVIEW_STATION_TABLES, ...FILES_STATION_TABLES, ...LIFE_STATION_TABLES, ...SEALED_STATION_TABLES], stationEventKinds: ['team'] },
};
