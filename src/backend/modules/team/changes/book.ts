/**
 * Raccord du registre des changements (D-532) avec les membres et les clés (D-533) et avec la boucle d'échange (D-534) : ferme et signe ce qui part,
 * contrôle et ouvre ce qui arrive, suit les projets ouverts à la personne. Remplit `TeamLog` et `TeamLedger`.
 *
 * Un lot reçu passe trois étapes, reprises telles quelles après un arrêt : contrôlé et rangé fermé (`Chain`), ouvert dès que sa clé est là, puis jugé et
 * montré par `TeamChanges`. Ce que le transport annonce ne sert qu'à savoir quoi lire.
 */
import { PosError } from '../../../../core/contracts/errors';
import { TEAM_ENVELOPE_FORMAT, TEAM_ENVELOPE_VERSION, TeamTransportError, teamScopeKey, type TeamAct, type TeamCell, type TeamCut, type TeamHead, type TeamHeader, type TeamHeads, type TeamProjectScope, type TeamScope, type TeamSeal, type TeamSeen, type TeamTransport } from '../../../../core/contracts/team';
import type { TeamActOp, TeamState } from '../../../../core/team/acts';
import { isAhead, MAX_AHEAD_MS, parseHlc } from '../../../../core/team/hlc';
import { boundedHeads } from '../../../../core/team/devices';
import type { OpRef } from '../../../../core/team/merge';
import type { WorkspaceSession } from '../../../workspace/session';
import { closeContent, contentName, notePlace, openContent, openNote } from '../keys/content';
import { closeAgain, isSignedBy, openOp, readEnvelope, sealDigest, sealOp, type ReadEnvelope } from '../keys/envelope';
import type { DeviceIdentity } from '../keys/identity';
import { releaseProjects } from '../rights/departure';
import { scopesOf, type Keyring, type PendingAct, type ScopeKey } from '../keys/scope-keys';
import { TeamFiles, type FileScope } from '../files/files';
import { noteOurs } from '../files/provenance';
import type { FilesPort } from '../../types';
import type { TeamLog } from '../members/ports';
import type { TeamMembers } from '../members/service';
import type { TeamHeld } from '../transport/held';
import { receiveInParts, type Incoming } from '../transport/incoming';
import { eachApart } from '../transport/folder/causes';
import type { InBase, MendableLots, MissingLots, OutgoingLots, OwnLots, TeamLedger } from '../transport/ledger';
import { Chain, type Link } from './chain';
import { ADMINS } from './admin-scope';
import type { TeamBookHooks } from './book-hooks';
import type { TeamChanges, Unsealed } from './engine';
import { ELSEWHERE, putLeft, readLeft } from './left-note';
import { LongTexts } from './long-texts';
import { firstDifference, lostLots } from './lost-lots';
import { Citations, fullBudget, ifThere, isLocal, Relay, Taker, type Budget, type MissingLot, type Span, type Taken } from './relay';
import { sealsIn, VERSIONS, VERSIONS_LIMITS } from './versions-note';
import { timeScopeOf } from './time-scope';
import { giveAgain, putAside, removeLeft } from './unsent';

/** Lots « équipe » qu'on lit encore d'un administrateur écarté : un retrait croisé est parmi les premiers, et il ne peut pas occuper les autres sans fin. */
const CONTEST_LOTS = 200;

const TEAM = 'team';
const TEAM_SCOPE: TeamScope = { kind: 'team' };
const ADMINS_SCOPE: TeamScope = { kind: 'admins' };
const RUN_BYTES = 32 * 1024 * 1024;
/** Lots rendus d'un coup : l'écran reste disponible, même quand il faut les refermer (`lotsOf`). */
const RUN_LOTS = 200;
/** `heldMs` : temps laissé à un envoi annoncé, le temps qu'un dossier synchronisé l'apporte. `textsMs` : entre deux contrôles des textes longs déposés. `relayMs` : entre deux contrôles des lots à redonner. */
export const BOOK_TIMES = { heldMs: 3_600_000, textsMs: 10 * 60_000, versionsMs: 5 * 60_000, relayMs: 5 * 60_000 };
/** « équipe » d'abord : ses lots disent les droits et portent les clés des autres. */
const teamFirst = (scopes: Iterable<string>): string[] => [...scopes].sort((a, b) => Number(b === TEAM) - Number(a === TEAM));
/** Lots ouverts par transaction. */
const OPENED = 200;

/** `read` : suivi ici ; `check` : un administrateur en contrôle la suite sans l'ouvrir. */
type Role = 'read' | 'check' | null;
type LogWrite = Parameters<TeamLog['write']>[0];

/** Lots d'une portée encore partagée ici : dans les autres, plus rien ne se jugera. */
const LIVE = 'NOT EXISTS (SELECT 1 FROM team_scopes s WHERE s.scope = team_ops.scope AND s.closed_at IS NOT NULL)';

export class TeamBook implements TeamLedger, TeamLog {
  readonly chain: Chain;
  private readonly files: TeamFiles;
  private readonly citations: Citations;
  private readonly relay: Relay;
  private readonly taker = new Taker();
  private relayAt = -Infinity;
  /** D'où repart la recherche des lots cités : une fausse suite ne prend pas la place des autres. */
  private missingFrom = 0;
  /** Lots d'ordinateurs écartés, au-delà de leur limite, que d'autres citent et qui existent vraiment. */
  private readonly proven = new Map<string, number>();
  /** Portées déjà reprises depuis que la personne les lit. */
  private readonly reading = new Set<string>();
  private readonly base: InBase;
  /** Une autre copie de cette base écrit sous la même identité, ou l'identité vient de changer : plus rien ne part d'ici là. */
  private halted = false;
  /** Dernier lot dont tous les contenus à part sont déposés, par portée. */
  private readonly ready = new Map<string, number>();
  /** Contenus déjà déposés depuis l'ouverture. */
  private readonly placed = new Set<string>();
  /** Lots dont le contenu a été effacé pour de bon : aucune place ne peut les ravoir. */
  private readonly erased = new Set<string>();
  /** Ordinateur qui a dit ne plus passer à cette place. */
  private goneDevice: string | null = null;
  /** Au dernier passage, des envois d'autres ordinateurs manquaient à la place. */
  private isMissing = false;
  /** Portées où le dossier a, sous l'identité d'ici, des lots que cet ordinateur n'a pas faits : rien n'y part, le reste continue. */
  private readonly foreign = new Set<string>();
  /** Portées et leurs lecteurs, d'après le dernier état vu. */
  private scopesNow: { state: TeamState; deviceId: string; mine: ReadonlySet<string>; checks: boolean; all: ReadonlyMap<string, TeamScope> } | null = null;
  /** Le transport a, d'un autre ordinateur, autre chose que ce qui a été reçu ici. */
  private readonly suspects = new Map<string, { scope: string; deviceId: string }>();
  /** Portées dont la lecture est incomplète, et depuis quand, quels que soient les ordinateurs en cause : ils pourraient sinon se relayer. */
  private readonly heldSince = new Map<string, number>();
  /** Portées dont la dernière lecture était incomplète. */
  private adminsHeld = false;
  /** Depuis quand cette personne administre l'équipe, vu de cette session ; et si le portefeuille d'ici est donné aux autres administrateurs. */
  private adminSince: number | null = null;
  private portfolioShared: string | null = null;
  private readonly texts = new LongTexts();
  /** Dernière note déposée, et dernière lecture de celles des autres. */
  private versionsPut = '';
  private versionsAt = -Infinity;
  /** Actes déjà lus dans des lots qui attendent derrière un lot fermé. */
  private readonly peeked = new Map<string, PendingAct[]>();
  /** Doubles déjà cherchés, sans résultat, dans cet état du transport. */
  private readonly searched = new Map<string, string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly changes: TeamChanges,
    private readonly members: TeamMembers,
    private readonly hooks: TeamBookHooks,
    port: Pick<FilesPort, 'materialize' | 'lend'>,
  ) {
    this.files = new TeamFiles(s, port, () => this.fileScopes());
    this.chain = new Chain(s.db);
    this.citations = new Citations(s.db, this.chain);
    this.relay = new Relay(s.db);
    changes.whenForked((scope, ref) => this.isVouched(scope, ref));
    this.base = async (fn) => {
      while (!s.isClosed && s.inBatch) await new Promise((done) => setTimeout(done, 100));
      if (s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail est fermé.');
      return s.outsideOperation(fn);
    };
  }

  /* ---------------------------------------------------------------- Où en est cet ordinateur */

  /** Les échanges reprennent : ce qui les arrêtait est levé. */
  resume(): void {
    this.halted = false;
    this.ready.clear();
    this.placed.clear();
    this.files.recheck();
  }

  private get membership(): TeamMembers['membership'] {
    return this.members.membership;
  }
  private identity(): DeviceIdentity | null {
    const found = this.membership.identityState();
    return found.state === 'ready' ? found.identity : null;
  }
  private ring(): Keyring | null {
    return this.identity() && this.membership.ring();
  }
  private isIn(): boolean {
    return this.membership.standing() === 'in' && this.isOwnWriter();
  }
  /** Faux : l'ordinateur revient dans l'équipe, et ses saisies se rangent encore sous son ancienne identité. */
  private isOwnWriter(): boolean {
    return this.membership.self()?.device_id === this.deviceId();
  }
  /** Parti de lui-même : ce qu'il a fermé avant part encore, son départ compris. Retiré par un autre, rien ne part plus. */
  private hasQuit(): boolean {
    const own = this.deviceId();
    return this.isOut() && this.membership.ops().some((op) => op.deviceId === own && isExit(op.acts, own));
  }
  /** Une identité neuve est en train de remplacer celle-ci : seule la portée « équipe » part encore sous l'ancienne. */
  private isRenewing(): boolean {
    return this.membership.self()?.next_device_id != null;
  }
  private deviceId(): string {
    return this.changes.register.writer()?.deviceId ?? '';
  }

  private roleIn(state: TeamState | null, scope: string): Role {
    if (scope === TEAM) return 'read';
    const self = this.membership.self();
    // Au nom d'une feuille de secours, aucun projet ne se lit : ni elle ni l'ordinateur neuf n'y ont encore accès là où l'équipe échange.
    if (!self || !state || this.membership.sheetInUse() !== null) return null;
    if (this.scopesNow?.state !== state || this.scopesNow.deviceId !== self.device_id) {
      const checks = this.isIn() && state.listMembers().some((m) => m.id === self.member_id && m.admin && !m.removed);
      // Un projet tombé avec un ordinateur retiré se contrôle encore chez un administrateur : lui seul peut le rendre, d'après ce qu'il a reçu.
      const all = [...scopesOf(state), ...(checks ? state.fallenProjects().flatMap((x) => [x, timeScopeOf(x)]) : [])];
      this.scopesNow = { state, deviceId: self.device_id, checks, all: new Map(all.map((x) => [teamScopeKey(x), x])), mine: new Set(all.filter((x) => state.readersOf(x).some((d) => d.id === self.device_id)).map(teamScopeKey)) };
    }
    const { all, mine, checks } = this.scopesNow;
    if (!all.has(scope)) return null;
    if (mine.has(scope) && this.changes.register.isOpen(scope)) return 'read';
    return checks ? 'check' : null;
  }
  private role(scope: string): Role {
    return this.roleIn(this.membership.state(), scope);
  }

  private sent(scope: string): number {
    return this.s.db.get<{ seq: number }>('SELECT seq FROM team_sent WHERE scope = ?', scope)?.seq ?? 0;
  }
  private setSent(scope: string, seq: number): void {
    this.s.db.run('INSERT INTO team_sent (scope, seq) VALUES (?, ?) ON CONFLICT (scope) DO UPDATE SET seq = excluded.seq', scope, seq);
  }

  /* ---------------------------------------------------------------- Registre, vu des membres (TeamLog) */

  begin({ teamId, deviceId }: { teamId: string; deviceId: string }, isAtOnce = this.membership.rescueMark() !== null): void {
    const { db } = this.s;
    const writer = this.changes.register.writer();
    const isBack = writer !== undefined && writer !== null && writer.deviceId !== deviceId && db.get<{ team_id: string }>('SELECT team_id FROM team_book')?.team_id === teamId;
    // De retour, mais pas encore inscrit ici : ses saisies restent à l'écran jusqu'à `takeOver`, qui les redonne d'un seul coup.
    // Avec une feuille de secours, tout de suite : ce qu'elle signe cite l'ancienne identité comme celle d'un autre.
    if (isBack && !isAtOnce && this.membership.standing() !== 'in') return;
    if (db.get<{ team_id: string }>('SELECT team_id FROM team_book')?.team_id !== teamId) {
      this.end();
      db.run('INSERT INTO team_book (id, team_id) VALUES (1, ?)', teamId);
    } else if (writer && writer.deviceId !== deviceId) {
      // Ce qui n'est pas parti sous l'ancienne identité repartira sous la neuve.
      const left = this.isLeaving();
      const sent = this.sent(TEAM);
      for (const { key } of this.changes.register.scopes()) this.keepAside(key, this.sent(key));
      putAside(this.s, this.changes.setAsideClosed((key) => this.sent(key)));
      this.membership.drop(writer.deviceId, sent + 1);
      if (left) db.run('INSERT INTO team_unsent (op) VALUES (?)', JSON.stringify({ left: writer.deviceId }));
      db.run('DELETE FROM team_sent');
    }
    this.changes.begin(deviceId, this.membership.self()!.member_id);
    if (writer && writer.deviceId !== deviceId) this.changes.judgeAgain(writer.deviceId);
    this.ready.clear();
    this.scopesNow = null;
    this.halted = true;
    if (this.isIn()) giveAgain(this.s, this.changes);
  }
  /** L'inscription de cet ordinateur est arrivée : il écrit désormais sous sa nouvelle identité. */
  private takeOver(): void {
    const self = this.membership.self();
    if (this.isOwnWriter() || self?.status !== 'active' || this.membership.standing() !== 'in') return;
    this.s.tx(() => this.begin({ teamId: self.team_id, deviceId: self.device_id }));
    this.resume();
    this.justBack = true;
  }
  /** Les lots de l'ancienne identité ne sont pas encore relus au dossier : une base restaurée a pu les perdre, et une coupure les ôterait à tous. */
  private justBack = false;

  takeBack(at: { teamId: string; deviceId: string }): void {
    this.begin(at, true);
    // Ce qui n'était pas parti de lui a été mis de côté, puis redonné par `begin` avec d'autres numéros.
    this.s.db.run("INSERT INTO team_sent (scope, seq) SELECT scope, max(seq) FROM team_ops WHERE device_id = ? AND sha256 IS NOT NULL GROUP BY scope", at.deviceId);
  }

  end(): void {
    // Une saisie mise de côté pendant un changement d'identité ne se montre plus : elle revient d'abord.
    if (this.isIn()) giveAgain(this.s, this.changes);
    if (this.changes.register.writer()) this.changes.leave();
    this.chain.clear();
    for (const t of ['team_sent', 'team_unsent', 'team_book']) this.s.db.run(`DELETE FROM ${t}`);
  }

  draft(): Pick<TeamActOp, 'seq' | 'stamp' | 'seen'> {
    this.takeOver();
    // Les autres lots de l'équipe doivent être fermés : celui d'actes en cite la suite, et l'état de l'équipe les veut tous.
    const key = this.currentTeamKey();
    if (key) this.sealTeam(key);
    // Sans clé en service, les saisies communes attendent la neuve : ce lot d'actes passera devant elles.
    const waiting = this.changes.nextTeamToSeal();
    return { ...this.changes.draft(), ...(waiting ? { seq: waiting.header.seq } : {}) };
  }

  write({ method, acts, identity, key }: LogWrite): TeamActOp {
    // Après le départ, plus rien ne se ferme ici.
    if (isExit(acts, this.deviceId())) this.sealAll();
    const current = this.membership.ops().length === 0 ? key : this.currentTeamKey();
    if (current) this.sealTeam(current, identity);
    const waiting = this.changes.nextTeamToSeal();
    if (waiting) this.keepAside(TEAM, waiting.header.seq - 1);
    const { seen } = this.changes.draft();
    this.changes.act(acts, method);
    this.sealTeam(key, identity);
    const deviceId = this.deviceId();
    const op = this.changes.register.op(TEAM, { deviceId, seq: this.changes.register.received(TEAM)[deviceId]! })!;
    if (waiting) giveAgain(this.s, this.changes);
    return { deviceId, seq: op.seq, sha256: op.sha256!, stamp: op.stamp, seen, acts };
  }

  ownDigest(scope: string, seq: number): string | null {
    return this.changes.register.op(scope, { deviceId: this.deviceId(), seq })?.sha256 ?? null;
  }

  refusedFrom(deviceId: string, until: (scope: string) => number): TeamScope[] {
    return this.s.db
      .all<{ scope: string; descriptor: string; first: number }>("SELECT s.scope, s.descriptor, min(o.seq) AS first FROM team_ops o JOIN team_scopes s ON s.scope = o.scope WHERE o.device_id = ? AND o.state = 'refused' GROUP BY s.scope", deviceId)
      .filter(({ scope, first }) => first <= until(scope))
      .map((r) => JSON.parse(r.descriptor) as TeamScope);
  }

  waiting(): boolean {
    return this.unsent() > 0;
  }

  pending(): ReturnType<TeamLog['pending']> {
    const { db } = this.s;
    const mark = JSON.stringify([
      db.get("SELECT count(*) AS n, max(rowid) AS last, sha256 FROM team_ops WHERE scope = 'team' AND state = 'waiting'"),
      db.get("SELECT count(*) AS n, max(rowid) AS last, sha256 FROM team_links INDEXED BY team_links_closed WHERE scope = 'team' AND envelope IS NOT NULL"),
    ]);
    return {
      mark,
      acts: (keyOf) => [
        ...db.all<{ sha256: string; by: string }>("SELECT sha256, device_id AS by FROM team_ops WHERE scope = 'team' AND state = 'waiting' AND acts <> '[]' ORDER BY rowid").flatMap(({ sha256, by }) => {
          const known = this.peeked.get(sha256);
          if (known) return known;
          const { acts } = db.get<{ acts: string }>("SELECT acts FROM team_ops WHERE scope = 'team' AND device_id = ? AND sha256 = ?", by, sha256)!;
          const read = (JSON.parse(acts) as TeamAct[]).map((act) => ({ by, act }));
          this.peeked.set(sha256, read);
          return read;
        }),
        ...this.chain.closedKeys(TEAM).flatMap((keyId) => {
          const key = keyOf(keyId);
          if (!key) return [];
          return this.chain.closedWith(TEAM, keyId).flatMap(({ sha256 }) => {
            const known = this.peeked.get(sha256);
            if (known) return known;
            const { envelope } = readEnvelope(Buffer.from(this.chain.envelope(TEAM, sha256)!, 'utf8'))!;
            const acts = (openOp(envelope, key)?.acts ?? []).map((act) => ({ by: envelope.header.deviceId, act }));
            this.peeked.set(sha256, acts);
            return acts;
          });
        }),
      ],
    };
  }
  closers(scope: string): readonly string[] {
    return this.chain.keys(scope);
  }

  received(scope: string): TeamHeads | null;
  received(): Record<string, TeamSeen> | null;
  received(scope?: string): TeamHeads | null | Record<string, TeamSeen> {
    return scope === undefined ? this.receipt() : this.headsOf(scope);
  }
  heldFrom(deviceId: string): TeamCut {
    return this.chain.headsFrom(deviceId);
  }
  digestOf(scope: string, { deviceId, seq }: { deviceId: string; seq: number }): string | null {
    return this.chain.digest(scope, deviceId, seq);
  }
  private headsOf(scope: string): TeamHeads | null {
    const role = this.role(scope);
    if (role === null || (!this.chain.isLooked(scope) && (role === 'check' || !this.startedHere(scope)))) return null;
    return this.chain.heads(scope);
  }
  /** L'équipe se lit en premier, et un projet partagé d'ici n'avait rien avant. Tout le reste a pu commencer sans cet ordinateur. */
  private startedHere(key: string): boolean {
    const scope = this.changes.register.scopes().find((x) => x.key === key)?.scope;
    return key === TEAM || (scope !== undefined && 'by' in scope && scope.by === this.membership.self()?.device_id);
  }
  private receipt(): Record<string, TeamSeen> | null {
    const state = this.membership.state();
    // Au nom d'une feuille de secours, rien ne se dit reçu : l'ordinateur neuf n'est pas encore de l'équipe.
    if (!state || this.halted || this.membership.self()?.status !== 'active' || this.membership.sheetInUse() !== null) return null;
    // Un lot dont la clé manque est gardé fermé : il compte comme reçu, et s'ouvrira quand elle viendra.
    const followed = [...new Set([...this.changes.register.scopes().map((x) => x.key), ...scopesOf(state).map(teamScopeKey).filter((scope) => this.roleIn(state, scope) === 'check')])];
    const seen = followed.map((scope): [string, TeamSeen] => [scope, Object.fromEntries(Object.entries(this.chain.heads(scope)).map(([id, h]) => [id, h.seq]))]);
    // Les ordinateurs encore dans l'équipe d'abord.
    const present = new Map(state.listDevices().filter((d) => !d.removed).map(({ device }) => [device.id, device.memberId]));
    return Object.fromEntries(seen.filter(([, heads]) => Object.keys(heads).length > 0).map(([scope, heads]) => [scope, boundedHeads(heads, (seq) => seq, (id) => present.get(id))] as const).sort(([a], [b]) => (a < b ? -1 : 1)));
  }

  /* ---------------------------------------------------------------- Fermer */

  /** Clé en service de la portée « équipe ». Un ordinateur retiré tient encore la précédente : aucune saisie ne se ferme avec elle. */
  private currentTeamKey(): ScopeKey | null {
    const state = this.membership.state();
    return state && (this.ring()?.current(state, TEAM_SCOPE) ?? null);
  }
  /**
   * La clé en service, sinon la plus récente tenue ici : la neuve est peut-être dans un lot qui attend justement la preuve d'un double. Seulement pour une note
   * qui ne dit rien de plus que les en-têtes du dossier.
   */
  private latestTeamKey(state: TeamState): ScopeKey | null {
    const ring = this.ring();
    const keyId = state.keyIdsOf(TEAM_SCOPE).findLast((id) => ring?.get(TEAM_SCOPE, id));
    const last = keyId === undefined ? null : ring!.get(TEAM_SCOPE, keyId);
    return this.currentTeamKey() ?? (last ? { keyId: keyId!, key: last } : null);
  }
  private sealTeam(key: ScopeKey, identity: DeviceIdentity | null = this.identity()): void {
    if (!identity) return;
    for (let next = this.changes.nextTeamToSeal(); next; next = this.changes.nextTeamToSeal()) this.seal(next, key, identity);
    this.syncTeam();
  }
  private seal({ scope, header, op }: Unsealed, { keyId, key }: ScopeKey, identity: DeviceIdentity): void {
    const sealed = sealOp(identity, { format: TEAM_ENVELOPE_FORMAT, version: TEAM_ENVELOPE_VERSION, teamId: identity.teamId, ...header, keyId }, op, key);
    this.changes.sealed(teamScopeKey(scope), header.seq, sealed.sha256, sealed.bytes.toString('utf8'));
  }

  /** Ferme ce qui peut l'être : la clé d'une portée peut manquer, le temps qu'un administrateur la remette. */
  private sealAll(): void {
    const identity = this.identity();
    if (!identity || !this.isIn()) return;
    const keyOf = (scope: TeamScope): ScopeKey | null => {
      const state = this.membership.state();
      return state && (scope.kind === 'team' || !this.isRenewing()) ? this.membership.ring().current(state, scope) : null;
    };
    for (;;) {
      const next = this.changes.nextToSeal((scope) => keyOf(scope) !== null);
      if (!next) return;
      this.s.tx(() => {
        this.seal(next, keyOf(next.scope)!, identity);
        if (next.scope.kind === 'team') this.syncTeam();
      });
    }
  }
  /** Ferme ce qu'un projet a d'écrit ici : un acte qui le concerne pourra le citer. */
  sealScope(project: TeamProjectScope): void {
    for (const scope of [project, timeScopeOf(project)]) this.sealOne(scope);
  }
  private sealOne(scope: TeamScope): void {
    const identity = this.identity();
    const state = this.membership.state();
    const key = identity && state && this.membership.ring().current(state, scope);
    const team = key && this.currentTeamKey();
    if (!identity || !team) return;
    this.s.tx(() => {
      this.sealTeam(team, identity);
      for (let next = this.changes.nextIn(scope); next; next = this.changes.nextIn(scope)) this.seal(next, key, identity);
    });
  }

  /** Les lots de l'équipe jugés ici et fermés passent aux membres, tous et dans l'ordre. */
  private syncTeam(): void {
    const { db } = this.s;
    const teamId = this.membership.self()?.team_id;
    const count = (sql: string, ...args: string[]): number => db.get<{ n: number }>(sql, ...args)!.n;
    if (teamId === undefined || count('SELECT count(*) AS n FROM team_acts WHERE team_id = ?', teamId) === count("SELECT count(*) AS n FROM team_ops WHERE scope = 'team' AND state <> 'waiting' AND sha256 IS NOT NULL AND coalesce(reason, '') NOT IN ('malformed', 'dated')")) return;
    const known = new Set(db.all<{ at: string }>("SELECT device_id || ' ' || seq AS at FROM team_acts WHERE team_id = ?", teamId).map((r) => r.at));
    this.s.tx(() => {
      for (const op of this.changes.teamOps()) if (!op.sha256.startsWith('local:') && !known.has(`${op.deviceId} ${op.seq}`)) this.membership.receive(op);
    });
  }

  /* ---------------------------------------------------------------- Envoyer (TeamLedger) */

  own(): Record<string, OwnLots> {
    this.foreign.clear();
    // Pas encore sous sa nouvelle identité : le transport n'a rien d'elle, et l'ancienne n'a rien perdu.
    if (!this.isOwnWriter()) return {};
    const own = this.s.db.all<{ scope: string; made: number }>('SELECT * FROM (SELECT s.scope, (SELECT max(o.seq) FROM team_ops o WHERE o.scope = s.scope AND o.device_id = ?) AS made FROM team_scopes s) WHERE made IS NOT NULL', this.deviceId());
    return Object.fromEntries(
      own.map(({ scope, made }) => {
        const deposited = this.sent(scope);
        return [scope, { made, deposited, sha256: deposited === 0 ? null : this.ownDigest(scope, deposited) }];
      }),
    );
  }

  outgoing(): OutgoingLots[] {
    if (this.halted || this.isRenewing() || !this.identity() || this.membership.sheetInUse() !== null) return [];
    if (this.isIn()) return this.lotsToSend(teamFirst(this.ready.keys()));
    // Le départ part en dernier : qui le lit trouve déjà le reste.
    return this.hasQuit() ? this.lotsToSend([...this.ready.keys()].sort((a, b) => Number(a === TEAM) - Number(b === TEAM))) : [];
  }
  private isOut(): boolean {
    return this.membership.standing() === 'out';
  }
  /** Le retrait de cet ordinateur, écrit ici, n'est pas encore parti. */
  private isLeaving(): boolean {
    const own = this.deviceId();
    const unsent = this.s.db.all<{ acts: string }>("SELECT acts FROM team_ops WHERE scope = 'team' AND device_id = ? AND seq > ? AND sha256 IS NOT NULL", own, this.sent(TEAM));
    return unsent.some(({ acts }) => (JSON.parse(acts) as TeamAct[]).some((act) => act.kind === 'device-remove' && act.deviceId === own));
  }
  private lotsToSend(scopes: readonly string[]): OutgoingLots[] {
    return scopes.flatMap((scope) => {
      if (this.foreign.has(scope)) return [];
      const next = this.sent(scope) + 1;
      const lots = this.runOf(scope, this.deviceId(), next, this.ready.get(scope) ?? 0);
      return lots.length === 0 ? [] : [{ scope, from: lots[0]!.seq, envelopes: lots.map((l) => l.bytes), afterErased: lots[0]!.seq > next }];
    });
  }
  /** Première suite sans trou des lots d'un ordinateur, le sien compris, entre ces deux numéros. */
  private runOf(scope: string, deviceId: string, from: number, upTo: number): { seq: number; bytes: Buffer }[] {
    const lots: { seq: number; bytes: Buffer }[] = [];
    let size = 0;
    for (const lot of this.lotsOf(scope, deviceId, from)) {
      if (lot.seq > upTo || (lots.length > 0 && (size + lot.bytes.length > RUN_BYTES || lots.length >= RUN_LOTS || lot.seq !== lots.at(-1)!.seq + 1))) break;
      lots.push(lot);
      size += lot.bytes.length;
    }
    return lots;
  }
  /** Octets exacts des lots gardés ici, dans l'ordre. D'un lot reçu, ou rangé par le ménage, ne reste que le scellé : le registre rend le contenu, s'il l'a encore. */
  private *lotsOf(scope: string, deviceId: string, from: number): Generator<{ seq: number; bytes: Buffer }> {
    for (let next = from; ; ) {
      const kept = this.chain.kept(scope, deviceId, next, RUN_LOTS);
      for (const { seq, sha256, text, isWhole } of kept) {
        if (this.erased.has(sha256)) continue;
        const bytes = isWhole ? Buffer.from(text, 'utf8') : this.closeAgain(scope, { deviceId, seq }, JSON.parse(text) as TeamSeal, sha256);
        if (bytes) yield { seq, bytes };
        // Contrôlé sans être lu, ou sa clé manque : rien ne dit qu'il est effacé.
        else if (!this.erased.has(sha256)) return;
      }
      if (kept.length < RUN_LOTS) return;
      next = kept.at(-1)!.seq + 1;
    }
  }
  private closeAgain(scope: string, ref: OpRef, seal: TeamSeal, sha256: string): Buffer | null {
    const key = this.ring()?.get(seal.header.scope, seal.header.keyId);
    const op = this.changes.contentOf(scope, ref);
    if (!key || !op) return null;
    const bytes = closeAgain(seal, op, key, sha256);
    if (!bytes) this.erased.add(sha256);
    return bytes;
  }
  /** En-tête d'un lot gardé ici ; `null` : aucun sous ce numéro. */
  private headerOf(scope: string, deviceId: string, seq: number): TeamHeader | null {
    const [lot] = this.chain.kept(scope, deviceId, seq, 1);
    return lot?.seq === seq ? (JSON.parse(lot.text) as TeamSeal).header : null;
  }
  deposited(scope: string, last: number): void {
    if (last > this.sent(scope)) this.setSent(scope, last);
  }
  rewind(scope: string, last: number): void {
    this.setSent(scope, last);
    // Le dossier a pu perdre les contenus avec les lots, ceux des autres aussi.
    this.ready.set(scope, last);
    this.placed.clear();
    this.recheck();
  }
  private recheck(): void {
    this.files.recheck();
    this.members.sheets.recheck();
    this.texts.recheck();
  }

  /** Lots des autres absents de ces fiches, dans les portées lues ici. */
  private lostFrom(heads: readonly TeamHead[]): MissingLots[] {
    const state = this.membership.state();
    if (!state || this.halted || !this.isIn()) return [];
    const scopes = this.changes.register.scopes().flatMap(({ key }) => (this.roleIn(state, key) === 'read' ? [key] : []));
    return lostLots({ heads, state, ops: this.membership.ops(), chain: this.chain, scopes, teamId: this.identity()?.teamId ?? '', own: this.deviceId(), isMine: this.hooks.isMine });
  }
  mendable(): MendableLots[] {
    if (this.halted || this.isRenewing() || !this.isIn()) return [];
    const [deviceId, signKey] = [this.deviceId(), this.identity()?.signing.publicKey];
    const own = signKey === undefined ? [] : this.changes.register.scopes().map(({ key: scope }) => ({ scope, deviceId, signKey, to: this.sent(scope), isGone: false, isOwn: true }));
    return [...own.filter((m) => m.to > 0), ...this.lostFrom([]).flatMap(({ scope, deviceId: gone, signKey: key, isGone }) => (isGone ? [{ scope, deviceId: gone, signKey: key, to: this.chain.heads(scope)[gone]!.seq, isGone, isOwn: false }] : []))];
  }
  missing(heads: readonly TeamHead[]): MissingLots[] {
    const missing = this.lostFrom(heads);
    // La place a perdu des envois des autres : leurs contenus aussi, même si cet ordinateur n'avait lui-même rien envoyé.
    if (missing.length > 0 && !this.isMissing) this.recheck();
    this.isMissing = missing.length > 0;
    return missing;
  }
  resend({ scope, deviceId, from }: Pick<MissingLots, 'scope' | 'deviceId' | 'from'>): readonly Uint8Array[] {
    const lots = this.runOf(scope, deviceId, from, Infinity);
    return lots[0]?.seq === from ? lots.map((l) => l.bytes) : [];
  }

  compare(scope: string, from: number, envelopes: readonly Uint8Array[]): 'same' | 'forked' | 'foreign' {
    const mine = this.identity()?.signing.publicKey;
    let verdict: 'same' | 'foreign' = 'same';
    for (const [i, bytes] of envelopes.entries()) {
      const read = readEnvelope(bytes);
      if (read && read.sha256 === this.ownDigest(scope, from + i)) continue;
      const header = read?.envelope.header;
      if (read && header?.deviceId === this.deviceId() && header.seq === from + i && teamScopeKey(header.scope) === scope && mine !== undefined && isSignedBy(read.seal, mine)) {
        this.halted = true;
        return 'forked';
      }
      verdict = 'foreign';
    }
    if (verdict === 'foreign') this.foreign.add(scope);
    return verdict;
  }

  /** Des fichiers n'ont pas eu le temps de passer. */
  private filesLeft = false;
  counts(): ReturnType<TeamLedger['counts']> {
    const toSend = this.isIn() ? this.unsent() : this.hasQuit() ? this.closedUnsent() : 0;
    const files = this.isIn() ? this.files.remaining() : null;
    const left = files ? { files } : {};
    // Ordinateur retiré : ce qui restait fermé le restera.
    if (this.isOut()) return { toSend, waiting: 0, ...left };
    // Ce qu'un ordinateur écarté dépose encore, ou celui qu'il inscrit, ne se lira jamais : personne ne l'attend.
    const state = this.membership.state();
    const present = state && new Set(state.listDevices().filter((d) => !d.removed).map((d) => d.device.id));
    const lost = this.unreadAdmins();
    const lots = [...this.s.db.all<{ scope: string; deviceId: string; n: number }>(`SELECT scope, device_id AS deviceId, count(*) AS n FROM team_ops WHERE state = 'waiting' AND scope <> ? AND ${LIVE} GROUP BY scope, device_id`, lost), ...this.chain.countClosed(lost)].filter((l) => l.scope !== ADMINS || this.isAdminDevice(l.deviceId));
    const waiting = lots.reduce((n, l) => n + (present === null || present.has(l.deviceId) ? l.n : 0), 0);
    return { toSend, waiting, filesLeft: this.filesLeft, ...left };
  }
  private closedUnsent(): number {
    return this.s.db.get<{ n: number }>('SELECT count(*) AS n FROM team_ops o LEFT JOIN team_sent d ON d.scope = o.scope WHERE o.device_id = ? AND o.sha256 IS NOT NULL AND o.seq > coalesce(d.seq, 0)', this.deviceId())!.n;
  }

  held(): TeamHeld | null {
    if (this.membership.standing() === 'out') return null;
    const now = Date.parse(this.s.clockNow());
    const early = (stamp: string): boolean => isAhead(parseHlc(stamp), now);
    const present = new Set(this.membership.state()?.listDevices().filter((d) => !d.removed).map((d) => d.device.id));
    const lots = this.s.db.all<{ scope: string; d: string; reason: string; stamp: string }>(`SELECT scope, device_id AS d, reason, stamp FROM team_ops WHERE state = 'waiting' AND reason IN ('version', 'clock') AND scope <> ? AND ${LIVE} ORDER BY rowid`, this.unreadAdmins()).filter(({ scope, d }) => present.has(d) && (scope !== ADMINS || this.isAdminDevice(d)));
    const by = (test: (lot: { reason: string; stamp: string }) => boolean): string[] => [...new Set(lots.filter(test).map(({ d }) => d))];
    // Le dernier lot d'ici dans chaque portée : s'il en reste à fermer, il en est, et sa date est la plus tardive.
    const own = this.changes.register
      .scopes()
      .flatMap(({ key }) => this.s.db.get<{ stamp: string; sha256: string | null }>('SELECT stamp, sha256 FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq DESC LIMIT 1', key, this.deviceId()) ?? [])
      .reduce((last, l) => (l.sha256 === null && l.stamp > last ? l.stamp : last), '');
    const held = { newer: by((l) => l.reason === 'version'), ahead: by((l) => l.reason === 'clock' && early(l.stamp)), until: own !== '' && early(own) ? new Date(parseHlc(own).wall - MAX_AHEAD_MS).toISOString() : null };
    return held.newer.length + held.ahead.length > 0 || held.until !== null ? held : null;
  }
  /** Portée des administrateurs quand rien ne s'y lit ici : ses demandes et ses arbitrages ne s'attendent pas. */
  private unreadAdmins(): string {
    return this.roleIn(this.membership.state(), ADMINS) === 'read' ? '' : ADMINS;
  }
  /** N'importe qui peut déposer dans la portée des administrateurs ; seul ce qui vient de l'un d'eux s'attend. */
  private isAdminDevice(deviceId: string): boolean {
    const state = this.membership.state();
    const memberId = state?.listDevices().find((d) => d.device.id === deviceId && !d.removed)?.device.memberId;
    return state?.listMembers().some((m) => m.id === memberId && m.admin && !m.removed) ?? false;
  }
  private unsent(): number {
    const state = this.membership.state();
    const own = this.s.db.all<{ scope: string; open: number; n: number }>(
      `SELECT s.scope, s.closed_at IS NULL AS open, (SELECT count(*) FROM team_ops o WHERE o.scope = s.scope AND o.device_id = ?
         AND o.seq > coalesce((SELECT seq FROM team_sent d WHERE d.scope = s.scope), 0) AND (s.closed_at IS NULL OR o.sha256 IS NOT NULL)
         AND coalesce(o.sha256, '') NOT IN (SELECT value FROM json_each(?))) AS n FROM team_scopes s`,
      this.deviceId(),
      JSON.stringify([...this.erased]),
    );
    // Un projet fermé à la personne : ce qu'elle y avait écrit ne partira plus.
    return own.filter((x) => x.scope === TEAM || (!this.isRenewing() && (x.open === 0 || this.roleIn(state, x.scope) === 'read'))).reduce((n, x) => n + x.n, 0);
  }

  /** Dépose, à côté des lots fermés, les contenus qu'ils citent ; un lot n'est prêt qu'ensuite. Un contenu tenu ne retient que sa portée. */
  private async placeContents(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    const own = await local(() => {
      const made = this.s.db.all<{ scope: string; seq: number }>(
        `SELECT * FROM (SELECT s.scope, (SELECT o.seq FROM team_ops o WHERE o.scope = s.scope AND o.device_id = ? AND o.sha256 IS NOT NULL ORDER BY o.seq DESC LIMIT 1) AS seq FROM team_scopes s) WHERE seq IS NOT NULL`,
        this.deviceId(),
      );
      // Pendant un changement d'identité, seule la portée « équipe » part : le contenu d'un projet ne le retient pas.
      return new Map(made.filter(({ scope }) => scope === TEAM || !this.isRenewing()).map(({ scope, seq }) => [scope, seq]));
    });
    await eachApart(teamFirst(own.keys()).map((scope) => async () => {
      const seq = own.get(scope)!;
      const from = await local(() => Math.max(this.sent(scope), this.ready.get(scope) ?? 0));
      const cited = await local(() => this.s.db.all<{ seq: number; cells: string }>("SELECT seq, cells FROM team_rows WHERE scope = ? AND device_id = ? AND seq > ? AND seq <= ? AND cells LIKE '%\"large\"%' ORDER BY seq", scope, this.deviceId(), from, seq));
      for (const { seq: at, cells } of cited) {
        for (const cell of JSON.parse(cells) as TeamCell[]) {
          if (!('large' in cell)) continue;
          const content = await local(() => {
            const header = this.headerOf(scope, this.deviceId(), at);
            const key = header && this.ring()?.get(header.scope, header.keyId);
            if (!header || !key) return null;
            const place = { teamId: header.teamId, scope: header.scope, sha256: cell.large };
            const name = contentName(place, key);
            return this.placed.has(name) ? { name, bytes: null } : { name, bytes: closeContent(place, key, Buffer.from(this.changes.register.text(cell.large), 'utf8')) };
          });
          if (!content) throw new Error('Un lot d’ici ne se relit pas.');
          if (content.bytes) await transport.putBlob({ scope, kind: 'file', name: content.name }, content.bytes, signal);
          this.placed.add(content.name);
        }
      }
      this.ready.set(scope, Math.max(seq, from));
    }));
  }

  /** Ferme et dépose tout ce qui peut partir. */
  private async flush(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    await this.base(() => this.sealAll());
    await eachApart([
      () => this.placeContents(transport, signal, this.base),
      async () => {
        for (;;) {
          const [next] = await this.base(() => this.lotsToSend(this.isRenewing() ? [TEAM] : teamFirst(this.ready.keys())));
          if (!next) return;
          await transport.append(next.scope, next.from, next.envelopes, signal);
          await this.base(() => this.deposited(next.scope, next.from + next.envelopes.length - 1));
        }
      },
    ]);
  }
  async send(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    await this.flush(transport, signal);
    if (await this.base(() => this.waiting())) throw new PosError('CONFLICT', 'Des envois attendent encore. Project OS réessaiera.');
  }

  /* ---------------------------------------------------------------- Recevoir (TeamLedger) */

  next(head: TeamHead): number | null {
    if (this.membership.self()?.status !== 'active' || head.deviceId === this.deviceId() || this.role(head.scope) === null) return null;
    if (this.role(head.scope) === 'read') this.chain.dropUnread(head.scope, head.deviceId);
    const last = this.chain.last(head.scope, head.deviceId);
    if (!last || head.seq > last.seq) {
      const from = (last?.seq ?? 0) + 1;
      return from > this.readUpTo(head.scope, head.deviceId) ? null : from;
    }
    const known = this.chain.digest(head.scope, head.deviceId, head.seq);
    if (known !== null && known !== head.sha256) this.suspect(head.scope, head.deviceId);
    return null;
  }

  /** D'un ordinateur écarté, au-delà de ce qui compte : ce qui manque ou ne se lit pas ne gêne personne. */
  isPast({ scope, deviceId }: TeamHead): boolean {
    return (this.chain.last(scope, deviceId)?.seq ?? 0) >= this.countedUpTo(scope, deviceId);
  }

  receive(scope: string, deviceId: string, from: number, envelopes: readonly Uint8Array[]): void {
    const role = this.role(scope);
    if (role === null) return;
    if (role === 'read') this.chain.dropUnread(scope, deviceId);
    let last: Link | null = this.chain.last(scope, deviceId);
    const upTo = this.readUpTo(scope, deviceId);
    let i = 0;
    let bad = false;
    const store = (): boolean =>
      this.s.tx(() => {
        for (; i < envelopes.length; i++) {
          const read = readEnvelope(envelopes[i]!);
          bad = !isFrom(read, scope, deviceId);
          if (!read || bad) return true;
          const { header } = read.envelope;
          // Un lot juste, mais à la place d'un autre : la suite ne se lirait jamais, sans rien dire.
          if (header.seq !== from + i) return (bad = true);
          if (header.seq <= (last?.seq ?? 0)) continue;
          if (header.seq > upTo) return true;
          if (header.seq !== (last?.seq ?? 0) + 1) return true;
          const verdict = this.membership.verify(read);
          if (verdict === 'unknown') return false;
          if (verdict === 'bad') return (bad = true);
          if (header.previous !== (last?.sha256 ?? null)) {
            this.suspect(scope, deviceId);
            return true;
          }
          this.chain.add(scope, read, role === 'read' ? envelopes[i]! : null);
          last = { seq: header.seq, sha256: read.sha256 };
        }
        return true;
      });
    const done = store();
    if (scope !== TEAM) {
      if (role === 'read') this.open(scope);
      // Ce qui précède le lot faux est juste : il reste.
      if (bad) throw damaged();
      return;
    }
    // L'inscription de l'auteur est peut-être dans ce qui vient d'arriver.
    this.openAndJudge();
    if (!done && store()) this.openAndJudge();
    if (bad) throw damaged();
  }
  private readFrom(scope: string, deviceId: string, bytes: Uint8Array): ReadEnvelope {
    const read = readEnvelope(bytes);
    if (!read || !isFrom(read, scope, deviceId)) throw damaged();
    return read;
  }

  private present(): ReadonlyMap<string, string> {
    return new Map((this.membership.state()?.listDevices() ?? []).filter((d) => !d.removed).map(({ device }) => [device.id, device.memberId]));
  }
  /**
   * Un ordinateur écarté se lit jusqu'où les administrateurs l'ont dit, puis jusqu'au lot qu'attend un autre lot tenu ici, si sa suite existe (`takeMissing`).
   * Au-delà, rien n'en vaudra jamais. Un administrateur fait exception (D-545) : son propre retrait, écrit sans connaître celui-là, a pu arriver en même temps.
   * Ses lots suivants pour l'équipe se lisent donc aussi, jusqu'à une limite que tous calculent pareil : l'issue ne dépend pas de l'ordre où l'on lit le dossier.
   */
  private readUpTo(scope: string, deviceId: string): number {
    const upTo = this.countedUpTo(scope, deviceId);
    // La marge part de la coupure seule : comptée depuis les lots que d'autres citent, elle avancerait avec eux.
    return this.isContestable(scope, deviceId) ? Math.max(upTo, (this.membership.state()?.lastCounted(scope, deviceId) ?? 0) + CONTEST_LOTS) : upTo;
  }
  private countedUpTo(scope: string, deviceId: string): number {
    const end = this.membership.state()?.lastCounted(scope, deviceId) ?? null;
    if (end === null) return Infinity;
    // Un administrateur lit aussi ce qui était déjà au dossier quand il a appris le retrait : il peut avoir à le rendre.
    const before = this.roleIn(this.membership.state(), scope) !== null && this.scopesNow?.checks ? this.membership.lastInTime(deviceId)(scope) : 0;
    return Math.max(end, before, this.proven.get(`${scope} ${deviceId}`) ?? 0);
  }
  private isContestable(scope: string, deviceId: string): boolean {
    const memberId = scope === TEAM ? this.membership.memberOf(deviceId) : null;
    return memberId !== null && memberId !== undefined && this.membership.state()?.wasAdmin(memberId) === true;
  }
  /**
   * L'auteur de ce lot est écarté, et une autre personne a jugé ce même lot : l'attendre bloquerait tout ce qu'elle a écrit depuis. Tant que son auteur est
   * en place, l'attente reste : elle fait chercher la preuve des deux versions.
   */
  private isVouched(scope: string, { deviceId, seq }: { deviceId: string; seq: number }): boolean {
    const present = this.present();
    if (present.size === 0 || present.has(deviceId)) return false;
    const author = this.membership.memberOf(deviceId);
    return [...this.citations.of(scope, deviceId)].some(([by, heads]) => this.membership.memberOf(by) !== author && heads.some((head) => head.seq >= seq && this.chain.digest(scope, deviceId, head.seq) === head.sha256));
  }

  /** Le droit de lire est revenu : ce qui n'a été que contrôlé est à reprendre, même chez qui n'a plus rien dans le dossier. */
  private rereadOpened(): void {
    for (const { key } of this.changes.register.scopes()) {
      if (this.role(key) !== 'read') this.reading.delete(key);
      else if (!this.reading.has(key)) {
        this.chain.dropAllUnread(key);
        this.reading.add(key);
      }
    }
  }

  /**
   * Lots absents que cite le prochain geste à juger de chaque ordinateur : ceux qui suivent attendent derrière lui, et une fausse citation ne retient ainsi que
   * son auteur. Dans un projet contrôlé sans être lu, rien ne se juge : les derniers lots cités.
   */
  private missingLots(): MissingLot[] {
    const own = this.deviceId();
    const state = this.membership.state();
    const found = new Map<string, MissingLot>();
    const note = (scope: string, deviceId: string, head: Link): void => {
      const last = this.chain.last(scope, deviceId)?.seq ?? 0;
      // À partir d'un double prouvé, rien ne s'attend plus de cet ordinateur (`TeamChanges.isMissing`) : seule compte la version retenue, plus bas.
      if (deviceId !== own && this.role(scope) !== null && head.seq > last && last < (state?.forkedFrom(scope, deviceId) ?? Infinity) - 1) found.set(`${scope} ${deviceId} ${head.seq} ${head.sha256}`, { scope, deviceId, head });
    };
    const blocked = this.s.db.all<{ scope: string; deviceId: string; of: number; judged: number }>(
      `SELECT w.scope, w.device_id AS deviceId, coalesce(h.seq, 0) AS judged, coalesce(o.part_of, 1) AS of
       FROM (SELECT scope, device_id FROM team_ops WHERE state = 'waiting' UNION SELECT scope, device_id FROM team_links WHERE envelope IS NOT NULL) w
       LEFT JOIN team_heads h ON h.scope = w.scope AND h.device_id = w.device_id
       LEFT JOIN team_ops o ON o.scope = w.scope AND o.device_id = w.device_id AND o.seq = coalesce(h.seq, 0) + 1`,
    );
    for (const { scope, deviceId, judged, of } of blocked) {
      if (this.role(scope) === null) continue;
      for (const { seen, teamSeen } of this.chain.headers(scope, deviceId, judged + 1, judged + of)) {
        for (const [id, head] of Object.entries(seen)) note(scope, id, head);
        for (const [id, head] of Object.entries(teamSeen)) note(TEAM, id, head);
      }
    }
    for (const { scope, deviceId, by } of this.citations.all()) if (this.role(scope) === 'check') for (const heads of by.values()) note(scope, deviceId, heads.at(-1)!);
    // Deux versions prouvées : celle que l'équipe a retenue, si elle n'est pas ici.
    for (const scope of state ? scopesOf(state) : []) {
      const key = teamScopeKey(scope);
      if (this.role(key) !== null) for (const { deviceId, seq, sha256 } of state!.wantedVersions(scope)) if (deviceId !== own && this.chain.digest(key, deviceId, seq) !== sha256) found.set(`${key} ${deviceId} ${seq} ${sha256}`, { scope: key, deviceId, head: { seq, sha256 } });
    }
    return [...found.values()];
  }
  /** Prend les lots cités que le dossier ne montre pas, ou pas encore, comme à lire. Vrai : quelque chose a avancé. */
  private async takeMissing(transport: TeamTransport, signal: AbortSignal, local: InBase, budget: Budget): Promise<boolean> {
    const teamId = await local(() => this.membership.self()?.team_id);
    const missing = teamId === undefined ? [] : await local(() => this.missingLots());
    this.taker.keepOnly(missing);
    const names = new Map<string, ReadonlySet<string>>();
    const start = this.missingFrom;
    let moved = false;
    for (let i = 0; i < missing.length && budget.lots > 0 && budget.bytes > 0; i++) {
      this.missingFrom = (start + i + 1) % missing.length;
      const want = missing[(start + i) % missing.length]!;
      const { scope, deviceId, head } = want;
      const known = await local(() => ({
        digest: (seq: number) => this.chain.digest(scope, deviceId, seq),
        verify: (read: ReadEnvelope) => this.membership.verify(read),
        replaces: (seq: number, path: readonly Link[]) => this.mayReplace(scope, deviceId, seq, path),
        beyond: head.seq > this.readUpTo(scope, deviceId),
      }));
      if (!names.has(scope)) names.set(scope, new Set((await ifThere(transport.listBlobs(scope, 'file', signal)))?.map((b) => b.name)));
      const taken = await ifThere(this.taker.take(teamId!, want, known, names.get(scope)!, BOOK_TIMES.relayMs, budget, transport, signal, local));
      if (taken === null) continue;
      const before = await local(() => this.chain.last(scope, deviceId)?.sha256 ?? null);
      const double = 'double' in taken ? taken.double : await ifThere(local(() => this.storeTaken(want, taken)));
      if (double && (await local(() => this.membership.adoptProofs(this.proofWith(double))))) moved = true;
      if ((await local(() => this.chain.last(scope, deviceId)?.sha256 ?? null)) !== before) moved = true;
    }
    return moved;
  }
  /** Range une suite reprise chez d'autres. Rend le scellé d'une autre version d'un lot tenu ici, si elle ne peut pas le remplacer. */
  private storeTaken({ scope, deviceId, head }: MissingLot, { from, lots, path }: Extract<Taken, { lots: unknown }>): ReadEnvelope['seal'] | null {
    // La base a pu avancer depuis la recherche.
    if (from > (this.chain.last(scope, deviceId)?.seq ?? 0) + 1) return null;
    const reads = lots.map((bytes) => readEnvelope(bytes)!);
    const news = reads.findIndex((read, i) => this.chain.digest(scope, deviceId, from + i) !== read.sha256);
    if (news < 0) return null;
    const first = from + news;
    const isNew = this.chain.digest(scope, deviceId, first) === null;
    if (!isNew && !this.mayReplace(scope, deviceId, first, path)) return reads[news]!.seal;
    // Elle se tient du lot cité jusqu'à ceux d'ici : le reste peut aussi se lire chez son auteur.
    const at = `${scope} ${deviceId}`;
    this.proven.set(at, Math.max(this.proven.get(at) ?? 0, head.seq));
    if (isNew) this.receive(scope, deviceId, first, lots.slice(news));
    else this.replaceFrom(scope, deviceId, first, lots.slice(news));
    return null;
  }
  /** La version citée remplace celle d'ici : le double est prouvé, et l'équipe n'en a pas retenu une autre. */
  private mayReplace(scope: string, deviceId: string, seq: number, path: readonly Link[]): boolean {
    const state = this.membership.state();
    if (!state?.isForkedAt(scope, { deviceId, seq })) return false;
    const known = this.roleIn(state, scope) !== null ? this.scopesNow?.all.get(scope) : undefined;
    const pin = state.wantedVersions(known ?? TEAM_SCOPE).find((w) => w.deviceId === deviceId);
    return !pin || path.some((l) => l.sha256 === pin.sha256);
  }
  private replaceFrom(scope: string, deviceId: string, first: number, lots: readonly Uint8Array[]): void {
    this.s.tx(() => {
      if (this.changes.register.isOpen(scope)) this.changes.forgetAfter(scope, deviceId, first - 1);
      this.chain.dropFrom(scope, deviceId, first);
      if (scope === TEAM) this.membership.drop(deviceId, first);
    });
    this.receive(scope, deviceId, first, lots);
  }
  /** Redépose ce que d'autres ont vu cité et n'ont pas reçu. */
  private async giveMissing(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    if (performance.now() - this.relayAt < BOOK_TIMES.relayMs) return;
    const mine = await local(() => {
      const self = this.membership.self();
      if (!self || !this.isIn() || !this.identity()) return null;
      const present = new Set(this.present().keys());
      present.delete(this.deviceId());
      const state = this.membership.state()!;
      const pins = scopesOf(state).flatMap((scope): Span[] => {
        const key = teamScopeKey(scope);
        return this.role(key) !== 'read' ? [] : state.wantedVersions(scope).flatMap(({ deviceId, seq, sha256 }) => (this.chain.digest(key, deviceId, seq) === sha256 ? [{ scope: key, deviceId, from: Math.min(seq, state.forkedFrom(key, deviceId) ?? seq), to: seq }] : []));
      });
      return { teamId: self.team_id, present, pins, scopes: new Set(this.changes.register.scopes().map((x) => x.key).filter((scope) => this.role(scope) === 'read')) };
    });
    if (!mine) return;
    await this.relay.give(mine.teamId, mine.present, mine.scopes, mine.pins, transport, signal, local);
    this.relayAt = performance.now();
  }

  /** Une demande d'instantané ne peut pas encore arriver : aucun lot n'est retiré du transport. */
  needsSnapshot(): void {}

  /** Ouvre les lots dont la clé est là et les donne au registre. Vrai : il y en avait. */
  private open(scope: string): boolean {
    const ring = this.ring();
    if (!ring || !this.changes.register.isOpen(scope)) return false;
    let opened = false;
    for (const deviceId of this.chain.closedDevices(scope)) {
      for (let more = true; more; ) {
        more = this.s.tx(() => {
          const lots = this.chain.closed(scope, deviceId, OPENED);
          for (const lot of lots) {
            const read = readEnvelope(Buffer.from(lot.envelope, 'utf8'))!;
            const { header } = read.envelope;
            const key = ring.get(header.scope, header.keyId);
            if (!key) return false;
            this.changes.receive({ header, op: openOp(read.envelope, key), sha256: read.sha256 });
            this.chain.opened(scope, deviceId, lot.seq);
            this.peeked.delete(lot.sha256);
            opened = true;
          }
          return lots.length === OPENED;
        });
      }
    }
    return opened;
  }
  private openAndJudge(): void {
    // Un lot ouvert peut porter la clé d'un autre, même s'il attend encore son tour.
    for (let moved = true; moved; ) {
      const opened = this.open(TEAM);
      moved = this.changes.advance() || opened;
      this.syncTeam();
    }
    // Tout de suite : l'endroit des échanges peut refuser la suite du passage à un ordinateur retiré.
    releaseProjects(this.s);
  }

  /** Ordinateurs dont un envoi à l'équipe manquait au dernier passage. */
  private unread: readonly string[] = [];
  private isBehind = false;

  private suspect(scope: string, deviceId: string): void {
    this.suspects.set(`${scope} ${deviceId}`, { scope, deviceId });
  }

  /** Suit les projets ouverts à la personne, et le portefeuille si elle administre l'équipe ; rend à chacun sa copie quand un partage s'arrête. Vrai : il y en a à lire depuis le début. */
  private followProjects(): boolean {
    const state = this.membership.state();
    const self = this.membership.self();
    if (!state || !self || !this.isIn() || this.membership.sheetInUse() !== null) return false;
    const { register } = this.changes;
    const shared = state.listProjects();
    const keys = new Set(shared.map(teamScopeKey));
    for (const { key, scope } of register.scopes()) if (scope.kind === 'project' && !keys.has(key)) this.changes.unfollow(key);
    let more = false;
    if (!register.isOpen(ADMINS) && state.readersOf(ADMINS_SCOPE).some((d) => d.id === self.device_id)) {
      this.s.tx(() => {
        this.changes.follow(ADMINS_SCOPE);
        this.chain.dropScope(ADMINS);
      });
      more = true;
    }
    for (const scope of shared) {
      const key = teamScopeKey(scope);
      if (register.isOpen(key) || register.scopes().some((x) => x.project === scope.id) || !state.readersOf(scope).some((d) => d.id === self.device_id)) continue;
      if (this.follow(state, scope)) more = true;
    }
    return more;
  }
  private follow(state: TeamState, scope: TeamProjectScope): boolean {
    const memberOf = (id: string): string | undefined => state.listDevices().find(({ device }) => device.id === id)?.device.memberId;
    const before = this.changes.register.lastScopeOf(scope.id);
    // Partagé de nouveau par la même personne : la copie d'ici vient d'elle. Effacée entre-temps, elle se reçoit du début.
    const isHere = this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', scope.id) !== undefined;
    if (isHere && before?.kind === 'project' && memberOf(before.by) === memberOf(scope.by)) return this.changes.resume(scope, before, this.membership.self()!.since);
    try {
      this.s.tx(() => {
        this.changes.follow(scope, this.hooks.isMine(scope.by));
        for (const x of [scope, timeScopeOf(scope)]) this.chain.dropScope(teamScopeKey(x));
      });
      return true;
    } catch (e) {
      // Une copie de ce projet est déjà ici, reçue autrement : elle reste, et rien ne s'y mêle.
      if (!PosError.is(e)) throw e;
      return false;
    }
  }

  /** Juge et montre ce qui attend, un peu à la fois : l'écran reste disponible. */
  private async judge(local: InBase): Promise<void> {
    while (await local(() => {
      let opened = false;
      for (const { key } of this.changes.register.scopes()) opened = this.open(key) || opened;
      const moved = this.changes.advance() || opened;
      this.syncTeam();
      return moved;
    }));
  }

  /**
   * Lit ce qu'une inscription, un partage ou une clé vient de rendre lisible, jusqu'à ce que plus rien n'avance. Rend les ordinateurs dont un envoi à l'équipe
   * n'a pas pu être lu.
   */
  private async pull(transport: TeamTransport, signal: AbortSignal, local: InBase, incoming?: Incoming): Promise<string[]> {
    await this.judge(local);
    await local(() => (this.followProjects(), this.rereadOpened()));
    const budget = fullBudget();
    const troubled = new Set<string>();
    const unread = new Set<string>();
    let announced: TeamHead[] = [];
    for (let moved = true; moved; ) {
      moved = false;
      const heads = (await transport.heads(signal)).sort((a, b) => Number(b.scope === TEAM) - Number(a.scope === TEAM));
      announced = heads;
      await incoming?.count(this, local, heads);
      for (const head of heads) {
        const { scope, deviceId, seq } = head;
        try {
          for (let before = 0; ; moved = true) {
            const from = await local(() => this.next(head));
            if (from === null || from > seq) break;
            // Rien n'a avancé : ce lot attend l'inscription de son auteur.
            const envelopes = from <= before || from < head.first ? [] : await transport.read({ scope, deviceId, from, to: seq }, signal);
            if (envelopes.length === 0) {
              troubled.add(`${scope} ${deviceId}`);
              break;
            }
            before = from;
            await receiveInParts(this, local, head, from, envelopes, incoming);
            if ((await local(() => this.next(head))) === from) {
              troubled.add(`${scope} ${deviceId}`);
              break;
            }
          }
        } catch (e) {
          if (!isLocal(e)) throw e;
          if (scope === TEAM) unread.add(deviceId);
          // Un lot faux l'est pour tous : ce qui le précède est lu, et rien de plus ne le sera.
          if (!(e instanceof TeamTransportError && e.reason === 'damaged')) troubled.add(`${scope} ${deviceId}`);
        }
      }
      await this.judge(local);
      if (await local(() => this.followProjects())) moved = true;
      await local(() => this.rereadOpened());
      if (!moved && (await this.takeMissing(transport, signal, local, budget))) {
        await this.judge(local);
        moved = true;
      }
    }
    incoming?.end();
    for (const at of await this.behindOthers(transport, signal, local)) troubled.add(at);
    return local(() => {
      // Au nom d'une feuille de secours : les projets n'ont pas été lus, et un retrait les citerait comme vides.
      const state = this.membership.sheetInUse() === null ? this.membership.state() : null;
      const held = this.stillHeld(troubled);
      this.adminsHeld = [...troubled].some((at) => at.startsWith(`${ADMINS} `) && this.isAdminDevice(at.slice(ADMINS.length + 1)));
      if (!(this.isBehind = held.size > 0)) this.membership.caughtUp(announced);
      // Ce qui ne se suit plus ici sera à relire en entier si le droit de le suivre revient : qui devient administrateur ne doit pas croire sa portée vide.
      for (const scope of state ? scopesOf(state).map(teamScopeKey) : []) {
        if (this.roleIn(state, scope) === null) this.chain.unlook(scope);
        else if (!held.has(scope)) this.chain.look(scope);
      }
      const waiting = this.s.db.all<{ id: string }>("SELECT DISTINCT device_id AS id FROM team_ops WHERE scope = 'team' AND state = 'waiting'").map((r) => r.id);
      return [...unread, ...[...troubled].flatMap((at) => (at.startsWith(`${TEAM} `) ? [at.slice(TEAM.length + 1)] : [])), ...this.chain.closedDevices(TEAM), ...waiting];
    });
  }

  /**
   * Suites pas encore arrivées ici, d'une portée pas encore lue en entier, dont un ordinateur de l'équipe dit avoir reçu plus : le dossier partagé arrive
   * encore, et rien d'autre n'annonce ce qui manque.
   */
  private async behindOthers(transport: TeamTransport, signal: AbortSignal, local: InBase, only?: string[]): Promise<string[]> {
    const fresh = only ?? await local(() => {
      const state = this.membership.sheetInUse() === null ? this.membership.state() : null;
      return state ? scopesOf(state).map(teamScopeKey).filter((scope) => this.roleIn(state, scope) !== null && !this.chain.isLooked(scope)) : [];
    });
    if (fresh.length === 0) return [];
    let signs;
    try {
      signs = await transport.signs(signal);
    } catch {
      signal.throwIfAborted();
      // Ce que les autres ont reçu ne se lit pas : ces portées attendent, et le reste du passage continue.
      return local(() => fresh.map((scope) => `${scope} ${this.deviceId()}`));
    }
    return local(() => {
      const present = new Set(this.membership.state()?.listDevices().filter((d) => !d.removed).map((d) => d.device.id));
      const said = signs.filter((sign) => present.has(sign.deviceId));
      return fresh.flatMap((scope) => {
        const heads = this.chain.heads(scope);
        const missing = said.flatMap(({ received }) => Object.entries(received[scope] ?? {}).filter(([deviceId, seq]) => seq > (heads[deviceId]?.seq ?? 0)));
        return missing.map(([deviceId]) => `${scope} ${deviceId}`);
      });
    });
  }

  /**
   * Portées dont la lecture est vraiment incomplète. L'envoi d'un ordinateur que l'équipe ne connaît pas n'y compte pas : n'importe qui peut en poser un, et un
   * retrait ne pourrait plus dire où s'arrête la personne écartée. Un envoi annoncé qui ne vient toujours pas finit par ne plus compter non plus.
   */
  private stillHeld(troubled: ReadonlySet<string>): Set<string> {
    const now = performance.now();
    const scopes = new Set([...troubled].map((at) => at.split(' ') as [string, string]).filter(([, deviceId]) => this.membership.isAdmitted(deviceId)).map(([scope]) => scope));
    for (const scope of this.heldSince.keys()) if (!scopes.has(scope)) this.heldSince.delete(scope);
    for (const scope of scopes) if (!this.heldSince.has(scope)) this.heldSince.set(scope, now);
    return new Set([...scopes].filter((scope) => now - this.heldSince.get(scope)! < BOOK_TIMES.heldMs));
  }

  /** Textes longs que des lots reçus citent. Absent ou abîmé : au passage suivant. */
  private async fetchContents(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    for (const missing of await local(() => this.changes.missingTexts())) {
      const { scope, deviceId, seq } = missing;
      const wanted = await local(() => {
        const header = this.headerOf(scope, deviceId, seq);
        const key = header && this.ring()?.get(header.scope, header.keyId);
        return header && key ? { place: { teamId: header.teamId, scope: header.scope, sha256: missing.sha256 }, key } : null;
      });
      if (!wanted) continue;
      const { place, key } = wanted;
      let bytes: Buffer | null = null;
      try {
        await transport.getBlob({ scope, kind: 'file', name: contentName(place, key) }, signal, (closed) => (bytes = openContent(place, key, closed)) !== null);
      } catch (e) {
        if (!isLocal(e)) throw e;
      }
      const text = (bytes as Buffer | null)?.toString('utf8');
      if (text !== undefined) await local(() => this.changes.putText(text));
    }
  }

  /* ---------------------------------------------------------------- Un passage */

  async prepare(transport: TeamTransport, signal: AbortSignal, local: InBase, incoming?: Incoming): Promise<void> {
    const { membership, entrance, renewal, rescue } = this.members;
    const status = await local(() => membership.self()?.status);
    if (status !== 'active') {
      if (status === 'joining') await entrance.pass(transport, signal);
      if ((await local(() => membership.self()?.status)) === 'active') this.hooks.restart();
      return;
    }
    const unread = await this.pull(transport, signal, local, incoming);
    this.unread = unread;
    await this.fetchContents(transport, signal, local);
    await this.judge(local);
    if (await local(() => membership.sheetInUse() !== null)) {
      const take = (deviceId: string, bytes: Uint8Array): Promise<void> => local(() => this.receive(TEAM, deviceId, 1, [bytes])).then(() => this.judge(local));
      if (!(await rescue.pass(transport, signal, { unread, take }))) return;
      // Ce passage parle encore au nom de la feuille : rien d'ici ne doit partir sous elle.
      this.halted = true;
      return this.hooks.restart();
    }
    await local(() => {
      this.justBack = false;
      if (this.isIn()) removeLeft(this.s, this.membership);
      this.takeOver();
    });
    if (await renewal.pass(transport, signal)) return this.hooks.restart();
    await local(() => {
      if (this.halted) return;
      if (!this.isIn()) return this.hooks.left?.();
      this.shareCommon();
      this.sharePortfolio();
      giveAgain(this.s, this.changes);
      this.hooks.settled?.();
      this.sealAll();
    });
    await this.placeContents(transport, signal, local);
    if (await local(() => this.mayPlaceFiles())) await this.files.before(transport, signal, local);
  }

  async tend(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    const { membership, entrance, sheets } = this.members;
    if (this.halted || (await local(() => membership.sheetInUse() ?? membership.self()?.status)) !== 'active') return;
    await this.settleForks(transport, signal, local);
    const found = await this.shareVersions(transport, signal, local);
    if (await local(() => membership.adoptProofs(found))) await this.judge(local);
    if (await local(() => !this.justBack)) {
      // Une feuille a fait revenir quelqu'un : ce retour se redit une fois tout lu, annulation comprise. Un envoi absent ou abîmé le fait attendre.
      const hasRead = !(await local(() => membership.confirmedReturns().length > 0)) || (
        (await local(() => this.unread.every((deviceId) => !membership.isAdmitted(deviceId)))) && (await this.behindOthers(transport, signal, local, [TEAM])).length === 0);
      await local(() => membership.settle(hasRead, this.isBehind));
    }
    await eachApart([
      () => entrance.pass(transport, signal),
      async () => {
        if (await local(() => this.isIn() && !this.isRenewing() && this.waiting())) await this.flush(transport, signal);
      },
      async () => sheets.keep(transport, signal, await local(() => this.sent(TEAM))),
      async () => {
        if (!this.texts.isDue(BOOK_TIMES.textsMs) || !(await local(() => this.isIn() && this.identity() !== null))) return;
        const isPlaced = (scope: string, deviceId: string, seq: number): boolean => this.role(scope) === 'read' && !(deviceId === this.deviceId() && seq > this.sent(scope));
        const headerOf = (scope: string, deviceId: string, seq: number): TeamHeader | null => (isPlaced(scope, deviceId, seq) ? this.headerOf(scope, deviceId, seq) : null);
        await this.texts.keep({ changes: this.changes, headerOf, keyOf: (h) => this.ring()?.get(h.scope, h.keyId) }, transport, signal, local);
      },
      async () => {
        if (!(await local(() => this.mayPlaceFiles()))) return;
        this.filesLeft = true;
        const left = await this.files.after(transport, signal, local);
        this.filesLeft = left.more;
        this.hooks.filesLeft(left);
      },
      () => this.giveMissing(transport, signal, local),
    ]);
  }

  private mayPlaceFiles(): boolean {
    return !this.halted && this.isIn() && !this.isRenewing() && this.identity() !== null;
  }
  /** Portées suivies ici, avec leurs clés : celle en service ferme les fichiers neufs, toutes ouvrent ceux d'avant. */
  private fileScopes(): FileScope[] {
    const state = this.membership.state();
    const ring = this.ring();
    const teamId = this.membership.self()?.team_id;
    if (!state || !ring || teamId === undefined) return [];
    // Les temps d'un projet ont leur propre portée, sans aucun fichier : ceux du projet n'y partent pas.
    return this.changes.register.scopes().filter((x) => x.scope.kind !== 'time' && this.roleIn(state, x.key) === 'read').map((x) => ({
      ...x, teamId, self: this.deviceId(),
      others: state.readersOf(x.scope).flatMap(({ id }) => (id === this.deviceId() ? [] : [id])).sort(),
      current: ring.current(state, x.scope),
      keys: state.keyIdsOf(x.scope).flatMap((keyId) => {
        const key = ring.get(x.scope, keyId);
        return key ? [{ keyId, key }] : [];
      }),
    }));
  }

  /** Ce que l'équipe a en commun (méthodes, modèles, jours de travail) part une fois, de l'ordinateur qui l'a ouverte. */
  private shareCommon(): void {
    const self = this.membership.self();
    const founded = this.membership.ops().some((op) => op.sha256 === self?.root && op.deviceId === self.device_id);
    if (!founded || this.s.db.get<{ shared: number }>('SELECT shared FROM team_book')?.shared !== 0) return;
    this.s.tx(() => {
      this.changes.shareTeamData();
      this.s.db.run('UPDATE team_book SET shared = 1');
    });
  }

  /**
   * Le portefeuille d'ici part vers les autres administrateurs, une fois lu ce qu'ils en ont : la même ligne, venue d'une copie de cette base, se
   * récrirait sinon par-dessus la leur. Un lot dont la clé manque ne retient que `BOOK_TIMES.heldMs`.
   */
  private sharePortfolio(): void {
    const me = this.membership.self()?.member_id ?? null;
    if (this.role(ADMINS) !== 'read') return void ([this.adminSince, this.portfolioShared] = [null, null]);
    // Retirée puis admise de nouveau, une personne revient sous une autre identité.
    if (this.portfolioShared !== me) this.portfolioShared = null;
    this.adminSince ??= performance.now();
    const isRead = !this.adminsHeld && !this.chain.closedDevices(ADMINS).some((id) => this.isAdminDevice(id));
    if (this.portfolioShared === null && (isRead || performance.now() - this.adminSince >= BOOK_TIMES.heldMs)) {
      this.changes.shareAdminData();
      this.portfolioShared = me;
    }
    this.changes.tellErasures();
  }

  /* ---------------------------------------------------------------- Base restaurée */

  private keepAside(scope: string, kept: number): void {
    // Avant que ces lignes ne partent : revenues, elles passeraient pour celles d'un autre.
    noteOurs(this.s.db);
    putAside(this.s, this.changes.setAside(scope, kept));
  }
  async recover(heads: readonly TeamHead[], transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const { base } = this;
    const deviceId = await base(() => this.deviceId());
    for (const head of heads) {
      const { scope } = head;
      if (!(await base(() => this.changes.register.isOpen(scope)))) continue;
      const { kept, rest } = await firstDifference(head, transport, signal, (seq) => base(() => this.ownDigest(scope, seq)));
      await base(() =>
        this.s.tx(() => {
          this.setSent(scope, kept);
          if (scope !== TEAM) return;
          this.keepAside(TEAM, kept);
          this.membership.drop(deviceId, kept + 1);
        }),
      );
      // Les lots d'un projet se liront comme ceux d'un autre ordinateur, une fois l'identité neuve en place.
      if (scope !== TEAM) continue;
      for (const bytes of rest) {
        await base(() =>
          this.s.tx(() => {
            const read = this.readFrom(scope, deviceId, bytes);
            const { header } = read.envelope;
            const key = this.membership.ring().get(header.scope, header.keyId);
            if (!key || this.membership.verify(read) !== 'ok') throw new PosError('CONFLICT', 'Cet ordinateur ne peut pas encore relire ses anciens envois à l’équipe. Project OS réessaiera.');
            this.changes.receive({ header, op: openOp(read.envelope, key), sha256: read.sha256 });
            this.s.db.run('UPDATE team_ops SET envelope = ? WHERE scope = ? AND device_id = ? AND seq = ?', Buffer.from(bytes).toString('utf8'), scope, deviceId, header.seq);
          }),
        );
        await this.judge(base);
      }
      await this.pull(transport, signal, base);
      await this.fetchContents(transport, signal, base);
      await this.judge(base);
      const missing = await base(() => (this.changes.register.received(TEAM)[deviceId] ?? 0) < head.seq);
      if (missing) throw new PosError('CONFLICT', 'Les anciens envois de cet ordinateur attendent ceux d’un autre. Project OS réessaiera.');
      await base(() => this.setSent(TEAM, head.seq));
      this.ready.set(TEAM, head.seq);
    }
  }

  /* ---------------------------------------------------------------- Deux versions d'un même ordinateur */

  private async settleForks(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    const wanted = await local(() => {
      const state = this.membership.state();
      if (!state) return [];
      return scopesOf(state).flatMap((scope) => {
        const key = teamScopeKey(scope);
        return this.roleIn(state, key) === null ? [] : state.wantedVersions(scope).filter((w) => this.chain.digest(key, w.deviceId, w.seq) !== w.sha256).map((w) => ({ scope: key, ...w }));
      });
    });
    if (wanted.length === 0 && this.suspects.size === 0) return;
    const heads = await transport.heads(signal);
    const headOf = (scope: string, deviceId: string): TeamHead | undefined => heads.find((h) => h.scope === scope && h.deviceId === deviceId);
    /** Même recherche, même dossier : une fois menée au bout, elle ne se refait pas à chaque passage. */
    const once = async (what: string, head: TeamHead, search: () => Promise<void>): Promise<void> => {
      const id = `${what} ${head.scope} ${head.deviceId}`;
      if (this.searched.get(id) === head.sha256) return;
      await search();
      this.searched.set(id, head.sha256);
    };
    for (const [id, { scope, deviceId }] of this.suspects) {
      const head = headOf(scope, deviceId);
      const out = await local(() => !this.isIn() || this.membership.state()!.listDevices().find((d) => d.device.id === deviceId)?.removed !== false);
      if (head && !out) await once('double', head, () => this.reportFork(head, transport, signal, local));
      this.suspects.delete(id);
    }
    for (const want of wanted) {
      const head = headOf(want.scope, want.deviceId);
      if (head && head.seq >= want.seq) await once(`version ${want.sha256}`, head, () => this.takeVersion(want, head, transport, signal, local));
    }
  }

  /**
   * Un lot attend quand il en cite un autre que celui d'ici : deux versions ont circulé, et chacun n'en tient peut-être qu'une. Celui qui attend dépose la
   * sienne, sans son contenu, à une place que l'équipe connaît ; qui tient l'autre réunit les deux et en fait la preuve.
   */
  private async shareVersions(transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<TeamAct[]> {
    const mine = await local(() => {
      const identity = this.identity();
      const state = this.membership.state();
      const key = state && this.isIn() ? this.latestTeamKey(state) : null;
      return identity && state && key ? { identity, key, versions: this.contested(), devices: state.listDevices().filter((d) => !d.removed && d.device.id !== identity.deviceId).map((d) => d.device.id), keys: this.ring()!.keysOf(TEAM_SCOPE) } : null;
    });
    if (!mine) return [];
    const { identity: { teamId, deviceId }, key, versions, devices, keys } = mine;
    if (versions.length > 0) {
      const text = JSON.stringify(versions);
      const mark = `${key.keyId} ${text}`;
      if (this.versionsPut !== mark) {
        const place = notePlace(teamId, VERSIONS, deviceId);
        const ref = { scope: TEAM, kind: 'file' as const, name: contentName(place, key.key) };
        await ifThere(transport.removeBlob(ref, signal));
        await ifThere(transport.putBlob(ref, closeContent(place, key.key, Buffer.from(text, 'utf8')), signal).then(() => (this.versionsPut = mark)));
      }
    }
    if (performance.now() - this.versionsAt < BOOK_TIMES.versionsMs) return [];
    const there = new Set((await transport.listBlobs(TEAM, 'file', signal)).map((b) => b.name));
    const found: TeamAct[] = [];
    for (const place of there.size === 0 ? [] : devices.map((id) => notePlace(teamId, VERSIONS, id))) {
      for (const k of keys) {
        const name = contentName(place, k);
        if (!there.has(name)) continue;
        let seals: ReadEnvelope['seal'][] = [];
        await ifThere(transport.getBlob({ scope: TEAM, kind: 'file', name }, signal, (closed) => (seals = sealsIn(openNote(place, k, closed))).length > 0));
        found.push(...(await local(() => seals.flatMap((second) => this.proofWith(second)))));
      }
    }
    const signKeysOf = (): Promise<ReadonlyMap<string, string>> => local(() => new Map(this.membership.state()?.listDevices().map(({ device }) => [device.id, device.signKey])));
    const left = await readLeft(transport, signal, there, { teamId, deviceId, devices, keys }, signKeysOf);
    await local(() => (this.goneDevice = left));
    this.versionsAt = performance.now();
    return found;
  }

  async leave(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const [identity, key] = [this.identity(), this.isIn() ? this.currentTeamKey() : null];
    if (!identity || !key) return;
    await putLeft(transport, signal, identity, key.key);
  }
  localNames(): ReadonlySet<string> {
    const [identity, state] = [this.identity(), this.membership.state()];
    if (!identity || !state) return new Set();
    const devices = state.listDevices().map(({ device }) => device.id);
    return new Set([...this.ring()!.keysOf(TEAM_SCOPE).flatMap((key) => devices.map((id) => contentName(notePlace(identity.teamId, ELSEWHERE, id), key))), ...this.files.receiptNames(devices)]);
  }
  lookAgain = (): void => void (this.versionsAt = -Infinity);
  gone(): string | null {
    const state = this.membership.state();
    const owner = this.goneDevice === null ? undefined : state?.listComputers().find((d) => !d.removed && d.device.id === this.goneDevice);
    return owner ? (state!.listMembers().find((m) => m.id === owner.device.memberId)?.name ?? null) : null;
  }
  /** Versions tenues ici de lots que d'autres citent autrement. Une de chaque personne qui les cite, à tour de rôle : la note n'en porte qu'un nombre borné. */
  private contested(): ReadEnvelope['seal'][] {
    const state = this.membership.state();
    const cited = new Map<string, Map<string, () => string | null>>();
    for (const w of this.s.db.all<{ scope: string; deviceId: string; seq: number }>("SELECT scope, device_id AS deviceId, seq FROM team_ops INDEXED BY team_ops_waiting WHERE state = 'waiting' AND reason = 'fork' ORDER BY rowid")) {
      const text = this.chain.seal(w.scope, w.deviceId, w.seq);
      if (text === null) continue;
      const { header } = JSON.parse(text) as ReadEnvelope['seal'];
      for (const [scope, heads] of [[w.scope, header.seen], [TEAM, header.teamSeen]] as const) {
        for (const [deviceId, { seq, sha256 }] of Object.entries(heads)) {
          const here = this.chain.digest(scope, deviceId, seq);
          // Déjà prouvé : rien de plus à en dire, et la place sert à un autre.
          if (here === null || here === sha256 || state?.isForkedAt(scope, { deviceId, seq })) continue;
          const by = this.membership.memberOf(w.deviceId) ?? '';
          const theirs = cited.get(by) ?? new Map<string, () => string | null>();
          if (theirs.size < VERSIONS_LIMITS.most) theirs.set(`${scope} ${deviceId} ${seq}`, () => this.chain.seal(scope, deviceId, seq));
          cited.set(by, theirs);
        }
      }
    }
    const seals = new Map<string, ReadEnvelope['seal']>();
    const lists = [...cited.values()].map((theirs) => [...theirs]);
    for (let i = 0; i < VERSIONS_LIMITS.most; i++) {
      for (const list of lists) {
        const [at, read] = list[i] ?? [];
        const seal = at !== undefined && !seals.has(at) && seals.size < VERSIONS_LIMITS.most ? read!() : null;
        if (seal !== null) seals.set(at!, JSON.parse(seal) as ReadEnvelope['seal']);
      }
    }
    return [...seals.values()];
  }
  private proofWith(second: ReadEnvelope['seal']): TeamAct[] {
    const { scope, deviceId, seq } = second.header;
    const at = teamScopeKey(scope);
    const here = this.chain.digest(at, deviceId, seq);
    const first = here === null || here === sealDigest(second) ? null : this.chain.seal(at, deviceId, seq);
    return first === null ? [] : [{ kind: 'device-forked', first: JSON.parse(first) as ReadEnvelope['seal'], second }];
  }

  /** Premier numéro où le transport et le registre ont deux versions signées : la preuve est déposée, tous écartent l'ordinateur. */
  private async reportFork(head: TeamHead, transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    const { scope, deviceId, seq } = head;
    for (let from = head.first; from <= seq; ) {
      const lots = await transport.read({ scope, deviceId, from, to: seq }, signal);
      if (lots.length === 0) return;
      const over = await local(() => {
        for (const bytes of lots) {
          const read = readEnvelope(bytes);
          if (!read || this.membership.verify(read) !== 'ok' || read.envelope.header.deviceId !== deviceId || teamScopeKey(read.envelope.header.scope) !== scope) return true;
          const at = read.envelope.header.seq;
          const known = this.chain.digest(scope, deviceId, at);
          if (known === null) return true;
          if (known === read.sha256) continue;
          const seal = this.chain.seal(scope, deviceId, at);
          if (seal !== null) this.s.tx(() => this.membership.commit('team.reportCopy', [{ kind: 'device-forked', first: JSON.parse(seal) as ReadEnvelope['seal'], second: read.seal }]));
          return true;
        }
        return false;
      });
      if (over) return;
      from += lots.length;
    }
  }

  /** L'équipe a retenu une autre version que celle d'ici : elle la remplace, si le transport l'a. */
  private async takeVersion(want: { scope: string; deviceId: string; seq: number; sha256: string }, head: TeamHead, transport: TeamTransport, signal: AbortSignal, local: InBase): Promise<void> {
    const { scope, deviceId, seq } = want;
    const lots: Uint8Array[] = [];
    for (let from = head.first; from <= seq; from = head.first + lots.length) {
      const more = await transport.read({ scope, deviceId, from, to: seq }, signal);
      if (more.length === 0) return;
      lots.push(...more);
    }
    await local(() => {
      const reads = lots.map((bytes) => readEnvelope(bytes));
      if (reads.at(-1)?.sha256 !== want.sha256) return;
      const at = reads.findIndex((r) => r?.sha256 !== this.chain.digest(scope, deviceId, r?.envelope.header.seq ?? 0));
      if (at < 0) return;
      // La suite se tient jusqu'à la version retenue : rien n'y a été glissé.
      const holds = reads.slice(at).every((r, i) => r !== null && this.membership.verify(r) === 'ok' && (at + i === 0 ? r.envelope.header.previous === null : r.envelope.header.previous === reads[at + i - 1]?.sha256));
      if (!holds) return;
      const first = reads[at]!.envelope.header.seq;
      this.replaceFrom(scope, deviceId, first, lots.slice(at));
    });
    await this.judge(local);
  }
}

const isExit = (acts: readonly TeamAct[], deviceId: string): boolean => acts.some((act) => act.kind === 'device-remove' && act.deviceId === deviceId);
const isFrom = (read: ReadEnvelope | null, scope: string, deviceId: string): boolean => read?.envelope.header.deviceId === deviceId && teamScopeKey(read.envelope.header.scope) === scope;
const damaged = (): TeamTransportError => new TeamTransportError('damaged', 'Dans le dossier de l’équipe, un envoi ne vient pas de l’ordinateur qu’il nomme. Il est ignoré, et les suivants de cet ordinateur attendent.');
