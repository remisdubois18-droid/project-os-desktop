/** Ce que la personne de cet ordinateur peut faire dans un projet partagé (D-535) : l'écran le montre avant le geste. */
import type { ProjectTeamRights } from '../../../../core/contracts/entities';
import type { TeamProjectScope } from '../../../../core/contracts/team';
import { teamScopeKey } from '../../../../core/contracts/team';
import type { WorkdaysRight } from '../../../../core/domain/workcal-news';
import type { SuppliersRight } from '../../../../core/suppliers/right';
import { UP_TO_DATE_MS, type TeamPlaces } from '../../../../core/team/places';
import { TEAM_RUBRICS, teamRightAtLeast } from '../../../../core/team/profiles';
import type { TeamState } from '../../../../core/team/acts';
import { lotAuthor } from '../../../../core/team/rights/author';
import { contributes, followsProcurement, handlesProcurement, projectKey, projectRight, rightOn, writesOthersDays, type ProjectRight } from '../../../../core/team/rights/judge';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ProjectTeamNames } from '../../types';
import { teamChangesOf } from '../changes/service';
import { closedProject } from './departure';
import { teamHere, type TeamHere } from './port';
import { readersWrite } from '../../../../core/team/rights/tables';

/** La personne de cet ordinateur, dans l'état de son équipe. */
type Me = Pick<TeamHere, 'state' | 'memberId'>;

/**
 * La portée partagée d'un projet. Deux ordinateurs ont pu partager le même projet : celle ouverte à la personne d'abord. Un collègue qui partage
 * sa copie sans rien ouvrir à la personne ne touche pas au projet qu'elle tient ici : `null`.
 */
export function sharedScope(here: Me, projectId: string): TeamProjectScope | null {
  const scopes = scopesOf(here, projectId);
  return scopes.find((p) => here.state.accessOf(p, here.memberId).kind !== 'none') ?? scopes.find((p) => here.state.tookPart(p, here.memberId)) ?? null;
}

/**
 * La portée sous laquelle la copie d'ici s'échange. Une copie arrivée autrement, ou rendue à la personne, n'en a pas : l'équipe ne la limite pas, et rien
 * de ce qui s'y écrit ne part.
 */
export function linkedScope(session: WorkspaceSession, here: Me, projectId: string): TeamProjectScope | null {
  const { register } = teamChangesOf(session);
  return scopesOf(here, projectId).find((p) => register.isOpen(teamScopeKey(p))) ?? null;
}

/**
 * La portée dont cette personne règle les accès. Un administrateur les règle aussi pour un projet qu'il ne lit pas, reçu ici ou non (D-535, D-548) : à ne
 * pas employer pour dire ce qu'il peut y lire ou y écrire.
 */
export function managedScope(session: WorkspaceSession, here: Me, projectId: string): TeamProjectScope | null {
  const [linked, shared] = [linkedScope(session, here, projectId), sharedScope(here, projectId)];
  const open = [linked, shared].find((p) => p && here.state.accessOf(p, here.memberId).kind !== 'none');
  return open ?? linked ?? shared ?? (isTeamAdmin(here) ? (scopesOf(here, projectId)[0] ?? null) : null);
}

/**
 * Membres qui ont encore un ordinateur dans l'équipe. Des ordinateurs qui se sont retirés l'un l'autre comptent : la personne n'est pas partie, un
 * administrateur va les départager.
 */
export const presentMembers = (state: TeamState): Set<string> =>
  new Set([...state.listComputers().filter((d) => !d.removed).map((d) => d.device.memberId), ...state.listConflicts().map((c) => c.memberId)]);

export const isTeamAdmin = ({ state, memberId }: Me): boolean => state.listMembers().some((m) => m.id === memberId && m.admin && !m.removed);

/** Peut donner une méthode ou un modèle à l'équipe : la même règle que pour juger son prochain lot. */
export function addsToTeam(here: Pick<TeamHere, 'state' | 'nextRef'>): boolean {
  const verdict = lotAuthor(here.state, here.nextRef({ kind: 'team' }));
  return verdict.ok && (verdict.author.admin || contributes(verdict.author));
}

/** Droit de la personne d'ici sur l'annuaire des fournisseurs (D-1207) : la même règle que pour juger son prochain lot. `null` : pas d'équipe. */
export function suppliersRight(session: WorkspaceSession): SuppliersRight | null {
  const here = teamHere(session);
  if (!here) return null;
  const verdict = lotAuthor(here.state, here.nextRef({ kind: 'team' }));
  return { mayWrite: verdict.ok && handlesProcurement(verdict.author), follows: verdict.ok && followsProcurement(verdict.author), admins: adminNames(here.state) };
}

/** Droit de la personne d'ici sur les jours de travail des autres (D-1482) : la même règle que pour juger son prochain lot. `null` : pas d'équipe. */
export function workdaysRight(session: WorkspaceSession): WorkdaysRight | null {
  const here = teamHere(session);
  if (!here) return null;
  const verdict = lotAuthor(here.state, here.nextRef({ kind: 'team' }));
  return { mayWriteOthers: verdict.ok && writesOthersDays(verdict.author), admins: adminNames(here.state) };
}
const adminNames = (state: TeamState): string[] => {
  const present = presentMembers(state);
  return state.listMembers().filter((m) => m.admin && !m.removed && present.has(m.id)).map((m) => m.name).sort((a, b) => a.localeCompare(b, 'fr'));
};

/** Nomme et retire un responsable, et arrête le partage. Mêmes règles que `readAccess` de l'état de l'équipe. */
export function namesOwners(here: Me, scope: TeamProjectScope): boolean {
  const sharer = here.state.listDevices().find((d) => d.device.id === scope.by)?.device.memberId;
  return isTeamAdmin(here) || (sharer === here.memberId && here.state.accessOf(scope, here.memberId).kind === 'owner');
}

const scopesOf = (here: Me, projectId: string): TeamProjectScope[] =>
  here.state.listProjects().filter((p) => p.id === projectId).sort((a, b) => (teamScopeKey(a) < teamScopeKey(b) ? -1 : 1));

/** Droits de la personne de cet ordinateur dans un projet ; `null` : la copie d'ici ne s'échange pas, rien n'est limité. */
export function myRights(session: WorkspaceSession, projectId: string): ProjectTeamRights | null {
  const here = teamHere(session);
  const scope = here && linkedScope(session, here, projectId);
  if (!here || !scope) return null;
  const verdict = lotAuthor(here.state, here.nextRef(scope));
  if (!verdict.ok) return { ...shown(projectRight({})), closed: closedProject(session, here, scope) };
  const right = verdict.author.projects.get(projectKey(scope)) ?? projectRight({});
  return { ...shown(right), ...(readersWrite('card_comments') ? { comments: true as const } : {}) };
}

/** Les noms avec lesquels le prochain lot de cette personne sera jugé ; `null` : projet non partagé, ou lot refusé d'avance. */
export function namesOf(session: WorkspaceSession, projectId: string): ProjectTeamNames | null {
  const here = teamHere(session);
  const scope = here && linkedScope(session, here, projectId);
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
  return { mine: verdict.author.name, own: verdict.author.names, others: verdict.author.otherNames, spellings: (name, more) => here.state.namesOf(name, more), members: [...new Set(members)].sort((x, y) => x.localeCompare(y, 'fr')) };
}

const shown = (right: ProjectRight): ProjectTeamRights => ({ owner: right.owner, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, rightOn(right, r)])) as ProjectTeamRights['rights'] });

/** Ordinateurs qui peuvent se charger d'un travail automatique dans ce projet ; `null` : projet non partagé. `heardAt` : dernier échange réussi depuis l'ouverture. */
export function placesOf(session: WorkspaceSession, projectId: string, heardAt: string | null): TeamPlaces | null {
  const here = teamHere(session);
  const scope = here && linkedScope(session, here, projectId);
  if (!here || !scope) return null;
  const profiles = new Map(here.state.listProfiles().map((p) => [p.id, p.cells]));
  const members = new Map(here.state.listMembers().map((m) => [m.id, m.name]));
  const rightsOf = (memberId: string): ProjectTeamRights | null => {
    const access = here.state.accessOf(scope, memberId);
    const cells = access.kind === 'profile' ? profiles.get(access.profileId) : undefined;
    return access.kind === 'owner' ? shown(projectRight('owner')) : cells ? shown(projectRight(cells)) : null;
  };
  const open = here.state.listComputers().flatMap(({ device, label, removed }) => {
    const rights = removed ? null : rightsOf(device.memberId);
    return rights ? [{ deviceId: device.id, owner: members.get(device.memberId) ?? '', label, rights }] : [];
  });
  return {
    here: here.deviceId,
    upToDate: heardAt !== null && Date.parse(session.now()) - Date.parse(heardAt) < UP_TO_DATE_MS,
    sharedBy: scope.by,
    open: open.sort((a, b) => (a.deviceId < b.deviceId ? -1 : 1)),
  };
}
