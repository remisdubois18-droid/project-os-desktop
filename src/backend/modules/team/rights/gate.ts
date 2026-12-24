/** Ce que la personne de cet ordinateur peut faire dans un projet partagé (D-535) : l'écran le montre avant le geste. */
import type { ProjectTeamRights } from '../../../../core/contracts/entities';
import type { TeamProjectScope } from '../../../../core/contracts/team';
import { teamScopeKey } from '../../../../core/contracts/team';
import { TEAM_RUBRICS } from '../../../../core/team/profiles';
import { lotAuthor } from '../../../../core/team/rights/author';
import { projectKey, projectRight, rightOn } from '../../../../core/team/rights/judge';
import type { WorkspaceSession } from '../../../workspace/session';
import { teamHere, type TeamHere } from './port';

/**
 * La portée partagée d'un projet. Deux ordinateurs ont pu partager le même projet : celle ouverte à la personne d'abord. Un collègue qui partage
 * sa copie sans rien ouvrir à la personne ne touche pas au projet qu'elle tient ici : `null`.
 */
export function sharedScope(here: TeamHere, projectId: string): TeamProjectScope | null {
  const scopes = here.state.listProjects().filter((p) => p.id === projectId).sort((a, b) => (teamScopeKey(a) < teamScopeKey(b) ? -1 : 1));
  return scopes.find((p) => here.state.accessOf(p, here.memberId).kind !== 'none') ?? scopes.find((p) => here.state.tookPart(p, here.memberId)) ?? null;
}

/** Droits de la personne de cet ordinateur dans un projet ; `null` : projet non partagé, rien n'est limité. */
export function myRights(session: WorkspaceSession, projectId: string): ProjectTeamRights | null {
  const here = teamHere(session);
  const scope = here && sharedScope(here, projectId);
  if (!here || !scope) return null;
  const verdict = lotAuthor(here.state, here.nextRef(scope));
  const right = (verdict.ok ? verdict.author.projects.get(projectKey(scope)) : undefined) ?? projectRight({});
  return { owner: right.owner, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, rightOn(right, r)])) as ProjectTeamRights['rights'] };
}
