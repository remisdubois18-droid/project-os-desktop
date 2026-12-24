/** Profils, partage d'un projet et accès (D-535) : chaque geste est un lot d'actes signé, que les autres ordinateurs contrôlent à leur tour. */
import type { TeamProjectView } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamCut, type TeamHeads, type TeamProjectScope } from '../../../../core/contracts/team';
import { newId } from '../../../../core/domain/ids';
import { isProjectTrashed } from '../../../../core/domain/project-trash';
import { projectWritable } from '../../../../core/domain/project-writable';
import type { TeamState } from '../../../../core/team/acts';
import { teamProfileRight, TEAM_RUBRICS, type TeamProfileCells } from '../../../../core/team/profiles';
import type { WorkspaceSession } from '../../../workspace/session';
import { isTeamAdmin, managedHere, myRights, sharedScope } from './gate';
import { teamHere, type TeamHere } from './port';

const NO_TEAM = 'Cet Espace de travail n’a pas d’équipe.';
const ADMIN_ONLY = 'Ce geste est réservé aux administrateurs de l’équipe.';
const MANAGER_ONLY = 'Seule une personne responsable du projet, ou un administrateur de l’équipe, règle qui y a accès.';

const sameText = (a: string, b: string): boolean => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;
const sameAccess = (a: TeamAccess, b: TeamAccess): boolean => a.kind === b.kind && (a.kind !== 'profile' || (b.kind === 'profile' && a.profileId === b.profileId));

export class TeamRightsService {
  constructor(private readonly s: WorkspaceSession) {}

  /* ---- Profils */

  saveProfile(p: { profileId: string | null; name: string; cells: TeamProfileCells }): void {
    const here = this.asAdmin();
    const profiles = here.state.listProfiles();
    const current = p.profileId === null ? null : profiles.find((x) => x.id === p.profileId);
    if (current === undefined) throw new PosError('NOT_FOUND', 'Ce profil n’existe plus.');
    const twin = profiles.find((x) => x.id !== p.profileId && sameText(x.name, p.name));
    if (twin) throw new PosError('CONFLICT', `Un profil s’appelle déjà « ${twin.name} ».`);
    if (current && current.name === p.name && TEAM_RUBRICS.every((r) => teamProfileRight(current.cells, r) === teamProfileRight(p.cells, r))) return;
    const id = current?.id ?? newId();
    this.commit(here, [{ kind: 'profile-set', profile: { id, name: p.name, cells: p.cells }, cut: current ? this.cutFor(here, this.usersOf(here.state, id)) : {} }]);
  }

  removeProfile(p: { profileId: string }): void {
    const here = this.asAdmin();
    const profile = here.state.listProfiles().find((x) => x.id === p.profileId);
    if (!profile) throw new PosError('NOT_FOUND', 'Ce profil n’existe plus.');
    const used = this.usersOf(here.state, profile.id).length;
    if (used > 0) throw new PosError('CONFLICT', `Le profil « ${profile.name} » sert encore à ${used > 1 ? `${used} accès` : 'un accès'}. Donnez d’abord un autre profil.`);
    this.commit(here, [{ kind: 'profile-remove', profileId: profile.id, cut: {} }]);
  }

  /** Accès qui se servent d'un profil, tous projets partagés compris. */
  private usersOf(state: TeamState, profileId: string): { scope: TeamProjectScope; memberId: string }[] {
    const members = state.listMembers().filter((m) => !m.removed);
    return state.listProjects().flatMap((scope) =>
      members.flatMap((m) => {
        const access = state.accessOf(scope, m.id);
        return access.kind === 'profile' && access.profileId === profileId ? [{ scope, memberId: m.id }] : [];
      }),
    );
  }

  /* ---- Partage d'un projet */

  project(projectId: string): TeamProjectView {
    const here = teamHere(this.s);
    const managed = here && managedHere(here, projectId);
    const scope = managed?.scope ?? null;
    const received = this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId) !== undefined;
    // Un administrateur voit tous les projets de l'équipe : celui dont le partage vient de s'arrêter, et que cet ordinateur n'a jamais reçu, n'est pas une erreur.
    if (!received && !scope && !(here && isTeamAdmin(here))) this.s.projects.get(projectId); // NOT_FOUND
    if (!here) return { projectId, shared: false, mine: null, canManage: false, canNameOwners: false, access: [] };
    const members = here.state.listMembers().filter((m) => !m.removed);
    return {
      projectId,
      shared: scope !== null,
      mine: myRights(this.s, projectId)?.rights ?? null,
      canManage: managed?.canManage ?? (received && members.some((m) => m.id === here.memberId)),
      canNameOwners: managed?.canNameOwners ?? true,
      access: members.map((m) => ({ memberId: m.id, access: scope ? here.state.accessOf(scope, m.id) : { kind: 'none' as const } })),
    };
  }

  shareProject(p: { projectId: string; access: readonly { memberId: string; access: TeamAccess }[] }): TeamProjectView {
    const here = this.team();
    const project = this.s.projects.get(p.projectId);
    if (isProjectTrashed(project)) throw new PosError('FORBIDDEN', 'Ce projet est dans la corbeille : il ne se partage pas.');
    if (!projectWritable({ ...project, ...(this.s.handedBack(project.id) ? { handedBack: { to: null, at: '' } } : {}) })) throw new PosError('FORBIDDEN', 'Seul un projet en cours, modifiable ici, se partage.');
    if (sharedScope(here, p.projectId)) throw new PosError('CONFLICT', 'Ce projet est déjà partagé.');
    const scope: TeamProjectScope = { kind: 'project', id: p.projectId, by: here.deviceId };
    const share: TeamAct = { kind: 'project-share', project: scope };
    // Un projet partagé une seconde fois retrouverait ses anciens accès : seuls ceux demandés maintenant valent.
    const reopened = here.preview([share]);
    const wanted = new Map(p.access.map((a) => [a.memberId, a.access]));
    for (const memberId of wanted.keys()) this.checkMember(here, memberId);
    for (const access of wanted.values()) this.checkProfile(here, access);
    const sets = here.state.listMembers().filter((m) => !m.removed && m.id !== here.memberId).flatMap((m): TeamAct[] => {
      const access = wanted.get(m.id) ?? { kind: 'none' as const };
      return sameAccess(reopened.accessOf(scope, m.id), access) ? [] : [this.accessAct(here, scope, m.id, access)];
    });
    this.s.tx(() => here.share(p.projectId, sets));
    return this.project(p.projectId);
  }

  unshareProject(p: { projectId: string }): TeamProjectView {
    const here = this.team();
    const { scope, canNameOwners } = this.managed(here, p.projectId);
    if (!canNameOwners) throw new PosError('FORBIDDEN', 'Seuls les administrateurs et la personne qui a partagé ce projet arrêtent le partage.');
    const devices = here.state.listDevices().map(({ device }) => device.id);
    this.s.tx(() => here.unshare(scope, [{ kind: 'project-unshare', project: scope, cut: this.cut(here, scope, devices) }]));
    return this.project(p.projectId);
  }

  setAccess(p: { projectId: string; memberId: string; access: TeamAccess }): TeamProjectView {
    this.changeAccess(p.memberId, [p]);
    return this.project(p.projectId);
  }

  /** Accès d'une personne à des projets : un seul lot, tous ou aucun. */
  changeAccess(memberId: string, list: readonly { projectId: string; access: TeamAccess }[]): void {
    const here = this.team();
    const wanted = [...new Map(list.map((a) => [a.projectId, a.access]))].map(([projectId, access]) => ({ projectId, access, scope: this.managed(here, projectId).scope }));
    this.checkMember(here, memberId);
    for (const { access } of wanted) this.checkProfile(here, access);
    const changes = wanted.filter(({ scope, access }) => !sameAccess(here.state.accessOf(scope, memberId), access));
    if (changes.length === 0) return;
    if (memberId === here.memberId && !isTeamAdmin(here)) throw new PosError('FORBIDDEN', 'Personne ne change son propre accès : demandez à un administrateur de l’équipe.');
    const acts = changes.map(({ scope, access }) => this.accessAct(here, scope, memberId, access));
    const after = here.preview(acts);
    const active = new Set(after.listDevices().filter((d) => !d.removed).map((d) => d.device.memberId));
    for (const { projectId, scope, access } of changes) {
      if (!sameAccess(after.accessOf(scope, memberId), access)) {
        throw new PosError('FORBIDDEN', 'Seuls les administrateurs et la personne qui a partagé ce projet nomment ou retirent un responsable.');
      }
      if (!after.listMembers().some((m) => active.has(m.id) && after.accessOf(scope, m.id).kind === 'owner')) {
        throw new PosError('CONFLICT', `Il ne resterait aucun responsable pour ${this.nameOf(projectId)}. Nommez d’abord une autre personne.`);
      }
    }
    this.commit(here, acts);
  }

  /* ---- Commun */

  private team(): TeamHere {
    const here = teamHere(this.s);
    if (!here) throw new PosError('CONFLICT', NO_TEAM);
    return here;
  }

  private asAdmin(): TeamHere {
    const here = this.team();
    if (!isTeamAdmin(here)) throw new PosError('FORBIDDEN', ADMIN_ONLY);
    return here;
  }

  private managed(here: TeamHere, projectId: string): { scope: TeamProjectScope; canNameOwners: boolean } {
    const found = managedHere(here, projectId);
    if (!found) throw new PosError('CONFLICT', 'Ce projet n’est pas partagé.');
    if (!found.canManage) throw new PosError('FORBIDDEN', MANAGER_ONLY);
    return found;
  }

  /** Un projet pas encore reçu ici n'a pas de nom sur cet ordinateur. */
  private nameOf(projectId: string): string {
    const row = this.s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', projectId);
    return row ? `« ${row.name} »` : 'un projet pas encore reçu ici';
  }

  private checkMember(here: TeamHere, memberId: string): void {
    if (!here.state.listMembers().some((m) => m.id === memberId && !m.removed)) throw new PosError('NOT_FOUND', 'Cette personne ne fait plus partie de l’équipe.');
  }

  private checkProfile(here: TeamHere, access: TeamAccess): void {
    if (access.kind === 'profile' && !here.state.listProfiles().some((x) => x.id === access.profileId)) throw new PosError('NOT_FOUND', 'Ce profil n’existe plus.');
  }

  private accessAct(here: TeamHere, scope: TeamProjectScope, memberId: string, access: TeamAccess): TeamAct {
    return { kind: 'access-set', project: scope, memberId, access, cut: this.cutFor(here, [{ scope, memberId }]) };
  }

  /** Ce qui était déjà reçu de ces personnes reste jugé selon l'ancien droit, la suite selon le nouveau. */
  private cutFor(here: TeamHere, who: readonly { scope: TeamProjectScope; memberId: string }[]): TeamCut {
    const devices = here.state.listDevices().map(({ device }) => device);
    return who.reduce<TeamCut>((cut, { scope, memberId }) => {
      const mine = this.cut(here, scope, devices.filter((d) => d.memberId === memberId).map((d) => d.id));
      for (const [key, heads] of Object.entries(mine)) cut[key] = { ...cut[key], ...heads };
      return cut;
    }, {});
  }

  private cut(here: TeamHere, scope: TeamProjectScope, devices: readonly string[]): TeamCut {
    return Object.fromEntries(
      [scope, { ...scope, kind: 'time' as const }].map((x) => {
        const key = teamScopeKey(x);
        const received = here.received(key);
        const heads: TeamHeads = Object.fromEntries(devices.flatMap((id) => (received[id] ? [[id, received[id]]] : [])));
        return [key, heads];
      }),
    );
  }

  private commit(here: TeamHere, acts: readonly TeamAct[]): void {
    this.s.tx(() => here.act(acts));
  }
}
