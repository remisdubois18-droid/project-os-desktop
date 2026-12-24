/**
 * Branche ensemble les lots du mode équipe sur un Espace de travail ouvert : registre des changements (D-532), membres et clés (D-533), dossier partagé
 * (D-534), droits (D-535). Aucune règle ici, seulement qui parle à qui, et quand les échanges commencent ou s'arrêtent.
 */
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { teamScopeKey } from '../../../core/contracts/team';
import type { TeamActOp, TeamState } from '../../../core/team/acts';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, ModuleContext } from '../types';
import { TeamBook } from './changes/book';
import { openTeamChanges, teamChangesOf } from './changes/service';
import { readIdentity } from './keys/identity';
import { Membership } from './members/membership';
import { attachTeamPorts, type TeamPlaces } from './members/ports';
import { teamMembersOf } from './members/service';
import { teamLawOf } from './rights/law';
import { provideTeam, type TeamHere } from './rights/port';
import { openTeamTransport, startTeamExchange, stopTeamExchange, teamExchangeOf } from './transport/exchange';
import { teamFolderRefusal } from './transport/folder/causes';
import { lookAtTeamPlace, storeTeamPlace, type LookedPlace } from './transport/place';

/** Avant l'arrivée du coffre : calculer l'équipe n'en demande aucun secret. */
const NO_VAULT: SecretStore = { available: () => false, set: () => undefined, get: () => null, delete: () => false, keys: () => [] };
const LOCKED = 'Ouvrez le coffre à mots de passe de cet ordinateur pour reprendre les échanges de l’équipe.';
/** Coffre verrouillé : on regarde de temps en temps s'il a été ouvert. */
export const VAULT_LOOK = { everyMs: 15_000 };

interface Wired {
  book: TeamBook;
  membership: Membership;
}
const wired = new WeakMap<WorkspaceSession, Wired>();

/** Avant toute écriture de l'ouverture : les gestes d'un projet partagé se relèvent et se jugent déjà. */
export function openTeam(session: WorkspaceSession, modules: readonly BackendModule[]): void {
  openTeamChanges(session, modules);
  const changes = teamChangesOf(session);
  const early = new Membership(session, NO_VAULT);
  changes.useLaw(teamLawOf(session));
  changes.whenAway(() => early.standing() === 'out');
  provideTeam(session, teamReader(session, early));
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
        const heads = book.received(key);
        if (!heads && state.listProjects().some((p) => teamScopeKey(p) === key)) throw new PosError('CONFLICT', 'Cet ordinateur n’a pas encore lu tout ce projet partagé. Laissez un échange se faire, puis recommencez.');
        return heads ?? {};
      },
      preview: (acts) => stateOf([...read().ops, { deviceId: self.device_id, ...changes.draft(), sha256: 'à venir', acts }]),
      act: sign,
      share: (projectId, acts) => void changes.shareProject(projectId, acts, sign),
      unshare: (scope, acts) => {
        sign(acts);
        changes.unfollow(teamScopeKey(scope));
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
    // Une base venue d'un autre ordinateur n'écrit jamais dans le sous-dossier du premier.
    // Équipe quittée : le poste oublie le dossier. Une création coupée le garde, pour se reprendre.
    if (!self && forgetting) stopTeamExchange(ctx, session);
    forgetting = false;
    if (!self || (state !== 'ready' && state !== 'locked')) return void (exchange().deviceId !== null && exchange().stop());
    if (state === 'locked') (timer = setTimeout(() => align(), VAULT_LOOK.everyMs)).unref();
    const key = `${self.device_id} ${self.status} ${state}`;
    if (!again && running === key && exchange().deviceId === self.device_id) return;
    running = key;
    book.resume();
    startTeamExchange(ctx, session, { teamId: self.team_id, deviceId: self.device_id, ledger: book }, state === 'locked' ? LOCKED : null);
  };
  let running = '';
  let forgetting = false;
  const book = new TeamBook(session, teamChangesOf(session), members, {
    // Hors du passage en cours, qui finit d'abord.
    restart: () => void setImmediate(() => (align(true), session.isClosed || exchange().soon())),
    isMine: (deviceId) => deviceId === membership.self()?.device_id || readIdentity(ctx.secrets, membership.self()?.team_id ?? '', deviceId).state === 'ready',
  });

  /** Dossiers contrôlés par `open`, à retenir si le geste aboutit. */
  const seen = new Map<string, LookedPlace>();
  const places: TeamPlaces = {
    open: async (folderPath, expect, { teamId, deviceId }) => {
      const look = await lookAtTeamPlace(folderPath, session.info.directory);
      if (expect === 'team' && look.teamId === null) throw teamFolderRefusal('noTeam');
      if (look.teamId !== null && (expect === 'empty' || teamId !== null) && look.teamId !== teamId) throw teamFolderRefusal('otherTeam');
      // Retenu avant de marquer le dossier : si la suite échoue, l'essai suivant reprend la même équipe. Sans équipe ici, ce réglage ne sert à rien d'autre.
      if (expect === 'empty' && teamId !== null) storeTeamPlace(ctx.app.settings, session.info.id, { teamId, folder: look.folder, real: look.real, lastOkAt: null });
      const place = look.teamId === null && teamId !== null ? await lookAtTeamPlace(folderPath, session.info.directory, teamId) : look;
      seen.set(folderPath, place);
      // Lire une invitation ne demande pas d'identité.
      const transport = openTeamTransport(session, place, { teamId: place.teamId ?? randomUUID(), deviceId: deviceId ?? randomUUID() });
      // Une création se reprend dans un dossier marqué, jamais dans celui où une équipe échange déjà.
      if (expect === 'empty' && look.teamId !== null && (await transport.heads(new AbortController().signal)).length > 0) throw teamFolderRefusal('otherTeam');
      return transport;
    },
    adopt: (folderPath) => {
      const { folder, real, teamId } = seen.get(folderPath)!;
      if (teamId !== membership.self()!.team_id) throw teamFolderRefusal('otherTeam');
      storeTeamPlace(ctx.app.settings, session.info.id, { teamId, folder, real, lastOkAt: null });
    },
    unfinished: (folderPath) => {
      const kept = ctx.app.settings.get().teamPlaces[session.info.id];
      return kept && kept.teamId !== membership.self()?.team_id && kept.folder === resolve(folderPath) ? kept.teamId : null;
    },
    // Après la transaction : annulée, l'équipe est encore là, et son dossier aussi.
    forget: () => {
      forgetting = true;
      setImmediate(() => align());
    },
    soon: () => {
      align();
      exchange().soon();
    },
    lastSeenAt: (deviceId) => exchange().lastSeenAt(deviceId),
  };
  attachTeamPorts(session, { log: book, places });
  wired.set(session, { book, membership });
  align();
}
