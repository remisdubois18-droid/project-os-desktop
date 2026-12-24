/** Les changements de l'équipe, rattachés à la session d'un Espace de travail ouvert (D-532). */
import { TRASH_PORT, type TrashPort } from '../../../../core/trash/port';
import type { WorkspaceSession } from '../../../workspace/session';
import type { BackendModule } from '../../types';
import { buildCatalog } from './catalog';
import { TeamChanges } from './engine';

const SERVICE = 'team.changes';
const missing = (): never => {
  throw new Error('Les changements de l’équipe ne sont pas prêts.');
};

/** Avant toute écriture de l'ouverture : un poste membre d'une équipe relève aussi celles-là. */
export function openTeamChanges(session: WorkspaceSession, modules: readonly BackendModule[]): void {
  // Le port de la corbeille se pose après l'ouverture ; il ne sert qu'à la réception.
  session.service(SERVICE, (s) => new TeamChanges(s, buildCatalog(s.db, modules), () => s.service<TrashPort>(TRASH_PORT, missing)));
}

export const teamChangesOf = (session: WorkspaceSession): TeamChanges => session.service<TeamChanges>(SERVICE, missing);
