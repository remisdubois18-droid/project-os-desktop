/** Profils, partage d'un projet et accès (D-535) : chaque geste est un lot d'actes signé, que les autres ordinateurs contrôlent à leur tour. */
import type { TeamProjectView } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamCut, type TeamHeads, type TeamProjectScope, type TeamScope } from '../../../../core/contracts/team';
import { newId } from '../../../../core/domain/ids';
import { isProjectTrashed } from '../../../../core/domain/project-trash';
import { projectWritable } from '../../../../core/domain/project-writable';
import type { TeamState } from '../../../../core/team/acts';
import { teamProfileRight, teamRightAtLeast, TEAM_RUBRICS, type TeamProfileCells } from '../../../../core/team/profiles';
import { boundedHeads } from '../../../../core/team/devices';
import type { WorkspaceSession } from '../../../workspace/session';
import { projectCopyOf } from './departure';
import { isTeamAdmin, managedScope, myRights, namesOwners, presentMembers, sharedScope } from './gate';
import { tellTeamActs } from './journal';
import { teamHere, type TeamHere } from './port';
import { isErased } from './shared-projects';

const NO_TEAM = 'Cet Espace de travail n’a pas d’équipe.';
const ADMIN_ONLY = 'Ce geste est réservé aux administrateurs de l’équipe.';
const MANAGER_ONLY = 'Seule une personne responsable du projet, ou un administrateur de l’équipe, règle qui y a accès.';

const sameText = (a: string, b: string): boolean => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;
/** Au moins un droit de moins. */
const isLess = (cells: TeamProfileCells, before: TeamProfileCells): boolean => TEAM_RUBRICS.some((r) => !teamRightAtLeast(teamProfileRight(cells, r), teamProfileRight(before, r)));
const sameAccess = (a: TeamAccess, b: TeamAccess): boolean => a.kind === b.kind && (a.kind !== 'profile' || (b.kind === 'profile' && a.profileId === b.profileId));

/** Un projet et ses temps, deux portées à part. */
const cited = (scope: TeamProjectScope): TeamScope[] => [scope, { ...scope, kind: 'time' }];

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
    const users = current ? this.usersOf(here.state, id) : [];
    if (current && isLess(p.cells, current.cells)) for (const { scope } of users) this.needsAll(here, scope);
    this.commit(here, [{ kind: 'profile-set', profile: { id, name: p.name, cells: p.cells }, cut: this.cutFor(here, users) }]);
  }

  removeProfile(p: { profileId: string }): void {
    const here = this.asAdmin();
    const profile = here.state.listProfiles().find((x) => x.id === p.profileId);
    if (!profile) throw new PosError('NOT_FOUND', 'Ce profil n’existe plus.');
    const used = this.usersOf(here.state, profile.id).filter(({ scope }) => !isErased(this.s, scope)).length;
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
    const scope = here && managedScope(this.s, here, projectId);
    const received = this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId) !== undefined;
    // Un administrateur voit tous les projets de l'équipe : celui dont le partage vient de s'arrêter, et que cet ordinateur n'a jamais reçu, n'est pas une erreur.
    if (!received && !scope && !(here && isTeamAdmin(here))) this.s.projects.get(projectId); // NOT_FOUND
    if (!here) return { projectId, shared: false, mine: null, canManage: false, canNameOwners: false, access: [] };
    const members = here.state.listMembers().filter((m) => !m.removed);
    const rights = myRights(this.s, projectId);
    return {
      projectId,
      shared: scope !== null,
      mine: rights?.rights ?? null,
      canManage: scope === null ? received && members.some((m) => m.id === here.memberId) : this.manages(here, scope),
      canNameOwners: scope === null || namesOwners(here, scope),
      access: members.map((m) => ({ memberId: m.id, access: scope ? here.state.accessOf(scope, m.id) : { kind: 'none' as const } })),
      ...(scope && rights?.closed && { copy: projectCopyOf(this.s, here, scope) }),
    };
  }

  shareProject(p: { projectId: string; access: readonly { memberId: string; access: TeamAccess }[] }): TeamProjectView {
    const here = this.team();
    const project = this.s.projects.get(p.projectId);
    if (isProjectTrashed(project)) throw new PosError('FORBIDDEN', 'Ce projet est dans la corbeille : il ne se partage pas.');
    if (!projectWritable({ ...project, ...(this.s.handedBack(project.id) ? { handedBack: { to: null, at: '' } } : {}) })) throw new PosError('FORBIDDEN', 'Seul un projet en cours, modifiable ici, se partage.');
    if (this.s.db.get("SELECT 1 AS x FROM project_relays WHERE project_id = ? AND state = 'open' AND (role = 'gave' OR kind = 'lend')", project.id)) {
      throw new PosError('CONFLICT', 'Ce projet est prêté ou donné par un fichier : terminez d’abord ce prêt, dans « Partage de projets », puis partagez-le.');
    }
    if (sharedScope(here, p.projectId)) throw new PosError('CONFLICT', 'Ce projet est déjà partagé.');
    this.checkHeld(p.projectId);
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
    this.write(() => here.share(p.projectId, sets));
    return this.project(p.projectId);
  }

  /** Donné, prêté ou emprunté par fichier : une autre copie vit ailleurs, et l'équipe en suivrait une autre que la sienne. */
  private checkHeld(projectId: string): void {
    const relay = this.s.db.get<{ role: string; kind: string; name: string | null }>("SELECT role, kind, counterpart_name AS name FROM project_relays WHERE project_id = ? AND state = 'open'", projectId);
    if (!relay || (relay.role === 'holds' && relay.kind !== 'lend')) return;
    const who = relay.name ?? 'une autre personne';
    if (relay.role === 'holds') throw new PosError('CONFLICT', `Ce projet vous est prêté par ${who}. Rendez-le d’abord : c’est à cette personne de le partager.`);
    throw new PosError('CONFLICT', relay.kind === 'lend' ? `Ce projet est prêté à ${who}. Attendez son retour, ou reprenez-le, avant de le partager.` : `Ce projet a été donné à ${who} : c’est à cette personne de le partager.`);
  }

  unshareProject(p: { projectId: string }): TeamProjectView {
    const { here, scope } = this.managed(p.projectId);
    if (!namesOwners(here, scope)) throw new PosError('FORBIDDEN', 'Seuls les administrateurs et la personne qui a partagé ce projet arrêtent le partage.');
    this.needsAll(here, scope);
    const devices = here.state.listDevices().map(({ device }) => device.id);
    this.write(() => here.unshare(scope, [{ kind: 'project-unshare', project: scope, cut: this.cut(here, scope, devices) }]));
    return this.project(p.projectId);
  }

  setAccess(p: { projectId: string; memberId: string; access: TeamAccess }): TeamProjectView {
    this.changeAccess(p.memberId, [p]);
    return this.project(p.projectId);
  }

  /** Accès d'une personne à des projets : un seul lot, tous ou aucun. */
  changeAccess(memberId: string, list: readonly { projectId: string; access: TeamAccess }[]): void {
    const wanted = [...new Map(list.map((a) => [a.projectId, a.access]))].map(([projectId, access]) => ({ projectId, access, scope: this.managed(projectId).scope }));
    const here = this.team();
    this.checkMember(here, memberId);
    for (const { access } of wanted) this.checkProfile(here, access);
    const changes = wanted.map((w) => ({ ...w, before: here.state.accessOf(w.scope, memberId) })).filter(({ before, access }) => !sameAccess(before, access));
    if (changes.length === 0) return;
    if (memberId === here.memberId && !isTeamAdmin(here)) throw new PosError('FORBIDDEN', 'Personne ne change son propre accès : demandez à un administrateur de l’équipe.');
    for (const { scope, before, access } of changes) if (this.isLowered(here.state, scope, memberId, before, access)) this.needsAll(here, scope);
    const acts = changes.map(({ scope, access }) => this.accessAct(here, scope, memberId, access));
    const after = here.preview(acts);
    const hasOwner = (state: TeamState, scope: TeamProjectScope): boolean => {
      const active = presentMembers(state);
      return state.listMembers().some((m) => active.has(m.id) && state.accessOf(scope, m.id).kind === 'owner');
    };
    for (const { projectId, scope, access } of changes) {
      if (!sameAccess(after.accessOf(scope, memberId), access)) {
        throw new PosError('FORBIDDEN', 'Seuls les administrateurs et la personne qui a partagé ce projet nomment ou retirent un responsable.');
      }
      // Déjà sans responsable, le projet ne perd rien : un accès s'y ferme ou s'y ouvre comme ailleurs.
      if (!hasOwner(after, scope) && hasOwner(here.state, scope)) {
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

  private manages(here: TeamHere, scope: TeamProjectScope): boolean {
    return isTeamAdmin(here) || here.state.accessOf(scope, here.memberId).kind === 'owner';
  }

  private managed(projectId: string): { here: TeamHere; scope: TeamProjectScope } {
    const here = this.team();
    const scope = managedScope(this.s, here, projectId);
    if (!scope) throw new PosError('CONFLICT', 'Ce projet n’est pas partagé.');
    if (!this.manages(here, scope)) throw new PosError('FORBIDDEN', MANAGER_ONLY);
    return { here, scope };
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

  /**
   * L'accès qu'un profil donnait se ferme sans attendre : la coupure qui manque se complète d'elle-même (`TeamState.openCuts`). Tant qu'elle manque, un
   * profil rendu compte comme une baisse. Un responsable, lui, ne se retire qu'avec une coupure entière.
   */
  private isLowered(state: TeamState, scope: TeamProjectScope, memberId: string, before: TeamAccess, after: TeamAccess): boolean {
    if (before.kind === 'owner') return true;
    if (after.kind !== 'profile') return false;
    if (before.kind === 'none') {
      const keys = new Set(cited(scope).map(teamScopeKey));
      const theirs = new Set(state.listDevices().filter(({ device }) => device.memberId === memberId).map(({ device }) => device.id));
      return state.openCuts().some((c) => theirs.has(c.deviceId) && keys.has(teamScopeKey(c.scope)));
    }
    const cellsOf = (id: string): TeamProfileCells => state.listProfiles().find((x) => x.id === id)?.cells ?? {};
    return isLess(cellsOf(after.profileId), cellsOf(before.profileId));
  }

  /** Un droit ne se réduit, et un partage ne s'arrête, qu'en disant jusqu'où le travail de chacun était déjà fait. */
  private needsAll(here: TeamHere, scope: TeamProjectScope): void {
    if (cited(scope).every((x) => here.received(teamScopeKey(x)))) return;
    const name = this.s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', scope.id)?.name;
    throw new PosError('CONFLICT', `Cet ordinateur n’a pas encore lu tout ${name ? `le projet « ${name} »` : 'ce projet partagé'}. Laissez un échange se faire, puis recommencez, ou faites-le depuis l’ordinateur d’un autre responsable ou administrateur.`);
  }

  private accessAct(here: TeamHere, scope: TeamProjectScope, memberId: string, access: TeamAccess): TeamAct {
    return { kind: 'access-set', project: scope, memberId, access, cut: this.cutFor(here, [{ scope, memberId }]) };
  }

  /** Ce qui était déjà reçu de ces personnes reste jugé selon l'ancien droit, la suite selon le nouveau. */
  private cutFor(here: TeamHere, who: readonly { scope: TeamProjectScope; memberId: string }[]): TeamCut {
    const devices = here.state.listDevices().map(({ device }) => device);
    return who.reduce<TeamCut>((cut, { scope, memberId }) => {
      const mine = this.cut(here, scope, devices.filter((d) => d.memberId === memberId).map((d) => d.id));
      for (const [key, heads] of Object.entries(mine)) cut[key] = this.bounded(here, { ...cut[key], ...heads });
      return cut;
    }, {});
  }

  private bounded(here: TeamHere, heads: TeamHeads): TeamHeads {
    const members = new Map(here.state.listDevices().map(({ device }) => [device.id, device.memberId]));
    return boundedHeads(heads, (h) => h.seq, (id) => members.get(id));
  }
  /** Une portée pas encore lue ici ne se cite pas : l'acte y vaut alors pour qui le connaît, et rien de déjà fait n'est écarté. */
  private cut(here: TeamHere, scope: TeamProjectScope, devices: readonly string[]): TeamCut {
    return Object.fromEntries(
      cited(scope).flatMap((x) => {
        const key = teamScopeKey(x);
        const received = here.received(key);
        const heads: TeamHeads = Object.fromEntries(devices.flatMap((id) => (received?.[id] ? [[id, received[id]]] : [])));
        return received ? [[key, this.bounded(here, heads)]] : [];
      }),
    );
  }

  private commit(here: TeamHere, acts: readonly TeamAct[]): void {
    this.write(() => here.act(acts));
  }

  /** Le geste, et sa ligne au Journal. Ces gestes n'écrivent aucun événement : sans cet avis, ni l'échange ni les écrans ne les verraient avant le passage suivant. */
  private write(work: () => void): void {
    this.s.tx(() => {
      work();
      tellTeamActs(this.s);
      this.s.notify({ entityKind: 'workspace', entityId: this.s.info.id, projectId: null, action: 'updated' });
    });
  }
}
