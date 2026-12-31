/**
 * Branche ensemble les lots du mode équipe sur un Espace de travail ouvert : registre des changements (D-532), membres et clés (D-533), dossier partagé
 * (D-534), droits (D-535). Aucune règle ici, seulement qui parle à qui, et quand les échanges commencent ou s'arrêtent.
 */
import { addsToTeam } from './rights/gate';
import { NAME_MAX, NO_NAME } from '../../../core/domain/session-name';
import { mixesConfusableScripts } from '../../../core/domain/workcal-resolve';
import { PosError } from '../../../core/contracts/errors';
import { teamScopeKey } from '../../../core/contracts/team';
import { TEAM_PEOPLE_SERVICE, type TeamPeople } from '../../../core/people/team';
import type { TeamActOp, TeamState } from '../../../core/team/acts';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, ModuleContext } from '../types';
import { TeamBook } from './changes/book';
import { catchUp } from './changes/catch-up';
import { openTeamChanges, teamChangesOf } from './changes/service';
import { readIdentity } from './keys/identity';
import { settleNotices } from './life/notices';
import { CardsFollower, memberCards, teamPeople } from './members/cards';
import { Membership } from './members/membership';
import { attachTeamPorts, type TeamPlaces } from './members/ports';
import { rename, teamMembersOf } from './members/service';
import { TeamJournal } from './rights/journal';
import { teamLawOf } from './rights/law';
import { provideTeam, type TeamHere } from './rights/port';
import { SealedValues } from './sealed/vault';
import { startTeamExchange, stopTeamExchange, teamExchangeOf } from './transport/exchange';
import { storeTeamPlace, teamPlaceOf } from './transport/place';
import { openTeamPlace, unfinishedTeam, type OpenedPlace } from './transport/places';

/** Avant l'arrivée du coffre : calculer l'équipe n'en demande aucun secret. */
const NO_VAULT: SecretStore = { available: () => false, set: () => undefined, get: () => null, delete: () => false, keys: () => [] };
/** Un geste qui prévient les autres en passant n'attend pas plus longtemps une place qui se tait. */
const ASIDE_MS = 4_000;
const LOCKED = 'Ouvrez le coffre à mots de passe de cet ordinateur pour reprendre les échanges de l’équipe.';
const OUT_OF_SERVICE = 'Le coffre à mots de passe de cet ordinateur ne répond pas : les échanges de l’équipe attendent. Ouvrez Paramètres, puis « Protection et mots de passe ».';
/** Coffre verrouillé ou hors service : on regarde de temps en temps s'il a été ouvert. */
export const VAULT_LOOK = { everyMs: 3_000 };
/** Fichier attendu que personne n'a encore déposé. */
export const FILES_LOOK = { firstMs: 10_000, atMostMs: 5 * 60_000 };

/** Ce que la personne lit quand ce geste est refusé. */
const reasonOf = (work: () => unknown): string | null => {
  try {
    work();
    return null;
  } catch (e) {
    if (PosError.is(e)) return e.message;
    throw e;
  }
};

interface Wired {
  book: TeamBook;
  membership: Membership;
  sealed: SealedValues;
}
const wired = new WeakMap<WorkspaceSession, Wired>();

/** Avant toute écriture de l'ouverture : les gestes d'un projet partagé se relèvent et se jugent déjà. */
export function openTeam(session: WorkspaceSession, modules: readonly BackendModule[]): void {
  openTeamChanges(session, modules);
  const changes = teamChangesOf(session);
  const early = new Membership(session, NO_VAULT, true);
  changes.useLaw(teamLawOf(session));
  changes.whenAway(() => early.standing() === 'out');
  const reader = teamReader(session, early);
  changes.forAdmin(() => {
    const here = early.standing() === 'in' ? reader() : null;
    return here !== null && here.state.listMembers().some((m) => m.id === here.memberId && m.admin && !m.removed);
  });
  changes.forAdding(() => {
    const here = early.standing() === 'in' ? reader() : null;
    return here !== null && addsToTeam(here);
  });
  provideTeam(session, reader);
  changes.whenReturning((writer) => (early.self()?.device_id ?? writer) !== writer);
  changes.forksFrom(() => {
    const state = reader()?.state;
    return (scope, deviceId) => state?.forkedFrom(scope, deviceId) ?? null;
  });
  const people = teamPeople(session, changes);
  session.service<TeamPeople>(TEAM_PEOPLE_SERVICE, () => people);
  changes.forTeam(() => early.self()?.team_id ?? '', () => people.mine());
}

/** L'équipe d'après tous les lots jugés ici, ceux pas encore fermés compris. Recalculée seulement quand un lot a changé. */
function teamReader(session: WorkspaceSession, early: Membership): () => TeamHere | null {
  const changes = teamChangesOf(session);
  let known: { token: string; ops: TeamActOp[]; state: TeamState | null } | null = null;
  const read = (): { ops: TeamActOp[]; state: TeamState | null } => {
    const self = early.self();
    const at = session.db.get("SELECT count(*) AS n, count(sha256) AS closed, max(rowid) AS last, sum(state = 'waiting') AS waiting, (SELECT sha256 FROM team_ops ORDER BY rowid DESC LIMIT 1) AS sha FROM team_ops WHERE scope = 'team'");
    const token = JSON.stringify([self?.team_id, self?.root, at]);
    if (known?.token !== token) {
      const ops = changes.teamOps();
      known = { token, ops, state: early.stateFrom(ops) };
    }
    return known;
  };
  const connected = (): Wired => {
    const found = wired.get(session);
    if (!found) throw new PosError('CONFLICT', 'L’équipe n’est pas encore prête sur cet ordinateur : réessayez dans un instant.');
    return found;
  };
  return () => {
    const self = early.self();
    const { state } = self ? read() : { state: null };
    if (!self || !state) return null;
    const stateOf = (ops: readonly TeamActOp[]): TeamState => {
      const made = early.stateFrom(ops);
      if (!made) throw new Error('L’ouverture de l’équipe manque à ces lots.');
      return made;
    };
    const sign: TeamHere['act'] = (acts) => void connected().membership.commit(session.callInfo().method ?? 'team.act', acts);
    return {
      state,
      memberId: self.member_id,
      deviceId: self.device_id,
      stateOf,
      nextRef: (scope) => ({ deviceId: self.device_id, seq: (changes.register.received(teamScopeKey(scope))[self.device_id] ?? 0) + 1, scope, teamSeen: changes.register.received('team') }),
      received: (key) => {
        const { book } = connected();
        const scope = changes.register.scopes().find((x) => x.key === key)?.scope;
        // Ce qui a été écrit ici se cite par son empreinte : il faut le fermer d'abord.
        if (scope?.kind === 'project') book.sealScope(scope);
        return book.received(key);
      },
      preview: (acts) => stateOf([...read().ops, { deviceId: self.device_id, ...changes.draft(), sha256: 'à venir', acts }]),
      act: sign,
      share: (projectId, acts) => void changes.shareProject(projectId, acts, sign),
      unshare: (scope, acts) => {
        sign(acts);
        changes.unfollow(teamScopeKey(scope));
        connected().sealed.sweep();
      },
    };
  };
}

/** Une fois le coffre du poste joignable : les échanges commencent si cet Espace de travail a une équipe. */
export function connectTeam(session: WorkspaceSession, ctx: ModuleContext): void {
  const members = teamMembersOf(session, ctx);
  const { membership } = members;
  const exchange = () => teamExchangeOf(session, ctx.app.settings);
  let timer: NodeJS.Timeout | undefined;

  /** Aligne les échanges sur l'identité d'ici. `again` : même si elle n'a pas changé. */
  const align = (again = false): void => {
    clearTimeout(timer);
    if (session.isClosed) return;
    // Rien n'est sûr avant la fin d'un geste en plusieurs étapes : il peut encore être annulé.
    if (session.inBatch || session.db.inTransaction) return void (timer = setTimeout(() => align(again), 100)).unref();
    const self = membership.self();
    const { state } = membership.identityState();
    // Équipe quittée, ou demande abandonnée pour une autre équipe : le poste oublie la place.
    if (forgetting && (!self || teamPlaceOf(ctx.app.settings, session.info.id, self.team_id) === null)) stopTeamExchange(ctx, session);
    forgetting = false;
    // La création a abouti.
    if (self && ctx.app.settings.get().teamStarting[session.info.id]?.teamId === self.team_id) ctx.app.settings.update((draft) => void delete draft.teamStarting[session.info.id]);
    if (!self) return void (exchange().deviceId !== null && exchange().stop());
    // Verrouillé ou hors service, le coffre peut revenir sans prévenir.
    if (state === 'locked' || state === 'unavailable') (timer = setTimeout(() => align(), VAULT_LOOK.everyMs)).unref();
    const as = membership.sheetInUse();
    const key = `${self.device_id} ${self.status} ${state} ${as ?? ''}`;
    if (!again && running === key && exchange().deviceId === self.device_id) return;
    running = key;
    nameProfile();
    book.resume();
    // Sans ses clés, rien ne part ni n'arrive : une base venue d'un autre ordinateur n'écrit jamais dans le sous-dossier du premier.
    startTeamExchange(ctx, session, { teamId: self.team_id, deviceId: self.device_id, as, ledger: book }, state === 'locked' ? LOCKED : state === 'unavailable' ? OUT_OF_SERVICE : reasonOf(() => membership.identity()));
  };
  /** Qui n'a jamais dit son nom signe « Utilisateur » : l'équipe, elle, le connaît. Un nom choisi, ou lu du compte, ne change pas. */
  const nameProfile = (): void => {
    if (ctx.app.profile().name !== NO_NAME || ctx.app.settings.get().profileNameLock !== null || membership.standing() !== 'in') return;
    const name = membership.state()?.listMembers().find((m) => m.id === membership.self()!.member_id)?.name.slice(0, NAME_MAX);
    if (name && name !== NO_NAME && !mixesConfusableScripts(name)) ctx.app.updateProfile(name, { sharedName: true });
  };
  let running = '';
  let filesTimer: NodeJS.Timeout | undefined;
  let filesWait = 0;
  let forgetting = false;
  const cards = new CardsFollower(session, teamChangesOf(session));
  const journal = new TeamJournal(session);
  const sealed = new SealedValues(session, teamChangesOf(session), () => {
    const found = membership.identityState();
    return found.state === 'ready' ? found.identity : null;
  }, (teamId, deviceId) => {
    const found = readIdentity(ctx.secrets, teamId, deviceId);
    return found.state === 'ready' ? found.identity : null;
  });
  teamChangesOf(session).useSealer(sealed);
  const book = new TeamBook(session, teamChangesOf(session), members, {
    settled: () => {
      catchUp(session);
      cards.pass();
      nameProfile();
      sealed.pass();
      journal.pass();
      settleNotices(session, ctx);
    },
    left: () => sealed.sweep(),
    // Hors du passage en cours, qui finit d'abord.
    restart: () => void setImmediate(() => (align(true), session.isClosed || exchange().soon())),
    isMine: (deviceId) => deviceId === membership.self()?.device_id || readIdentity(ctx.secrets, membership.self()?.team_id ?? '', deviceId).state === 'ready',
    // Un fichier arrive après la ligne qui le cite, sans que rien ne l'annonce : on regarde de nouveau, de moins en moins souvent.
    filesLeft: ({ more, later }) => {
      clearTimeout(filesTimer);
      filesWait = later ? Math.min(FILES_LOOK.atMostMs, Math.max(FILES_LOOK.firstMs, filesWait * 2)) : 0;
      if (more || later) (filesTimer = setTimeout(() => session.isClosed || exchange().soon(), more ? 0 : filesWait)).unref();
    },
  }, ctx.files);

  /** Places contrôlées par `open`, à retenir si le geste aboutit. */
  const seen = new Map<string, OpenedPlace['setting']>();
  const places: TeamPlaces = {
    open: async (place, expect, at) => {
      const { transport, setting } = await openTeamPlace(ctx, session, place, expect, at);
      seen.set(place, setting);
      return transport;
    },
    adopt: (place) => storeTeamPlace(ctx.app.settings, session.info.id, seen.get(place)!(membership.self()!.team_id)),
    unfinished: (place) => unfinishedTeam(ctx.app.settings, session.info.id, place, membership.self()?.team_id ?? null),
    // Après la transaction : annulée, l'équipe est encore là, et sa place aussi.
    forget: () => {
      forgetting = true;
      setImmediate(() => align());
    },
    firstLots: (of) => {
      align();
      return exchange().firstLots(of);
    },
    soon: () => {
      align();
      exchange().soon();
    },
    aside: async (work) => {
      const late = AbortSignal.timeout(ASIDE_MS);
      await Promise.race([exchange().beside((transport, signal) => work(transport, AbortSignal.any([signal, late]))), new Promise((done) => late.addEventListener('abort', done))]);
    },
    lastSeenAt: (deviceId) => exchange().lastSeenAt(deviceId),
  };
  attachTeamPorts(session, { log: book, places, cards: memberCards(session, teamChangesOf(session)), naming: { rename: (id, name) => rename(session, ctx, { kind: 'member', id }, name) } });
  wired.set(session, { book, membership, sealed });
  align();
}
