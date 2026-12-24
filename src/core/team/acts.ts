/**
 * Qui fait partie de l'équipe, et avec quels droits (D-531). Fonction pure de l'**ensemble** des lots de la portée « équipe » reçus : deux postes qui
 * ont reçu les mêmes lots ont la même équipe, quel que soit l'ordre d'arrivée. Un acte reçu plus tard peut en refuser d'autres : on recalcule tout.
 *
 * Une date se falsifie ; aucune règle de priorité entre deux personnes ne repose donc sur la date seule.
 * - **Rang** : le créateur, puis chaque administrateur par date de nomination, toujours après celui qui l'a nommé. On ne touche (retrait,
 *   nomination, ordinateur ajouté ou retiré) qu'à soi ou à quelqu'un de rang inférieur : deux retraits croisés n'existent pas.
 * - **Réduire ses propres droits** compte sans rang, sauf depuis un ordinateur déjà retiré. Entre deux ordinateurs d'une même personne qui se retirent
 *   sans s'être vus, les deux sortent : rien ne dit lequel est volé.
 * - **Projet** : celui qui l'a partagé et les administrateurs nomment ou retirent un responsable ; un responsable règle les autres accès.
 * - **Double** (`device-forked`) : la preuve se suffit, qui que soit le déposant. Elle n'efface rien de ce qu'un retrait valable a déjà constaté.
 *
 * Reste possible, et assumé : un administrateur malveillant peut cacher qu'il connaît la nomination rendue à un ancien administrateur.
 */
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamCut, type TeamDevice, type TeamProjectScope, type TeamScope, type TeamSeal, type TeamSeen } from '../contracts/team';
import { jsonEqual } from '../domain/canonical';
import { covers, type OpRef } from './merge';
import type { TeamProfileCells } from './profiles';

/** Un lot de la portée « équipe » ; signature, suite, dates (`isWellDated`) et corps (`teamOpProblem`) déjà contrôlés. `seen` : liste entière (`extendSeen`), hors ses propres lots. */
export interface TeamActOp extends OpRef {
  sha256: string;
  stamp: string;
  seen: TeamSeen;
  acts: readonly TeamAct[];
}

/** Contrôles de clés, faits par la partie locale. */
export interface TeamProofs {
  /** `id` tiré de `signKey`, et `proof` juste pour cette équipe. */
  device(device: TeamDevice): boolean;
  /** Les deux scellés sont signés par l'ordinateur qu'ils citent. L'égalité d'équipe, de portée et de numéro est contrôlée ici. */
  seals(first: TeamSeal, second: TeamSeal): boolean;
}

/** Un lot à juger. `teamSeen` : liste entière des lots de l'équipe que l'auteur avait reçus, les siens compris. */
export interface TeamOpRef extends OpRef {
  scope: TeamScope;
  teamSeen: TeamSeen;
}

/** `unknown` : ordinateur jamais inscrit ; `removed` : ordinateur ou membre retiré ; `forked` : double ; `project` : projet non partagé ; `access` : aucun accès. */
export type TeamRefusal = 'unknown' | 'removed' | 'forked' | 'project' | 'access';
export type TeamVerdict = { ok: true; memberId: string; admin: boolean; access: 'owner' | TeamProfileCells | null } | { ok: false; reason: TeamRefusal };

interface Change<V> {
  value: V;
  stamp: string;
  /** Place de l'acte dans son lot. */
  index: number;
  by: OpRef;
  /** Lots de l'équipe reçus par l'auteur de l'acte, celui de l'acte compris. */
  seen: TeamSeen;
  cut: TeamCut;
}

export interface TeamMemberState {
  id: string;
  name: string;
  personId: string | null;
  admin: boolean;
  removed: boolean;
}

const knows = (seen: TeamSeen, change: Change<unknown>): boolean => (seen[change.by.deviceId] ?? 0) >= change.by.seq;

/** La règle posée par cet acte vaut-elle pour ce lot ? Voir `teamCutSchema`. */
function applies(change: Change<unknown>, ref: TeamOpRef): boolean {
  if (ref.scope.kind === 'team') return ref.seq > (change.seen[ref.deviceId] ?? 0);
  const cut = change.cut[teamScopeKey(ref.scope)];
  return cut ? ref.seq > (cut[ref.deviceId]?.seq ?? 0) : knows(ref.teamSeen, change);
}

const byStamp = (a: { stamp: string }, b: { stamp: string }): number => (a.stamp < b.stamp ? -1 : a.stamp > b.stamp ? 1 : 0);

const byPlace = (a: { stamp: string; index: number }, b: { stamp: string; index: number }): number => byStamp(a, b) || a.index - b.index;

/** Dernière règle, par date, qui vaut pour ce lot. */
function ruleFor<V>(changes: readonly Change<V>[] | undefined, ref: TeamOpRef, before: V): V {
  return (changes ?? []).filter((c) => applies(c, ref)).sort(byPlace).at(-1)?.value ?? before;
}
const latest = <V>(changes: readonly Change<V>[] | undefined, before: V): V => [...(changes ?? [])].sort(byPlace).at(-1)?.value ?? before;

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const TEAM: TeamScope = { kind: 'team' };
const pair = (a: string, b: string): string => `${a} ${b}`;
const withOwn = (op: TeamActOp): TeamSeen => ({ ...op.seen, [op.deviceId]: op.seq });
const refOf = (op: TeamActOp): TeamOpRef => ({ deviceId: op.deviceId, seq: op.seq, scope: TEAM, teamSeen: withOwn(op) });
const changeOf = <V>(op: TeamActOp, act: TeamAct, value: V, cut: TeamCut = {}): Change<V> => ({ value, stamp: op.stamp, index: op.acts.indexOf(act), by: { deviceId: op.deviceId, seq: op.seq }, seen: withOwn(op), cut });

type Act<K extends TeamAct['kind']> = Extract<TeamAct, { kind: K }>;

export class TeamState {
  readonly name: string;
  private readonly members = new Map<string, { id: string; name: string; personId: string | null }>();
  private readonly devices = new Map<string, { device: TeamDevice; added: OpRef }>();
  private readonly founderId: string;
  private readonly adminChanges = new Map<string, Change<boolean>[]>();
  private readonly memberRemovals = new Map<string, Change<true>[]>();
  private readonly deviceRemovals = new Map<string, Change<true>[]>();
  private readonly profileChanges = new Map<string, Change<{ name: string; cells: TeamProfileCells } | null>[]>();
  private readonly shares = new Map<string, Change<boolean>[]>();
  private readonly projects = new Map<string, TeamProjectScope>();
  /** Décisions des administrateurs et de celui qui a partagé, puis celles des responsables nommés. */
  private readonly accessChanges = new Map<string, Change<TeamAccess>[]>();
  private readonly lesserAccessChanges = new Map<string, Change<TeamAccess>[]>();
  private readonly keys = new Map<string, { keyId: string; stamp: string }[]>();
  /** À qui chaque clé a été remise, même par un acte refusé : elle est entre leurs mains. */
  private readonly keyHolders = new Map<string, Set<string>>();
  /** Premier numéro en double, par portée et ordinateur. */
  private readonly forks = new Map<string, number>();
  /** Actes refusés, pour l'historique : `ordinateur numéro` → places dans le lot. */
  readonly refusedActs: ReadonlyMap<string, readonly number[]>;

  /** `root` : empreinte du lot d'ouverture, portée par l'invitation (ou gardée par le créateur). */
  constructor(ops: Iterable<TeamActOp>, { teamId, root }: { teamId: string; root: string }, proofs: TeamProofs) {
    const all = [...ops].sort(byStamp);
    const opening = all.find((op) => op.sha256 === root);
    const open = opening?.acts[0];
    if (!opening || opening.seq !== 1 || open?.kind !== 'open' || !proofs.device(open.device) || open.device.id !== opening.deviceId || open.device.memberId !== open.member.id) {
      throw new Error('L’ouverture de l’équipe est introuvable ou ne correspond pas à l’invitation.');
    }
    this.name = open.name;
    this.founderId = open.member.id;
    this.members.set(open.member.id, open.member);
    this.devices.set(open.device.id, { device: open.device, added: opening });
    const accepted = new Set<TeamAct>([open]);
    this.readForks(all, teamId, proofs, accepted);
    const byDevice = new Map<string, TeamActOp[]>();
    for (const op of all) push(byDevice, op.deviceId, op);

    // Les administrateurs, par rang : quand vient le tour d'un membre, tout ce qui peut le toucher est déjà connu.
    const waiting = new Map([[open.member.id, opening.stamp]]);
    const ranked = new Set<string>();
    while (waiting.size > 0) {
      const [memberId, stamp] = [...waiting].sort(([a, x], [b, y]) => (x < y ? -1 : x > y ? 1 : a < b ? -1 : 1))[0]!;
      waiting.delete(memberId);
      ranked.add(memberId);
      const mine = this.readOwnLimits(memberId, byDevice, proofs, accepted);
      this.readAdmin(memberId, mine, proofs, accepted, ranked, (named, at) => {
        // Une nomination datée d'avant celle de son auteur ne fait pas passer devant lui.
        const rank = at > stamp ? at : stamp;
        if (!ranked.has(named) && !(waiting.get(named)! <= rank)) waiting.set(named, rank);
      });
    }
    // Tous les retraits décidés par d'autres sont connus : ce que chacun retire chez lui, puis ce qu'il ajoute.
    for (const memberId of [...this.members.keys()].sort()) this.readOwnLimits(memberId, byDevice, proofs, accepted);
    this.dropLateDevices();
    this.readOrdinary(all, proofs, accepted);
    this.readAccess(all, accepted);
    this.readKeys(all, accepted);

    const refused = new Map<string, number[]>();
    for (const op of all) op.acts.forEach((act, i) => accepted.has(act) || push(refused, pair(op.deviceId, String(op.seq)), i));
    this.refusedActs = refused;
  }

  /* ---------------------------------------------------------------- Lecture */

  judge(ref: TeamOpRef): TeamVerdict {
    const author = this.authorOf(ref);
    if (!author.ok) return author;
    const { memberId } = author;
    const admin = this.isAdminFor(memberId, ref);
    if (ref.scope.kind === 'team') return { ok: true, memberId, admin, access: null };
    if (ref.scope.kind === 'admins') return admin ? { ok: true, memberId, admin, access: null } : { ok: false, reason: 'access' };
    const project = teamScopeKey({ ...ref.scope, kind: 'project' });
    if (!ruleFor(this.shares.get(project), ref, false)) return { ok: false, reason: 'project' };
    const access = this.accessFor(project, memberId, ref);
    if (access.kind === 'none') return { ok: false, reason: 'access' };
    if (access.kind === 'owner') return { ok: true, memberId, admin, access: 'owner' };
    return { ok: true, memberId, admin, access: ruleFor(this.profileChanges.get(access.profileId), ref, null)?.cells ?? {} };
  }

  /** L'équipe telle qu'elle est après tous les actes reçus. */
  listMembers(): TeamMemberState[] {
    return [...this.members.values()].map(({ id, name, personId }) => ({ id, name, personId, admin: this.isAdmin(id), removed: this.memberRemovals.has(id) }));
  }
  listDevices(): { device: TeamDevice; removed: boolean }[] {
    return [...this.devices.values()].map(({ device }) => ({ device, removed: this.isDeviceOut(device.id) }));
  }
  listProfiles(): { id: string; name: string; cells: TeamProfileCells }[] {
    return [...this.profileChanges].flatMap(([id, changes]) => {
      const profile = latest(changes, null);
      return profile ? [{ id, ...profile }] : [];
    });
  }
  listProjects(): TeamProjectScope[] {
    return [...this.projects].filter(([key]) => latest(this.shares.get(key), false)).map(([, project]) => project);
  }
  accessOf(project: TeamProjectScope, memberId: string): TeamAccess {
    const key = teamScopeKey(project);
    if (this.memberRemovals.has(memberId) || !latest(this.shares.get(key), false)) return { kind: 'none' };
    return this.settle(key, memberId, () => true);
  }
  /** Ordinateurs à qui remettre la clé d'une portée. */
  readersOf(scope: TeamScope): TeamDevice[] {
    return this.listDevices()
      .filter(({ device: { memberId }, removed }) => !removed && (scope.kind === 'team' || (scope.kind === 'admins' ? this.isAdmin(memberId) : this.accessOf({ ...scope, kind: 'project' }, memberId).kind !== 'none')))
      .map(({ device }) => device);
  }
  /**
   * Clé avec laquelle fermer un lot : la plus récente dont tous les détenteurs lisent encore la portée. `null` : il faut en tirer une neuve, par exemple
   * quand deux administrateurs ont retiré chacun quelqu'un sans s'être vus.
   */
  usableKeyId(scope: TeamScope): string | null {
    const readers = new Set(this.readersOf(scope).map((d) => d.id));
    return this.keyIdsOf(scope).findLast((keyId) => [...(this.keyHolders.get(pair(teamScopeKey(scope), keyId)) ?? [])].every((id) => readers.has(id))) ?? null;
  }
  /**
   * Ordinateurs écartés dont aucun retrait ne cite une portée : ils pourraient encore y écrire en taisant ce qu'ils savent. Un administrateur
   * complète par un nouveau retrait. Un double (`device-forked`) y figure partout : il reste à retirer l'ordinateur.
   */
  openCuts(): { deviceId: string; scope: TeamScope }[] {
    const scopes: TeamScope[] = [{ kind: 'admins' }, ...[...this.projects.values()].flatMap((p): TeamScope[] => [p, { ...p, kind: 'time' }])];
    return [...this.devices.values()].flatMap(({ device: { id, memberId } }) => {
      const removals = [...(this.deviceRemovals.get(id) ?? []), ...(this.memberRemovals.get(memberId) ?? [])];
      return scopes
        .filter((scope) => {
          const key = teamScopeKey(scope);
          if (removals.some((c) => c.cut[key])) return false;
          if (removals.length > 0 || this.isForked(id)) return true;
          if (scope.kind === 'team' || scope.kind === 'admins') return false;
          const at = pair(teamScopeKey({ ...scope, kind: 'project' }), memberId);
          const last = [...(this.accessChanges.get(at) ?? []), ...(this.lesserAccessChanges.get(at) ?? [])].sort(byPlace).at(-1);
          return this.accessOf({ ...scope, kind: 'project' }, memberId).kind === 'none' && last?.value.kind === 'none' && !last.cut[key];
        })
        .map((scope) => ({ deviceId: id, scope }));
    });
  }
  /** Clés reconnues d'une portée, la plus récente à la fin. */
  keyIdsOf(scope: TeamScope): string[] {
    return (this.keys.get(teamScopeKey(scope)) ?? []).map((k) => k.keyId);
  }

  /* ---------------------------------------------------------------- Règles */

  private isAdmin(memberId: string): boolean {
    return !this.memberRemovals.has(memberId) && latest(this.adminChanges.get(memberId), memberId === this.founderId);
  }
  private isDeviceOut(deviceId: string): boolean {
    const memberId = this.devices.get(deviceId)?.device.memberId;
    return memberId === undefined || this.deviceRemovals.has(deviceId) || this.memberRemovals.has(memberId) || this.isForked(deviceId);
  }
  private isForked(deviceId: string): boolean {
    return [...this.forks.keys()].some((key) => key.endsWith(` ${deviceId}`));
  }
  private isAdminFor(memberId: string, ref: TeamOpRef): boolean {
    return ruleFor(this.adminChanges.get(memberId), ref, memberId === this.founderId);
  }
  private firstAccess(project: string, memberId: string): TeamAccess {
    const by = this.projects.get(project)?.by;
    return by !== undefined && this.devices.get(by)?.device.memberId === memberId ? { kind: 'owner' } : { kind: 'none' };
  }
  private accessFor(project: string, memberId: string, ref: TeamOpRef): TeamAccess {
    return this.settle(project, memberId, (c) => applies(c, ref));
  }
  /** Un responsable nommé d'en haut ne perd pas ce rôle par un autre responsable, même si celui-ci antidate. */
  private settle(project: string, memberId: string, counts: (c: Change<TeamAccess>) => boolean): TeamAccess {
    const at = pair(project, memberId);
    const first = this.firstAccess(project, memberId);
    const higher = (this.accessChanges.get(at) ?? []).filter(counts);
    const top = latest(higher, first);
    return top.kind === 'owner' ? top : latest([...higher, ...(this.lesserAccessChanges.get(at) ?? []).filter(counts)], first);
  }

  private removalsOf(deviceId: string, memberId: string): Change<true>[] {
    return [...(this.deviceRemovals.get(deviceId) ?? []), ...(this.memberRemovals.get(memberId) ?? [])];
  }

  /** Lot écarté par un double ou par un retrait déjà connu. */
  private outOf(ref: TeamOpRef, memberId: string): 'forked' | 'removed' | null {
    const removals = this.removalsOf(ref.deviceId, memberId);
    if (removals.some((c) => applies(c, ref))) return 'removed';
    const key = teamScopeKey(ref.scope);
    const fork = this.forks.get(pair(key, ref.deviceId));
    if (fork === undefined || ref.seq < fork) return null;
    // Ce qu'un retrait a constaté reste, dans la version qu'il cite.
    return removals.some((c) => ref.seq <= ((ref.scope.kind === 'team' ? c.seen[ref.deviceId] : c.cut[key]?.[ref.deviceId]?.seq) ?? 0)) ? null : 'forked';
  }

  private authorOf(ref: TeamOpRef): { ok: true; memberId: string } | { ok: false; reason: TeamRefusal } {
    const known = this.devices.get(ref.deviceId);
    if (!known || !covers(ref.teamSeen, { [known.added.deviceId]: known.added.seq })) return { ok: false, reason: 'unknown' };
    const { memberId } = known.device;
    const reason = this.outOf(ref, memberId);
    return reason ? { ok: false, reason } : { ok: true, memberId };
  }

  /* ---------------------------------------------------------------- Calcul */

  private readForks(all: readonly TeamActOp[], teamId: string, proofs: TeamProofs, accepted: Set<TeamAct>): void {
    for (const act of all.flatMap((op) => op.acts)) {
      if (act.kind !== 'device-forked') continue;
      const [a, b] = [act.first.header, act.second.header];
      const scope = teamScopeKey(a.scope);
      const same = a.teamId === teamId && b.teamId === teamId && a.deviceId === b.deviceId && a.seq === b.seq && scope === teamScopeKey(b.scope);
      if (!same || jsonEqual(act.first, act.second) || !proofs.seals(act.first, act.second)) continue;
      const key = pair(scope, a.deviceId);
      this.forks.set(key, Math.min(this.forks.get(key) ?? Infinity, a.seq));
      accepted.add(act);
    }
  }

  /**
   * Ce par quoi un membre réduit ses propres droits, depuis tout ordinateur qui a pu être le sien. Rend les lots de ces ordinateurs, par date.
   *
   * Un ordinateur volé garde sa clé : il ne doit ni exclure la personne, ni effacer son travail. Un lot déjà écarté, ou qui connaît le retrait de
   * son ordinateur, ne compte pas. S'il tait ce retrait, seul son retrait d'un autre ordinateur compte, et sans toucher au travail passé.
   */
  private readOwnLimits(memberId: string, byDevice: ReadonlyMap<string, TeamActOp[]>, proofs: TeamProofs, accepted: Set<TeamAct>): TeamActOp[] {
    const own = new Set([...this.devices.values()].filter((d) => d.device.memberId === memberId).map((d) => d.device.id));
    // Un ensemble parcouru pendant qu'il grandit : les ordinateurs ajoutés par un ordinateur ajouté.
    for (const deviceId of own) {
      for (const op of byDevice.get(deviceId) ?? []) {
        if (this.outOf(refOf(op), memberId)) continue;
        for (const act of op.acts) if (act.kind === 'device-add' && act.device.memberId === memberId && proofs.device(act.device)) own.add(act.device.id);
      }
    }
    const mine = [...own].flatMap((id) => byDevice.get(id) ?? []).sort(byStamp);
    const limits: { op: TeamActOp; act: Act<'device-remove'> | Act<'member-remove'> | Act<'member-admin'>; change: Change<true> }[] = [];
    /** Retraits de l'ordinateur auteur, par un autre ordinateur de la même personne. */
    const against = (op: TeamActOp) => limits.filter((l) => l.act.kind === 'device-remove' && l.act.deviceId === op.deviceId && l.op.deviceId !== op.deviceId);
    for (const op of mine) {
      if (this.outOf(refOf(op), memberId) || against(op).some((l) => knows(op.seen, l.change))) continue;
      for (const act of op.acts) {
        const limit = (act.kind === 'device-remove' && own.has(act.deviceId)) || (act.kind === 'member-remove' && act.memberId === memberId) || (act.kind === 'member-admin' && act.memberId === memberId && !act.admin);
        if (limit) limits.push({ op, act, change: changeOf(op, act, true as const, act.cut) });
      }
    }
    for (const { op, act, change } of limits) {
      if (accepted.has(act)) continue;
      const contested = against(op).some((l) => applies(l.change, refOf(op)));
      if (act.kind === 'device-remove') push(this.deviceRemovals, act.deviceId, contested ? { ...change, cut: {} } : change);
      else if (contested) continue;
      // Partir ne défait jamais ce qu'on a fait.
      else if (act.kind === 'member-remove') push(this.memberRemovals, memberId, { ...change, cut: {} });
      else push(this.adminChanges, memberId, { ...change, value: false });
      accepted.add(act);
    }
    return mine;
  }

  /** Lit les actes d'un administrateur. `ranked` : lui et ceux de rang supérieur. */
  private readAdmin(memberId: string, mine: readonly TeamActOp[], proofs: TeamProofs, accepted: Set<TeamAct>, ranked: ReadonlySet<string>, named: (memberId: string, stamp: string) => void): void {
    for (const op of mine) {
      const ref = refOf(op);
      const author = this.authorOf(ref);
      if (!author.ok || author.memberId !== memberId) continue;
      const admin = this.isAdminFor(memberId, ref);
      for (const act of op.acts) if (!accepted.has(act) && this.readTeamAct(act, op, memberId, admin, proofs, ranked, named)) accepted.add(act);
    }
  }

  /** Un ordinateur ajouté par un ordinateur de la même personne, retiré depuis par un rang inférieur, ne reste pas. */
  private dropLateDevices(): void {
    const ownerOf = new Map([...this.devices.values()].map(({ device }) => [device.id, device.memberId]));
    for (let again = true; again; ) {
      again = false;
      for (const { device, added } of [...this.devices.values()]) {
        if (added.deviceId === device.id || ownerOf.get(added.deviceId) !== device.memberId) continue;
        const adder = this.devices.has(added.deviceId);
        if (adder && !this.outOf({ ...added, scope: TEAM, teamSeen: {} }, device.memberId)) continue;
        this.devices.delete(device.id);
        again = true;
      }
    }
  }

  /** Ce que tout membre peut faire : ajouter son ordinateur, partager un projet pour la première fois. */
  private readOrdinary(all: readonly TeamActOp[], proofs: TeamProofs, accepted: Set<TeamAct>): void {
    for (const op of all) {
      if (!op.acts.some((act) => act.kind === 'device-add' || act.kind === 'project-share')) continue;
      const author = this.authorOf(refOf(op));
      if (!author.ok) continue;
      for (const act of op.acts) {
        if (accepted.has(act)) continue;
        if (act.kind === 'device-add' && act.device.memberId === author.memberId && !this.devices.has(act.device.id) && proofs.device(act.device)) {
          this.devices.set(act.device.id, { device: act.device, added: { deviceId: op.deviceId, seq: op.seq } });
        } else if (act.kind === 'project-share' && act.project.by === op.deviceId && !this.projects.has(teamScopeKey(act.project))) {
          this.projects.set(teamScopeKey(act.project), act.project);
          push(this.shares, teamScopeKey(act.project), changeOf(op, act, true));
        } else continue;
        accepted.add(act);
      }
    }
  }

  private readTeamAct(act: TeamAct, op: TeamActOp, authorId: string, admin: boolean, proofs: TeamProofs, ranked: ReadonlySet<string>, named: (memberId: string, stamp: string) => void): boolean {
    /**
     * L'auteur a-t-il la main sur ce membre ? Un ancien administrateur redevient un membre comme les autres, d'après ce que l'auteur avait reçu : une
     * nomination rendue plus tard ne défait pas l'acte. Un membre encore inconnu ici a été inscrit par un rang inférieur, lu après : l'acte compte aussi.
     */
    const over = (id: string): boolean => admin && id !== authorId && (!ranked.has(id) || !latest(this.adminChanges.get(id)?.filter((c) => knows(withOwn(op), c)), true));
    switch (act.kind) {
      case 'member-add':
        if (!admin || this.members.has(act.member.id)) return false;
        this.members.set(act.member.id, act.member);
        if (act.member.admin) {
          push(this.adminChanges, act.member.id, changeOf(op, act, true));
          named(act.member.id, op.stamp);
        }
        return true;
      case 'member-admin':
        // Renommer un ancien administrateur rejugerait ce qu'il a fait à son rang : il revient par un nouveau membre.
        if (!admin || ranked.has(act.memberId)) return false;
        push(this.adminChanges, act.memberId, changeOf(op, act, act.admin, act.cut));
        if (act.admin) named(act.memberId, op.stamp);
        return true;
      case 'member-remove':
        if (!over(act.memberId)) return false;
        push(this.memberRemovals, act.memberId, changeOf(op, act, true as const, act.cut));
        return true;
      case 'device-add': {
        const { device } = act;
        if (this.devices.has(device.id) || !(device.memberId === authorId || over(device.memberId)) || !proofs.device(device)) return false;
        this.devices.set(device.id, { device, added: { deviceId: op.deviceId, seq: op.seq } });
        return true;
      }
      case 'device-remove': {
        const memberId = this.devices.get(act.deviceId)?.device.memberId;
        if (!(memberId === undefined ? admin : over(memberId))) return false;
        push(this.deviceRemovals, act.deviceId, changeOf(op, act, true as const, act.cut));
        return true;
      }
      case 'profile-set':
        if (!admin) return false;
        push(this.profileChanges, act.profile.id, changeOf(op, act, { name: act.profile.name, cells: act.profile.cells }, act.cut));
        return true;
      case 'profile-remove':
        if (!admin) return false;
        push(this.profileChanges, act.profileId, changeOf(op, act, null, act.cut));
        return true;
      default:
        return false;
    }
  }

  /** Accès aux projets : les administrateurs, puis celui qui a partagé, puis les responsables. Chacun est jugé sur ce qu'ont décidé les précédents. */
  private readAccess(all: readonly TeamActOp[], accepted: Set<TeamAct>): void {
    type ProjectAct = Act<'access-set'> | Act<'project-unshare'> | Act<'project-share'>;
    const acts = all.flatMap((op) => {
      const mine = op.acts.filter((act): act is ProjectAct => act.kind === 'access-set' || act.kind === 'project-unshare' || act.kind === 'project-share');
      const author = mine.length > 0 && this.authorOf(refOf(op));
      return author && author.ok ? mine.map((act) => ({ op, act, memberId: author.memberId })) : [];
    });
    type Item = (typeof acts)[number];
    const isOwner = (o: Item, project: string): boolean => this.accessFor(project, o.memberId, refOf(o.op)).kind === 'owner';
    const rounds: ((o: Item, project: string) => boolean)[] = [
      (o) => o.act.kind !== 'project-share' && this.isAdminFor(o.memberId, refOf(o.op)),
      (o, project) =>
        this.firstAccess(project, o.memberId).kind === 'owner' && isOwner(o, project) && (o.act.kind === 'project-share' ? o.act.project.by === o.op.deviceId : o.act.kind !== 'access-set' || o.act.memberId !== o.memberId),
      (o, project) => o.act.kind === 'access-set' && o.act.access.kind !== 'owner' && isOwner(o, project) && this.accessFor(project, o.act.memberId, this.asKnownBy(o.op)).kind !== 'owner',
    ];
    rounds.forEach((allowed, round) => {
      const taken = acts.filter((o) => {
        const project = teamScopeKey(o.act.project);
        return !accepted.has(o.act) && this.projects.has(project) && allowed(o, project);
      });
      for (const { op, act } of taken) {
        const project = teamScopeKey(act.project);
        if (act.kind !== 'access-set') push(this.shares, project, act.kind === 'project-share' ? changeOf(op, act, true) : changeOf(op, act, false, act.cut));
        else if (this.members.has(act.memberId)) push(round < 2 ? this.accessChanges : this.lesserAccessChanges, pair(project, act.memberId), changeOf(op, act, act.access, act.cut));
        else continue;
        accepted.add(act);
      }
    });
  }

  /** Pour lire une règle telle que l'auteur d'un lot la connaissait : une portée qu'aucune coupure ne cite. */
  private asKnownBy(op: TeamActOp): TeamOpRef {
    return { deviceId: op.deviceId, seq: op.seq, scope: { kind: 'project', id: '', by: '' }, teamSeen: withOwn(op) };
  }

  /** Une clé neuve vient d'un administrateur ou d'un responsable ; remettre une clé connue est permis à qui a accès à la portée. */
  private readKeys(all: readonly TeamActOp[], accepted: Set<TeamAct>): void {
    for (const act of all.flatMap((op) => op.acts)) {
      if (act.kind !== 'key-turn') continue;
      const at = pair(teamScopeKey(act.scope), act.keyId);
      const holders = this.keyHolders.get(at) ?? new Set();
      for (const { deviceId } of act.for) holders.add(deviceId);
      this.keyHolders.set(at, holders);
    }
    const turns = all.flatMap((op) => op.acts.filter((act): act is Act<'key-turn'> => act.kind === 'key-turn').map((act) => ({ op, act, ref: refOf(op) })));
    const verdicts = turns.map(({ act, ref }) => {
      const author = this.authorOf(ref);
      if (!author.ok) return 'no';
      const admin = this.isAdminFor(author.memberId, ref);
      if (act.scope.kind === 'team' || act.scope.kind === 'admins') return admin ? 'new' : act.scope.kind === 'team' ? 'known' : 'no';
      const access = this.accessFor(teamScopeKey({ ...act.scope, kind: 'project' }), author.memberId, ref).kind;
      return admin || access === 'owner' ? 'new' : access === 'profile' ? 'known' : 'no';
    });
    turns.forEach(({ op, act }, i) => {
      if (verdicts[i] !== 'new') return;
      const key = teamScopeKey(act.scope);
      if (!this.keys.get(key)?.some((k) => k.keyId === act.keyId)) push(this.keys, key, { keyId: act.keyId, stamp: op.stamp });
      accepted.add(act);
    });
    turns.forEach(({ act }, i) => {
      if (verdicts[i] === 'known' && this.keyIdsOf(act.scope).includes(act.keyId)) accepted.add(act);
    });
  }
}
