/** Ce que la personne de cet ordinateur peut faire dans un projet partagé (D-535) : l'écran le montre avant le geste. */
import type { ProjectTeamRights } from '../../../../core/contracts/entities';
import type { TeamProjectScope } from '../../../../core/contracts/team';
import { teamScopeKey } from '../../../../core/contracts/team';
import { UP_TO_DATE_MS, type TeamPlaces } from '../../../../core/team/places';
import { TEAM_RUBRICS, teamRightAtLeast } from '../../../../core/team/profiles';
import { lotAuthor } from '../../../../core/team/rights/author';
import { projectKey, projectRight, rightOn, type ProjectRight } from '../../../../core/team/rights/judge';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ProjectTeamNames } from '../../types';
import { teamHere, type TeamHere } from './port';

/**
 * La portée partagée d'un projet. Deux ordinateurs ont pu partager le même projet : celle ouverte à la personne d'abord. Un collègue qui partage
 * sa copie sans rien ouvrir à la personne ne touche pas au projet qu'elle tient ici : `null`.
 */
export function sharedScope(here: TeamHere, projectId: string): TeamProjectScope | null {
  const scopes = scopesOf(here, projectId);
  return scopes.find((p) => here.state.accessOf(p, here.memberId).kind !== 'none') ?? scopes.find((p) => here.state.tookPart(p, here.memberId)) ?? null;
}

/**
 * La portée dont cette personne règle les accès. Un administrateur les règle aussi pour un projet qu'il ne lit pas, reçu ici ou non (D-535, D-548) : à ne
 * pas employer pour dire ce qu'il peut y lire ou y écrire.
 */
export function managedScope(here: TeamHere, projectId: string): TeamProjectScope | null {
  return sharedScope(here, projectId) ?? (isTeamAdmin(here) ? (scopesOf(here, projectId)[0] ?? null) : null);
}

/** Ce que la personne de cet ordinateur règle dans un projet partagé ; `null` : pas partagé, pour elle. Mêmes règles que `readAccess` de l'état de l'équipe. */
export function managedHere(here: TeamHere, projectId: string): { scope: TeamProjectScope; canManage: boolean; canNameOwners: boolean } | null {
  const scope = managedScope(here, projectId);
  if (!scope) return null;
  const admin = isTeamAdmin(here);
  const owner = here.state.accessOf(scope, here.memberId).kind === 'owner';
  const sharer = here.state.listDevices().find((d) => d.device.id === scope.by)?.device.memberId;
  return { scope, canManage: admin || owner, canNameOwners: admin || (owner && sharer === here.memberId) };
}

export const isTeamAdmin = (here: TeamHere): boolean => here.state.listMembers().some((m) => m.id === here.memberId && m.admin && !m.removed);

const scopesOf = (here: TeamHere, projectId: string): TeamProjectScope[] =>
  here.state.listProjects().filter((p) => p.id === projectId).sort((a, b) => (teamScopeKey(a) < teamScopeKey(b) ? -1 : 1));

/** Droits de la personne de cet ordinateur dans un projet ; `null` : projet non partagé, rien n'est limité. */
export function myRights(session: WorkspaceSession, projectId: string): ProjectTeamRights | null {
  const here = teamHere(session);
  const scope = here && sharedScope(here, projectId);
  if (!here || !scope) return null;
  const verdict = lotAuthor(here.state, here.nextRef(scope));
  const right = (verdict.ok ? verdict.author.projects.get(projectKey(scope)) : undefined) ?? projectRight({});
  return shown(right);
}

/** Les noms avec lesquels le prochain lot de cette personne sera jugé ; `null` : projet non partagé, ou lot refusé d'avance. */
export function namesOf(session: WorkspaceSession, projectId: string): ProjectTeamNames | null {
  const here = teamHere(session);
  const scope = here && sharedScope(here, projectId);
  if (!here || !scope) return null;
  const verdict = lotAuthor(here.state, here.nextRef(scope));
  if (!verdict.ok) return null;
  const cells = new Map(here.state.listProfiles().map((p) => [p.id, p.cells]));
  const reviews = (memberId: string): boolean => {
    const access = here.state.accessOf(scope, memberId);
    if (access.kind === 'owner') return true;
    return access.kind === 'profile' && teamRightAtLeast(rightOn(projectRight(cells.get(access.profileId) ?? {}), 'documents'), 'edit');
  };
  const members = here.state.listMembers().filter((m) => reviews(m.id)).map((m) => m.name);
  return { mine: verdict.author.name, others: verdict.author.otherNames, members: [...new Set(members)].sort((x, y) => x.localeCompare(y, 'fr')) };
}

const shown = (right: ProjectRight): ProjectTeamRights => ({ owner: right.owner, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, rightOn(right, r)])) as ProjectTeamRights['rights'] });

/** Ordinateurs qui peuvent se charger d'un travail automatique dans ce projet ; `null` : projet non partagé. `heardAt` : dernier échange réussi depuis l'ouverture. */
export function placesOf(session: WorkspaceSession, projectId: string, heardAt: string | null): TeamPlaces | null {
  const here = teamHere(session);
  const scope = here && sharedScope(here, projectId);
  if (!here || !scope) return null;
  const profiles = new Map(here.state.listProfiles().map((p) => [p.id, p.cells]));
  const members = new Map(here.state.listMembers().map((m) => [m.id, m.name]));
  const rightsOf = (memberId: string): ProjectTeamRights | null => {
    const access = here.state.accessOf(scope, memberId);
    const cells = access.kind === 'profile' ? profiles.get(access.profileId) : undefined;
    return access.kind === 'owner' ? shown(projectRight('owner')) : cells ? shown(projectRight(cells)) : null;
  };
  const open = here.state.listDevices().flatMap(({ device, removed }) => {
    const rights = removed ? null : rightsOf(device.memberId);
    return rights ? [{ deviceId: device.id, owner: members.get(device.memberId) ?? '', label: device.label, rights }] : [];
  });
  return {
    here: here.deviceId,
    upToDate: heardAt !== null && Date.parse(session.now()) - Date.parse(heardAt) < UP_TO_DATE_MS,
    sharedBy: scope.by,
    open: open.sort((a, b) => (a.deviceId < b.deviceId ? -1 : 1)),
  };
}
