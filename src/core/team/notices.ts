/**
 * Avis de l'équipe (D-618) : ce qui a commencé, changé ou cessé pour une personne, par le geste d'un autre. Calcul pur : l'état d'aujourd'hui
 * comparé au dernier état vu ici. Rien ne garde les événements : deux changements qui s'annulent ne disent rien.
 *
 * L'état se lit dans `TeamState`, jamais dans les actes : un acte accepté ne l'emporte pas toujours. Les actes disent seulement **qui**.
 *
 * Ce calcul tourne au milieu d'un passage d'échange : un membre, un profil ou un projet inconnu donne une phrase plus courte, jamais une erreur.
 */
import type { TeamNoticeKind } from '../contracts/api/team-life';
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamProjectScope } from '../contracts/team';
import type { TeamActOp, TeamState } from './acts';
import { TEAM_RUBRICS, teamProfileRight, type TeamProfileCells } from './profiles';

/** `trash` : supprimé ; `erased` : effacé pour de bon ; `away` : pas là, ou pas encore reçu de l'équipe. */
export type Place = 'here' | 'trash' | 'erased' | 'away';

export interface NoticeFacts {
  state: TeamState;
  ops: readonly TeamActOp[];
  /** La personne d'ici, et cet ordinateur. */
  memberId: string;
  deviceId: string;
  /** Où en est ce projet ici. `scope` : la portée ouverte à la personne, s'il y en a une. */
  place(projectId: string, scope: TeamProjectScope | null): Place;
  /** Ordinateur qui a supprimé, effacé ou restauré (`here`) ce projet. Demandé seulement pour un changement à dire. */
  placedBy(projectId: string, place: Exclude<Place, 'away'>, scope: TeamProjectScope | null): string | null;
}

/** Dernier état vu de chaque sujet : `me`, `admin`, `project:<id>`, `profile:<id>`. Sans ligne `me`, rien n'a encore été noté ici. */
export type Seen = ReadonlyMap<string, string>;
/** Sujet, et son nouvel état ; `null` : ligne à retirer. */
export type Change = readonly [subject: string, now: string | null];

export interface RawNotice {
  kind: TeamNoticeKind;
  /** `null` : auteur inconnu, ou aucun. */
  byMemberId: string | null;
  projectIds: string[];
  profileId: string | null;
  /** Ce que « C'est vu » écrit. */
  changes: Change[];
}

export const ME = 'me';
const ADMIN = 'admin';
const PROJECT = 'project:';
const PROFILE = 'profile:';
const OPEN = 'open ';

/** Ordre où les avis se lisent. L'appartenance vient seule : le reste ne concerne plus une personne retirée. */
const ORDER: readonly TeamNoticeKind[] = ['rivals', 'removed', 'deviceRemoved', 'out', 'adminGiven', 'adminTaken', 'erased', 'trashed', 'stopped', 'closed', 'changed', 'profile', 'restored', 'opened'];

const openState = (access: TeamAccess): string => OPEN + (access.kind === 'profile' ? access.profileId : access.kind);
/** L'accès que dit un état noté ; `null` : il n'en dit aucun. */
export function accessIn(state: string | null): TeamAccess | null {
  if (!state?.startsWith(OPEN)) return null;
  const id = state.slice(OPEN.length);
  return id === 'owner' ? { kind: 'owner' } : { kind: 'profile', profileId: id };
}
/** Ce que permet un profil, sans son nom : le renommer ne change rien pour personne. */
const levels = (cells: TeamProfileCells): string => TEAM_RUBRICS.map((r) => teamProfileRight(cells, r)).join(',');

/**
 * Début de la dernière suite qui dit la valeur actuelle : son auteur est celui qui l'a donnée. Un administrateur redit parfois, sans le savoir, le
 * retrait d'un autre (`Membership.settle`) : le dernier acte n'est donc pas le bon. `says` rend `null` pour ce qui parle d'autre chose.
 */
export function startOf<T>(list: Iterable<T>, says: (x: T) => boolean | null): T | null {
  let start: T | null = null;
  let running = false;
  for (const x of list) {
    const yes = says(x);
    if (yes === null) continue;
    if (yes && !running) start = x;
    running = yes;
  }
  return start;
}

interface Said {
  act: TeamAct;
  by: string;
  /** Rang dans l'ordre des dates. */
  at: number;
}

/** Actes acceptés, par date : l'ordre d'arrivée diffère d'un ordinateur à l'autre. */
function actsByDate({ ops, state }: NoticeFacts): Said[] {
  const order = (a: TeamActOp, b: TeamActOp): number => (a.stamp !== b.stamp ? (a.stamp < b.stamp ? -1 : 1) : a.deviceId !== b.deviceId ? (a.deviceId < b.deviceId ? -1 : 1) : a.seq - b.seq);
  return [...ops]
    .sort(order)
    .flatMap((op) => {
      const refused = state.refusedActs.get(`${op.deviceId} ${op.seq}`);
      return op.acts.filter((_, i) => !refused?.includes(i)).map((act) => ({ act, by: op.deviceId }));
    })
    .map((said, at) => ({ ...said, at }));
}

/** L'équipe vue de la personne d'ici. */
function readTeam(facts: NoticeFacts) {
  const { state, memberId } = facts;
  const devices = state.listDevices();
  const scopes = new Map<string, TeamProjectScope[]>();
  const byKey = (a: TeamProjectScope, b: TeamProjectScope): number => (teamScopeKey(a) < teamScopeKey(b) ? -1 : 1);
  for (const scope of state.listProjects().sort(byKey)) scopes.set(scope.id, [...(scopes.get(scope.id) ?? []), scope]);
  const accesses = new Map(state.listProjects().map((scope) => [teamScopeKey(scope), state.accessOf(scope, memberId)]));
  const accessTo = (scope: TeamProjectScope): TeamAccess => accesses.get(teamScopeKey(scope)) ?? { kind: 'none' };
  return {
    here: devices.find((d) => d.device.id === facts.deviceId) ?? null,
    others: devices.some((d) => d.device.memberId === memberId && d.device.id !== facts.deviceId),
    memberOf: new Map(devices.map(({ device }) => [device.id, device.memberId])),
    names: new Map(state.listMembers().map((m) => [m.id, m.name])),
    admin: state.listMembers().some((m) => m.id === memberId && m.admin) ? 'yes' : 'no',
    profiles: new Map(state.listProfiles().map((p) => [p.id, levels(p.cells)])),
    /** Profils de la personne dans un projet partagé, reçu ou non. */
    used: new Set([...accesses.values()].flatMap((a) => (a.kind === 'profile' ? [a.profileId] : []))),
    accessTo,
    sharedIds: [...scopes.keys()],
    isShared: (projectId: string): boolean => scopes.has(projectId),
    /** Partagé deux fois, de deux ordinateurs : la portée que cet ordinateur suit, sinon la première. */
    openScope(projectId: string): TeamProjectScope | null {
      const open = (scopes.get(projectId) ?? []).filter((scope) => accessTo(scope).kind !== 'none');
      return open.find((scope) => facts.place(projectId, scope) !== 'away') ?? open[0] ?? null;
    },
  };
}
type Team = ReturnType<typeof readTeam>;

/** Qui a fait le changement, d'après les actes. Lu une seule fois, et seulement s'il y a une différence. */
class Authors {
  private read: Said[] | null = null;
  constructor(
    private readonly facts: NoticeFacts,
    private readonly team: Team,
  ) {}

  private get acts(): Said[] {
    return (this.read ??= actsByDate(this.facts));
  }
  member(deviceId: string | null | undefined): string | null {
    return (deviceId && this.team.memberOf.get(deviceId)) || null;
  }
  private who(says: (act: TeamAct) => boolean | null): string | null {
    return this.member(startOf(this.acts, (x) => says(x.act))?.by);
  }

  private accessStart(scope: TeamProjectScope, counts: (access: TeamAccess) => boolean): Said | null {
    return startOf(this.acts, ({ act }) => (act.kind === 'access-set' && act.memberId === this.facts.memberId && teamScopeKey(act.project) === teamScopeKey(scope) ? counts(act.access) : null));
  }
  private shareStart(scope: TeamProjectScope): Said | null {
    return startOf(this.acts, ({ act }) => ((act.kind === 'project-share' || act.kind === 'project-unshare') && teamScopeKey(act.project) === teamScopeKey(scope) ? act.kind === 'project-share' : null));
  }

  /** L'accès actuel ; sans acte qui le dise, il vient du partage lui-même. */
  changed(scope: TeamProjectScope): string | null {
    const now = openState(this.team.accessTo(scope));
    return this.member((this.accessStart(scope, (access) => openState(access) === now) ?? this.shareStart(scope))?.by);
  }
  /** Un projet s'ouvre quand il est partagé **et** que la personne y a un accès : le geste qui compte est le second des deux. */
  opened(scope: TeamProjectScope): string | null {
    const [given, shared] = [this.accessStart(scope, (access) => access.kind !== 'none'), this.shareStart(scope)];
    return this.member((given && (!shared || given.at > shared.at) ? given : shared)?.by);
  }
  closed(projectId: string): string | null {
    return this.who((act) => (act.kind === 'access-set' && act.memberId === this.facts.memberId && act.project.id === projectId ? act.access.kind === 'none' : null));
  }
  stopped(projectId: string): string | null {
    return this.who((act) => ((act.kind === 'project-share' || act.kind === 'project-unshare') && act.project.id === projectId ? act.kind === 'project-unshare' : null));
  }
  admin(now: boolean): string | null {
    return this.who((act) => (act.kind === 'member-admin' && act.memberId === this.facts.memberId ? act.admin === now : null));
  }
  profile(id: string, now: string): string | null {
    return this.who((act) => (act.kind === 'profile-set' && act.profile.id === id ? levels(act.profile.cells) === now : act.kind === 'profile-remove' && act.profileId === id ? false : null));
  }
  /** Pourquoi cet ordinateur est dehors : le premier retrait qui le touche. Sans aucun acte, c'est un double. */
  out(): { kind: TeamNoticeKind; by: string | null } {
    const { state, memberId, deviceId } = this.facts;
    // L'autre ordinateur est peut-être volé : dit même si le geste porte le nom de la personne.
    if (state.listConflicts().some((c) => c.deviceIds.includes(deviceId))) return { kind: 'rivals', by: null };
    const first = this.acts.find(({ act }) => (act.kind === 'member-remove' && act.memberId === memberId) || (act.kind === 'device-remove' && act.deviceId === deviceId));
    return first ? { kind: first.act.kind === 'member-remove' ? 'removed' : 'deviceRemoved', by: this.member(first.by) } : { kind: 'out', by: null };
  }
}

/** Ce qu'il y a à dire, et ce qui se note sans rien dire (`quiet`) : les gestes de la personne, d'où qu'elle les ait faits, et ce qu'elle n'avait pas vu. */
export function compareNotices(facts: NoticeFacts, seen: Seen): { notices: RawNotice[]; quiet: Change[] } {
  const quiet: Change[] = [];
  const found: RawNotice[] = [];
  const team = readTeam(facts);
  // Inscription pas encore arrivée ici, ou premier passage pas encore fait.
  if (!team.here || !seen.has(ME)) return { notices: [], quiet };
  const authors = new Authors(facts, team);
  const tell = (kind: TeamNoticeKind, by: string | null, change: Change, about: { projectIds?: string[]; profileId?: string } = {}): void => {
    if (by === facts.memberId) return void quiet.push(change);
    const { projectIds = [], profileId = null } = about;
    // Même sorte et même auteur : une seule ligne, même pour dix projets.
    const same = found.find((n) => n.kind === kind && n.byMemberId === by && n.profileId === profileId);
    if (!same) return void found.push({ kind, byMemberId: by, projectIds, profileId, changes: [change] });
    same.projectIds.push(...projectIds);
    same.changes.push(change);
  };

  if (team.here.removed) {
    if (seen.get(ME) !== 'out') {
      const { kind, by } = authors.out();
      tell(kind, by, [ME, 'out']);
    }
    return { notices: found, quiet };
  }
  if (seen.get(ME) !== 'in') quiet.push([ME, 'in']);

  const wasAdmin = seen.get(ADMIN);
  if (wasAdmin === undefined) quiet.push([ADMIN, team.admin]);
  else if (wasAdmin !== team.admin) tell(team.admin === 'yes' ? 'adminGiven' : 'adminTaken', authors.admin(team.admin === 'yes'), [ADMIN, team.admin]);

  const seenIds = (prefix: string): string[] => [...seen.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
  /** Projets ouverts avant comme maintenant avec le même profil : ceux qu'un changement de ce profil concerne. */
  const kept = new Map<string, string[]>();
  for (const id of [...new Set([...team.sharedIds, ...seenIds(PROJECT)])].sort()) {
    const subject = PROJECT + id;
    const before = seen.get(subject) ?? null;
    const about = { projectIds: [id] };
    const bare = facts.place(id, null);
    if (bare === 'erased') {
      if (before !== null) tell('erased', authors.member(facts.placedBy(id, 'erased', null)), [subject, null], about);
      continue;
    }
    const scope = team.openScope(id);
    if (!scope) {
      if (before === null) continue;
      // Plus rien ici de ce projet : aucun nom à dire.
      if (bare === 'away') quiet.push([subject, null]);
      else if (team.isShared(id)) tell('closed', authors.closed(id), [subject, null], about);
      else tell('stopped', authors.stopped(id), [subject, null], about);
      continue;
    }
    const place = facts.place(id, scope);
    // Ouvert, mais pas encore reçu : cela se dira quand il sera là.
    if (place === 'away' || place === 'erased') continue;
    const now = place === 'trash' ? 'trash' : openState(team.accessTo(scope));
    if (now === before) {
      if (now !== 'trash') kept.set(now, [...(kept.get(now) ?? []), id]);
    } else if (now === 'trash') {
      if (before !== null) tell('trashed', authors.member(facts.placedBy(id, 'trash', scope)), [subject, now], about);
    } else if (before === 'trash') tell('restored', authors.member(facts.placedBy(id, 'here', scope)), [subject, now], about);
    else if (before !== null) tell('changed', authors.changed(scope), [subject, now], about);
    else {
      const by = authors.opened(scope);
      const since = authors.changed(scope);
      // Ouvert par la personne elle-même, puis changé par un autre : c'est ce second geste qu'elle ignore.
      if (by === facts.memberId && since !== null && since !== by) tell('changed', since, [subject, now], about);
      else tell('opened', by, [subject, now], about);
    }
  }

  for (const id of [...new Set([...team.used, ...seenIds(PROFILE)])].sort()) {
    const subject = PROFILE + id;
    const before = seen.get(subject) ?? null;
    const now = team.profiles.get(id);
    const projectIds = kept.get(OPEN + id) ?? [];
    if (!team.used.has(id)) quiet.push([subject, null]);
    // Profil inconnu, ou supprimé pendant que la personne l'avait encore : rien à en dire.
    else if (now === undefined || now === before) continue;
    else if (before === null || projectIds.length === 0) quiet.push([subject, now]);
    else tell('profile', authors.profile(id, now), [subject, now], { projectIds, profileId: id });
  }

  const nameOf = (n: RawNotice): string => (n.byMemberId && team.names.get(n.byMemberId)) || '';
  // Sans auteur connu : après les autres.
  const byAuthor = (a: RawNotice, b: RawNotice): number => Number(nameOf(a) === '') - Number(nameOf(b) === '') || nameOf(a).localeCompare(nameOf(b), 'fr');
  found.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || byAuthor(a, b));
  return { notices: found, quiet };
}

/** L'état vu, une fois ces changements écrits. */
export function applyChanges(seen: Seen, changes: readonly Change[]): Map<string, string> {
  const after = new Map(seen);
  for (const [subject, now] of changes) {
    if (now === null) after.delete(subject);
    else after.set(subject, now);
  }
  return after;
}

/**
 * Ce qui se note au premier passage. Un nouveau venu apprendra les projets qu'on lui ouvre, à mesure qu'ils arrivent. Un second ordinateur, ou un
 * retour, n'apprend rien à la personne : tout ce qui lui est déjà ouvert se note en silence, même pas encore reçu.
 */
export function firstSeen(facts: NoticeFacts): Change[] {
  const team = readTeam(facts);
  if (!team.here || team.here.removed) return [];
  const seen = new Map([[ME, 'in'], [ADMIN, team.admin]]);
  if (team.others) {
    for (const id of team.sharedIds) {
      const scope = team.openScope(id);
      if (scope && facts.place(id, null) !== 'erased') seen.set(PROJECT + id, facts.place(id, scope) === 'trash' ? 'trash' : openState(team.accessTo(scope)));
    }
  }
  return [...applyChanges(seen, compareNotices(facts, seen).quiet)];
}
