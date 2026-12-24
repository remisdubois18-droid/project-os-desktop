/** Services « membres et clés » d'un Espace de travail ouvert (D-533) : ce que les lots voisins et les gestionnaires emploient. */
import type { TeamActiveView, TeamDisputeView, TeamOverview } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamAct } from '../../../../core/contracts/team';
import { newId } from '../../../../core/domain/ids';
import { TEAM_BASE_PROFILES } from '../../../../core/team/profiles';
import type { TeamState } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';
import { awayFromQueue } from '../../../shared/call-place';
import type { ModuleContext } from '../../types';
import { deviceCard } from '../keys/envelope';
import { drawIdentity, forgetIdentity } from '../keys/identity';
import { Entrance } from './entrance';
import { instantOf, Membership } from './membership';
import { lastSeenAt, teamCards, teamPort } from './ports';
import { forgetOnceKept } from './quiet';
import { Renewal } from './renewal';

export interface TeamMembers {
  membership: Membership;
  entrance: Entrance;
  renewal: Renewal;
}

export const teamMembersOf = (s: WorkspaceSession, ctx: ModuleContext): TeamMembers =>
  s.service('team.members', () => {
    const membership = new Membership(s, ctx.secrets);
    const entrance = new Entrance(s, ctx.secrets, membership);
    return { membership, entrance, renewal: new Renewal(s, ctx.secrets, membership, entrance) };
  });

/* ------------------------------------------------------------------ Gestes */

export async function createTeam(s: WorkspaceSession, ctx: ModuleContext, p: { name: string; memberName: string; personId: string | null; deviceLabel: string; folderPath: string }): Promise<void> {
  const { membership, entrance } = teamMembersOf(s, ctx);
  entrance.requireFree();
  const places = teamPort(s, 'places');
  const [teamId, memberId] = [places.unfinished(p.folderPath) ?? newId(), newId()];
  const gone = entrance.goneDevice();
  const identity = drawIdentity(ctx.secrets, teamId);
  try {
    await awayFromQueue(() => places.open(p.folderPath, 'empty', { teamId, deviceId: identity.deviceId }));
    s.tx(() => {
      entrance.requireFree();
      entrance.leaveBehind();
      s.db.run(`INSERT INTO team_self (id, status, team_id, name, root, member_id, device_id, device_label, since) VALUES (1, 'active', ?, ?, '', ?, ?, ?, ?)`, teamId, p.name, memberId, identity.deviceId, p.deviceLabel, s.now());
      entrance.begin({ teamId, deviceId: identity.deviceId });
      const cards = teamCards(s);
      const personId = cards ? cards.cardOf(p.memberName, p.personId) : p.personId;
      membership.open('team.create', [
        { kind: 'open', name: p.name, member: { id: memberId, name: p.memberName, personId, admin: true }, device: deviceCard(identity, memberId, p.deviceLabel) },
        ...TEAM_BASE_PROFILES.map(({ name, cells }) => ({ kind: 'profile-set' as const, profile: { id: newId(), name, cells }, cut: {} })),
      ]);
      if (personId !== null) cards?.share(personId);
      places.adopt(p.folderPath);
      entrance.tell('create', { name: p.name });
    });
  } catch (e) {
    forgetIdentity(ctx.secrets, identity.deviceId);
    throw e;
  }
  if (gone !== null) forgetOnceKept(s, ctx.secrets, gone);
  places.soon();
}

/** Administrateurs qui ont encore un ordinateur : les autres sont partis, et ne peuvent plus rien pour l'équipe. */
function activeAdmins(state: TeamState): string[] {
  const present = new Set(state.listDevices().filter((d) => !d.removed).map((d) => d.device.memberId));
  return state.listMembers().filter((m) => m.admin && !m.removed && present.has(m.id)).map((m) => m.id);
}
const founderOf = (membership: Membership): string | undefined => membership.ops().flatMap((op) => (op.sha256 === membership.self()!.root ? op.acts : [])).flatMap((act) => (act.kind === 'open' ? [act.member.id] : []))[0];

/** Administrateurs qui se sont retirés l'un l'autre, et ce qu'un autre peut y faire (D-545). */
function disputesOf(state: TeamState, membership: Membership, memberId: string): TeamDisputeView[] {
  const names = new Map(state.listMembers().map((m) => [m.id, m.name]));
  const devices = new Map(state.listDevices().map(({ device }) => [device.id, device]));
  const known = (id: string): { memberId: string; name: string } => ({ memberId: id, name: names.get(id) ?? 'Personne inconnue ici' });
  const removals = membership.ops().flatMap((op) => {
    const author = membership.memberOf(op.deviceId);
    return (state.pendingActs.get(`${op.deviceId} ${op.seq}`) ?? []).flatMap((i) => {
      const act = op.acts[i]!;
      const device = act.kind === 'device-remove' ? devices.get(act.deviceId) : undefined;
      const target = act.kind === 'member-remove' || act.kind === 'member-admin' ? act.memberId : device?.memberId;
      if (author === undefined || target === undefined) return [];
      return [{ by: known(author), target: known(target), device: device ? { id: device.id, label: device.label } : null, rankOnly: act.kind === 'member-admin', at: instantOf(op.stamp) }];
    });
  });
  return state.listDisputes().map(({ parties, voters }) => {
    // Un même retrait se redit parfois : une fois suffit à l'écran.
    const mine = new Map(removals.filter((r) => parties.includes(r.target.memberId)).sort((a, b) => (a.at < b.at ? 1 : -1)).map((r) => [JSON.stringify([r.by.memberId, r.target.memberId, r.device?.id, r.rankOnly]), r]));
    const shown = [...mine.values()].reverse();
    return {
      parties: parties.map((id) => {
        const against = shown.filter((r) => r.target.memberId === id && r.by.memberId !== memberId);
        // Seul un ordinateur est en cause : c'est lui qu'on retire.
        const only = against.length > 0 && against.every((r) => r.device !== null && r.device.id === against[0]!.device!.id) ? against[0]!.device : null;
        return { ...known(id), device: only };
      }),
      removals: shown,
      canSettle: voters.includes(memberId),
      voterNames: voters.filter((id) => state.listDevices().some((d) => !d.removed && d.device.memberId === id)).map((id) => known(id).name).sort((a, b) => a.localeCompare(b, 'fr')),
    };
  });
}
const NO_ADMIN = 'C’est le dernier administrateur de l’équipe. Nommez d’abord un autre administrateur : sans lui, personne ne pourrait plus inviter ni retirer quelqu’un.';

/** Pour chaque projet à rendre avec le retrait redit de cet ordinateur, un accès à redire dans le même lot (`TeamState.sharesToRestate`), tel qu'il sera. */
function accessesToRestate(s: WorkspaceSession, membership: Membership, state: TeamState, removal: Extract<TeamAct, { kind: 'device-remove' }>): TeamAct[] {
  const projects = state.sharesToRestate(removal.deviceId);
  if (projects.length === 0) return [];
  // Un accès sans destinataire rend les projets, à l'essai, sans rien changer à leurs accès.
  const blank = projects.map((project): TeamAct => ({ kind: 'access-set', project, memberId: '', access: { kind: 'owner' }, cut: {} }));
  const after = membership.stateFrom([...membership.ops(), { deviceId: membership.self()!.device_id, ...teamPort(s, 'log').draft(), sha256: 'à venir', acts: [removal, ...blank] }])!;
  const back = new Set(after.listProjects().map(teamScopeKey));
  const sharer = after.listDevices().find((d) => d.device.id === removal.deviceId)!.device.memberId;
  const members = after.listMembers().filter((m) => !m.removed).sort((a, b) => Number(b.id === sharer) - Number(a.id === sharer));
  return projects.flatMap((project) => {
    const reader = back.has(teamScopeKey(project)) && members.find((m) => after.accessOf(project, m.id).kind !== 'none');
    return reader ? [{ kind: 'access-set', project, memberId: reader.id, access: after.accessOf(project, reader.id), cut: {} }] : [];
  });
}
/** Retrait croisé, ou choix d'un tiers qui ne suffit pas encore : l'équipe le garde, sans effet pour le moment. */
const isPending = (state: TeamState, { deviceId, seq }: { deviceId: string; seq: number }): boolean => state.pendingActs.has(`${deviceId} ${seq}`);

/** Ce que la personne demande sur un membre : relu dans la transaction, puis écrit d'un seul lot. */
export function changeMember(s: WorkspaceSession, ctx: ModuleContext, change: { kind: 'admin'; memberId: string; admin: boolean } | { kind: 'remove'; memberId: string } | { kind: 'removeDevice'; deviceId: string }): void {
  const { membership, entrance } = teamMembersOf(s, ctx);
  s.tx(() => {
    const state = membership.state();
    if (!state || membership.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
    const live = state.listDevices().filter((d) => !d.removed).map((d) => d.device);
    // Deux ordinateurs qui se sont retirés l'un l'autre : un administrateur dit lequel est perdu, et l'autre revient.
    const rivals = change.kind === 'removeDevice' ? membership.rivals().flat() : [];
    // Écarté par un autre ordinateur de la même personne, qui a pu en dire n'importe quoi : en le retirant à son tour, un administrateur dit jusqu'où il a reçu
    // son travail, et le rend avec les projets partagés de là. Jamais de lui-même : ce peut aussi être un ordinateur volé, écarté à raison.
    const restated = change.kind === 'removeDevice' && rivals.every((d) => d.id !== change.deviceId) && state.isCutByOwn(change.deviceId);
    const outByOwn = restated ? state.listDevices().map((d) => d.device).filter((d) => d.memberId !== membership.self()!.member_id) : [];
    const device = change.kind === 'removeDevice' ? [...live, ...rivals, ...outByOwn].find((d) => d.id === change.deviceId) : undefined;
    const memberId = change.kind === 'removeDevice' ? device?.memberId : change.memberId;
    const member = state.listMembers().find((m) => m.id === memberId && !m.removed);
    if (!member) throw new PosError('NOT_FOUND', change.kind === 'removeDevice' ? 'Cet ordinateur n’est plus dans l’équipe.' : 'Cette personne n’est plus dans l’équipe.');
    const admins = activeAdmins(state);
    const last = admins.length === 1 && admins[0] === member.id;
    const theirs = live.filter((d) => d.memberId === member.id);
    const leaving = change.kind === 'remove' && member.id === membership.self()!.member_id;
    if (change.kind === 'admin') {
      if (change.admin === member.admin) return;
      if (last) throw new PosError('CONFLICT', NO_ADMIN, { reason: 'teamLastAdmin' });
      membership.commit('team.setAdmin', [{ kind: 'member-admin', memberId: member.id, admin: change.admin, cut: {} }]);
      entrance.tell(change.admin ? 'admin_add' : 'admin_remove', { name: member.name });
    } else if (change.kind === 'remove') {
      if (last) throw new PosError('CONFLICT', NO_ADMIN, { reason: 'teamLastAdmin' });
      // Partir, c'est retirer ses propres ordinateurs : un ordinateur volé ne doit pas pouvoir exclure la personne.
      const { op, state: after } = membership.commit('team.removeMember', leaving ? theirs.map((d) => ({ kind: 'device-remove', deviceId: d.id, cut: {} })) : [{ kind: 'member-remove', memberId: member.id, cut: {} }]);
      entrance.tell(isPending(after, op) ? 'member_dispute' : 'member_remove', { name: member.name });
    } else {
      if (last && theirs.length === 1) {
        throw new PosError('CONFLICT', 'C’est le seul ordinateur du dernier administrateur. Nommez d’abord un autre administrateur, ou ajoutez un autre ordinateur.', { reason: 'teamLastAdmin' });
      }
      const cut = restated ? membership.cutInTime(change.deviceId) : {};
      if (!cut) {
        throw new PosError('CONFLICT', 'Rendre ce travail d’ici en effacerait une partie : cet ordinateur était en retard quand il a appris le retrait. Demandez à un autre administrateur. Rien n’a changé.', { reason: 'teamBehind' });
      }
      const removal = { kind: 'device-remove' as const, deviceId: change.deviceId, cut };
      const { op, state: after } = membership.commit('team.removeDevice', restated ? [removal, ...accessesToRestate(s, membership, state, removal)] : [removal]);
      entrance.tell(isPending(after, op) ? 'member_dispute' : 'device_remove', { name: member.name, device: device!.label });
    }
  });
  // Ce qu'un retrait doit citer (dernier lot de chaque ordinateur écarté) se complète au passage, d'après le transport.
  teamPort(s, 'places').soon();
}

/* ------------------------------------------------------------------ Lecture */

export function overviewOf(s: WorkspaceSession, ctx: ModuleContext): TeamOverview {
  const { membership, entrance } = teamMembersOf(s, ctx);
  const self = membership.self();
  if (!self) return { kind: 'none' };
  const standing = membership.standing();
  if (standing === 'joining') return { kind: 'joining', ...entrance.entry()! };
  const state = membership.state();
  // Admis, mais les lots de l'équipe arrivent encore : l'écran reste celui de l'entrée, sans mot à comparer.
  if (!state || standing === 'waiting') return { kind: 'joining', teamName: self.name, deviceLabel: self.device_label, controlWord: null, askedAt: self.since, refused: null };
  if (standing === 'out') {
    const toSettle = activeAdmins(state).length > 0 && membership.rivals().flat().some((d) => d.id === self.device_id);
    const removal = membership.removal();
    const by = removal === null || removal.memberId === self.member_id ? undefined : state.listMembers().find((m) => m.id === removal.memberId);
    return { kind: 'removed', teamName: state.name, removedAt: removal?.at ?? self.since, removedBy: by?.name ?? null, ...(toSettle && { toSettle }) };
  }
  return activeView(s, state, self.team_id, self.member_id, self.device_id, membership, entrance);
}

function activeView(s: WorkspaceSession, state: TeamState, teamId: string, memberId: string, deviceId: string, membership: Membership, entrance: Entrance): TeamActiveView {
  const addedAt = new Map<string, string>();
  for (const op of membership.ops()) for (const act of op.acts) if ((act.kind === 'open' || act.kind === 'device-add') && !addedAt.has(act.device.id)) addedAt.set(act.device.id, instantOf(op.stamp));
  const members = state.listMembers().filter((m) => !m.removed);
  const devices = state.listDevices().filter((d) => !d.removed).map((d) => d.device);
  const admin = members.some((m) => m.id === memberId && m.admin);
  const founder = founderOf(membership);
  const shared = state.listProjects().map((project) => ({ project, access: new Map(members.map((m) => [m.id, state.accessOf(project, m.id)])) })).filter(({ access }) => admin || access.get(memberId)?.kind !== 'none');
  const names = new Map(s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects WHERE deleted_at IS NULL').map((p) => [p.id, p.name]));
  const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name, 'fr');
  // Un même projet partagé depuis deux ordinateurs : une seule ligne, la première.
  const projects = [...new Map([...shared].sort((a, b) => (teamScopeKey(a.project) < teamScopeKey(b.project) ? 1 : -1)).map((p) => [p.project.id, p])).values()];
  return {
    kind: 'active',
    id: teamId,
    name: state.name,
    admin,
    members: members
      .map((m) => ({
        id: m.id,
        name: m.name,
        personId: m.personId,
        admin: m.admin,
        founder: m.id === founder,
        senior: state.isSenior(m.id, memberId),
        me: m.id === memberId,
        devices: devices.filter((d) => d.memberId === m.id).map((d) => ({ id: d.id, label: d.label, here: d.id === deviceId, addedAt: addedAt.get(d.id)!, lastSeenAt: lastSeenAt(s, d.id) })),
        projectCount: projects.filter(({ access }) => access.get(m.id)?.kind !== 'none').length,
      }))
      .sort(byName),
    profiles: state.listProfiles().map((p) => ({ ...p, usedBy: shared.reduce((n, { access }) => n + [...access.values()].filter((a) => a.kind === 'profile' && a.profileId === p.id).length, 0) })).sort(byName),
    projects: projects
      .map(({ project, access }) => {
        const inside = members.filter((m) => access.get(m.id)?.kind !== 'none');
        return { id: project.id, name: names.get(project.id) ?? 'Projet pas encore reçu', here: names.has(project.id), ownerNames: inside.filter((m) => access.get(m.id)?.kind === 'owner').map((m) => m.name).sort((a, b) => a.localeCompare(b, 'fr')), memberCount: inside.length };
      })
      .sort(byName),
    invitations: entrance.invitations(),
    requests: entrance.requests(),
    conflicts: admin ? membership.rivals().map((rivals) => ({ memberId: rivals[0]!.memberId, memberName: members.find((m) => m.id === rivals[0]!.memberId)!.name, devices: rivals.map((d) => ({ id: d.id, label: d.label })) })) : [],
    disputes: disputesOf(state, membership, memberId),
  };
}
