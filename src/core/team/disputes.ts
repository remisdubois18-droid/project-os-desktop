/**
 * Retraits entre administrateurs (D-545). Un administrateur peut en retirer un autre, le créateur compris. Un retrait vaut tout de suite, sauf si les deux
 * se retirent sans s'être lus : rien ne dit alors qui a commencé, et celui qui était déjà sorti a pu le taire. C'est un **litige**.
 *
 * Tant qu'il est ouvert, les personnes en cause restent dans l'équipe, mais ce qu'elles décident comme administrateurs, et que l'autre n'avait pas reçu,
 * ne compte pas. Il se règle par ce qui suit, dans cet ordre :
 * 1. la voix d'un administrateur extérieur au litige : son propre retrait de l'une des personnes en cause ; la plus visée sort ;
 * 2. le témoignage de plus de la moitié des administrateurs, puis de toutes les personnes de l'équipe : quel retrait chacun avait reçu avant l'autre. Il se
 *    lit dans leurs lots, sans geste de leur part, et leur place dans la suite de leur ordinateur le fixe ;
 * 3. toutes les voix, celles des personnes en cause comprises : deux administrateurs l'emportent sur un seul.
 *
 * Une date ne prouve rien et ne sert nulle part. Tout dépend du seul ensemble des lots : l'ordre d'arrivée n'y change rien.
 */
import type { TeamAct, TeamSeen } from '../contracts/team';
import type { OpRef } from './merge';

/** Un acte qui écarte quelqu'un d'autre : la personne, un de ses ordinateurs, ou son rang d'administrateur. */
export interface Removal extends OpRef {
  act: TeamAct;
  author: string;
  target: string;
  /** Cet ordinateur seulement ; `null` : toute la personne. */
  device: string | null;
  /** Fin de nomination : la personne reste dans l'équipe. */
  demotes: boolean;
  stamp: string;
  /** Lots de l'équipe reçus par l'auteur, celui de l'acte compris, et tout ce que ceux-là citent. */
  seen: TeamSeen;
}

/** Un lot qui a inscrit un ordinateur ou nommé un administrateur. */
export interface Grant extends OpRef {
  author: string;
  stamp: string;
  seen: TeamSeen;
}

/** L'équipe, une fois appliqués les retraits déjà retenus et eux seuls. */
export interface TeamFacts {
  founder: string;
  /** Lots qui ont fait entrer chaque personne, un seul le plus souvent ; `null` : le créateur. */
  members: ReadonlyMap<string, readonly OpRef[] | null>;
  /** Personne de chaque ordinateur. */
  owners: ReadonlyMap<string, string>;
  /** Lots qui comptent, par ordinateur, dans l'ordre de leur suite. `seen` : comme pour un retrait. */
  lots: ReadonlyMap<string, readonly (OpRef & { seen: TeamSeen })[]>;
  nominations: ReadonlyMap<string, readonly Grant[]>;
  enrolments: ReadonlyMap<string, readonly Grant[]>;
  /** Retraits qu'un administrateur en place a pu écrire, retenus ou non. */
  removals: readonly Removal[];
}

/** Litige que rien ne règle encore. */
export interface OpenDispute {
  removals: readonly Removal[];
  /** Personnes visées, encore dans l'équipe. */
  parties: readonly string[];
  /** Administrateurs extérieurs dont la voix compterait. */
  voters: readonly string[];
}

/** Ce qu'un retrait en litige suspend : les décisions de cette personne au-delà de ce que l'autre avait reçu. */
export interface Hold {
  target: string;
  device: string | null;
  reach: TeamSeen;
}

export interface Settlement {
  counted: ReadonlyMap<TeamAct, Removal>;
  open: readonly OpenDispute[];
  holds: readonly Hold[];
  /** Retraits d'un litige ouvert, et voix données : ni retenus, ni refusés. */
  pending: ReadonlySet<TeamAct>;
}

const sees = (seen: TeamSeen, ref: OpRef): boolean => (seen[ref.deviceId] ?? 0) >= ref.seq;
const union = (all: readonly TeamSeen[]): TeamSeen => {
  const most: Record<string, number> = {};
  for (const seen of all) for (const [id, seq] of Object.entries(seen)) most[id] = Math.max(most[id] ?? 0, seq);
  return most;
};
/** L'entrée d'une personne est dans ces lots. */
const knewOf = (seen: TeamSeen, entries: readonly OpRef[] | null): boolean => entries === null || entries.some((e) => sees(seen, e));
const sameLot = (a: OpRef, b: OpRef): boolean => a.deviceId === b.deviceId && a.seq === b.seq;
const groupBy = <T>(items: Iterable<T>, keyOf: (item: T) => string): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const there = groups.get(key);
    if (there) there.push(item);
    else groups.set(key, [item]);
  }
  return groups;
};

/** Retrait par une personne de l'un de ses propres ordinateurs. */
const isOwn = (r: Removal): boolean => r.author === r.target;
/** Une personne ne s'ôte pas son propre rang : entre ses retraits, seul compte d'où vient l'ordinateur qui les a écrits. */
const needsRank = (a: Removal, b: Removal): boolean => !isOwn(b) && a.author !== b.author;
/**
 * Du même ordinateur contre la même cible, le premier retrait atteint tout ce qu'atteignent les suivants. Démettre de nouveau une personne renommée
 * entre-temps est un autre geste.
 */
const firstsBy =
  (namings: (r: Removal) => number) =>
  (list: readonly Removal[]): Removal[] =>
    [...groupBy(list, (r) => JSON.stringify([r.deviceId, r.target, r.device, r.demotes ? namings(r) : -1])).values()].map((same) => same.reduce((a, b) => (b.seq < a.seq ? b : a)));

/** Un retrait, dans son lot. */
const actOf = (r: Removal): string => JSON.stringify([r.deviceId, r.seq, r.target, r.device, r.demotes]);

const lotOf = (r: OpRef): string => `${r.deviceId} ${String(r.seq)}`;
/** Garde ce que rend `read` pour chaque clé : bien des retraits d'un même lot se jugent pareil. */
const remember = <V>(read: (r: Removal) => V, keyOf: (r: Removal) => unknown): ((r: Removal) => V) => {
  const known = new Map<unknown, V>();
  return (r) => {
    const key = keyOf(r);
    if (!known.has(key)) known.set(key, read(r));
    return known.get(key)!;
  };
};
/** Ce qui conteste un retrait ne dépend que de son lot, sauf entre les ordinateurs d'une même personne. */
const placeOf = (r: Removal): unknown => (r.author === r.target ? r : lotOf(r));

/** Un retrait, et ce que son auteur avait reçu : il laisse valoir ces lots-là. */
interface Cut {
  removal: Removal;
  reach: TeamSeen;
}
const cutOf = (removal: Removal): Cut => ({ removal, reach: removal.seen });
/** Rangés par personne visée. */
type Cuts = ReadonlyMap<string, readonly Cut[]>;
const cutsOf = (cuts: readonly Cut[]): Cuts => groupBy(cuts, (c) => c.removal.target);

/** Un lot, écrit ou non comme administrateur. */
interface Step {
  /** `seen`, s'il est connu : ce qu'avait reçu son auteur. */
  lot: OpRef & { seen?: TeamSeen };
  asAdmin: boolean;
}
/**
 * Un lot tient-il encore ? `needs` dit de quoi il dépend : il en faut un de chaque groupe ; `null` : il ne tient plus. Deux ordinateurs qui ne tiennent
 * que l'un par l'autre ne tiennent à rien. Chaque lot n'est lu qu'une fois, quel que soit le nombre de chemins qui y mènent.
 */
function stands(first: Step, needs: (step: Step) => readonly (readonly Step[])[] | null): boolean {
  const keyOf = ({ lot, asAdmin }: Step): string => `${lot.deviceId} ${String(lot.seq)} ${String(asAdmin)}`;
  const found = new Map<string, readonly (readonly string[])[]>();
  const queue = [first];
  for (const step of queue) {
    const key = keyOf(step);
    if (found.has(key)) continue;
    const groups = needs(step) ?? [[]];
    found.set(key, groups.map((group) => group.map(keyOf)));
    for (const group of groups) for (const need of group) queue.push(need);
  }
  const standing = new Set<string>();
  const fromLast = [...found].reverse();
  for (let size = -1; size !== standing.size; ) {
    size = standing.size;
    for (const [key, groups] of fromLast) if (groups.every((group) => group.some((k) => standing.has(k)))) standing.add(key);
  }
  return standing.has(keyOf(first));
}

/** Cette nomination rend-elle son rang à l'auteur de ce lot, malgré ce retrait ? Qui se savait démis quand il l'a écrit ne le tient pas d'une suite qu'il ignorait. */
const restores = (n: Grant, r: Removal, lot: Step['lot']): boolean => n.stamp > r.stamp && !(lot.seen && sees(lot.seen, r) && !sees(lot.seen, n));

/** Qui un retrait atteint, dans une lecture de l'équipe. */
class Reading {
  private readonly known = new Map<Removal, Map<unknown, 'straight' | 'through' | null>>();
  private readonly seenBy = new Map<Removal, TeamSeen>();
  private readonly lineages = new Map<string, { devices: ReadonlySet<string>; persons: ReadonlySet<string> }>();
  private readonly byAuthor: ReadonlyMap<string, Removal[]>;
  private readonly counted: Cuts;
  private readonly devices: ReadonlyMap<string, readonly string[]>;
  private readonly groups = new WeakMap<ReadonlySet<Removal>, { byAuthor: Map<string, Removal[]>; byTarget: Map<string, Removal[]> }>();
  /** Combien de fois l'auteur de ce lot avait vu nommer la personne visée. */
  private readonly namings = remember((r) => (this.facts.nominations.get(r.target) ?? []).filter((n) => sees(r.seen, n)).length, actOf);
  readonly firsts = firstsBy((r) => this.namings(r));

  /** `counted` : retraits déjà appliqués ; `live` : les autres. */
  constructor(
    readonly facts: TeamFacts,
    counted: readonly Removal[],
    live: readonly Removal[],
  ) {
    this.byAuthor = groupBy(this.firsts(live), (r) => r.author);
    this.counted = cutsOf(counted.map(cutOf));
    this.devices = new Map([...groupBy(facts.owners, ([, memberId]) => memberId)].map(([memberId, own]) => [memberId, own.map(([id]) => id)]));
  }

  /** De qui, et de quels ordinateurs, viennent cet ordinateur et le rang de sa personne. */
  private lineageOf(deviceId: string): { devices: ReadonlySet<string>; persons: ReadonlySet<string> } {
    let lineage = this.lineages.get(deviceId);
    if (!lineage) {
      const { owners, enrolments, nominations } = this.facts;
      const devices = new Set([deviceId]);
      const persons = new Set<string>();
      for (const id of devices) {
        for (const g of enrolments.get(id) ?? []) devices.add(g.deviceId);
        const memberId = owners.get(id);
        if (memberId === undefined || persons.has(memberId)) continue;
        persons.add(memberId);
        for (const n of nominations.get(memberId) ?? []) devices.add(n.deviceId);
      }
      this.lineages.set(deviceId, (lineage = { devices, persons }));
    }
    return lineage;
  }
  /** Ce retrait vise-t-il l'auteur de ce lot, ou quelqu'un dont il tient sa place ? Sinon, il n'y change rien. */
  private concerns(r: Removal, lot: OpRef): boolean {
    const { devices, persons } = this.lineageOf(lot.deviceId);
    return r.device === null ? persons.has(r.target) : devices.has(r.device);
  }
  /** Ceux de ces retraits, rangés par personne visée, qui peuvent changer quelque chose à ce lot. */
  touching(byTarget: ReadonlyMap<string, readonly Removal[]>, lot: OpRef): readonly Removal[] {
    return [...this.lineageOf(lot.deviceId).persons].flatMap((id) => (byTarget.get(id) ?? []).filter((r) => this.concerns(r, lot)));
  }

  /**
   * Le premier retrait ôte-t-il à l'auteur du second ce qu'il fallait pour l'écrire ? `straight` : il vise cet auteur. `through` : il vise ceux dont
   * viennent l'ordinateur ou le rang de cet auteur, seul ou avec d'autres retraits de la même personne.
   */
  hits(a: Removal, b: Removal): 'straight' | 'through' | null {
    if (!this.concerns(a, b)) return null;
    const known = this.known.get(a) ?? new Map<unknown, 'straight' | 'through' | null>();
    this.known.set(a, known);
    const at = placeOf(b);
    let how = known.get(at);
    if (how === undefined) known.set(at, (how = this.judge(a, b, this.byAuthor.get(a.author) ?? [])));
    return how;
  }
  private judge(a: Removal, b: Removal, others: readonly Removal[]): 'straight' | 'through' | null {
    if (this.aims(a, b)) return 'straight';
    return this.ends([cutOf(a)], b, needsRank(a, b)) || this.enders(others, b, needsRank(a, b)).includes(a) ? 'through' : null;
  }
  private aims(a: Removal, b: Removal): boolean {
    if (a.target !== b.author || (a.device !== null && a.device !== b.deviceId) || sees(a.seen, b)) return false;
    return !a.demotes || (needsRank(a, b) && !this.namedFor(a.target, b).some((n) => restores(n, a, b)));
  }
  /** L'auteur de ce retrait savait-il d'où lui venait le droit de l'écrire, jusqu'au créateur ? Qui l'écrit avant d'être nommé ne décide de rien. */
  isEntitled(r: Removal): boolean {
    const { owners, enrolments, founder } = this.facts;
    const knew = ({ lot, asAdmin }: Step): Step[][] | null => {
      const memberId = owners.get(lot.deviceId);
      if (memberId === undefined) return null;
      const entries = enrolments.get(lot.deviceId) ?? [];
      const needs = entries.length === 0 ? [] : [entries.filter((g) => sees(r.seen, g)).map((g) => ({ lot: g, asAdmin: g.author !== memberId }))];
      // Une nomination dont l'auteur connaissait la fin ne lui donne plus rien : celle qui la suivait, et qu'il ignorait, non plus. Ce que la personne avait écrit avant tient.
      const undone = (this.counted.get(memberId) ?? []).filter(({ removal: d }) => d.demotes && sees(r.seen, d));
      if (asAdmin && memberId !== founder) needs.push(this.namedFor(memberId, lot).filter((n) => sees(r.seen, n) && undone.every(({ removal: d }) => lot.seq <= (d.seen[lot.deviceId] ?? 0) || n.stamp > d.stamp)).map((n) => ({ lot: n, asAdmin: true })));
      return needs;
    };
    // On ne retire que quelqu'un dont on a reçu l'entrée : dire l'ignorer, c'est taire ce qui a suivi.
    const entries = this.facts.members.get(r.target);
    if (entries === undefined || !knewOf(r.seen, entries)) return isOwn(r);
    return isOwn(r) || stands({ lot: r, asAdmin: true }, knew);
  }
  /** Nominations qui valent pour ce lot. */
  private namedFor(memberId: string, lot: OpRef): readonly Grant[] {
    return (this.facts.nominations.get(memberId) ?? []).filter((n) => lot.seq > (n.seen[lot.deviceId] ?? 0));
  }
  /**
   * Ces retraits, ensemble et avec ceux qui comptent déjà, écartent-ils ce lot ? `asAdmin` : ou le rang de son auteur. `inDoubt` : aucun n'est encore retenu,
   * et aucun n'en efface donc un autre.
   */
  ends(among: readonly Cut[] | Cuts, lot: Step['lot'], asAdmin: boolean, inDoubt = false): boolean {
    const cuts = among instanceof Map ? (among as Cuts) : cutsOf(among as readonly Cut[]);
    if (cuts.size === 0) return false;
    const { owners, enrolments, founder } = this.facts;
    // Une démission que son auteur a lui-même annulée ne survit jamais sans la nomination qui l'a suivie.
    const isTakenBack = (d: Removal): boolean => (this.facts.nominations.get(d.target) ?? []).some((n) => n.author === d.author && sees(n.seen, d));
    const isCut = (d: Removal): boolean => (!inDoubt || isTakenBack(d)) && (cuts.get(d.author) ?? []).some(({ removal: r, reach }) => !r.demotes && (r.device === null || r.device === d.deviceId) && d.seq > (reach[d.deviceId] ?? 0));
    const needs = ({ lot: at, asAdmin: decides }: Step): Step[][] | null => {
      const memberId = owners.get(at.deviceId);
      // Une fin de nomination que ces retraits effacent n'écarte plus personne : la nomination qui l'a suivie tombe avec elle, celle d'avant reste.
      const all = memberId === undefined ? [] : [...(cuts.get(memberId) ?? []), ...(this.counted.get(memberId) ?? [])].filter(({ removal: d }) => !d.demotes || !isCut(d));
      const against = all.filter(({ removal: r, reach }) => (r.device === null || r.device === at.deviceId) && at.seq > (reach[at.deviceId] ?? 0)).map(({ removal }) => removal);
      if (against.some((r) => !r.demotes)) return null;
      const entries = enrolments.get(at.deviceId) ?? [];
      const steps = entries.length === 0 ? [] : [entries.map((g) => ({ lot: g, asAdmin: g.author !== memberId }))];
      if (!decides || memberId === undefined || memberId === founder) return steps;
      const named = this.namedFor(memberId, at);
      if (named.length === 0) return against.length > 0 ? null : steps;
      return [...steps, named.filter((n) => against.every((r) => restores(n, r, at))).map((n) => ({ lot: n, asAdmin: true }))];
    };
    return !stands({ lot, asAdmin }, needs);
  }
  /** Ceux de ces retraits qu'il faut réunir pour écarter ce lot ; aucun : ils n'y suffisent pas. */
  enders(among: readonly Removal[], lot: OpRef, asAdmin: boolean, inDoubt = false): readonly Removal[] {
    const useful = among.filter((r) => this.concerns(r, lot));
    if (!this.ends(useful.map(cutOf), lot, asAdmin, inDoubt)) return [];
    let needed = useful.sort((a, b) => (a.deviceId === b.deviceId ? b.seq - a.seq : a.deviceId < b.deviceId ? -1 : 1));
    for (const r of needed) {
      const without = needed.filter((o) => o !== r);
      if (this.ends(without.map(cutOf), lot, asAdmin, inDoubt)) needed = without;
    }
    return needed;
  }
  /** Parmi les ordinateurs d'une personne : ceux qu'elle a inscrits elle-même, à partir de ceux-là, et ceux dont l'inscription convient. */
  devicesOf(memberId: string, from: ReadonlySet<string>, fits: (g: Grant) => boolean): ReadonlySet<string> {
    const { enrolments } = this.facts;
    const theirs = this.devices.get(memberId) ?? [];
    const counting = new Set(from);
    for (let size = -1; size !== counting.size; ) {
      size = counting.size;
      for (const id of theirs) {
        const entries = enrolments.get(id) ?? [];
        if (entries.length === 0 || entries.some((g) => counting.has(g.deviceId) || fits(g))) counting.add(id);
        // Un autre ordinateur de la personne a pu redonner sa fiche après coup : seul compte celui dont il vient sans aucun doute.
        if (counting.has(id) && entries.every((g) => g.author === memberId)) for (const g of entries) counting.add(g.deviceId);
      }
    }
    return counting;
  }
  /** Ce que l'auteur d'un retrait avait reçu sur tous ses ordinateurs, sauf ce qui a suivi ce retrait. */
  private allSeenBy(r: Removal): TeamSeen {
    let all = this.seenBy.get(r);
    if (!all) {
      const lots = [...this.devicesOf(r.author, new Set([r.deviceId]), (g) => sees(r.seen, g))].flatMap((id) => this.facts.lots.get(id) ?? []);
      this.seenBy.set(r, (all = union([r.seen, ...lots.filter((lot) => !sees(lot.seen, r)).map((lot) => lot.seen)])));
    }
    return all;
  }
  /**
   * Deux retraits de la même personne, dont chacun ôte à l'autre ce qu'elle avait donné sur deux ordinateurs différents : celui qui garde le plus de ce
   * qu'elle a écrit sur le plus ancien l'emporte. Sinon, un vieil ordinateur rallumé suffirait à nommer un complice qui efface toute l'équipe.
   */
  private keepsLess(a: Removal, b: Removal): boolean {
    const depth = (id: string): number => {
      const met = new Set([id]);
      let level = [id];
      for (let far = 0; level.length > 0; far += 1) {
        const entries = level.map((d) => this.facts.enrolments.get(d) ?? []);
        if (entries.some((e) => e.length === 0)) return far;
        level = [...new Set(entries.flatMap((e) => e.map((g) => g.deviceId)))].filter((d) => !met.has(d));
        for (const d of level) met.add(d);
      }
      return Infinity;
    };
    const theirs = [...this.facts.owners].filter(([, id]) => id === a.target).map(([id]) => ({ id, depth: depth(id), stamp: this.facts.enrolments.get(id)?.[0]?.stamp ?? '' }));
    theirs.sort((x, y) => (x.depth === y.depth ? 0 : x.depth - y.depth) || (x.stamp < y.stamp ? -1 : x.stamp > y.stamp ? 1 : x.id < y.id ? -1 : 1));
    const first = theirs.find(({ id }) => (a.seen[id] ?? 0) !== (b.seen[id] ?? 0));
    return first !== undefined && (a.seen[first.id] ?? 0) < (b.seen[first.id] ?? 0);
  }
  /**
   * `a` conteste-t-il `b` ? Qui tient son rang de la personne retirée ne peut pas contester ce retrait à sa place, sauf si l'auteur de ce retrait le
   * connaissait déjà comme administrateur, même renommé depuis.
   */
  strikes(a: Removal, b: Removal, hits = (x: Removal, y: Removal): 'straight' | 'through' | null => this.hits(x, y)): boolean {
    // Deux ordinateurs d'une personne qui se retirent l'un l'autre sortent tous les deux.
    if (a === b || (isOwn(a) && isOwn(b) && a.author === b.author)) return false;
    const how = hits(a, b);
    if (how === null || isOwn(a) || hits(b, a) !== 'through') return how !== null;
    if (how === 'straight') return !this.ends([{ removal: b, reach: this.allSeenBy(b) }], a, needsRank(b, a) && !this.isAdminIn(b.seen, a.author));
    return a.target !== b.target || !this.keepsLess(a, b);
  }
  /** Parmi ces retraits, à les supposer seuls au monde, ceux qui valent sans discussion. `asked` : ceux dont on veut le savoir. */
  standing(among: ReadonlySet<Removal>, asked: Iterable<Removal> = among): ReadonlySet<Removal> {
    let groups = this.groups.get(among);
    if (!groups) this.groups.set(among, (groups = { byAuthor: groupBy(among, (r) => r.author), byTarget: groupBy(among, (r) => r.target) }));
    const { byAuthor, byTarget } = groups;
    const standing = new Set<Removal>();
    const fallen = new Set<Removal>();
    const alone = (x: Removal, y: Removal): 'straight' | 'through' | null => (this.concerns(x, y) ? this.judge(x, y, byAuthor.get(x.author)!) : null);
    const against = new Map<Removal, readonly Removal[]>();
    const list = new Set(asked);
    for (const r of list) {
      against.set(r, this.touching(byTarget, r).filter((o) => this.strikes(o, r, alone)));
      for (const o of against.get(r)!) list.add(o);
    }
    for (let again = true; again; ) {
      again = false;
      for (const r of list) {
        if (standing.has(r) || fallen.has(r)) continue;
        const left = against.get(r)!.filter((o) => !fallen.has(o));
        if (left.some((o) => standing.has(o))) fallen.add(r);
        else if (left.length === 0) standing.add(r);
        else continue;
        again = true;
      }
    }
    return standing;
  }
  /**
   * Retraits **acquis** : plus de la moitié des personnes que connaissait leur auteur les ont reçus avant tout ce qui les conteste. Ce cercle vient du seul
   * lot qui retire, et la place de chaque témoignage est fixée : rien de ce qu'écrit ensuite la personne retirée, quoi qu'elle dise ignorer, n'y change
   * rien. Si l'autre côté semble acquis aussi, ceux que l'un des deux aurait fait entrer après sa sortie ne comptent pas. Un tiers administrateur qui
   * tranche en connaissant les deux retraits, ou la plupart des administrateurs s'ils disent le contraire, passent avant : le litige se règle alors comme les autres.
   */
  established(live: readonly Removal[]): readonly Removal[] {
    const every = this.firsts(live);
    const byTarget = groupBy(every, (r) => r.target);
    const contesters = remember((r) => this.touching(byTarget, r).filter((c) => c !== r && this.hits(c, r) !== null), placeOf);
    // Nul ne témoigne pour rester : la voix d'une personne que vise un retrait contraire ne compte pas.
    const aimedBy = remember((r) => new Set(contesters(r).map((c) => c.target)), placeOf);
    const contested = remember((r) => [...groupBy(contesters(r), lotOf).values()].map(([c]) => c!), placeOf);
    /** Ce que disent les gens que connaissait l'auteur de ce retrait. `within` : dans ces seuls lots. */
    const voicesOf = (r: Removal, within: TeamSeen | null): readonly { id: string; entries: readonly OpRef[] | null; isAdmin: boolean; isFor: boolean; isAgainst: boolean }[] =>
      [...this.facts.members]
        .filter(([id, entries]) => id !== r.author && !aimedBy(r).has(id) && knewOf(r.seen, entries) && !this.wasOut(id, r.seen))
        .map(([id, entries]) => {
          const lots = [...this.devicesOf(id, new Set(), (g) => sees(r.seen, g))].flatMap((d) => this.facts.lots.get(d) ?? []).filter((l) => within === null || sees(within, l));
          const sawAgainst = (lot: { seen: TeamSeen }): boolean => contested(r).some((c) => sees(lot.seen, c));
          const [first, other] = [lots.some((l) => sees(l.seen, r) && !sawAgainst(l)), lots.some((l) => !sees(l.seen, r) && sawAgainst(l))];
          return { id, entries: entries?.filter((e) => sees(r.seen, e)) ?? null, isAdmin: this.isAdminIn(r.seen, id), isFor: first && !other, isAgainst: other && !first };
        });
    const voices = remember((r) => voicesOf(r, null), placeOf);
    /** La plupart des gens en place ont reçu ce retrait d'abord. `other` : sans ceux que celui-là aurait empêchés d'entrer. */
    const isHeard = (r: Removal, { other = null, within = null }: { other?: Removal | null; within?: TeamSeen | null }): boolean => {
      const said = (within === null ? voices(r) : voicesOf(r, within)).filter(({ id, entries }) => id !== r.target && (entries === null || other === null || entries.some((e) => !this.ends([cutOf(other)], e, true))));
      const admins = said.filter((p) => p.isAdmin);
      return said.filter((p) => p.isFor).length * 2 > said.length && admins.filter((p) => p.isAgainst).length * 2 <= admins.length;
    };
    const liveAt = groupBy(live, (v) => v.target);
    const isRuled = (r: Removal): boolean =>
      (liveAt.get(r.author) ?? []).some((v) => v.author !== r.target && !isOwn(v) && this.isAdminIn(r.seen, v.author) && sees(v.seen, r) && contesters(r).some((c) => c.author !== v.author && sees(v.seen, c) && this.crosses(c, r)) && !isHeard(r, { within: v.seen }));
    // Un retrait que rien ne conteste se compte sans cela, et ce qu'il écarte n'est pas acquis.
    const heard = every.filter((r) => !isOwn(r) && contesters(r).length > 0 && contesters(r).every((c) => isOwn(c) || contesters(c).length > 0) && isHeard(r, {}));
    const sure = new Set(heard);
    return heard.filter((r) => contesters(r).every((c) => !sure.has(c) || (isHeard(r, { other: c }) && !isHeard(c, { other: r }))) && !isRuled(r));
  }
  /** Déjà sortie, d'après ces lots. */
  private wasOut(memberId: string, seen: TeamSeen): boolean {
    return (this.counted.get(memberId) ?? []).some(({ removal: r }) => r.device === null && !r.demotes && sees(seen, r));
  }
  private isAdminIn(seen: TeamSeen, memberId: string): boolean {
    return memberId === this.facts.founder || (this.facts.nominations.get(memberId) ?? []).some((n) => sees(seen, n));
  }
  /** Pour qui a reçu ces lots, cette fin de nomination a été suivie d'une nomination qui la connaissait. */
  isUndoneFor(r: Removal, seen: TeamSeen): boolean {
    return r.demotes && (this.facts.nominations.get(r.target) ?? []).some((n) => sees(seen, n) && sees(n.seen, r));
  }
  /** Deux retraits croisés : chacun vise l'auteur de l'autre, et aucun ne l'avait lu. */
  crosses(a: Removal, b: Removal): boolean {
    return this.hits(a, b) === 'straight' && this.hits(b, a) === 'straight';
  }
}

/** Un litige, et de quoi le régler. `core` : les retraits qui se répondent. */
class Dispute {
  readonly parties: ReadonlySet<string>;
  /** Personnes visées, et auteurs. */
  readonly persons: ReadonlySet<string>;
  /** Personnes sorties, une fois le litige réglé. */
  outs: ReadonlySet<string> = new Set();
  /** Ce qu'avait reçu l'auteur de chaque retrait, par ordinateur : une personne a deux côtés si l'un de ses ordinateurs est volé, ou inscrit à son insu. */
  private readonly reach = new Map<string, TeamSeen>();
  private readonly before = new Map<string, TeamSeen>();
  private readonly fresh = new Map<Removal, boolean>();
  private readonly people: readonly string[];
  private readonly admins: readonly string[];
  private readonly circle: ReadonlySet<Removal>;
  private readonly isLotHeld: (r: Removal) => boolean;

  constructor(
    private readonly reading: Reading,
    readonly core: readonly Removal[],
    private readonly live: readonly Removal[],
    private readonly counted: readonly Removal[],
    private readonly isEcho: (r: Removal) => boolean,
  ) {
    const { facts } = reading;
    this.circle = new Set(core);
    let cuts: Cuts | null = null;
    this.isLotHeld = remember((r) => reading.ends((cuts ??= cutsOf(core.map((c) => this.cutOf(c)))), r, true, true), lotOf);
    this.parties = new Set(core.map((r) => r.target));
    this.persons = new Set(core.flatMap((r) => [r.target, r.author]));
    const sides = [...groupBy(core, (r) => r.deviceId)];
    for (const [deviceId, own] of sides) this.reach.set(deviceId, this.reachOf(own, () => false));
    const someone = (r: Removal): boolean => [...this.reach.values()].some((reach) => sees(reach, r));
    // Renommé pendant le litige, à l'insu de l'un des côtés : on n'en est pas juge.
    const gone = new Set(counted.filter((r) => r.device === null && someone(r) && !this.isUndone(r, (n) => this.isCommon(n))).map((r) => (r.demotes ? `${r.target} *` : r.target)));
    const present = (): string[] => [...facts.members].filter(([id, added]) => !this.persons.has(id) && !gone.has(id) && (added === null || added.some((e) => this.isCommon(e)))).map(([id]) => id);
    // Un autre ordinateur de l'auteur, que celui-ci dit ne pas connaître : la plupart des gens en place le connaissaient-ils avant le litige ?
    const before = present().map((id) => this.lotsOf(id).filter((lot) => !core.some((r) => sees(lot.seen, r))));
    const isNoted = (g: Grant): boolean => before.filter((lots) => lots.some((lot) => sees(lot.seen, g))).length * 2 > before.length;
    const reaches = sides.map(([deviceId, own]) => [deviceId, this.reachOf(own, isNoted)] as const);
    for (const [deviceId, reach] of reaches) this.reach.set(deviceId, reach);
    this.people = present();
    this.admins = this.people.filter((id) => !gone.has(`${id} *`) && this.wasAdmin(id));
  }

  /**
   * Ce qu'une personne avait reçu quand elle a écrit son retrait, sur tous ses ordinateurs : l'un d'eux, resté éteint depuis le premier jour, ferait sinon
   * croire qu'elle ne connaissait personne. Ce qu'elle a écrit après ne dit rien, et un ordinateur inscrit à son nom sans qu'elle le sache non plus.
   */
  private reachOf(own: readonly Removal[], isNoted: (g: Grant) => boolean): TeamSeen {
    const memberId = own[0]!.author;
    const devices = this.reading.devicesOf(memberId, new Set(own.map((r) => r.deviceId)), (g) => own.some((r) => sees(r.seen, g)) || isNoted(g));
    // Souvent les mêmes ordinateurs d'un retrait à l'autre : on ne relit leurs lots qu'une fois.
    const same = JSON.stringify([...devices].sort());
    let reach = this.before.get(same);
    if (!reach) this.before.set(same, (reach = union([...devices].map((id) => this.beforeOwn(memberId, id)))));
    return reach;
  }
  /** Ce qu'avait reçu cet ordinateur avant que sa personne n'écrive l'un des retraits du litige. */
  private beforeOwn(memberId: string, deviceId: string): TeamSeen {
    const at = JSON.stringify([memberId, deviceId, 0]);
    let seen = this.before.get(at);
    if (!seen) {
      const own = this.core.filter((r) => r.author === memberId);
      const lots = (this.reading.facts.lots.get(deviceId) ?? []).filter((lot) => !own.some((r) => !sameLot(r, lot) && sees(lot.seen, r)));
      this.before.set(at, (seen = union(lots.map((lot) => lot.seen))));
    }
    return seen;
  }
  private cutOf(r: Removal): Cut {
    return { removal: r, reach: this.reach.get(r.deviceId)! };
  }
  /** Reçu par toutes les personnes qui ont écrit un retrait du litige. */
  private isCommon(ref: OpRef): boolean {
    return [...this.reach.values()].every((reach) => sees(reach, ref));
  }
  private wasAdmin(memberId: string): boolean {
    const { founder, nominations } = this.reading.facts;
    return memberId === founder || (nominations.get(memberId) ?? []).some((n) => this.isCommon(n));
  }

  /** Ce retrait est l'un de ceux qui se répondent. */
  has(r: Removal): boolean {
    return this.circle.has(r);
  }
  /** Ce retrait vise l'une des personnes en cause, pour ce qui est en litige. */
  isAbout(r: Removal): boolean {
    return this.parties.has(r.target) && (r.device === null || this.core.some((c) => c.deviceId === r.device || (c.target === r.target && c.device === r.device)));
  }
  /** Voix des administrateurs extérieurs, celles que leur auteur a données de lui-même. */
  private get votes(): readonly Removal[] {
    return [...this.live, ...this.counted].filter((r) => !this.persons.has(r.author) && this.isAbout(r) && !this.isEcho(r) && !this.isUndone(r));
  }

  /**
   * Personnes que le litige fait sortir ; aucune : il reste ouvert. `within` : d'après ces seuls lots, tel que le voyait quelqu'un. `by` : voix à retenir.
   */
  settle(within: TeamSeen | null = null): { outs: ReadonlySet<string>; by: readonly Removal[] } {
    const isKnown = (r: OpRef): boolean => within === null || sees(within, r);
    const core = this.core.filter(isKnown);
    if (core.length < this.core.length && !core.some((a) => core.some((b) => this.reading.crosses(a, b)))) return { outs: new Set(), by: [] };
    const known = this.votes.filter(isKnown);
    // Une voix donnée une fois le litige réglé est un geste de plus, qui n'y revient pas. Si le litige n'est en fait pas réglé, elle compte.
    const settled = this.weigh(core, known.filter((r) => !this.isFresh(r)), isKnown);
    return settled.outs.size > 0 ? settled : this.weigh(core, known, isKnown);
  }
  private weigh(core: readonly Removal[], votes: readonly Removal[], isKnown: (r: OpRef) => boolean): { outs: ReadonlySet<string>; by: readonly Removal[] } {
    const attested = this.attested(isKnown);
    const admins = new Set(this.admins);
    const speaking = votes.length === 0 ? new Set<string>() : this.speaking(attested);
    const theirs = votes.filter((r) => admins.has(r.author) && speaking.has(r.deviceId));
    const free = theirs.filter((r) => !this.isDismissed(r.author, r, attested, true));
    const first = this.most(free);
    if (first !== null) return { outs: new Set([first]), by: free.filter((r) => r.target === first) };
    for (const asAdmin of [true, false]) {
      // Un muet compte dans le total, sauf si l'on sait déjà qu'il n'était plus là.
      const jury = (asAdmin ? this.admins : this.people)
        .map((id) => ({ id, against: this.testimony(id, core, isKnown, (lot) => this.isDismissed(id, lot, attested, asAdmin)) }))
        .filter(({ id, against }) => against.size > 0 || !this.isDismissed(id, null, attested, asAdmin));
      const outs = [...this.parties].filter((p) => jury.filter(({ against }) => against.has(p)).length * 2 > jury.length);
      if (outs.length > 0) return { outs: new Set(outs), by: [] };
    }
    // Écarter l'un de ses propres ordinateurs n'est pas une voix contre soi.
    const all = [...theirs, ...core.filter((r) => !isOwn(r) && this.isKnownToOthers(r))];
    // Une issue qui ne tient qu'à la voix d'une personne que d'autres savaient démise n'en est pas une.
    const most = this.most(all);
    const last = most !== null && this.most(all.filter((v) => !this.isDoubtful(v))) === most ? most : null;
    return last === null ? { outs: new Set(), by: [] } : { outs: new Set([last]), by: theirs.filter((r) => r.target === last) };
  }
  /** Un autre auteur du litige savait celui-ci démis, et ne l'a pas su renommé. */
  private isDoubtful(r: Removal): boolean {
    const named = this.reading.facts.nominations.get(r.author) ?? [];
    // Contestée après coup, une démission que tous les côtés connaissaient n'est plus comptée : elle rend la voix douteuse quand même.
    const demotions = [...this.counted, ...this.live.filter((d) => this.isCommon(d))].filter((d) => d.demotes && d.target === r.author);
    const isDemotedIn = (reach: TeamSeen): boolean => demotions.some((d) => sees(reach, d) && !named.some((n) => sees(reach, n) && sees(n.seen, d)));
    return [...this.reach].some(([deviceId, reach]) => deviceId !== r.deviceId && isDemotedIn(reach));
  }
  /** Démise, puis nommée de nouveau par quelqu'un qui le savait : la vieille démission n'est plus une voix. */
  private isUndone(r: Removal, fits: (n: Grant) => boolean = () => true): boolean {
    return r.demotes && (this.reading.facts.nominations.get(r.target) ?? []).some((n) => n.author !== r.target && sees(n.seen, r) && fits(n));
  }
  /** La personne que visent le plus d'administrateurs, si elle est seule dans ce cas. */
  private most(votes: readonly Removal[]): string | null {
    const [first, second] = [...groupBy(votes, (r) => r.target)].map(([id, against]) => ({ id, n: new Set(against.map((r) => r.author)).size })).sort((a, b) => b.n - a.n);
    return first && first.n > (second?.n ?? 0) ? first.id : null;
  }
  /** Les autres auteurs du litige connaissaient cette personne comme administrateur : un complice nommé en cachette n'a pas de voix. */
  private isKnownToOthers(r: Removal): boolean {
    const { founder, nominations } = this.reading.facts;
    const others = [...this.reach].filter(([deviceId]) => deviceId !== r.deviceId).map(([, reach]) => reach);
    return r.author === founder || (nominations.get(r.author) ?? []).some((n) => others.every((reach) => sees(reach, n)));
  }
  /** Pour chaque retrait, les gens en place qui l'ont reçu avant tout ce qui le conteste. */
  private attested(isKnown: (r: OpRef) => boolean): ReadonlyMap<Removal, ReadonlySet<string>> {
    const lots = this.people.map((id) => [id, this.lotsOf(id).filter(isKnown)] as const);
    const found = new Map<Removal, ReadonlySet<string>>();
    const live = this.reading.firsts(this.live);
    const byTarget = groupBy(live, (r) => r.target);
    const witnesses = remember((r) => {
      const against = [...groupBy(this.reading.touching(byTarget, r).filter((c) => this.reading.hits(c, r) !== null), lotOf).values()].map(([c]) => c!);
      const sawAgainst = (l: { seen: TeamSeen }): boolean => against.some((c) => sees(l.seen, c));
      return new Set(lots.filter(([, own]) => own.some((l) => sees(l.seen, r) && !sawAgainst(l)) && !own.some((l) => !sees(l.seen, r) && sawAgainst(l))).map(([id]) => id));
    }, placeOf);
    for (const r of live) if (isKnown(r)) found.set(r, witnesses(r));
    return found;
  }
  /**
   * Cette personne avait été écartée, et la plupart des autres l'avaient reçu avant tout ce qui conteste ce retrait : ce qu'elle écrit depuis n'est plus la
   * voix, ni le témoignage, de quelqu'un d'extérieur. Qui n'écarte ses juges qu'après coup, ou en secret, ne les fait pas taire.
   * `lot` : ce qu'elle a écrit ; `null` : elle n'a rien dit.
   */
  private isDismissed(memberId: string, lot: OpRef | null, attested: ReadonlyMap<Removal, ReadonlySet<string>>, asAdmin: boolean): boolean {
    const others = this.people.filter((id) => id !== memberId).length;
    const known = [...attested].filter(([r, by]) => (lot === null || !sameLot(r, lot)) && (by.size - (by.has(memberId) ? 1 : 0)) * 2 > others).map(([r]) => r);
    return lot ? this.reading.ends(known.map(cutOf), lot, asAdmin) : known.some((r) => r.target === memberId && r.device === null && (asAdmin || !r.demotes));
  }
  /** Ordinateurs qui parlent pour leur personne, administrateur. Un autre administrateur, hors du litige, a pu lui en inscrire un depuis. */
  private speaking(attested: ReadonlyMap<Removal, ReadonlySet<string>>): ReadonlySet<string> {
    const speaking = new Set<string>();
    const fits = (g: Grant): boolean => this.isCommon(g) || (speaking.has(g.deviceId) && this.admins.includes(g.author) && !this.isDismissed(g.author, g, attested, true));
    for (let size = -1; size !== speaking.size; ) {
      size = speaking.size;
      for (const id of this.admins) for (const deviceId of this.reading.devicesOf(id, new Set(), fits)) speaking.add(deviceId);
    }
    return speaking;
  }
  /** Lots d'une personne. Un ordinateur inscrit par un autre sans que toutes les personnes en cause le sachent ne parle pas pour elle. */
  private lotsOf(memberId: string): readonly (OpRef & { seen: TeamSeen })[] {
    return [...this.reading.devicesOf(memberId, new Set(), (g) => this.isCommon(g))].flatMap((id) => this.reading.facts.lots.get(id) ?? []);
  }
  /**
   * Qui cette personne a vu retirer en premier : pour chacun de ses ordinateurs, le premier lot qui cite un retrait du litige. S'il en cite deux qui se
   * croisent, il ne dit rien ; deux ordinateurs qui se contredisent non plus.
   */
  private testimony(memberId: string, core: readonly Removal[], isKnown: (r: OpRef) => boolean, isDismissed: (lot: OpRef) => boolean): ReadonlySet<string> {
    const cited = new Set<Removal>();
    for (const lots of groupBy(this.lotsOf(memberId), (lot) => lot.deviceId).values()) {
      const first = lots.find((lot) => isKnown(lot) && core.some((r) => sees(lot.seen, r)));
      if (first && !isDismissed(first)) for (const r of core) if (sees(first.seen, r)) cited.add(r);
    }
    return new Set([...this.reading.standing(cited)].map((r) => r.target));
  }

  /** L'auteur de ce retrait savait le litige réglé, et la personne qu'il vise lavée : il décide autre chose. */
  isFresh(r: Removal): boolean {
    let fresh = this.fresh.get(r);
    if (fresh === undefined) {
      const { [r.deviceId]: own = 1, ...others } = r.seen;
      const seen = { ...others, [r.deviceId]: own - 1 };
      const { outs } = this.settle(seen);
      fresh = outs.size > 0 && !outs.has(r.target);
      this.fresh.set(r, fresh);
    }
    return fresh;
  }

  /** Une voix perdue : le litige a gardé la personne qu'elle visait. */
  isLost(r: Removal): boolean {
    return this.parties.has(r.target) && !this.outs.has(r.target) && !this.persons.has(r.author) && !this.isFresh(r);
  }
  /** Ce que le litige suspend tant qu'il est ouvert. */
  isHeld(r: Removal): boolean {
    return this.isLotHeld(r);
  }
  get holds(): readonly Hold[] {
    return this.core.map((r) => ({ target: r.target, device: r.device, reach: this.cutOf(r).reach }));
  }
  view(): OpenDispute {
    // Déjà sortie par ailleurs : il ne reste à choisir que pour les autres.
    const gone = new Set(this.counted.filter((r) => r.device === null && !r.demotes).map((r) => r.target));
    return { removals: this.core, parties: [...this.parties].filter((id) => !gone.has(id)).sort(), voters: this.admins };
  }
}

/** Groupes de retraits qui se répondent en rond (Tarjan, sans récursion : la file peut être longue). */
function circles(nodes: readonly Removal[], next: (r: Removal) => readonly Removal[]): Removal[][] {
  const index = new Map<Removal, number>();
  const low = new Map<Removal, number>();
  const open = new Set<Removal>();
  const stack: Removal[] = [];
  const found: Removal[][] = [];
  const enter = (r: Removal): { r: Removal; left: Removal[] } => {
    index.set(r, index.size);
    low.set(r, index.get(r)!);
    open.add(r);
    stack.push(r);
    return { r, left: [...next(r)] };
  };
  const lower = (r: Removal, to: number): void => void low.set(r, Math.min(low.get(r)!, to));
  for (const start of nodes) {
    const path = index.has(start) ? [] : [enter(start)];
    while (path.length > 0) {
      const { r, left } = path.at(-1)!;
      const to = left.pop();
      if (to !== undefined) {
        if (!index.has(to)) path.push(enter(to));
        else if (open.has(to)) lower(r, low.get(to)!);
        continue;
      }
      path.pop();
      if (path.length > 0) lower(path.at(-1)!.r, low.get(r)!);
      if (low.get(r) !== index.get(r)) continue;
      const circle = stack.splice(stack.lastIndexOf(r));
      for (const one of circle) open.delete(one);
      if (circle.length > 1) found.push(circle);
    }
  }
  return found;
}

/**
 * Retraits qui comptent. `read` : l'équipe quand ceux-là, et eux seuls, sont appliqués. Chaque tour retient ceux que rien ne conteste, ou règle les
 * litiges qui ne dépendent d'aucun autre, puis relit l'équipe : le résultat ne dépend pas de l'ordre où les retraits sont donnés.
 */
export function settleRemovals(read: (counted: ReadonlyMap<TeamAct, Removal>) => TeamFacts): Settlement {
  const counted = new Map<TeamAct, Removal>();
  /** Les mêmes, un seul par retrait répété dans un lot. */
  const applied = new Set<Removal>();
  const settled: Dispute[] = [];
  const open: Dispute[] = [];
  const aside = new Set<TeamAct>();
  /** Retraits qu'un litige ouvert suspend : ce qu'ils contestent attend avec eux. */
  const suspended = new Set<Removal>();
  let blocked: readonly Removal[] = [];
  let facts = read(counted);
  let withEchoes = false;
  for (;;) {
    // Le même retrait, répété dans un lot, n'est jugé qu'une fois.
    const twins = groupBy(facts.removals, actOf);
    const waiting = [...twins.values()].map(([r]) => r!).filter((r) => !counted.has(r.act) && !aside.has(r.act));
    const reading = new Reading(facts, [...applied], waiting);
    const count = (list: readonly Removal[]): void => {
      for (const r of list.filter((one) => !counted.has(one.act))) {
        applied.add(r);
        for (const same of twins.get(actOf(r)) ?? [r]) counted.set(same.act, same);
      }
    };
    const live = waiting.filter((r) => reading.isEntitled(r));
    if (live.length === 0) break;
    const established = reading.established(live);
    if (established.length > 0) {
      count(established);
      withEchoes = false;
      facts = read(counted);
      continue;
    }
    const every = [...applied, ...live];
    const everyAt = groupBy(every, (f) => f.target);
    const isRead = (f: Removal, r: Removal): boolean => !sameLot(f, r) && sees(r.seen, f);
    const readBy = remember((r) => new Set(reading.firsts(every.filter((f) => isRead(f, r)))), lotOf);
    /** Écrit par un ordinateur pour qui la personne était déjà sortie sans discussion : il complète un retrait, il ne donne pas de voix. */
    const echoes = new Set(
      live.filter((r) => {
        // Qui a lu les deux retraits croisés choisit, quoi qu'aient dit d'autres avant lui.
        const read = everyAt.get(r.target)!.filter((a) => a.author !== r.author && isRead(a, r));
        if (read.some((a) => (everyAt.get(a.author) ?? []).some((b) => b.author === r.target && b.author !== r.author && isRead(b, r) && reading.crosses(a, b)))) return false;
        const same = reading.firsts(everyAt.get(r.target)!.filter((f) => (f.device === null || f.device === r.device) && (!f.demotes || r.demotes) && isRead(f, r) && !reading.isUndoneFor(f, r.seen)));
        if (same.length === 0) return false;
        const standing = reading.standing(readBy(r), same);
        return same.some((f) => standing.has(f));
      }),
    );
    const lost = new Set(live.filter((r) => settled.some((d) => d.isLost(r))));
    const nodes = reading.firsts(live.filter((r) => !lost.has(r) && (withEchoes || !echoes.has(r))));
    const faceOf = (author: string, target: string): string => JSON.stringify([author, target]);
    const byFace = groupBy(nodes, (r) => faceOf(r.author, r.target));
    const pairs = groupBy(nodes.flatMap((a) => (byFace.get(faceOf(a.target, a.author)) ?? []).filter((b) => reading.crosses(a, b)).map((b) => ({ a, b }))), ({ a }) => a.target);
    /** Écrit en connaissant deux retraits croisés, par quelqu'un d'autre : les personnes en cause ne peuvent plus l'y entraîner après coup. */
    const ruledBy = (r: Removal): ReadonlySet<string> =>
      new Set((pairs.get(r.target) ?? []).filter(({ a, b }) => a.author !== r.author && b.author !== r.author && sees(r.seen, a) && sees(r.seen, b)).flatMap(({ a, b }) => [a.author, b.author]));
    /** Ceux qui contestent ce retrait : chacun seul, puis ceux qui n'y arrivent qu'à plusieurs. */
    const strikersOf = (r: Removal, among: ReadonlyMap<string, readonly Removal[]>, inDoubt = false): readonly Removal[] => {
      const ruled = ruledBy(r);
      const free = reading.touching(among, r).filter((a) => a !== r && (sees(r.seen, a) || !ruled.has(a.author)));
      const alone = free.filter((a) => reading.strikes(a, r));
      return [...alone, ...reading.enders(free.filter((a) => a.author !== r.author && reading.hits(a, r) === null), r, !isOwn(r), inDoubt)];
    };
    const nodesAt = groupBy(nodes, (r) => r.target);
    const answering = (inDoubt: boolean): { next: ReadonlyMap<Removal, Removal[]>; disputes: readonly Dispute[] } => {
      const next = new Map<Removal, Removal[]>(nodes.map((a) => [a, []]));
      for (const b of nodes) for (const a of strikersOf(b, nodesAt, inDoubt)) next.get(a)!.push(b);
      return { next, disputes: circles(nodes, (r) => next.get(r)!).map((core) => new Dispute(reading, core, live, [...applied], (r) => echoes.has(r))) };
    };
    let { next, disputes } = answering(false);
    // Une voix attend son litige. Un retrait que rien ne conteste et qui écarte l'un de ceux du litige passe avant : on ne se dispute pas pour rester.
    const waits = (r: Removal): boolean => disputes.some((d) => d.has(r) || (!isOwn(r) && d.isAbout(r) && !next.get(r)?.some((c) => d.has(c))));
    const doubts = [...suspended].filter((r) => reading.isEntitled(r) && !settled.some((d) => d.isLost(r)));
    const strikers = groupBy(reading.firsts([...live.filter((r) => !lost.has(r)), ...doubts]), (r) => r.target);

    const free = (inDoubt: boolean): Removal[] => live.filter((r) => !lost.has(r) && !waits(r) && strikersOf(r, strikers, inDoubt).length === 0);
    const sure = free(true);
    count(sure);
    let changed = sure.length > 0;
    // Des retraits qui ne se répondent en rond que si aucun n'en efface un autre forment aussi un litige.
    if (!changed && disputes.length === 0) ({ next, disputes } = answering(true));
    if (!changed && disputes.length > 0) {
      // Ceux qui dépendent d'un autre litige attendent son issue.
      const reached = (d: Dispute): Set<Removal> => {
        const seen = new Set(d.core);
        for (const r of seen) for (const to of next.get(r)!) seen.add(to);
        return seen;
      };
      const after = new Set(disputes.flatMap((d) => [...reached(d)].filter((r) => !d.has(r))));
      const ready = disputes.filter((d) => !d.core.some((r) => after.has(r)));
      for (const d of ready) {
        const { outs, by } = d.settle();
        if (outs.size === 0) continue;
        d.outs = outs;
        settled.push(d);
        const against = d.core.filter((r) => outs.has(r.target));
        const fair = against.filter((r) => !outs.has(r.author));
        count([...(fair.length > 0 ? fair : against), ...by]);
        changed = true;
      }
      if (!changed) {
        for (const d of ready) {
          open.push(d);
          for (const r of live) {
            if (d.isHeld(r)) suspended.add(r);
            if (d.has(r) || d.isAbout(r) || d.isHeld(r)) aside.add(r.act);
          }
        }
        continue;
      }
    }
    // Ce qui ne tient que parce que d'autres retraits s'effacent entre eux passe en dernier, une fois les litiges réglés ou mis de côté.
    if (!changed) {
      const rest = free(false);
      count(rest);
      changed = rest.length > 0;
    }
    if (changed) {
      withEchoes = false;
      facts = read(counted);
    } else if (withEchoes || echoes.size === 0) {
      blocked = doubts.length > 0 ? live.filter((r) => !lost.has(r)) : [];
      break;
    } else withEchoes = true;
  }
  const cores = new Set(open.flatMap((d) => d.core.map(actOf)));
  const waits = new Set(blocked.map(actOf));
  const pending = new Set(facts.removals.filter((r) => !counted.has(r.act) && (cores.has(actOf(r)) || waits.has(actOf(r)) || open.some((d) => d.isAbout(r)))).map((r) => r.act));
  return { counted, open: open.map((d) => d.view()).filter((d) => d.parties.length > 0), holds: open.flatMap((d) => d.holds), pending };
}
