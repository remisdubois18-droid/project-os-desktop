/**
 * Qui fait partie de l'équipe, et avec quels droits (D-531). Fonction pure de l'**ensemble** des lots de la portée « équipe » reçus : deux postes qui
 * ont reçu les mêmes lots ont la même équipe, quel que soit l'ordre d'arrivée. Un acte reçu plus tard peut en refuser d'autres : on recalcule tout.
 *
 * Une date se falsifie ; aucune règle de priorité entre deux personnes ne repose donc sur la date seule.
 * - **Rang** : le créateur, puis chaque administrateur par date de nomination, toujours après celui qui l'a nommé. On ne nomme, ne démet et n'inscrit
 *   d'ordinateur que pour soi ou pour quelqu'un de rang inférieur.
 * - **Retrait** : un administrateur retire n'importe qui, le créateur compris (D-545). Deux retraits croisés ouvrent un litige (`disputes.ts`).
 * - **Ses propres ordinateurs** : chacun peut les retirer, c'est aussi ainsi qu'on part. Personne ne se retire ni ne se démet lui-même comme membre :
 *   qui vole un ordinateur exclurait la personne. Entre deux ordinateurs d'une même personne qui se retirent sans s'être vus, les deux sortent : rien
 *   ne dit lequel est volé.
 * - **Projet** : celui qui l'a partagé et les administrateurs nomment ou retirent un responsable ; un responsable règle les autres accès.
 * - **Double** (`device-forked`) : la preuve se suffit, qui que soit le déposant. Ce qu'un retrait ou une fin de nomination
 *   a constaté reste, dans la version dont il cite l'empreinte ; qui tient l'autre version doit la remplacer (`wantedVersions`).
 *
 * Restent possibles, et assumés :
 * - un administrateur malveillant peut cacher qu'il connaît la nomination rendue à un ancien administrateur ;
 * - un ancien administrateur, deux de ses ordinateurs en conflit, le volé retiré ensuite par un rang inférieur : ce que l'autre avait décidé comme
 *   administrateur pendant le conflit reste refusé, à refaire ;
 * - un double que seul un ordinateur de la même personne a constaté : un retrait d'ordinateur écrit après le début du double ne compte plus.
 */
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamCut, type TeamDevice, type TeamHeads, type TeamProjectScope, type TeamScope, type TeamSeal, type TeamSeen } from '../contracts/team';
import { jsonEqual } from '../domain/canonical';
import { settleRemovals, type Grant, type Hold, type OpenDispute, type Removal, type Settlement, type TeamFacts } from './disputes';
import { givesSuppliers, isRulesStart, RULES, startedEditions, startIdOf } from './editions';
import { covers, seqsOf, type OpRef } from './merge';
import { memberNameKey } from './names';
import type { TeamProfileCells } from './profiles';

/**
 * Un lot de la portée « équipe » ; signature, suite, dates (`isWellDated`) et corps (`teamOpProblem`) déjà contrôlés. `seen` : liste entière
 * (`extendHeads`), hors ses propres lots. L'appelant donne **tous** les lots de la portée, même sans acte, et une seule version de chacun.
 */
export interface TeamActOp extends OpRef {
  sha256: string;
  stamp: string;
  seen: TeamHeads;
  acts: readonly TeamAct[];
}

/** Contrôles de clés, faits par la partie locale. */
export interface TeamProofs {
  /** `id` tiré de `signKey`, `rescue` selon cet `id` (jamais un ordinateur ordinaire, même après coup), et `proof` juste pour cette équipe. */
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
  heads: TeamHeads;
  cut: TeamCut;
  /** Retrait signé par l'ordinateur retiré : il arrête cet ordinateur, mais ne témoigne de rien. */
  self: boolean;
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
/** Un acte répété dans son lot ne donne rien de plus : ce lot n'est rangé qu'une fois. */
const pushOnce = <V>(map: Map<string, V[]>, key: string, value: V): void => {
  if (map.get(key)?.at(-1) !== value) push(map, key, value);
};

const TEAM: TeamScope = { kind: 'team' };
const pair = (a: string, b: string): string => `${a} ${b}`;
/** Un lot ne change jamais : ce qu'il dit avoir reçu ne se relit qu'une fois. */
const ownSeens = new WeakMap<TeamActOp, TeamSeen>();
const withOwn = (op: TeamActOp): TeamSeen => {
  let seen = ownSeens.get(op);
  if (!seen) ownSeens.set(op, (seen = { ...seqsOf(op.seen), [op.deviceId]: op.seq }));
  return seen;
};
/** Pour chaque lot, ce que son auteur avait reçu : ce qu'il cite, et tout ce que citent ceux-là, même s'il le tait. */
function wholeSeen(all: readonly TeamActOp[]): Map<TeamActOp, TeamSeen> {
  const byRef = new Map(all.map((op) => [pair(op.deviceId, String(op.seq)), op]));
  const cited = (op: TeamActOp): TeamActOp[] => Object.entries(op.seen).flatMap(([id, { seq }]) => byRef.get(pair(id, String(seq))) ?? []);
  // Un numéro par ordinateur : des listes de nombres se réunissent bien plus vite que des dictionnaires.
  const places = new Map<string, number>();
  const listOf = (op: TeamActOp): number[] => {
    const list: number[] = [];
    for (const [id, seq] of Object.entries(withOwn(op))) {
      const at = places.get(id) ?? places.size;
      places.set(id, at);
      while (list.length <= at) list.push(0);
      list[at] = seq;
    }
    return list;
  };
  const whole = new Map<TeamActOp, number[]>();
  for (const first of all) {
    const stack = [first];
    while (stack.length > 0) {
      const op = stack.at(-1)!;
      const started = whole.has(op);
      if (!started) whole.set(op, listOf(op));
      const waiting = started ? [] : cited(op).filter((c) => !whole.has(c));
      for (const c of waiting) stack.push(c);
      if (waiting.length > 0) continue;
      stack.pop();
      const seen = whole.get(op)!;
      for (const c of cited(op)) {
        const theirs = whole.get(c)!;
        while (seen.length < theirs.length) seen.push(0);
        for (let i = 0; i < theirs.length; i += 1) if (theirs[i]! > seen[i]!) seen[i] = theirs[i]!;
      }
    }
  }
  const ids = [...places.keys()];
  return new Map([...whole].map(([op, list]) => [op, Object.fromEntries(list.flatMap((seq, i) => (seq > 0 ? [[ids[i]!, seq] as const] : [])))]));
}
/** Comparable, dans quelque ordre que ces listes aient été remplies. */
const textOf = (lists: readonly (readonly unknown[])[]): string => JSON.stringify(lists.map((list) => list.map((x) => JSON.stringify(x)).sort()));
const refOf = (op: TeamActOp): TeamOpRef => ({ deviceId: op.deviceId, seq: op.seq, scope: TEAM, teamSeen: withOwn(op) });
const changeOf = <V>(op: TeamActOp, act: TeamAct, value: V, cut: TeamCut = {}): Change<V> => ({ value, stamp: op.stamp, index: op.acts.indexOf(act), by: { deviceId: op.deviceId, seq: op.seq }, seen: withOwn(op), heads: op.seen, cut, self: false });

const targetKey = (target: Extract<TeamAct, { kind: 'rename' }>['target']): string => (target.kind === 'team' ? 'team' : `${target.kind} ${target.id}`);

type Act<K extends TeamAct['kind']> = Extract<TeamAct, { kind: K }>;

/** De quoi lire qui est là. `proven` : doubles prouvés. */
interface PeopleLog {
  all: readonly TeamActOp[];
  byDevice: ReadonlyMap<string, TeamActOp[]>;
  opening: TeamActOp;
  open: Act<'open'>;
  proofs: TeamProofs;
  proven: ReadonlySet<TeamAct>;
  counted: ReadonlyMap<TeamAct, Removal> | null;
}
/** Le tour d'un administrateur. `ranked` : lui et ceux de rang supérieur ; `isSettled` : les retraits qui comptent sont déjà appliqués. */
interface Round {
  ranked: ReadonlySet<string>;
  isSettled: boolean;
  named(memberId: string, stamp: string): void;
}

export class TeamState {
  private readonly firstName: string;
  /** Noms donnés ensuite (D-549), par cible : `targetKey`. */
  private readonly renames = new Map<string, Change<string>[]>();
  private readonly members = new Map<string, { id: string; name: string; personId: string | null }>();
  private readonly memberAdds = new Map<string, OpRef>();
  /** Tous les lots qui ont fait entrer chaque personne, quand les retraits se jugent ensemble : réinviter quelqu’un ne remplace pas son entrée. */
  private readonly entries = new Map<string, OpRef[]>();
  /** Premier lot de chaque ordinateur, quand les retraits se jugent ensemble : il cite l’inscription dont cet ordinateur est parti. */
  private firstLots: ReadonlyMap<string, TeamActOp> = new Map();
  private readonly devices = new Map<string, { device: TeamDevice; added: OpRef; act: TeamAct }>();
  readonly founderId: string;
  private readonly rootDevice: string;
  private readonly adminChanges = new Map<string, Change<boolean>[]>();
  private readonly memberRemovals = new Map<string, Change<true>[]>();
  private readonly deviceRemovals = new Map<string, Change<true>[]>();
  /** Retraits d'un ordinateur par la même personne. */
  private readonly ownRemovals = new Map<string, Change<true>[]>();
  private readonly ownRemovalActs = new Set<TeamAct>();
  /** Feuilles annulées par un ordinateur qu'elles disent perdu, sans s'être vus. */
  private readonly cancelledReturns = new Map<string, { memberId: string; deviceIds: [string, string] }>();
  /** Retraits d'un ordinateur par sa propre personne, qui attendent que les autres retraits soient jugés. */
  private readonly ownWaiting = new Set<TeamAct>();
  private readonly sha256s = new Map<string, string>();
  private readonly profileChanges = new Map<string, Change<{ name: string; cells: TeamProfileCells } | null>[]>();
  private readonly shares = new Map<string, Change<boolean>[]>();
  private readonly projects = new Map<string, TeamProjectScope>();
  /** Projets tombés avec le retrait, par un autre de la même personne, de l'ordinateur qui les avait partagés. `isBack` : un administrateur les a rendus. */
  private readonly fallen = new Map<string, { op: TeamActOp; project: TeamProjectScope; isBack: boolean }>();
  /** Dernier lot de la portée « équipe » rendu à chaque ordinateur avec ses projets : ces lots en portent la méthode. */
  private readonly returned = new Map<string, number>();
  /** Tous les lots, pour savoir ce que les administrateurs avaient reçu, et quand. */
  private ops: readonly TeamActOp[] = [];
  private readonly lasts = new Map<string, number>();
  /** Décisions des administrateurs et de celui qui a partagé, puis celles des responsables nommés. */
  private readonly accessChanges = new Map<string, Change<TeamAccess>[]>();
  private readonly lesserAccessChanges = new Map<string, Change<TeamAccess>[]>();
  private readonly keys = new Map<string, { keyId: string; stamp: string; by: string; seen: TeamSeen }[]>();
  /** Qui tient chaque clé : ceux qui l'ont tirée, et ceux à qui elle a été remise. */
  private readonly keyHolders = new Map<string, Set<string>>();
  /** Lots qui inscrivent chaque ordinateur au nom de chaque personne. */
  private readonly enrolments = new Map<string, (OpRef & { memberId: string })[]>();
  /** Feuilles de secours (D-547), par ordinateur : le seul lot que chacune a signé dans la portée « équipe », ou `null` si elle a écrit autre chose. */
  private readonly sheets = new Map<string, TeamActOp | null>();
  /** Premier numéro en double, par portée et ordinateur. */
  private readonly forks = new Map<string, number>();
  /** Lots qui portent la preuve d'un double, par ordinateur. */
  private readonly forkedBy = new Map<string, OpRef[]>();
  /** Actes refusés, pour l'historique : `ordinateur numéro` → places dans le lot. */
  readonly refusedActs: ReadonlyMap<string, readonly number[]>;
  /** Parmi eux, ceux qui attendent la fin d'un litige : retraits croisés, et voix données. */
  readonly pendingActs: ReadonlyMap<string, readonly number[]>;
  /**
   * Ce qu'ont donné les retraits jugés ensemble (`disputes.ts`) ; vide : aucun n'a eu à l'être. Change dès qu'un lot, même sans acte, fait pencher un litige :
   * ce qui a déjà été jugé se rejuge alors.
   */
  readonly settled: string;
  /** Administrateurs, du plus haut rang au plus bas. */
  private ranks: readonly string[] = [];
  private disputes: readonly OpenDispute[] = [];
  private holds: readonly Hold[] = [];
  /** Derniers lots d'ordinateurs doublés que confirme un retrait encore à juger : qui a été retiré n'efface pas l'équipe en se doublant lui-même. */
  private held: readonly OpRef[] = [];

  /** `root` : empreinte du lot d'ouverture, portée par l'invitation (ou gardée par le créateur). */
  constructor(ops: Iterable<TeamActOp>, { teamId, root }: { teamId: string; root: string }, proofs: TeamProofs) {
    const all = [...ops].sort(byStamp);
    const opening = all.find((op) => op.sha256 === root);
    const open = opening?.acts[0];
    if (!opening || opening.seq !== 1 || open?.kind !== 'open' || !proofs.device(open.device) || open.device.id !== opening.deviceId || open.device.memberId !== open.member.id) {
      throw new Error('L’ouverture de l’équipe est introuvable ou ne correspond pas à l’invitation.');
    }
    this.firstName = open.name;
    this.founderId = open.member.id;
    this.rootDevice = open.device.id;
    for (const op of all) for (const act of op.acts) if (act.kind === 'device-add' && proofs.device(act.device)) push(this.enrolments, act.device.id, { deviceId: op.deviceId, seq: op.seq, memberId: act.device.memberId });
    const proven = new Set<TeamAct>();
    this.readForks(all, teamId, proofs, proven);
    // Une fiche se signe avec sa propre clé : si une seule le dit, c'est une feuille, quoi qu'en dise une autre.
    for (const op of all) for (const act of op.acts) if (act.kind === 'device-add' && act.device.rescue && proofs.device(act.device)) this.sheets.set(act.device.id, null);
    const byDevice = new Map<string, TeamActOp[]>();
    for (const op of all) {
      const at = pair(op.deviceId, String(op.seq));
      if (this.sha256s.has(at)) throw new Error('Deux versions du même lot : une seule se garde.');
      this.sha256s.set(at, op.sha256);
      push(byDevice, op.deviceId, op);
      if (this.sheets.has(op.deviceId) && op.seq === 1) this.sheets.set(op.deviceId, op);
    }
    const read = (counted: ReadonlyMap<TeamAct, Removal> | null): Set<TeamAct> => this.readPeople({ all, byDevice, opening, open, proofs, proven, counted });
    const witnesses = this.witnessesOf(all);
    let accepted = read(null);
    let settled: Settlement | null = null;
    // Un administrateur a retiré plus haut que lui : les retraits se jugent alors tous ensemble, puis l'équipe se relit d'après eux.
    if (this.isContested(all, accepted) || [...witnesses].some(([act]) => !accepted.has(act))) {
      const baseless = new Set<TeamAct>();
      const whole = wholeSeen(all);
      this.firstLots = new Map(all.filter((op) => op.seq === 1).map((op) => [op.deviceId, op]));
      for (let again = true; again; ) {
        this.held = [...witnesses].filter(([act]) => !baseless.has(act)).flatMap(([, held]) => held);
        const { counted, open: disputes, holds, pending } = (settled = settleRemovals((known) => this.factsOf(all, read(known), baseless, whole)));
        this.disputes = disputes;
        this.holds = holds;
        this.held = [...witnesses].filter(([act]) => pending.has(act)).flatMap(([, held]) => held);
        accepted = read(counted);
        // Un retrait qui ne tenait qu'à un double que plus personne ne confirme tombe avec lui.
        const fallen = [...counted.values()].filter((r) => {
          const author = this.authorOf({ deviceId: r.deviceId, seq: r.seq, scope: TEAM, teamSeen: r.seen });
          return !author.ok && author.reason !== 'removed';
        });
        for (const { act } of fallen) baseless.add(act);
        again = fallen.length > 0;
      }
    }
    this.readNames(all, accepted);
    this.readAccess(all, accepted);
    this.readKeys(all, accepted);
    this.readKeyHolders(all, accepted);

    const placesOf = (counts: (act: TeamAct) => boolean): Map<string, number[]> => {
      const places = new Map<string, number[]>();
      for (const op of all) op.acts.forEach((act, i) => counts(act) && push(places, pair(op.deviceId, String(op.seq)), i));
      return places;
    };
    this.refusedActs = placesOf((act) => !accepted.has(act));
    this.pendingActs = placesOf((act) => settled?.pending.has(act) ?? false);
    const holds = this.holds.map((h) => [h.target, h.device, Object.entries(h.reach).sort(([a], [b]) => (a < b ? -1 : 1))]);
    this.settled = settled ? textOf([[...placesOf((act) => settled!.counted.has(act))], holds, this.held]) : '';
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

  /** Projets partagés ouverts à l'auteur d'un lot de la portée « équipe », au moment de ce lot, par clé de portée : qui tient un projet ajoute sa méthode. */
  projectsAt(ref: TeamOpRef): Map<string, 'owner' | TeamProfileCells> {
    const author = this.authorOf(ref);
    const open = new Map<string, 'owner' | TeamProfileCells>();
    if (!author.ok) return open;
    for (const project of this.projects.keys()) {
      const access = ruleFor(this.shares.get(project), ref, false) ? this.accessFor(project, author.memberId, ref) : null;
      if (access?.kind === 'owner') open.set(project, 'owner');
      else if (access?.kind === 'profile') open.set(project, ruleFor(this.profileChanges.get(access.profileId), ref, null)?.cells ?? {});
    }
    return open;
  }

  /** Un administrateur a-t-il donné à cette personne le droit « Fournisseurs » (D-1207), au moment de ce lot, ou à présent sans `ref` ? */
  holdsSuppliers(memberId: string, ref?: TeamOpRef): boolean {
    const changes = this.profileChanges.get(memberId);
    const profile = ref ? ruleFor(changes, ref, null) : latest(changes, null);
    return profile !== null && givesSuppliers(profile.cells);
  }

  /** Édition des règles qui juge ce lot (D-1206) : la dernière dont un départ, signé par un administrateur, l'a précédé. */
  editionFor(ref: TeamOpRef): number {
    let edition = RULES.edition;
    while (edition > 1 && !this.isAfterStart(this.startsOf(edition), ref)) edition--;
    return edition;
  }
  /** Le départ d'une édition ne s'annule pas : le retirer rendrait sa première règle à tout ce qui l'a suivi. */
  private startsOf(edition: number): Change<unknown>[] {
    return (this.profileChanges.get(startIdOf(edition)) ?? []).filter((c) => c.value !== null);
  }
  /**
   * Deux administrateurs peuvent signer chacun un départ sans se voir : ce que l'un des deux avait déjà reçu garde la règle d'alors. Un départ signé en
   * connaissant l'autre ne dit rien de plus d'une portée que l'autre citait, sinon il rendrait l'ancienne règle à ce qui l'a suivi.
   */
  private isAfterStart(starts: readonly Change<unknown>[], ref: TeamOpRef): boolean {
    if (starts.some((start) => knows(ref.teamSeen, start))) return true;
    const scope = teamScopeKey(ref.scope);
    const citing = starts.filter((start) => ref.scope.kind === 'team' || start.cut[scope]);
    const first = citing.filter((start) => !citing.some((other) => other !== start && knows(start.seen, other)));
    if (first.length > 0) return first.every((start) => applies(start, ref));
    if (starts.length === 0 || ref.scope.kind === 'team' || ref.scope.kind === 'admins') return false;
    // Un départ ne cite pas un projet que son auteur ne lit pas, ou partagé depuis. Le partage, ou l'accès de cette personne, écrit en le connaissant, le remplace.
    const project = teamScopeKey({ ...ref.scope, kind: 'project' });
    const at = pair(project, this.devices.get(ref.deviceId)?.device.memberId ?? '');
    return [...(this.shares.get(project) ?? []), ...(this.accessChanges.get(at) ?? []), ...(this.lesserAccessChanges.get(at) ?? [])].some((c) => applies(c, ref) && starts.some((start) => knows(c.seen, start)));
  }
  /** Portées dont aucun départ des règles du moment ne dit où elles en étaient. `isStarted` : au moins un est signé. `unstarted` : éditions que personne n'a fait partir. */
  scopesBeforeStart(): { isStarted: boolean; unstarted: number[]; scopes: TeamScope[] } {
    const starts = this.startsOf(RULES.edition);
    const isKnown = (scope: TeamScope): boolean => starts.some((c) => c.cut[teamScopeKey(scope)]);
    const projects = this.listProjects().filter((project) => !this.shares.get(teamScopeKey(project))!.some((c) => c.value && starts.some((start) => knows(c.seen, start))));
    return { isStarted: starts.length > 0, unstarted: startedEditions().filter((edition) => this.startsOf(edition).length === 0), scopes: [{ kind: 'admins' as const }, ...projects.flatMap((project) => [project, { ...project, kind: 'time' as const }])].filter((scope) => !isKnown(scope)) };
  }

  /** L'équipe telle qu'elle est après tous les actes reçus. */
  get name(): string {
    return latest(this.renames.get('team'), this.firstName);
  }
  listMembers(): TeamMemberState[] {
    return [...this.members.values()].map(({ id, name, personId }) => ({ id, name: latest(this.renames.get(targetKey({ kind: 'member', id })), name), personId, admin: this.isAdmin(id), removed: this.memberRemovals.has(id) }));
  }
  /** `label` : le nom à montrer. `device.label` est celui que l'ordinateur a signé en entrant. */
  listDevices(): { device: TeamDevice; label: string; removed: boolean }[] {
    return [...this.devices.values()].map(({ device }) => ({ device, label: latest(this.renames.get(targetKey({ kind: 'device', id: device.id })), device.label), removed: this.isDeviceOut(device.id) }));
  }
  /** Litiges ouverts entre administrateurs. */
  listDisputes(): readonly OpenDispute[] {
    return this.disputes;
  }
  /** Administrateur aujourd'hui, ou autrefois : retirer cette personne peut être contesté. */
  wasAdmin(memberId: string): boolean {
    return memberId === this.founderId || (this.adminChanges.get(memberId) ?? []).some((c) => c.value);
  }
  /** Administrateur, et nommé avant cette autre personne : son rôle et ses ordinateurs ne dépendent pas d'elle. Le retrait ne regarde pas ce rang (D-545). */
  isSenior(memberId: string, to: string): boolean {
    const [rank, other] = [memberId, to].map((id) => this.ranks.indexOf(id)) as [number, number];
    return rank >= 0 && (other < 0 || rank < other) && this.isAdmin(memberId);
  }
  /** Les décisions de cette personne comme administrateur sont suspendues, ou celles de cet ordinateur seulement. */
  isSuspended(memberId: string, deviceId: string): boolean {
    return this.holds.some((h) => h.target === memberId && (h.device === null || h.device === deviceId));
  }
  isSheet(deviceId: string): boolean {
    return this.sheets.has(deviceId);
  }
  /** De même, sans les feuilles de secours : les ordinateurs dont on attend un signe, ou sur lesquels quelqu'un peut travailler. */
  listComputers(): { device: TeamDevice; label: string; removed: boolean }[] {
    return this.listDevices().filter(({ device }) => !this.sheets.has(device.id));
  }
  /**
   * Ordinateurs d'une même personne qui se sont retirés l'un l'autre, sans qu'un administrateur ait encore dit lequel est perdu. Avec une feuille de secours
   * annulée, seul l'ordinateur neuf attend cette réponse.
   */
  listConflicts(): { memberId: string; deviceIds: [string, string] }[] {
    const removedBy = (target: string, by: string): boolean => (this.ownRemovals.get(target) ?? []).some((c) => c.by.deviceId === by);
    const isOpen = ({ memberId, deviceIds }: { memberId: string; deviceIds: readonly string[] }): boolean => !this.memberRemovals.has(memberId) && deviceIds.every((id) => this.devices.has(id) && !this.deviceRemovals.has(id));
    const crossed = [...this.ownRemovals.keys()].flatMap((a) =>
      [...this.ownRemovals.keys()]
        .filter((b) => a < b && removedBy(a, b) && removedBy(b, a))
        .flatMap((b) => {
          const memberId = this.devices.get(a)?.device.memberId;
          return memberId === undefined ? [] : [{ memberId, deviceIds: [a, b] as [string, string] }];
        }),
    );
    // Un ordinateur tombé avec celui qui l'avait fait entrer n'est plus à départager.
    return [...crossed, ...this.cancelledReturns.values()].filter(isOpen);
  }
  /**
   * Ordinateurs sortis par une feuille de secours, sans annulation connue et sans qu'un administrateur l'ait encore dit lui aussi. Il le redit : l'ordinateur
   * perdu, peut-être volé, ne défait plus ce retour par une annulation tardive. `entered` : avec ceux qu'a retirés depuis cet ordinateur, entré avec la
   * feuille ; jamais d'office, car il a pu être volé à son tour.
   */
  listUnconfirmedReturns(entered?: string): { memberId: string; deviceId: string }[] {
    const disputed = new Set(this.listConflicts().flatMap((c) => c.deviceIds));
    return [...this.ownRemovals].flatMap(([deviceId, changes]) => {
      const memberId = this.devices.get(deviceId)?.device.memberId;
      const isOpen = memberId !== undefined && !this.memberRemovals.has(memberId) && !this.sheets.has(deviceId) && !this.deviceRemovals.has(deviceId);
      return isOpen && changes.some((c) => this.sheets.has(c.by.deviceId) || (c.by.deviceId === entered && !c.self && !disputed.has(deviceId))) ? [{ memberId, deviceId }] : [];
    });
  }
  /** Cet ordinateur, ou l'un de ceux qui l'ont fait entrer, est-il celui-là ? */
  comesFrom(deviceId: string, origin: string): boolean {
    const steps = new Set<string>();
    for (let at: string | undefined = deviceId; at !== undefined && !steps.has(at); at = this.devices.get(at)?.added.deviceId) {
      if (at === origin) return true;
      steps.add(at);
    }
    return false;
  }
  /**
   * Écarté par un autre ordinateur de la même personne, seul à dire jusqu'où valent ses lots : un administrateur peut redire ce retrait d'après ce qu'il a
   * reçu lui-même (`outOf`), et rendre les projets tombés avec lui (`bringBack`).
   */
  isCutByOwn(deviceId: string): boolean {
    const memberId = this.devices.get(deviceId)?.device.memberId;
    if (memberId === undefined || this.memberRemovals.has(memberId)) return false;
    const own = (this.ownRemovals.get(deviceId) ?? []).filter((c) => !c.self);
    const restated = this.deviceRemovals.get(deviceId) ?? [];
    return own.some((c) => restated.length === 0 || Object.keys(c.cut).some((scope) => !restated.some((r) => r.cut[scope]))) || this.sharesToRestate(deviceId).length > 0;
  }
  /** Un administrateur a déjà redit ce retrait pour ce projet : ce qui en reste écarté l'est à raison. */
  isRestated(deviceId: string, project: TeamProjectScope): boolean {
    const key = teamScopeKey(project);
    return this.lastBack(deviceId, key) > 0 || (this.deviceRemovals.get(deviceId) ?? []).some((c) => c.cut[key]);
  }
  /** Retraits de cet ordinateur par un autre de la même personne : leur lot, et ce qu'il cite, qu'on ne croit que d'un ordinateur encore là. */
  ownCutsOf(deviceId: string): { by: OpRef; cut: TeamCut }[] {
    return (this.ownRemovals.get(deviceId) ?? []).filter((c) => !c.self).map(({ by, cut }) => ({ by, cut: this.isDeviceOut(by.deviceId) ? {} : cut }));
  }
  /**
   * Projets partagés par cet ordinateur qu'un administrateur peut encore rendre (`lastBack`) : tombés avec lui, ou restés sans ce qu'il avait envoyé à
   * l'équipe, dont leur méthode.
   */
  sharesToRestate(deviceId: string): TeamProjectScope[] {
    const mine = this.ops.filter((op) => op.deviceId === deviceId && op.seq <= this.lastInTime(deviceId));
    const stopped = new Set(this.ops.flatMap((op) => (op.deviceId === deviceId ? op.acts.flatMap((act) => (act.kind === 'project-unshare' ? [teamScopeKey(act.project)] : [])) : [])));
    const down = [...this.fallen].flatMap(([key, { op, project, isBack }]) => (mine.includes(op) && !isBack && !stopped.has(key) ? [project] : []));
    return mine.some((op) => this.isOutByOwn(op)) ? [...down, ...this.listProjects().filter((project) => project.by === deviceId)] : down;
  }
  /** Projets tombés avec un ordinateur qu'un autre de la même personne a retiré, qu'un administrateur peut encore rendre. */
  fallenProjects(): TeamProjectScope[] {
    const live = new Set(this.listProjects().map(teamScopeKey));
    return [...this.ownRemovals.keys()].flatMap((id) => (this.isCutByOwn(id) ? this.sharesToRestate(id) : [])).filter((project) => !live.has(teamScopeKey(project)));
  }
  listProfiles(): { id: string; name: string; cells: TeamProfileCells }[] {
    return [...this.profileChanges].flatMap(([id, changes]) => {
      const profile = isRulesStart(id) || this.members.has(id) ? null : latest(changes, null);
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
  /** Accès donné en dernier, que le partage soit arrêté ou non ; aucun pour un ordinateur ou une personne que l'équipe a retirés avant cet arrêt. */
  lastAccessOf(project: TeamProjectScope, { memberId, deviceId }: { memberId: string; deviceId: string }): TeamAccess {
    const removed = [...(this.memberRemovals.get(memberId) ?? []), ...(this.deviceRemovals.get(deviceId) ?? [])].filter((c) => !c.self).map((c) => c.stamp).sort()[0];
    const share = [...(this.shares.get(teamScopeKey(project)) ?? [])].sort(byPlace).at(-1);
    if (removed !== undefined && !(share?.value === false && share.stamp < removed)) return { kind: 'none' };
    return this.settle(teamScopeKey(project), memberId, () => true);
  }
  /** Membres que connaissait l'auteur d'un lot, partis depuis ou non. */
  membersKnownBy(teamSeen: TeamSeen): { id: string; personId: string | null; names: string[] }[] {
    return [...this.members.values()].filter(({ id }) => this.isMemberKnown(id, teamSeen)).map(({ id, personId }) => ({ id, personId, names: this.namesKnownBy(teamSeen, id) }));
  }
  /** Tous les noms de ce membre que connaissait l'auteur d'un lot, celui du moment à la fin. */
  namesKnownBy(teamSeen: TeamSeen, memberId: string): string[] {
    const later = (this.renames.get(targetKey({ kind: 'member', id: memberId })) ?? []).filter((c) => knows(teamSeen, c)).sort(byPlace);
    return [this.members.get(memberId)!.name, ...later.map((c) => c.value)];
  }
  /** Autres membres qui portent ou ont porté ce nom, partis ou non ; la même personne revenue sous un nouveau membre ne compte pas. */
  holdersOf(name: string, { id, personId }: { id: string | null; personId: string | null }): TeamMemberState[] {
    const key = memberNameKey(name);
    return this.listMembers().filter((m) => m.id !== id && (m.personId === null || m.personId !== personId) && this.allNames(m.id).some((n) => memberNameKey(n) === key));
  }
  /** Tous les noms de la personne qui porte ou a porté celui-ci, et ces autres écritures, sauf ceux d'une autre personne ; aucun si elles sont plusieurs. */
  namesOf(name: string, spellings: readonly string[] = []): string[] {
    const personOf = (m: TeamMemberState): string => m.personId ?? m.id;
    const holders = (n: string): Set<string> => new Set(this.holdersOf(n, { id: null, personId: null }).map(personOf));
    const [person, ...others] = holders(name);
    if (others.length > 0) return [];
    const own = this.listMembers().filter((m) => personOf(m) === person).flatMap((m) => this.allNames(m.id));
    return [...new Set([...own, ...spellings])].filter((n) => [...holders(n)].every((p) => p === person));
  }
  /** Change avec ce que l'équipe dit des noms. */
  namesMark(): string {
    return JSON.stringify([...this.members.values(), [...this.renames].map(([key, changes]) => [key, changes.map((c) => [c.by, c.index, c.value])])]);
  }
  private allNames(id: string): string[] {
    return [this.members.get(id)!.name, ...(this.renames.get(targetKey({ kind: 'member', id })) ?? []).map((c) => c.value)];
  }
  private isMemberKnown(id: string, seen: TeamSeen): boolean {
    const added = this.memberAdds.get(id);
    return !added || covers(seen, { [added.deviceId]: added.seq });
  }
  /** Cette personne a pris part à ce projet : son ordinateur l'a partagé, ou un accès lui a été donné un jour, même retiré depuis. */
  tookPart(project: TeamProjectScope, memberId: string): boolean {
    if (this.devices.get(project.by)?.device.memberId === memberId) return true;
    const at = pair(teamScopeKey(project), memberId);
    return [...(this.accessChanges.get(at) ?? []), ...(this.lesserAccessChanges.get(at) ?? [])].some((c) => c.value.kind !== 'none');
  }
  /** Ordinateurs à qui remettre la clé d'une portée. Une feuille de secours ne lit que la portée « équipe ». */
  readersOf(scope: TeamScope): TeamDevice[] {
    return this.listDevices()
      .filter(({ device: { id, memberId }, removed }) => !removed && (scope.kind === 'team' || (!this.sheets.has(id) && (scope.kind === 'admins' ? this.isAdmin(memberId) : this.accessOf({ ...scope, kind: 'project' }, memberId).kind !== 'none'))))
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
    const lastOf = <V>(changes: readonly Change<V>[]): Change<V> | undefined => [...changes].sort(byPlace).at(-1);
    const open: { deviceId: string; scope: TeamScope }[] = [];
    for (const { device } of this.devices.values()) {
      const { id: deviceId, memberId } = device;
      // Une feuille n'écrit dans aucune de ces portées : rien n'y est à couper.
      if (this.sheets.has(deviceId)) continue;
      const removals = this.removalsOf(deviceId, memberId).filter((c) => !c.self);
      const own = this.ownRemovals.get(deviceId) ?? [];
      const out = this.isDeviceOut(deviceId);
      /** Des actes qui écartent cet ordinateur de la portée, aucun ne la cite. Projet rendu : ce qu'en citait l'autre ordinateur ne compte plus. */
      const check = (scope: TeamScope, changes: readonly (Change<unknown> | undefined)[]): void => {
        const isBack = this.isBackFor(scope, deviceId);
        const closing = [...removals.filter((c) => !(isBack && own.includes(c))), ...changes].filter((c) => c !== undefined);
        if ((out || closing.length > 0) && !closing.some((c) => c.cut[teamScopeKey(scope)])) open.push({ deviceId, scope });
      };
      const admin = lastOf(this.adminChanges.get(memberId) ?? []);
      check({ kind: 'admins' }, [admin?.value === false ? admin : undefined]);
      for (const [key, project] of this.projects) {
        const share = lastOf(this.shares.get(key) ?? []);
        const at = pair(key, memberId);
        const access = lastOf([...(this.accessChanges.get(at) ?? []), ...(this.lesserAccessChanges.get(at) ?? [])]);
        const settled = this.settle(key, memberId, () => true).kind;
        const changes = [share?.value === false && settled !== 'none' ? share : undefined, settled === 'none' ? access : undefined];
        check(project, changes);
        check({ ...project, kind: 'time' }, changes);
      }
    }
    return open;
  }
  /**
   * Ordinateurs qui ont écrit deux versions, et celle qui compte (le dernier lot constaté ; ses `previous` désignent les autres). Un poste qui en tient une
   * autre la remplace, puis recalcule.
   */
  wantedVersions(scope: TeamScope): { deviceId: string; seq: number; sha256: string }[] {
    return [...this.devices.values()].flatMap(({ device: { id, memberId } }) => {
      const pin = this.forks.has(pair(teamScopeKey(scope), id)) ? this.pinOf(scope, id, memberId) : null;
      return pin ? [{ deviceId: id, ...pin }] : [];
    });
  }
  /**
   * Au-delà de ce numéro, aucun lot de cet ordinateur ne vaut plus dans cette portée : des administrateurs l'ont écarté en disant jusqu'où ils l'avaient
   * reçu. `null` : rien ne le dit encore.
   */
  lastCounted(scope: string, deviceId: string): number | null {
    const memberId = this.devices.get(deviceId)?.device.memberId;
    if (memberId === undefined) return null;
    const ends = [...(this.deviceRemovals.get(deviceId) ?? []), ...(this.memberRemovals.get(memberId) ?? [])].flatMap((c) => {
      const cut = scope === teamScopeKey(TEAM) ? c.seen : c.cut[scope] && seqsOf(c.cut[scope]);
      return cut ? [cut[deviceId] ?? 0] : [];
    });
    return ends.length === 0 ? null : Math.min(...ends);
  }
  /** Clés reconnues d'une portée, la plus récente à la fin. */
  keyIdsOf(scope: TeamScope): string[] {
    return (this.keys.get(teamScopeKey(scope)) ?? []).map((k) => k.keyId);
  }

  /** Ordinateur qui a tiré cette clé. */
  drawerOf(scope: TeamScope, keyId: string): string | null {
    return this.keys.get(teamScopeKey(scope))?.find((k) => k.keyId === keyId)?.by ?? null;
  }
  isHeldBy(scope: TeamScope, keyId: string, deviceId: string): boolean {
    return this.keyHolders.get(pair(teamScopeKey(scope), keyId))?.has(deviceId) ?? false;
  }

  /* ---------------------------------------------------------------- Règles */

  private isAdmin(memberId: string): boolean {
    return !this.memberRemovals.has(memberId) && latest(this.adminChanges.get(memberId), memberId === this.founderId);
  }
  private isDeviceOut(deviceId: string): boolean {
    const memberId = this.devices.get(deviceId)?.device.memberId;
    return memberId === undefined || this.deviceRemovals.has(deviceId) || this.ownRemovals.has(deviceId) || this.memberRemovals.has(memberId) || this.isForked(deviceId);
  }
  /** Un double prouvé a commencé à ce lot, ou avant. */
  isForkedAt(scope: string, { deviceId, seq }: OpRef): boolean {
    return seq >= (this.forks.get(pair(scope, deviceId)) ?? Infinity);
  }
  /** Premier numéro en double prouvé. */
  forkedFrom(scope: string, deviceId: string): number | null {
    return this.forks.get(pair(scope, deviceId)) ?? null;
  }
  private isForked(deviceId: string): boolean {
    return [...this.forks.keys()].some((key) => key.endsWith(` ${deviceId}`));
  }
  private isAdminFor(memberId: string, ref: TeamOpRef): boolean {
    return ruleFor(this.adminChanges.get(memberId), ref, memberId === this.founderId);
  }
  /** Administrateur pour ce lot, et rien ne suspend ce qu'il y décide. */
  private mayDecide(memberId: string, ref: TeamOpRef): boolean {
    return this.isAdminFor(memberId, ref) && !this.holds.some((h) => h.target === memberId && (h.device === null || h.device === ref.deviceId) && ref.seq > (h.reach[ref.deviceId] ?? 0));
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
    return [...(this.deviceRemovals.get(deviceId) ?? []), ...(this.ownRemovals.get(deviceId) ?? []), ...(this.memberRemovals.get(memberId) ?? [])];
  }

  /** Lot écarté par un double ou par un retrait déjà connu. `ownAside` : sans compter les retraits faits par un autre ordinateur de la même personne. */
  private outOf(ref: TeamOpRef, memberId: string, ownAside = false): 'forked' | 'removed' | 'access' | null {
    const key = teamScopeKey(ref.scope);
    if (this.sheets.has(ref.deviceId) && !this.isSheetLot(ref, memberId)) return 'access';
    // Un administrateur a dit lui-même jusqu'où il a reçu cet ordinateur, ou rendu ce projet : la coupure qu'en donnait un autre de la même personne,
    // peut-être volé, ne compte plus. Un lot du projet qui connaît ce retrait reste écarté : une coupure posée d'office ne le rend pas.
    const isTeam = ref.scope.kind === 'team';
    const isRestated = isTeam ? ref.seq <= (this.returned.get(ref.deviceId) ?? 0) : this.isBackFor(ref.scope, ref.deviceId) || (this.deviceRemovals.get(ref.deviceId) ?? []).some((c) => c.cut[key]);
    const own = this.ownRemovals.get(ref.deviceId);
    const isAside = (c: Change<true>): boolean => !c.self && (ownAside || (isRestated && (isTeam || c.cut[key] !== undefined))) && own?.includes(c) === true;
    if (this.removalsOf(ref.deviceId, memberId).some((c) => !isAside(c) && applies(c, ref))) return 'removed';
    const fork = this.forks.get(pair(key, ref.deviceId));
    if (fork === undefined || ref.seq < fork) return null;
    if (ref.scope.kind === 'team' && this.held.some((h) => h.deviceId === ref.deviceId && ref.seq <= h.seq)) return null;
    const pin = this.pinOf(ref.scope, ref.deviceId, memberId);
    if (!pin || ref.seq > pin.seq) return 'forked';
    // Portée « équipe » : la version tenue ici est-elle celle du témoin ? Ailleurs, l'appelant compare avec `wantedVersions`.
    return ref.scope.kind !== 'team' || this.sha256s.get(pair(ref.deviceId, String(pin.seq))) === pin.sha256 ? null : 'forked';
  }

  /**
   * Une feuille de secours ne signe qu'un lot, son premier : un ordinateur neuf de la même personne entre, d'autres d'elle sortent, la feuille en dernier, et la
   * clé de l'équipe est remise au nouveau. Elle ne dit pas jusqu'où valent les lots des autres : ses coupures sont vides. Qui trouve la feuille n'en tire donc rien de plus, et rien d'autre ne s'y glisse.
   */
  private isSheetLot({ scope, deviceId, seq }: TeamOpRef, memberId: string): boolean {
    if (scope.kind !== 'team' || seq !== 1) return false;
    const [add, ...rest] = this.sheets.get(deviceId)?.acts ?? [];
    // Pas encore écrit : `judge` peut le demander d'avance.
    if (add === undefined) return true;
    if (add.kind !== 'device-add' || add.device.memberId !== memberId || this.sheets.has(add.device.id)) return false;
    const removed = rest.filter((act) => act.kind === 'device-remove');
    const isTheirs = (id: string): boolean => id === deviceId || this.devices.get(id)?.device.memberId === memberId || (this.enrolments.get(id) ?? []).some((e) => e.memberId === memberId);
    return (
      removed.length > 0 && removed.every((act, i) => rest[i] === act && isTheirs(act.deviceId) && Object.keys(act.cut).length === 0) && removed.findIndex((act) => act.deviceId === deviceId) === removed.length - 1 &&
      rest.slice(removed.length).every((act) => act.kind === 'key-turn' && act.scope.kind === 'team' && act.for.every((w) => w.deviceId === add.device.id))
    );
  }

  /**
   * Dernier lot constaté par un témoin. D'abord un retrait fait par quelqu'un d'autre, puis une fin de nomination, puis, à défaut, un autre ordinateur de
   * la même personne, jamais une feuille de secours : qui écrit deux versions ne choisit pas la bonne. À égalité, le plus ancien l'emporte.
   */
  private pinOf(scope: TeamScope, deviceId: string, memberId: string): { seq: number; sha256: string } | null {
    const key = teamScopeKey(scope);
    const witnesses: Change<boolean>[][] = [
      [...(this.deviceRemovals.get(deviceId) ?? []), ...(this.memberRemovals.get(memberId) ?? [])],
      (this.adminChanges.get(memberId) ?? []).filter((c) => !c.value),
      (this.ownRemovals.get(deviceId) ?? []).filter((c) => !c.self && !this.sheets.has(c.by.deviceId)),
    ];
    const heads = witnesses.flatMap((list) => list.sort(byPlace)).map((c) => (scope.kind === 'team' ? c.heads : c.cut[key])?.[deviceId]);
    return heads.find((h) => h !== undefined) ?? null;
  }

  private authorOf(ref: TeamOpRef): { ok: true; memberId: string } | { ok: false; reason: TeamRefusal } {
    const known = this.devices.get(ref.deviceId);
    // Un double ou un retrait se dit d'abord : ce lot, même refusé pour autre chose, ne retient alors plus ceux qui le citent.
    if (!known) return { ok: false, reason: this.isForkedAt(teamScopeKey(ref.scope), ref) ? 'forked' : 'unknown' };
    const { memberId } = known.device;
    const reason = this.outOf(ref, memberId) ?? (covers(ref.teamSeen, { [known.added.deviceId]: known.added.seq }) ? null : 'unknown');
    return reason ? { ok: false, reason } : { ok: true, memberId };
  }

  /* ---------------------------------------------------------------- Calcul */

  /**
   * Qui est là, avec quels ordinateurs et quel rang. `counted` : retraits retenus, tous connus d'avance ; les autres ne comptent pas. `null` : aucun ne
   * vise plus haut que son auteur, chacun se juge à son tour. Rend les actes acceptés.
   */
  private readPeople({ all, byDevice, opening, open, proofs, proven, counted }: PeopleLog): Set<TeamAct> {
    for (const known of [this.members, this.memberAdds, this.entries, this.devices, this.adminChanges, this.memberRemovals, this.deviceRemovals, this.ownRemovals, this.profileChanges, this.shares, this.projects]) known.clear();
    this.ownRemovalActs.clear();
    this.ownWaiting.clear();
    this.cancelledReturns.clear();
    this.members.set(open.member.id, open.member);
    this.devices.set(open.device.id, { device: open.device, added: opening, act: open });
    const accepted = new Set<TeamAct>([open, ...proven]);
    if (counted && counted.size > 0) {
      for (const op of all) {
        for (const act of op.acts) {
          const removal = counted.get(act);
          // Entre les ordinateurs d'une même personne, `readOwnLimits` garde ses propres règles.
          if (!removal || removal.author === removal.target) continue;
          const { seen } = removal;
          if (act.kind === 'member-remove') push(this.memberRemovals, act.memberId, { ...changeOf(op, act, true as const, act.cut), seen });
          else if (act.kind === 'device-remove') push(this.deviceRemovals, act.deviceId, { ...changeOf(op, act, true as const, act.cut), seen });
          else if (act.kind === 'member-admin') push(this.adminChanges, act.memberId, { ...changeOf(op, act, false, act.cut), seen });
          accepted.add(act);
        }
      }
    }

    // Les administrateurs, par rang : quand vient le tour d'un membre, tout ce qui peut le toucher est déjà connu.
    const waiting = new Map([[open.member.id, opening.stamp]]);
    const ranked = new Set<string>();
    while (waiting.size > 0) {
      const [memberId, stamp] = [...waiting].sort(([a, x], [b, y]) => (x < y ? -1 : x > y ? 1 : a < b ? -1 : 1))[0]!;
      waiting.delete(memberId);
      ranked.add(memberId);
      const mine = this.readOwnLimits(memberId, byDevice, proofs, accepted, counted);
      this.readAdmin(memberId, mine, proofs, accepted, {
        ranked,
        isSettled: counted !== null,
        named: (named, at) => {
          // Une nomination datée d'avant celle de son auteur ne fait pas passer devant lui.
          const rank = at > stamp ? at : stamp;
          if (!ranked.has(named) && !(waiting.get(named)! <= rank)) waiting.set(named, rank);
        },
      });
    }
    this.ranks = [...ranked];
    // Tous les retraits décidés par d'autres sont connus : on relit, sans rien garder de la première lecture, ce que chacun retire chez lui.
    for (const op of all) for (const act of op.acts) if (this.ownRemovalActs.delete(act)) accepted.delete(act);
    this.ownRemovals.clear();
    this.ownWaiting.clear();
    this.cancelledReturns.clear();
    this.dropLateDevices(accepted);
    for (const memberId of [...this.members.keys()].sort()) this.readOwnLimits(memberId, byDevice, proofs, accepted, counted);
    this.dropLateDevices(accepted);
    this.readOrdinary(all, proofs, accepted);
    // Un ordinateur qui n'est finalement pas entré n'était celui de personne : l'écarter reste un acte d'administrateur.
    for (const [act, removal] of counted ?? []) {
      if (act.kind !== 'device-remove' || accepted.has(act) || this.devices.has(act.deviceId)) continue;
      if (this.isAdminFor(removal.author, { deviceId: removal.deviceId, seq: removal.seq, scope: TEAM, teamSeen: removal.seen })) accepted.add(act);
    }
    return accepted;
  }

  /** Personne que vise un acte qui écarte ; vide : un ordinateur qui n'est pas entré ; `null` : un autre acte. */
  private targetOf(act: TeamAct): string | null {
    if (act.kind === 'member-remove' || (act.kind === 'member-admin' && !act.admin)) return act.memberId;
    return act.kind === 'device-remove' ? (this.devices.get(act.deviceId)?.device.memberId ?? '') : null;
  }
  /**
   * Pour chaque ordinateur, les administrateurs qui ont pu l'avoir, sans rien juger de leurs retraits. Ce qu'écrit quelqu'un que personne n'a nommé ne
   * demande aucun calcul de plus.
   */
  private deciders(all: readonly TeamActOp[]): ReadonlyMap<string, ReadonlySet<string>> {
    const byDevice = new Map<string, TeamActOp[]>();
    for (const op of all) if (op.acts.some((act) => act.kind === 'device-add' || act.kind === 'member-add' || act.kind === 'member-admin')) push(byDevice, op.deviceId, op);
    const owners = new Map([[this.rootDevice, new Set([this.founderId])]]);
    const devices = new Map([[this.founderId, new Set([this.rootDevice])]]);
    const admins = new Set([this.founderId]);
    const waiting = [{ deviceId: this.rootDevice, memberId: this.founderId }];
    for (let next = waiting.pop(); next; next = waiting.pop()) {
      const { deviceId, memberId } = next;
      const isAdmin = admins.has(memberId);
      for (const act of (byDevice.get(deviceId) ?? []).flatMap((op) => op.acts)) {
        if (act.kind === 'device-add' && (isAdmin || act.device.memberId === memberId) && !owners.get(act.device.id)?.has(act.device.memberId)) {
          for (const [map, key, value] of [[owners, act.device.id, act.device.memberId], [devices, act.device.memberId, act.device.id]] as const) map.set(key, (map.get(key) ?? new Set()).add(value));
          waiting.push({ deviceId: act.device.id, memberId: act.device.memberId });
        }
        const named = !isAdmin ? null : act.kind === 'member-add' && act.member.admin ? act.member.id : act.kind === 'member-admin' && act.admin ? act.memberId : null;
        if (named === null || admins.has(named)) continue;
        admins.add(named);
        for (const id of devices.get(named) ?? []) waiting.push({ deviceId: id, memberId: named });
      }
    }
    return new Map([...owners].map(([id, members]) => [id, new Set([...members].filter((m) => admins.has(m)))]));
  }
  /** Un administrateur a voulu écarter quelqu'un de rang supérieur, et la lecture par rang ne l'a pas retenu. */
  private isContested(all: readonly TeamActOp[], accepted: ReadonlySet<TeamAct>): boolean {
    const rankOf = new Map(this.ranks.map((id, i) => [id, i]));
    const deciders = this.deciders(all);
    return all.some((op) =>
      op.acts.some((act) => {
        if (accepted.has(act) || act.kind === 'member-admin') return false;
        const above = rankOf.get(this.targetOf(act) || (act.kind === 'device-remove' ? (this.enrolments.get(act.deviceId)?.[0]?.memberId ?? '') : ''));
        if (above === undefined) return false;
        return [...(deciders.get(op.deviceId) ?? [])].some((id) => (rankOf.get(id) ?? Infinity) > above);
      }),
    );
  }
  /** Retraits qui visent un ordinateur doublé, écrits ailleurs, et le dernier lot de lui qu'ils confirment, s'il est bien celui que l'on tient ici. */
  private witnessesOf(all: readonly TeamActOp[]): Map<TeamAct, OpRef[]> {
    const doubled = [...this.enrolments].flatMap(([deviceId, list]) => (this.forks.has(pair(teamScopeKey(TEAM), deviceId)) ? list.map(({ memberId }) => ({ deviceId, memberId })) : []));
    if (this.forks.has(pair(teamScopeKey(TEAM), this.rootDevice))) doubled.push({ deviceId: this.rootDevice, memberId: this.founderId });
    const found = new Map<TeamAct, OpRef[]>();
    if (doubled.length === 0) return found;
    for (const op of all) {
      for (const act of op.acts) {
        for (const { deviceId, memberId } of doubled) {
          const isAimed = act.kind === 'device-remove' ? act.deviceId === deviceId : (act.kind === 'member-remove' || (act.kind === 'member-admin' && !act.admin)) && act.memberId === memberId;
          const head = isAimed && op.deviceId !== deviceId ? op.seen[deviceId] : undefined;
          if (head && this.sha256s.get(pair(deviceId, String(head.seq))) === head.sha256) push(found, act, { deviceId, seq: head.seq });
        }
      }
    }
    return found;
  }
  /** L'équipe telle que la lit `settleRemovals`, avec tous les retraits qu'un administrateur en place a pu écrire. */
  private factsOf(all: readonly TeamActOp[], accepted: ReadonlySet<TeamAct>, baseless: ReadonlySet<TeamAct>, whole: ReadonlyMap<TeamActOp, TeamSeen>): TeamFacts {
    const lots = new Map<string, { deviceId: string; seq: number; seen: TeamSeen }[]>();
    const nominations = new Map<string, Grant[]>();
    const enrolments = new Map<string, Grant[]>();
    const removals: Removal[] = [];
    const rankOf = new Map(this.ranks.map((id, i) => [id, i]));
    for (const op of all) {
      const ref = refOf(op);
      const author = this.authorOf(ref);
      if (!author.ok) continue;
      const { memberId } = author;
      const at = { deviceId: op.deviceId, seq: op.seq, author: memberId, stamp: op.stamp, seen: withOwn(op) };
      const admin = this.isAdminFor(memberId, ref);
      const seen = whole.get(op)!;
      push(lots, op.deviceId, { ...at, seen });
      for (const act of op.acts) {
        // Redire la fiche d'un ordinateur qui écrivait déjà ne change rien à ce dont il tient sa place.
        if (act.kind === 'device-add' && act.device.id !== this.rootDevice && !this.isLate(act, op) && this.devices.get(act.device.id)?.device.memberId === act.device.memberId && (admin || act.device.memberId === memberId)) pushOnce(enrolments, act.device.id, at);
        if (accepted.has(act) && ((act.kind === 'member-add' && act.member.admin) || (act.kind === 'member-admin' && act.admin))) pushOnce(nominations, act.kind === 'member-add' ? act.member.id : act.memberId, at);
        const target = admin ? this.targetOf(act) : null;
        if (target === null || target === memberId || baseless.has(act)) continue;
        // On ne démet que plus bas que soi.
        if (act.kind === 'member-admin' && (rankOf.get(target) ?? Infinity) < (rankOf.get(memberId) ?? -1)) continue;
        removals.push({ ...at, seen, act, target, device: act.kind === 'device-remove' ? act.deviceId : null, demotes: act.kind === 'member-admin' });
      }
      for (const act of op.acts) if (act.kind === 'device-remove' && this.ownWaiting.has(act) && !baseless.has(act)) removals.push({ ...at, act, target: memberId, device: act.deviceId, demotes: false });
    }
    for (const own of lots.values()) own.sort((a, b) => a.seq - b.seq);
    return {
      founder: this.founderId,
      members: new Map([...this.members.keys()].map((id) => [id, this.entriesOf(id, lots)])),
      owners: new Map([...this.devices.values()].map(({ device }) => [device.id, device.memberId])),
      lots,
      nominations,
      enrolments,
      removals,
    };
  }

  /** Lots qui ont fait entrer cette personne, sauf ceux qu'elle n'avait pas reçus quand elle écrivait déjà ; `null` : le créateur. */
  private entriesOf(memberId: string, lots: ReadonlyMap<string, readonly (OpRef & { seen: TeamSeen })[]>): readonly OpRef[] | null {
    const entries = this.entries.get(memberId);
    if (entries === undefined || entries.length < 2) return entries ?? null;
    const firsts = [...this.devices.values()].flatMap(({ device }) => (device.memberId === memberId ? (lots.get(device.id)?.slice(0, 1) ?? []) : []));
    const has = (lot: { seen: TeamSeen }, e: OpRef): boolean => covers(lot.seen, { [e.deviceId]: e.seq });
    const first = entries.filter((e) => !firsts.some((lot) => !has(lot, e) && entries.some((o) => has(lot, o))));
    return first.length > 0 ? first : entries;
  }

  private readForks(all: readonly TeamActOp[], teamId: string, proofs: TeamProofs, accepted: Set<TeamAct>): void {
    for (const { op, act } of all.flatMap((op) => op.acts.map((act) => ({ op, act })))) {
      if (act.kind !== 'device-forked') continue;
      const [a, b] = [act.first.header, act.second.header];
      const scope = teamScopeKey(a.scope);
      const same = a.teamId === teamId && b.teamId === teamId && a.deviceId === b.deviceId && a.seq === b.seq && scope === teamScopeKey(b.scope);
      if (!same || jsonEqual(act.first, act.second) || !proofs.seals(act.first, act.second)) continue;
      const key = pair(scope, a.deviceId);
      this.forks.set(key, Math.min(this.forks.get(key) ?? Infinity, a.seq));
      push(this.forkedBy, a.deviceId, { deviceId: op.deviceId, seq: op.seq });
      accepted.add(act);
    }
  }

  /**
   * Les retraits qu'une personne fait de ses propres ordinateurs. Rend les lots de tous ceux qui ont pu être les siens, par date.
   *
   * Un ordinateur volé garde sa clé et peut en ajouter d'autres. Un lot déjà écarté, ou qui connaît le retrait de son ordinateur (ou de celui qui
   * l'a ajouté), ne compte pas. S'il tait ce retrait, le sien compte aussi, jusqu'à ce qu'un administrateur retire l'ordinateur volé : tout ce
   * qu'il a fait ensuite tombe alors, et ce qu'il avait écarté revient. `counted` : voir `readPeople`.
   */
  private readOwnLimits(memberId: string, byDevice: ReadonlyMap<string, TeamActOp[]>, proofs: TeamProofs, accepted: Set<TeamAct>, counted: ReadonlyMap<TeamAct, Removal> | null): TeamActOp[] {
    const own = new Map<string, TeamActOp | null>([...this.devices.values()].filter((d) => d.device.memberId === memberId).map((d) => [d.device.id, byDevice.get(d.added.deviceId)?.find((op) => op.seq === d.added.seq) ?? null]));
    // La liste grandit pendant qu'on la parcourt : les ordinateurs ajoutés par un ordinateur ajouté.
    for (const deviceId of own.keys()) {
      for (const op of byDevice.get(deviceId) ?? []) {
        if (this.outOf(refOf(op), memberId)) continue;
        for (const act of op.acts) if (act.kind === 'device-add' && act.device.memberId === memberId && !own.has(act.device.id) && proofs.device(act.device)) own.set(act.device.id, op);
      }
    }
    const mine = [...own.keys()].flatMap((id) => byDevice.get(id) ?? []).sort(byStamp);
    const limits: { by: string; target: string; op: TeamActOp; act: Act<'device-remove'>; change: Change<true> }[] = [];
    /** Le lot, puis les ajouts dont vient son ordinateur. */
    const origins = (op: TeamActOp): TeamActOp[] => {
      const steps = new Map<string, TeamActOp>();
      for (let step: TeamActOp | null = op; step && own.has(step.deviceId) && !steps.has(step.deviceId); step = own.get(step.deviceId) ?? null) steps.set(step.deviceId, step);
      return [...steps.values()];
    };
    /**
     * Deux ordinateurs se sont retirés l'un l'autre et un administrateur a tranché contre celui-ci : son retrait de l'autre tombe, même déjà reçu. Compte seulement ce
     * qui suit l'autre : un ordinateur qu'il a fait entrer n'est pas de la suite écartée, même si l'autre en venait lui-même.
     */
    const settledAgainst = (op: TeamActOp, target: string): boolean => {
      const line = origins(op);
      const end = line.findIndex((at) => at.deviceId === target);
      return (end < 0 ? line : line.slice(0, end)).some((at) => this.deviceRemovals.has(at.deviceId) && limits.some((l) => l.by === target && l.target === at.deviceId));
    };
    /**
     * Feuille annulée par un ordinateur de la personne, qui ne l'avait pas vue servir : l'annulation l'emporte, pour qu'un papier égaré ne serve plus jamais. La
     * feuille ne retire alors personne ; un administrateur qui retire l'ordinateur en cause fait revenir ce qu'elle a fait.
     */
    const cancels = (l: (typeof limits)[number], sheet: string): boolean => l.target === sheet && !isFrom(l.op, sheet) && !this.sheets.has(l.by) && !isSettled(l.op, sheet);
    const isFrom = (op: TeamActOp, id: string): boolean => origins(op).some((at) => at.deviceId === id);
    /** Un administrateur qui avait reçu le lot de la feuille a retiré l'ordinateur qui l'annule. Un retrait d'avant ne tranche rien. */
    const isSettled = (op: TeamActOp, sheet: string): boolean => origins(op).some((at) => (this.deviceRemovals.get(at.deviceId) ?? []).some((c) => (c.seen[sheet] ?? 0) > 0) && limits.some((l) => l.target === at.deviceId && isFrom(l.op, sheet)));
    /** Feuille annulée d'où vient ce lot : la sienne, ou celle qui a fait entrer son ordinateur. */
    const cancelledSheet = (op: TeamActOp): string | undefined => origins(op).find((at) => this.sheets.has(at.deviceId) && limits.some((l) => cancels(l, at.deviceId)))?.deviceId;
    /** Retrait qui vient d'une feuille annulée : il ne compte pas, sauf entre les ordinateurs qu'elle a fait entrer. */
    const isVoid = (l: (typeof limits)[number]): boolean => {
      const sheet = cancelledSheet(l.op);
      return sheet !== undefined && l.target !== sheet && l.by !== l.target && !comesFrom(l.target, sheet);
    };
    const comesFrom = (id: string, sheet: string): boolean => {
      const added = own.get(id);
      return added != null && isFrom(added, sheet);
    };
    /** L'auteur savait-il que son ordinateur, ou l'un de ceux dont il vient, avait été retiré ? */
    const knewItWasOut = (op: TeamActOp): boolean => origins(op).some((at) => limits.some((l) => l.target === at.deviceId && !isVoid(l) && applies(l.change, refOf(at)) && (knows(withOwn(op), l.change) || knows(withOwn(at), l.change))));
    for (const op of mine) {
      if (this.outOf(refOf(op), memberId) || knewItWasOut(op)) continue;
      for (const act of op.acts) {
        if (act.kind !== 'device-remove' || act.notStolen || !own.has(act.deviceId)) continue;
        if (counted && act.deviceId !== op.deviceId && !counted.has(act)) this.ownWaiting.add(act);
        else limits.push({ by: op.deviceId, target: act.deviceId, op, act, change: changeOf(op, act, true as const, act.cut) });
      }
    }
    for (const limit of limits) {
      const { by, target, op, act, change } = limit;
      if (isVoid(limit)) {
        const sheet = cancelledSheet(op)!;
        if (limits.some((l) => l.by === target && cancels(l, sheet))) this.cancelledReturns.set(pair(target, sheet), { memberId, deviceIds: [target, sheet] });
        continue;
      }
      if (by !== target && (this.sheets.has(target) ? isSettled(op, target) : settledAgainst(op, target))) continue;
      const self = by === target;
      push(this.ownRemovals, target, self ? { ...change, cut: {}, self } : change);
      this.ownRemovalActs.add(act);
      accepted.add(act);
    }
    return mine;
  }

  /** Lit les actes d'un administrateur. */
  private readAdmin(memberId: string, mine: readonly TeamActOp[], proofs: TeamProofs, accepted: Set<TeamAct>, round: Round): void {
    for (const op of mine) {
      const ref = refOf(op);
      const author = this.authorOf(ref);
      if (!author.ok || author.memberId !== memberId) continue;
      const admin = this.mayDecide(memberId, ref);
      for (const act of op.acts) if (!accepted.has(act) && this.readTeamAct(act, op, memberId, admin, proofs, round)) accepted.add(act);
    }
  }

  /** Un ordinateur ajouté par un ordinateur de la même personne, retiré depuis par un rang inférieur, ne reste pas. */
  private dropLateDevices(accepted: Set<TeamAct>): void {
    const ownerOf = new Map([...this.devices.values()].map(({ device }) => [device.id, device.memberId]));
    for (let again = true; again; ) {
      again = false;
      for (const { device, added, act } of [...this.devices.values()]) {
        if (added.deviceId === device.id || ownerOf.get(added.deviceId) !== device.memberId) continue;
        const adder = this.devices.has(added.deviceId);
        if (adder && !this.outOf({ ...added, scope: TEAM, teamSeen: {} }, device.memberId)) continue;
        this.devices.delete(device.id);
        accepted.delete(act);
        again = true;
      }
    }
  }

  /** Ce que tout membre peut faire : ajouter son ordinateur, partager un projet pour la première fois. */
  private readOrdinary(all: readonly TeamActOp[], proofs: TeamProofs, accepted: Set<TeamAct>): void {
    this.ops = all;
    for (const op of all) {
      if (!op.acts.some((act) => act.kind === 'device-add' || act.kind === 'project-share')) continue;
      const author = this.authorOf(refOf(op));
      for (const act of op.acts) {
        if (accepted.has(act)) continue;
        if (author.ok && act.kind === 'device-add' && act.device.memberId === author.memberId && !this.devices.has(act.device.id) && !this.isRepeated(act, op) && !this.isLate(act, op) && proofs.device(act.device)) {
          this.devices.set(act.device.id, { device: act.device, added: { deviceId: op.deviceId, seq: op.seq }, act });
        } else if (act.kind === 'project-share' && act.project.by === op.deviceId && !this.projects.has(teamScopeKey(act.project)) && (author.ok || this.bringBack(op, act))) {
          this.projects.set(teamScopeKey(act.project), act.project);
          push(this.shares, teamScopeKey(act.project), changeOf(op, act, true));
        } else continue;
        accepted.add(act);
      }
    }
  }

  /**
   * Le premier partage d'un projet tombe si un autre ordinateur de la même personne a retiré celui qui l'a fait, sans dire l'avoir reçu : un administrateur
   * peut le rendre.
   */
  private bringBack(op: TeamActOp, { project }: Act<'project-share'>): boolean {
    const key = teamScopeKey(project);
    // Un partage suivant ne remplace pas le premier : un projet arrêté depuis reviendrait.
    if (this.fallen.has(key) || !this.isOutByOwn(op)) return false;
    const isBack = op.seq <= this.lastBack(op.deviceId, key);
    this.fallen.set(key, { op, project, isBack });
    return isBack;
  }
  /** Revient avec le projet : ce que cet ordinateur y avait réglé à temps. Ce qui ferme, arrêt ou accès retiré, compte toujours. */
  private isBroughtBack(op: TeamActOp, act: Act<'access-set'> | Act<'project-unshare'> | Act<'project-share'>): boolean {
    if (act.kind === 'project-share' || !this.isBackFor(act.project, op.deviceId) || !this.isOutByOwn(op)) return false;
    return act.kind === 'project-unshare' || act.access.kind === 'none' || op.seq <= this.lastBack(op.deviceId, teamScopeKey(act.project));
  }
  /**
   * Dernier lot que rend avec ce projet un administrateur : il a retiré à son tour l'ordinateur, en redisant dans le même lot un accès à ce projet. Un poste
   * qui complète un retrait tout seul ne donne jamais d'accès : il ne rend donc rien. `0` : aucun.
   */
  private lastBack(deviceId: string, project: string): number {
    return this.once([deviceId, project], () => {
      const isSaid = ({ by }: Change<true>): boolean => this.ops.some((op) => op.deviceId === by.deviceId && op.seq === by.seq && op.acts.some((act) => act.kind === 'access-set' && act.access.kind !== 'none' && teamScopeKey(act.project) === project));
      return Math.max(0, ...(this.deviceRemovals.get(deviceId) ?? []).filter(isSaid).map((c) => this.lastInTime(deviceId, c)));
    });
  }
  /** Lot écarté seulement par un autre ordinateur de la même personne. */
  private isOutByOwn(op: TeamActOp): boolean {
    const known = this.devices.get(op.deviceId);
    if (known === undefined || !this.ownRemovals.has(op.deviceId)) return false;
    const [ref, { memberId }] = [refOf(op), known.device];
    return this.outOf(ref, memberId) !== null && this.outOf(ref, memberId, true) === null && covers(ref.teamSeen, { [known.added.deviceId]: known.added.seq });
  }
  /**
   * Dernier lot que tenaient tous les administrateurs quand ils ont appris qu'un autre ordinateur de la même personne retirait celui-ci : la suite a pu être
   * écrite après. `until` : d'après ce qu'avait reçu l'auteur de cet acte, pour qu'un lot arrivé plus tard n'y change rien.
   */
  private lastInTime(deviceId: string, until?: Change<true>): number {
    return this.once([deviceId, until?.by], () => {
      const own = (this.ownRemovals.get(deviceId) ?? []).filter((c) => !c.self);
      const memberId = this.devices.get(deviceId)?.device.memberId;
      let last = Infinity;
      for (const op of this.ops) {
        const seqOf = (id: string): number => (id === op.deviceId ? op.seq : (op.seen[id]?.seq ?? 0));
        if (!own.some(({ by }) => seqOf(by.deviceId) >= by.seq) || (until && (until.seen[op.deviceId] ?? 0) < op.seq)) continue;
        const author = this.authorOf(refOf(op));
        if (author.ok && author.memberId !== memberId && this.isAdminFor(author.memberId, refOf(op))) last = Math.min(last, seqOf(deviceId));
      }
      return last;
    });
  }
  private once(key: unknown, read: () => number): number {
    const at = JSON.stringify(key);
    const last = this.lasts.get(at) ?? read();
    this.lasts.set(at, last);
    return last;
  }
  /** Projet partagé par cet ordinateur, puis rendu. */
  private isBackFor(scope: TeamScope, deviceId: string): boolean {
    return (scope.kind === 'project' || scope.kind === 'time') && scope.by === deviceId && this.fallen.get(teamScopeKey({ ...scope, kind: 'project' }))?.isBack === true;
  }

  /** L'auteur avait déjà reçu cette inscription : la redire rend une part (`admittedDevices`), mais l'ordinateur est entré la première fois. */
  private isRepeated({ device }: Act<'device-add'>, op: TeamActOp): boolean {
    const seen = seqsOf(op.seen);
    return this.enrolments.get(device.id)?.some((e) => e.memberId === device.memberId && (e.deviceId === op.deviceId ? e.seq < op.seq : (seen[e.deviceId] ?? 0) >= e.seq)) ?? false;
  }

  /** L'ordinateur écrivait déjà sans connaître cette inscription : il est parti d'une autre. */
  private isLate({ device }: Act<'device-add'>, op: TeamActOp): boolean {
    const first = this.firstLots.get(device.id);
    return first !== undefined && !covers(withOwn(first), { [op.deviceId]: op.seq });
  }
  /**
   * Quand les retraits se jugent ensemble, une personne déjà inscrite plus haut peut l'avoir été aussi par ce lot. Il compte alors comme les autres : si
   * l'auteur du premier était déjà sorti, elle garde son entrée et son rang. Redire une entrée déjà reçue ne donne rien.
   */
  private isOtherEntry({ member }: Act<'member-add'>, op: TeamActOp): boolean {
    const entries = this.entries.get(member.id) ?? [];
    return this.firstLots.size > 0 && entries.length > 0 && !entries.some((e) => covers(withOwn(op), { [e.deviceId]: e.seq }));
  }

  private readTeamAct(act: TeamAct, op: TeamActOp, authorId: string, admin: boolean, proofs: TeamProofs, { ranked, isSettled, named }: Round): boolean {
    /**
     * L'auteur a-t-il la main sur ce membre ? Un ancien administrateur redevient un membre comme les autres, d'après ce que l'auteur avait reçu : une
     * nomination rendue plus tard ne défait pas l'acte. Un membre encore inconnu ici a été inscrit par un rang inférieur, lu après : l'acte compte aussi.
     */
    const over = (id: string): boolean => admin && id !== authorId && (!ranked.has(id) || !latest(this.adminChanges.get(id)?.filter((c) => knows(withOwn(op), c)), true));
    switch (act.kind) {
      case 'member-add':
        if (!admin || (this.members.has(act.member.id) && !this.isOtherEntry(act, op))) return false;
        if (!this.members.has(act.member.id)) {
          this.members.set(act.member.id, act.member);
          this.memberAdds.set(act.member.id, { deviceId: op.deviceId, seq: op.seq });
        }
        push(this.entries, act.member.id, { deviceId: op.deviceId, seq: op.seq });
        if (act.member.admin) {
          push(this.adminChanges, act.member.id, changeOf(op, act, true));
          named(act.member.id, op.stamp);
        }
        return true;
      case 'member-admin':
        // Renommer un ancien administrateur rejugerait ce qu'il a fait à son rang : il revient par un nouveau membre.
        if (!admin || ranked.has(act.memberId) || (isSettled && !act.admin)) return false;
        push(this.adminChanges, act.memberId, changeOf(op, act, act.admin, act.cut));
        if (act.admin) named(act.memberId, op.stamp);
        return true;
      case 'member-remove':
        if (isSettled || !over(act.memberId)) return false;
        push(this.memberRemovals, act.memberId, changeOf(op, act, true as const, act.cut));
        return true;
      case 'device-add': {
        const { device } = act;
        // Personne n'inscrit la feuille de secours d'un autre.
        if (this.devices.has(device.id) || this.isRepeated(act, op) || this.isLate(act, op) || !(device.memberId === authorId || (over(device.memberId) && !this.sheets.has(device.id))) || !proofs.device(device)) return false;
        this.devices.set(device.id, { device, added: { deviceId: op.deviceId, seq: op.seq }, act });
        return true;
      }
      case 'device-remove': {
        const memberId = this.devices.get(act.deviceId)?.device.memberId;
        if (isSettled || !(memberId === undefined ? admin : over(memberId))) return false;
        // Encore inconnu ici, il a pu être inscrit par sa personne, lue après : ses inscriptions disent déjà si c'est l'auteur.
        if (act.notStolen && memberId === undefined && (this.enrolments.get(act.deviceId) ?? [{ memberId: authorId }]).some((e) => e.memberId === authorId)) return false;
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

  /**
   * Noms donnés (D-549). Un nom déjà porté par un autre membre se refuse d'après ce que l'auteur avait reçu : un nom donné ailleurs au même moment ne
   * défait rien, les deux personnes sont alors homonymes, comme deux personnes invitées sous le même nom.
   */
  private readNames(all: readonly TeamActOp[], accepted: Set<TeamAct>): void {
    const given = all.flatMap((op) => {
      const acts = op.acts.filter((act): act is Act<'rename'> => act.kind === 'rename' && memberNameKey(act.name) !== '');
      const author = acts.length > 0 && this.authorOf(refOf(op));
      if (!author || !author.ok) return [];
      const admin = this.isAdminFor(author.memberId, refOf(op));
      const seen = withOwn(op);
      return acts.filter(({ target }) => {
        if (target.kind === 'team') return admin;
        if (target.kind === 'member') return admin && this.members.has(target.id) && this.isMemberKnown(target.id, seen);
        const found = this.devices.get(target.id);
        return found?.device.memberId === author.memberId && covers(seen, { [found.added.deviceId]: found.added.seq });
      }).map((act) => ({ act, key: memberNameKey(act.name), change: changeOf(op, act, act.name) }));
    });
    const personOf = (id: string): string => this.members.get(id)!.personId ?? id;
    type Given = (typeof given)[number];
    const isBefore = (c: Change<string>, now: Change<string>): boolean => (c.by.deviceId === now.by.deviceId && c.by.seq === now.by.seq ? c.index < now.index : knows(now.seen, c));
    // Par nom : une longue suite de noms donnés ne se relit pas en entier pour chacun.
    const born = new Map<string, string[]>();
    for (const m of this.members.values()) push(born, memberNameKey(m.name), m.id);
    const sameKey = new Map<string, Given[]>();
    for (const g of given) if (g.act.target.kind === 'member') push(sameKey, g.key, g);
    /** Un nom refusé n'est à personne : ceux que l'auteur connaissait se règlent donc d'abord. */
    const free = new Map<Given, boolean>();
    const isFree = (g: Given): boolean => {
      const { target } = g.act;
      if (target.kind !== 'member') return true;
      const known = free.get(g);
      if (known !== undefined) return known;
      free.set(g, false);
      const isOther = (id: string): boolean => id !== target.id && personOf(id) !== personOf(target.id);
      const taken =
        (born.get(g.key) ?? []).some((id) => isOther(id) && this.isMemberKnown(id, g.change.seen)) ||
        sameKey.get(g.key)!.some((o) => o.act.target.kind === 'member' && isOther(o.act.target.id) && isBefore(o.change, g.change) && isFree(o));
      free.set(g, !taken);
      return !taken;
    };
    for (const g of given) {
      if (!isFree(g)) continue;
      push(this.renames, targetKey(g.act.target), g.change);
      accepted.add(g.act);
    }
  }

  /** Accès aux projets : les administrateurs, puis celui qui a partagé, puis les responsables. Chacun est jugé sur ce qu'ont décidé les précédents. */
  private readAccess(all: readonly TeamActOp[], accepted: Set<TeamAct>): void {
    type ProjectAct = Act<'access-set'> | Act<'project-unshare'> | Act<'project-share'>;
    const acts = all.flatMap((op) => {
      const mine = op.acts.filter((act): act is ProjectAct => act.kind === 'access-set' || act.kind === 'project-unshare' || act.kind === 'project-share');
      const author = mine.length > 0 && this.authorOf(refOf(op));
      if (!author) return [];
      return author.ok ? mine.map((act) => ({ op, act, memberId: author.memberId })) : mine.filter((act) => this.isBroughtBack(op, act)).map((act) => ({ op, act, memberId: this.devices.get(op.deviceId)!.device.memberId }));
    });
    type Item = (typeof acts)[number];
    const isOwner = (o: Item, project: string): boolean => this.accessFor(project, o.memberId, refOf(o.op)).kind === 'owner';
    const rounds: ((o: Item, project: string) => boolean)[] = [
      (o) => o.act.kind !== 'project-share' && this.mayDecide(o.memberId, refOf(o.op)),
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
    for (const deviceId of this.ownRemovals.keys()) this.returned.set(deviceId, Math.max(0, ...[...this.projects].map(([key, { by }]) => (by === deviceId ? this.lastBack(deviceId, key) : 0))));
  }

  /** Pour lire une règle telle que l'auteur d'un lot la connaissait : une portée qu'aucune coupure ne cite. */
  private asKnownBy(op: TeamActOp): TeamOpRef {
    return { deviceId: op.deviceId, seq: op.seq, scope: { kind: 'project', id: '', by: '' }, teamSeen: withOwn(op) };
  }

  /**
   * Une clé neuve vient d'un administrateur ou d'un responsable, qui se nomme parmi ceux qui la reçoivent. S'il ne se nomme pas, il ne fait que transmettre
   * la clé d'un autre, pour relire des lots déjà fermés avec elle : elle ne se met pas en service pour autant. Remettre une clé connue est permis à qui a accès
   * à la portée.
   */
  private readKeys(all: readonly TeamActOp[], accepted: Set<TeamAct>): void {
    const turns = all.flatMap((op) => op.acts.filter((act): act is Act<'key-turn'> => act.kind === 'key-turn').map((act) => ({ op, act, ref: refOf(op) })));
    const verdicts = turns.map(({ act, ref }) => {
      const author = this.authorOf(ref);
      if (!author.ok) return 'no';
      // Une clé n'écarte personne : pendant un litige entre les seuls administrateurs, quelqu'un doit pouvoir en tirer une pour toute l'équipe.
      const admin = act.scope.kind === 'team' || act.scope.kind === 'admins' ? this.isAdminFor(author.memberId, ref) : this.mayDecide(author.memberId, ref);
      if (act.scope.kind === 'team' || act.scope.kind === 'admins') return admin ? 'new' : act.scope.kind === 'team' ? 'known' : 'no';
      const access = this.accessFor(teamScopeKey({ ...act.scope, kind: 'project' }), author.memberId, ref).kind;
      return admin || access === 'owner' ? 'new' : access === 'profile' ? 'known' : 'no';
    });
    turns.forEach(({ op, act }, i) => {
      if (verdicts[i] !== 'new' || !act.for.some((w) => w.deviceId === op.deviceId)) return;
      const key = teamScopeKey(act.scope);
      if (!this.keys.get(key)?.some((k) => k.keyId === act.keyId)) push(this.keys, key, { keyId: act.keyId, stamp: op.stamp, by: op.deviceId, seen: withOwn(op) });
      // Qui tire une clé la tient, même s'il ne lit pas la portée.
      this.hold(act, op.deviceId);
      accepted.add(act);
    });
    turns.forEach(({ act }, i) => {
      if (verdicts[i] !== 'no' && this.keyIdsOf(act.scope).includes(act.keyId)) accepted.add(act);
    });
  }

  /**
   * Une remise ne compte que si son destinataire lisait la portée, d'après ce qu'avaient reçu son auteur et celui qui a tiré la clé : nommer un ordinateur
   * inventé ou écarté mettrait sinon la clé hors service pour tous. Qui veut livrer une clé à un tiers le fait hors de l'équipe, et rien ne le montre.
   * Dans le doute, le destinataire compte : une clé changée pour rien ne coûte presque rien, une clé laissée à un exclu lui ouvre la suite. Un administrateur
   * ou un responsable a pu la remettre de bonne foi à quelqu'un dont l'inscription ou l'accès, croisés avec un autre geste, ne valent plus. Tout ordinateur
   * inscrit un jour compte donc, si l'auteur l'était encore d'après ce qu'avait reçu celui qui a tiré la clé : qui ne l'est plus ne provoque qu'un changement.
   */
  private readKeyHolders(all: readonly TeamActOp[], accepted: ReadonlySet<TeamAct>): void {
    for (const op of all) {
      for (const act of op.acts) {
        if (act.kind !== 'key-turn' || !accepted.has(act)) continue;
        const seen = { ...withOwn(op) };
        for (const [id, seq] of Object.entries(this.keys.get(teamScopeKey(act.scope))!.find((k) => k.keyId === act.keyId)!.seen)) seen[id] = Math.max(seen[id] ?? 0, seq);
        for (const deviceId of new Set(act.for.map((w) => w.deviceId))) if (this.wasReader(act.scope, deviceId, op, seen) || ((this.enrolments.has(deviceId) || this.devices.has(deviceId)) && this.wasInCharge(act.scope, op, seen))) this.hold(act, deviceId);
      }
    }
  }
  /** L'auteur de ce lot pouvait tirer une clé de cette portée, d'après `seen` seul, coupures à part. */
  private wasInCharge(scope: TeamScope, op: TeamActOp, seen: TeamSeen): boolean {
    const memberId = this.devices.get(op.deviceId)?.device.memberId;
    if (memberId === undefined) return false;
    const at = { ...this.asKnownBy(op), teamSeen: seen };
    return this.isAdminFor(memberId, at) || ((scope.kind === 'project' || scope.kind === 'time') && this.accessFor(teamScopeKey({ ...scope, kind: 'project' }), memberId, at).kind === 'owner');
  }
  private hold({ scope, keyId }: Act<'key-turn'>, deviceId: string): void {
    const at = pair(teamScopeKey(scope), keyId);
    this.keyHolders.set(at, (this.keyHolders.get(at) ?? new Set<string>()).add(deviceId));
  }
  private wasReader(scope: TeamScope, deviceId: string, op: TeamActOp, seen: TeamSeen): boolean {
    const found = this.devices.get(deviceId);
    if (!found) return false;
    if (covers(seen, { [found.added.deviceId]: found.added.seq })) return this.wasReaderAs(found.device.memberId, scope, deviceId, op, seen);
    // Inscrit aussi au nom d'une autre personne, et l'auteur ne connaissait que cette inscription-là : la clé lui a bien été remise.
    return (this.enrolments.get(deviceId) ?? []).some((e) => (seen[e.deviceId] ?? 0) >= e.seq && this.wasReaderAs(e.memberId, scope, deviceId, op, seen));
  }
  private wasReaderAs(memberId: string, scope: TeamScope, deviceId: string, op: TeamActOp, seen: TeamSeen): boolean {
    if (this.removalsOf(deviceId, memberId).some((c) => knows(seen, c)) || this.forkedBy.get(deviceId)?.some((by) => (seen[by.deviceId] ?? 0) >= by.seq)) return false;
    if (scope.kind === 'team') return true;
    if (this.sheets.has(deviceId)) return false;
    const at = { ...this.asKnownBy(op), teamSeen: seen };
    if (scope.kind === 'admins') return this.isAdminFor(memberId, at);
    const project = teamScopeKey({ ...scope, kind: 'project' });
    return ruleFor(this.shares.get(project), at, false) && this.accessFor(project, memberId, at).kind !== 'none';
  }
}
