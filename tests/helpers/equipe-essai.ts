/**
 * Équipe d'essai (D-535) sur un seul ordinateur : le vrai relevé des changements (D-532) et le vrai état de l'équipe (D-531), sans clés ni dossier
 * partagé. Une administratrice, Ana, dont les lots arrivent d'un autre ordinateur ; la personne d'ici ; un troisième membre, Bo.
 */
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamDevice, type TeamProjectScope } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import { newId } from '../../src/core/domain/ids';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import { formatHlc, initialHlc, parseHlc, receive, tick } from '../../src/core/team/hlc';
import type { TeamProfileCells } from '../../src/core/team/profiles';
import type { TeamChanges } from '../../src/backend/modules/team/changes/engine';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { provideTeam, type TeamHere } from '../../src/backend/modules/team/rights/port';
import { sha256 } from '../../src/backend/util/hash';
import type { WorkspaceSession } from '../../src/backend/workspace/session';

export const ANA = '00000000-0000-4000-8000-0000000000a1';
export const BO = '00000000-0000-4000-8000-0000000000b1';
/** Ordinateur d'Ana, qui a ouvert l'équipe. */
export const DEVICE = '00000000-0000-4000-8000-000000000001';
export const MY_DEVICE = '00000000-0000-4000-8000-000000000002';
export const BO_DEVICE = '00000000-0000-4000-8000-000000000003';
const ME = '00000000-0000-4000-8000-0000000000c1';
const TEAM = 'team';

const device = (id: string, memberId: string): TeamDevice => ({ id, memberId, label: id, signKey: id, exchangeKey: id, proof: 'ok' });
export const scopeOf = (projectId: string, by = MY_DEVICE): TeamProjectScope => ({ kind: 'project', id: projectId, by });

export class TeamStory {
  readonly me = ME;
  readonly changes: TeamChanges;
  /** Dernier lot reçu de l'ordinateur de Bo dans chaque projet, comme s'il en avait envoyé. */
  fromBo: number | null = null;
  private profiles = 0;
  private root = '';
  private readonly clocks = new Map<string, string>();

  constructor(
    private readonly session: WorkspaceSession,
    o: { admin?: boolean; personId?: string | null } = {},
  ) {
    this.changes = teamChangesOf(session);
    provideTeam(session, () => this.here);
    this.changes.begin(MY_DEVICE, ME);
    this.root = this.write(DEVICE, [{ kind: 'open', name: 'Équipe', member: { id: ANA, name: 'Ana', personId: null, admin: true }, device: device(DEVICE, ANA) }]);
    this.write(DEVICE, [
      { kind: 'member-add', member: { id: ME, name: session.actor.name, personId: o.personId ?? null, admin: o.admin ?? false } },
      { kind: 'device-add', device: device(MY_DEVICE, ME) },
      { kind: 'member-add', member: { id: BO, name: 'Bo', personId: null, admin: false } },
      { kind: 'device-add', device: device(BO_DEVICE, BO) },
    ]);
  }

  /** Un lot de l'équipe venu d'un autre ordinateur, qui avait reçu tout ce qui précède. Rend son empreinte. */
  write(deviceId: string, acts: readonly TeamAct[]): string {
    this.seal();
    const heads = this.changes.heads(TEAM);
    const known = this.changes.register.seensOf(TEAM, { deviceId, seq: heads[deviceId]?.seq ?? 0 })?.seen ?? {};
    const seen = Object.fromEntries(Object.entries(heads).filter(([id, head]) => id !== deviceId && head.seq > (known[id] ?? 0)));
    const now = Date.parse(this.session.clockNow());
    let clock = parseHlc(this.clocks.get(deviceId) ?? formatHlc(initialHlc(deviceId)));
    for (const op of this.changes.teamOps()) clock = receive(clock, parseHlc(op.stamp), now);
    const stamp = formatHlc(tick(clock, now));
    this.clocks.set(deviceId, stamp);
    const header = { scope: { kind: 'team' as const }, deviceId, seq: (heads[deviceId]?.seq ?? 0) + 1, previous: heads[deviceId]?.sha256 ?? null, stamp, seen, teamSeen: {} };
    const op = { id: newId(), gestureId: newId(), memberId: deviceId === DEVICE ? ANA : BO, method: 'essai', at: this.session.clockNow(), schema: 'essai', part: { n: 1, of: 1 }, rows: [], files: [], acts: [...acts] };
    const sha = sha256(canonicalJson({ header, op }));
    this.changes.receive({ header: { format: 'project-os/team-op', version: 1, teamId: newId(), keyId: newId(), ...header } as never, op, sha256: sha });
    while (this.changes.advance());
    if (this.changes.heads(TEAM)[deviceId]?.sha256 !== sha) throw new Error(`Lot d’essai non appliqué : ${JSON.stringify(this.session.db.all("SELECT device_id, seq, state, reason FROM team_ops WHERE scope = 'team'"))}`);
    return sha;
  }

  get state(): TeamState {
    return this.stateOf(this.changes.teamOps());
  }
  /** Lots de l'équipe connus ici. */
  get ops(): TeamActOp[] {
    return this.changes.teamOps();
  }

  get here(): TeamHere {
    const act = (acts: readonly TeamAct[]): void => {
      this.changes.act(acts);
      this.checkOwn();
    };
    return {
      state: this.state,
      memberId: ME,
      deviceId: MY_DEVICE,
      stateOf: (ops) => this.stateOf(ops),
      nextRef: (scope) => ({ deviceId: MY_DEVICE, seq: (this.changes.received()[teamScopeKey(scope)]?.[MY_DEVICE] ?? 0) + 1, scope, teamSeen: this.changes.received()[TEAM]! }),
      received: (key) => ({ ...(this.changes.register.isOpen(key) ? this.changes.heads(key) : {}), ...(this.fromBo === null ? {} : { [BO_DEVICE]: { seq: this.fromBo, sha256: 'b'.repeat(64) } }) }),
      preview: (acts) => this.stateOf([...this.changes.teamOps(), this.draft(acts)]),
      act,
      share: (projectId, acts) => {
        this.changes.shareProject(projectId, acts);
        this.checkOwn();
      },
      unshare: (scope, acts) => {
        act(acts);
        this.changes.unfollow(teamScopeKey(scope));
      },
    };
  }

  /** La personne d'ici partage un projet s'il ne l'est pas, puis Ana lui donne cet accès. */
  share(projectId: string, access: TeamProfileCells | 'owner' | 'none'): void {
    const scope = scopeOf(projectId);
    if (!this.changes.register.isOpen(teamScopeKey(scope))) this.changes.shareProject(projectId);
    const given: TeamAccess = access === 'owner' || access === 'none' ? { kind: access } : { kind: 'profile', profileId: this.profile(`Profil ${this.profiles + 1}`, access) };
    this.write(DEVICE, [{ kind: 'access-set', project: scope, memberId: ME, access: given, cut: {} }]);
  }

  /** Ana partage elle-même ce projet et donne cet accès à la personne d'ici, sans que ses lots de contenu arrivent. */
  shareFromAna(projectId: string, access: TeamAccess): void {
    const project = scopeOf(projectId, DEVICE);
    this.write(DEVICE, [{ kind: 'project-share', project }, { kind: 'access-set', project, memberId: ME, access, cut: {} }]);
    // Ouvert à la personne : la copie d'ici s'échange sous cette portée.
    if (access.kind !== 'none') this.changes.follow(project, true);
  }

  profile(name: string, cells: TeamProfileCells): string {
    const id = `00000000-0000-4000-8000-${String((this.profiles += 1)).padStart(12, '0')}`;
    this.write(DEVICE, [{ kind: 'profile-set', profile: { id, name, cells }, cut: {} }]);
    return id;
  }

  /** Ferme les lots d'ici, comme l'envoi le ferait : un autre ordinateur ne cite que des lots fermés. */
  private seal(): void {
    for (let next = this.changes.nextToSeal(); next; next = this.changes.nextToSeal()) {
      const text = canonicalJson({ header: next.header, op: next.op });
      this.changes.sealed(teamScopeKey(next.scope), next.header.seq, sha256(text), text);
    }
  }

  private draft(acts: readonly TeamAct[]): TeamActOp {
    const { [MY_DEVICE]: own, ...seen } = Object.fromEntries(this.changes.teamOps().map((op) => [op.deviceId, { seq: op.seq, sha256: op.sha256 }]));
    const last = this.changes.teamOps().map((op) => op.stamp).sort().at(-1)!;
    return { deviceId: MY_DEVICE, seq: (own?.seq ?? 0) + 1, sha256: 'brouillon', stamp: formatHlc(tick(receive(initialHlc(MY_DEVICE), parseHlc(last), Date.parse(this.session.clockNow())), Date.parse(this.session.clockNow()))), seen, acts };
  }

  private checkOwn(): void {
    const seq = this.changes.received()[TEAM]![MY_DEVICE];
    if (this.state.refusedActs.has(`${MY_DEVICE} ${seq}`)) throw new Error('Acte que les autres ordinateurs refuseraient.');
  }

  private stateOf(ops: readonly TeamActOp[]): TeamState {
    return new TeamState(ops, { teamId: 't', root: this.root || ops[0]!.sha256 }, { device: () => true, seals: () => true });
  }
}
