/** Services « membres et clés » d'un Espace de travail ouvert (D-533) : ce que les lots voisins et les gestionnaires emploient. */
import type { TeamActiveView, TeamDisputeView, TeamOverview, TeamRestorableView, TeamSheetView } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamAct, type TeamDevice } from '../../../../core/contracts/team';
import { newId } from '../../../../core/domain/ids';
import { mixesConfusableScripts, normalizeName } from '../../../../core/domain/workcal-resolve';
import { rulesStart, suppliersAct } from '../../../../core/team/editions';
import { memberNameKey } from '../../../../core/team/names';
import { TEAM_BASE_PROFILES } from '../../../../core/team/profiles';
import type { TeamState } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';
import { awayFromQueue } from '../../../shared/call-place';
import type { ModuleContext } from '../../types';
import { deviceCard } from '../keys/envelope';
import { drawIdentity, forgetIdentity } from '../keys/identity';
import { projectsLeft, releaseProjects } from '../rights/departure';
import { isErased, sharedProjects, unnamed } from '../rights/shared-projects';
import { Entrance } from './entrance';
import { instantOf, Membership } from './membership';
import { lastSeenAt, teamCards, teamPort } from './ports';
import { forgetOnceKept } from './quiet';
import { Renewal } from './renewal';
import { Rescue } from './rescue';
import { Sheets } from './sheets';

export interface TeamMembers {
  membership: Membership;
  entrance: Entrance;
  renewal: Renewal;
  sheets: Sheets;
  rescue: Rescue;
}

export const teamMembersOf = (s: WorkspaceSession, ctx: ModuleContext): TeamMembers =>
  s.service('team.members', () => {
    const membership = new Membership(s, ctx.secrets);
    const entrance = new Entrance(s, ctx.secrets, membership);
    const sheets = new Sheets(s, membership, entrance, (password) => ctx.app.recovery.prove(password));
    return { membership, entrance, renewal: new Renewal(s, ctx.secrets, membership, entrance), sheets, rescue: new Rescue(s, ctx.secrets, membership, entrance) };
  });

/* ------------------------------------------------------------------ Gestes */

export async function createTeam(s: WorkspaceSession, ctx: ModuleContext, p: { name: string; memberName: string; personId: string | null; deviceLabel: string; folderPath: string }): Promise<void> {
  const { membership, entrance } = teamMembersOf(s, ctx);
  entrance.requireFree();
  // Même garde qu'au renommage et à l'invitation : un nom de membre ne mêle pas des alphabets sosies (EQ-12).
  if (mixesConfusableScripts(p.memberName)) throw new PosError('VALIDATION', 'Ce nom mêle plusieurs alphabets qui se ressemblent (latin, cyrillique, grec) : écrivez-le dans un seul.');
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
        ...rulesStart({ admins: {} }),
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

/** Administrateurs qui ont encore un ordinateur, sans compter leur feuille de secours : les autres sont partis, et ne peuvent plus rien pour l'équipe. */
function activeAdmins(state: TeamState): string[] {
  const present = new Set(state.listComputers().filter((d) => !d.removed).map((d) => d.device.memberId));
  return state.listMembers().filter((m) => m.admin && !m.removed && present.has(m.id)).map((m) => m.id);
}
const founderOf = (membership: Membership): string | undefined => membership.ops().flatMap((op) => (op.sha256 === membership.self()!.root ? op.acts : [])).flatMap((act) => (act.kind === 'open' ? [act.member.id] : []))[0];

/** Administrateurs qui se sont retirés l'un l'autre, et ce qu'un autre peut y faire (D-545). */
function disputesOf(state: TeamState, membership: Membership, memberId: string): TeamDisputeView[] {
  const names = new Map(state.listMembers().map((m) => [m.id, m.name]));
  const devices = new Map(state.listDevices().map(({ device, label }) => [device.id, { ...device, label }]));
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

/** Sorti par une feuille de secours : perdu, volé ou en panne. Personne ne répond « ni perdu ni volé » à sa place (D-547). */
const isCutBySheet = (membership: Membership, state: TeamState, deviceId: string): boolean =>
  membership.ops().some((op) => state.isSheet(op.deviceId) && op.acts.some((act) => act.kind === 'device-remove' && act.deviceId === deviceId));

/** Ordinateurs retirés par un autre de la même personne, dont l'équipe n'a plus le travail, et les projets où il reviendrait (`isCutByOwn`). */
function restorableDevices(s: WorkspaceSession, membership: Membership, state: TeamState): TeamRestorableView[] {
  const names = new Map(s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects').map((p) => [p.id, p.name]));
  const rivals = new Set(membership.rivals().flat().map((d) => d.id));
  const me = membership.self()!.member_id;
  const shared = new Set(state.listProjects().map(teamScopeKey));
  return state.listDevices().flatMap(({ device: { id: deviceId, memberId }, label }) => {
    if (memberId === me || rivals.has(deviceId) || !state.isCutByOwn(deviceId)) return [];
    const cut = membership.cutInTime(deviceId);
    const removal = { kind: 'device-remove' as const, deviceId, cut: cut ?? membership.receivedFrom(deviceId) };
    const back = accessesToRestate(s, membership, state, removal).flatMap((act) => (act.kind === 'access-set' ? [act.project] : []));
    // Un lot écrit après un retrait fait à raison reste refusé : il n'y a rien à rendre pour lui.
    const refused = teamPort(s, 'log').refusedFrom(deviceId, membership.lastInTime(deviceId)).filter((scope) => scope.kind === 'project' && shared.has(teamScopeKey(scope)));
    const found = new Map([...back, ...refused].flatMap((scope) => (scope.kind === 'project' && !state.isRestated(deviceId, scope) && !isErased(s, scope) ? [[scope.id, scope] as const] : [])));
    const projects = [...found].map(([id, scope]) => ({ id, name: names.get(id) ?? unnamed(s, state, scope) })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    return projects.length === 0 || (cut === null && isCutBySheet(membership, state, deviceId)) || !membership.mayCommit([removal]) ? [] : [{ memberId, deviceId, label, late: cut === null, projects }];
  });
}

/** Ce que la personne demande sur un membre : relu dans la transaction, puis écrit d'un seul lot. */
export function changeMember(s: WorkspaceSession, ctx: ModuleContext, change: { kind: 'admin'; memberId: string; admin: boolean } | { kind: 'suppliers'; memberId: string; given: boolean } | { kind: 'remove'; memberId: string } | { kind: 'removeDevice'; deviceId: string; notStolen?: boolean }): void {
  const { membership, entrance } = teamMembersOf(s, ctx);
  s.tx(() => {
    const state = membership.state();
    if (!state || membership.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
    const live = state.listComputers().filter((d) => !d.removed).map((d) => d.device);
    const sheets = membership.sheets();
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
      const { op } = membership.commit('team.setAdmin', [{ kind: 'member-admin', memberId: member.id, admin: change.admin, cut: {} }]);
      entrance.tell(change.admin ? 'admin_add' : 'admin_remove', { name: member.name }, op);
    } else if (change.kind === 'suppliers') {
      if (change.given === state.holdsSuppliers(member.id)) return;
      const { op } = membership.commit('team.setSuppliersRight', [suppliersAct(member, change.given)]);
      const me = state.listMembers().find((m) => m.id === membership.self()!.member_id)!.name;
      entrance.tell(change.given ? 'suppliers_give' : 'suppliers_take', { name: change.given ? `${me} a donné à ${member.name} le droit « Fournisseurs »` : `${me} a retiré à ${member.name} le droit « Fournisseurs »` }, op);
    } else if (change.kind === 'remove') {
      if (last) throw new PosError('CONFLICT', NO_ADMIN, { reason: 'teamLastAdmin' });
      // Partir, c'est retirer ses propres ordinateurs : un ordinateur volé ne doit pas pouvoir exclure la personne.
      const { op, state: after } = membership.commit('team.removeMember', leaving ? [...theirs, ...sheets.filter((d) => d.memberId === member.id)].map((d) => ({ kind: 'device-remove', deviceId: d.id, cut: {} })) : [{ kind: 'member-remove', memberId: member.id, cut: {} }]);
      entrance.tell(isPending(after, op) ? 'member_dispute' : 'member_remove', { name: member.name }, op);
    } else {
      if (last && theirs.length === 1) {
        throw new PosError('CONFLICT', 'C’est le seul ordinateur du dernier administrateur. Nommez d’abord un autre administrateur, ou ajoutez un autre ordinateur.', { reason: 'teamLastAdmin' });
      }
      if (change.notStolen && !restated) throw new PosError('CONFLICT', 'Il n’y a plus de travail à rendre pour cet ordinateur. Rien n’a changé.');
      if (change.notStolen && isCutBySheet(membership, state, change.deviceId)) {
        throw new PosError('CONFLICT', 'Cet ordinateur est sorti par une feuille de secours, donc perdu, volé ou en panne. Demandez à un autre administrateur de rendre son travail. Rien n’a changé.', { reason: 'teamSheetCut' });
      }
      const cut = restated ? membership.cutInTime(change.deviceId, change.notStolen) : {};
      if (!cut && change.notStolen) throw new PosError('CONFLICT', 'Le travail de cet ordinateur arrive encore. Réessayez après le prochain échange. Rien n’a changé.', { reason: 'teamBehind' });
      if (!cut) {
        throw new PosError('CONFLICT', 'Rendre ce travail d’ici en effacerait une partie : cet ordinateur était en retard quand il a appris le retrait. Demandez à un autre administrateur. Rien n’a changé.', { reason: 'teamBehind' });
      }
      const removal = { kind: 'device-remove' as const, deviceId: change.deviceId, cut, ...(change.notStolen && { notStolen: true as const }) };
      // Une feuille imprimée depuis cet ordinateur sort avec lui : qui l'a volé a pu en imprimer une.
      const printed = membership.sheetsAddedBy(change.deviceId).map((deviceId) => ({ kind: 'device-remove' as const, deviceId, cut: {} }));
      const { op, state: after } = membership.commit('team.removeDevice', [removal, ...printed, ...(restated ? accessesToRestate(s, membership, state, removal) : [])]);
      entrance.tell(isPending(after, op) ? 'member_dispute' : 'device_remove', { name: member.name, device: state.listDevices().find((d) => d.device.id === change.deviceId)!.label }, op);
    }
    releaseProjects(s);
  });
  // Ce qu'un retrait doit citer (dernier lot de chaque ordinateur écarté) se complète au passage, d'après le transport.
  teamPort(s, 'places').soon();
}

/** D-549 : nomme l'équipe, une personne ou un ordinateur. Le même nom : sans effet. */
export function rename(s: WorkspaceSession, ctx: ModuleContext, target: Extract<TeamAct, { kind: 'rename' }>['target'], raw: string): void {
  const { membership, entrance } = teamMembersOf(s, ctx);
  s.tx(() => {
    const state = membership.state();
    if (!state || membership.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
    const name = target.kind === 'member' ? normalizeName(raw) : raw.trim();
    if (memberNameKey(name) === '') throw new PosError('VALIDATION', 'Écrivez un nom.');
    if (target.kind !== 'device' && mixesConfusableScripts(name)) throw new PosError('VALIDATION', 'Ce nom mêle plusieurs alphabets qui se ressemblent (latin, cyrillique, grec) : écrivez-le dans un seul.');
    const me = membership.self()!.member_id;
    const members = state.listMembers();
    const admin = members.some((m) => m.id === me && m.admin);
    const act: TeamAct = { kind: 'rename', target, name };
    if (target.kind === 'device') {
      const found = state.listComputers().find((d) => d.device.id === target.id && !d.removed);
      if (!found) throw new PosError('NOT_FOUND', 'Cet ordinateur n’est plus dans l’équipe.');
      if (found.device.memberId !== me) throw new PosError('FORBIDDEN', 'Chaque personne nomme ses propres ordinateurs. Rien n’a changé.', { reason: 'teamActs' });
      if (found.label === name) return;
      membership.commit('team.rename', [act]);
      entrance.tell('device_rename', { name: `${found.label} devient ${name}` });
      return;
    }
    if (!admin) throw new PosError('FORBIDDEN', 'Seul un administrateur de l’équipe peut changer ce nom. Rien n’a changé.', { reason: 'teamActs' });
    if (target.kind === 'team') {
      if (state.name === name) return;
      const before = state.name;
      membership.commit('team.rename', [act]);
      entrance.tell('team_rename', { name: `${before} devient ${name}` });
      return;
    }
    const member = members.find((m) => m.id === target.id && !m.removed);
    if (!member) throw new PosError('NOT_FOUND', 'Cette personne n’est plus dans l’équipe.');
    const cards = member.personId === null ? null : teamCards(s);
    // Déjà son nom dans l'équipe : sa fiche a pu en prendre un autre, changée au même moment ou depuis la liste des personnes.
    if (member.name === name) return cards?.rename(member.personId!, name);
    const holders = state.holdersOf(name, member);
    const isHeld = (m: { name: string }): boolean => memberNameKey(m.name) === memberNameKey(name);
    const other = holders.find(isHeld) ?? holders[0];
    if (other) {
      const isNow = isHeld(other);
      throw new PosError('CONFLICT', isNow ? `${other.name} porte déjà ce nom dans l’équipe. Choisissez-en un autre.` : `${other.name} a porté ce nom dans l’équipe : le donner à une autre personne prêterait à confusion. Choisissez-en un autre.`, { reason: 'teamNameTaken' });
    }
    membership.commit('team.rename', [act]);
    // Sa fiche porte le même nom : c'est elle que citent les projets.
    cards?.rename(member.personId!, name);
    entrance.tell('member_rename', { name: `${member.name} devient ${name}` });
  });
  teamPort(s, 'places').soon();
}

/* ------------------------------------------------------------------ Lecture */

export function overviewOf(s: WorkspaceSession, ctx: ModuleContext): TeamOverview {
  const { membership, entrance, sheets, rescue } = teamMembersOf(s, ctx);
  const self = membership.self();
  if (!self) return { kind: 'none' };
  const standing = membership.standing();
  const back = rescue.view();
  if (back) return back;
  if (standing === 'joining') return { kind: 'joining', ...entrance.entry()! };
  const state = membership.state();
  // Admis, mais les lots de l'équipe arrivent encore : l'écran reste celui de l'entrée, sans mot à comparer.
  if (!state || standing === 'waiting') return { kind: 'joining', teamName: self.name, deviceLabel: self.device_label, waitingFor: null, controlWord: null, askedAt: self.since, refused: null };
  if (standing === 'out') {
    const toSettle = activeAdmins(state).length > 0 && membership.rivals().flat().some((d) => d.id === self.device_id);
    const removal = membership.removal();
    const by = removal === null || removal.memberId === self.member_id ? undefined : state.listMembers().find((m) => m.id === removal.memberId);
    return { kind: 'removed', teamName: state.name, removedAt: removal?.at ?? self.since, removedBy: by?.name ?? null, ...(toSettle && { toSettle }), ...projectsLeft(s) };
  }
  return activeView(s, state, self.team_id, self.member_id, self.device_id, membership, entrance, sheets.views());
}
/** Un retour avec une feuille se dit aux administrateurs pendant ce temps. */
const RETURN_SAID_MS = 30 * 24 * 60 * 60_000;

function activeView(s: WorkspaceSession, state: TeamState, teamId: string, memberId: string, deviceId: string, membership: Membership, entrance: Entrance, sheets: ReadonlyMap<string, TeamSheetView>): TeamActiveView {
  const addedAt = new Map<string, string>();
  for (const op of membership.ops()) for (const act of op.acts) if ((act.kind === 'open' || act.kind === 'device-add') && !addedAt.has(act.device.id)) addedAt.set(act.device.id, instantOf(op.stamp));
  const members = state.listMembers().filter((m) => !m.removed);
  const relink = membership.relink();
  /** Le nom du moment (D-549), pour tous, même sortis. */
  const labelNow = new Map(state.listDevices().map((d) => [d.device.id, d.label]));
  const devices = state.listComputers().filter((d) => !d.removed).map(({ device, label }) => ({ ...device, label }));
  const labels = labelsOf(devices, addedAt);
  const admin = members.some((m) => m.id === memberId && m.admin);
  const founder = founderOf(membership);
  const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name, 'fr');
  const projects = sharedProjects(s, state, membership.ops(), memberId);
  const accesses = state.listProjects().filter((p) => !isErased(s, p) && (admin || state.accessOf(p, memberId).kind !== 'none')).flatMap((p) => members.map((m) => state.accessOf(p, m.id)));
  return {
    kind: 'active',
    id: teamId,
    name: state.name,
    admin,
    relink,
    closable: membership.isAlone(),
    alone: admin && relink === null && activeAdmins(state).length === 1 && devices.filter((d) => d.memberId === memberId).length === 1 && devices.some((d) => d.memberId !== memberId),
    members: members
      .map((m) => ({
        id: m.id,
        name: m.name,
        personId: m.personId,
        admin: m.admin,
        founder: m.id === founder,
        senior: state.isSenior(m.id, memberId),
        me: m.id === memberId,
        suppliers: m.admin || state.holdsSuppliers(m.id),
        devices: devices.filter((d) => d.memberId === m.id).map((d) => ({ id: d.id, label: labels.get(d.id)!, here: d.id === deviceId && relink === null, addedAt: addedAt.get(d.id)!, lastSeenAt: lastSeenAt(s, d.id) })),
        projectCount: projects.filter(({ access }) => access.get(m.id)?.kind !== 'none').length,
        sheet: admin ? (sheets.get(m.id) ?? null) : null,
      }))
      .sort(byName),
    profiles: state.listProfiles().map((p) => ({ ...p, usedBy: accesses.filter((a) => a.kind === 'profile' && a.profileId === p.id).length })).sort(byName),
    projects: projects.map((p) => p.view),
    // À relier : la base remise porte les invitations de l'autre ordinateur, et lui seul peut y répondre.
    invitations: relink === null ? entrance.invitations() : [],
    requests: relink === null ? entrance.requests() : [],
    // Feuille annulée puis employée : rien à départager soi-même.
    conflicts: admin ? membership.rivals().filter((rivals) => rivals[0]!.memberId !== memberId || !rivals.some((d) => state.isSheet(d.id))).map((rivals) => ({ memberId: rivals[0]!.memberId, memberName: members.find((m) => m.id === rivals[0]!.memberId)!.name, devices: rivals.map((d) => ({ id: d.id, label: labelNow.get(d.id)!, isSheet: state.isSheet(d.id) })) })) : [],
    returns: admin ? returnsIn(membership, state, labels, new Date(Date.parse(s.clockNow()) - RETURN_SAID_MS).toISOString()) : [],
    restorable: admin && relink === null ? restorableDevices(s, membership, state) : [],
    disputes: disputesOf(state, membership, memberId),
  };
}
/** Deux ordinateurs d'une même personne sous le même nom : le second arrivé, puis les suivants, portent un numéro. Leur nom, signé par eux, ne change pas. */
function labelsOf(devices: readonly TeamDevice[], addedAt: ReadonlyMap<string, string>): ReadonlyMap<string, string> {
  const same = new Map<string, number>();
  return new Map([...devices].sort((a, b) => (`${addedAt.get(a.id)} ${a.id}` < `${addedAt.get(b.id)} ${b.id}` ? -1 : 1)).map((d) => {
    const at = `${d.memberId} ${d.label}`;
    const n = (same.get(at) ?? 0) + 1;
    same.set(at, n);
    return [d.id, n === 1 ? d.label : `${d.label} (${n})`];
  }));
}
/** Ordinateurs que des feuilles de secours ont fait entrer et qui y sont encore : celui-ci depuis cette date, les autres tant que personne ne les a reconnus ici. */
function returnsIn(membership: Membership, state: TeamState, labels: ReadonlyMap<string, string>, since: string): TeamActiveView['returns'] {
  const { device_id: here, known_returns } = membership.self()!;
  const known = new Set(JSON.parse(known_returns) as string[]);
  const present = new Map(state.listComputers().filter((d) => !d.removed).map(({ device }) => [device.id, device]));
  const names = new Map(state.listMembers().map((m) => [m.id, m.name]));
  const waiting = new Set(membership.confirmedReturns().map((act) => act.deviceId));
  return membership
    .ops()
    .filter((op) => state.isSheet(op.deviceId))
    .flatMap((op) => op.acts.flatMap((act) => {
      if (act.kind !== 'device-add') return [];
      const { id: deviceId, memberId } = act.device;
      // Sorti depuis, il a pu en faire entrer d'autres : le retour reste annoncé, sous leur nom.
      const entered = present.get(deviceId);
      const left = entered ? [entered] : [...present.values()].filter((d) => d.memberId === memberId && state.comesFrom(d.id, deviceId));
      if (left.length === 0 || (deviceId === here ? instantOf(op.stamp) < since : known.has(deviceId))) return [];
      return [{ deviceId, memberName: names.get(memberId) ?? '', deviceLabel: left.map((d) => labels.get(d.id) ?? d.label).join(' », « '), at: instantOf(op.stamp), here: deviceId === here, waiting: removedBy(op).some((id) => waiting.has(id)) }];
    }))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
}
const removedBy = (op: { acts: readonly TeamAct[] }): string[] => op.acts.flatMap((act) => (act.kind === 'device-remove' ? [act.deviceId] : []));

/** « C'est bien cette personne » : le retour ne s'annonce plus ici, et l'ordinateur perdu ne le défait plus, même si tout n'est pas encore lu. */
export function knowReturn(s: WorkspaceSession, ctx: ModuleContext, deviceId: string): void {
  const { membership } = teamMembersOf(s, ctx);
  s.tx(() => {
    const state = membership.state();
    const self = membership.self();
    if (!state || !self || membership.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
    if (!state.listMembers().some((m) => m.id === self.member_id && m.admin)) throw new PosError('FORBIDDEN', 'Seul un administrateur de l’équipe peut répondre. Rien n’a changé.');
    const op = membership.ops().find((o) => state.isSheet(o.deviceId) && o.acts.some((act) => act.kind === 'device-add' && act.device.id === deviceId));
    if (!op || !state.listComputers().some((d) => !d.removed && state.comesFrom(d.device.id, deviceId))) throw new PosError('NOT_FOUND', 'Cet ordinateur n’est plus dans l’équipe.');
    // Ce qu'il a retiré depuis compte aussi : un ordinateur perdu peut n'avoir été dit perdu qu'ensuite.
    const lost = new Set([op, ...membership.ops().filter((o) => o.deviceId === deviceId)].flatMap(removedBy));
    const acts = membership.confirmedReturns([], deviceId).filter((act) => lost.has(act.deviceId));
    if (acts.length > 0) membership.commit('team.knowReturn', acts);
    const known = new Set([...(JSON.parse(self.known_returns) as string[]), deviceId]);
    s.db.run('UPDATE team_self SET known_returns = ? WHERE id = 1', JSON.stringify([...known]));
  });
  teamPort(s, 'places').soon();
}
