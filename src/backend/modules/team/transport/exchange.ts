/**
 * Boucle d'échange de l'équipe (D-534), la même pour tout transport : prendre les nouveautés, déposer ce qui a été fait ici, dire ce qui est reçu.
 * Travail de fond : aucun geste de la personne ne l'attend, et une panne se lit dans `view().problem`, avec un nouvel essai plus tard.
 *
 * Rien n'est retenu ici d'un passage à l'autre, hors ce que l'écran montre : la base (`TeamLedger`) et le transport font foi, et un passage coupé
 * se rejoue. Le lot abîmé d'un ordinateur n'arrête pas les échanges des autres.
 */
import type { TeamCarried, TeamExchangeView, TeamMoveView, TeamProblemKind } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import { TeamTransportError, type TeamHead, type TeamTransport } from '../../../../core/contracts/team';
import type { AppSettingsStore } from '../../../app/settings';
import { awayFromQueue, inBackground } from '../../../shared/call-place';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { folderProblem, isOneDevice, TeamFolderAway, teamFolderRefusal } from './folder/causes';
import { carryTeam } from './carry';
import type { InBase, TeamLedger } from './ledger';
import { lookAtTeamPlace, storeTeamPlace, teamPlaceOf, type TeamPlaceSetting } from './place';
import { addressOf, isServerPlace, lookAtServer, readable, serverSetting, transportTo, type PlaceAt } from './places';
import { serverProblem, TeamServerAway, teamServerRefusal } from './server/causes';
import { teamDoor, type TeamDoor } from './server/door';
import { ServerTransport } from './server/transport';

/** Durées ; les essais les raccourcissent. */
export const EXCHANGE_TIMES = {
  /** Après un geste, le temps que les suivants le rejoignent. */
  soonMs: 2_000,
  /** Après l'ouverture. */
  openMs: 3_000,
  /** Après une panne : ce délai, doublé à chaque nouvel échec. */
  retryMs: 15_000,
  retryAtMostMs: 5 * 60_000,
  /** « Échanger maintenant » : au-delà, l'écran reprend la main et le passage continue. */
  answerMs: 20_000,
  /** Fermeture de l'Espace de travail, puis verrouillage ou mise en veille. */
  closeMs: 5_000,
  lockMs: 2_000,
  /** Un ordinateur qui n'a rien de neuf à dire donne quand même signe de vie, pour ne pas être tenu pour absent. */
  signMs: 24 * 3600_000,
  /** La date du dernier échange est notée dans les réglages du poste au plus à ce rythme. */
  noteMs: 10 * 60_000,
  /** Des envois attendent depuis plus longtemps, sans panne : l'écran le dit. */
  heldMs: 60 * 60_000,
};

export interface ExchangeIdentity {
  teamId: string;
  deviceId: string;
  ledger: TeamLedger;
  /** De quoi se présenter à un petit serveur ; mis par `startTeamExchange`. */
  door?: TeamDoor;
}
interface Planned {
  at: number;
  handle: NodeJS.Timeout;
}
interface PassEnd {
  problem: Problem | null;
  /** Une lecture ou un dépôt n'a pas pu aller au bout. */
  unfinished: boolean;
}
type Problem = { kind: TeamProblemKind; message: string };
/** Même certificat : même serveur, même données. Sans empreinte (`--sans-tls`), rien ne le prouve. */
function isSameServer(a: PlaceAt, b: PlaceAt): boolean {
  if (!('server' in a) || !('server' in b)) return false;
  const { pin } = addressOf(a.server);
  return pin !== null && pin === addressOf(b.server).pin;
}
export type TransportMaker = (session: WorkspaceSession, place: PlaceAt, who: Pick<ExchangeIdentity, 'teamId' | 'deviceId' | 'door'>) => TeamTransport;

const NO_PLACE: Problem = { kind: 'other', message: 'Cet ordinateur ne sait pas où l’équipe échange. Montrez le dossier partagé, ou donnez l’adresse du serveur.' };
const FOREIGN: Problem = {
  kind: 'damaged',
  message: 'À l’endroit où l’équipe échange, des envois de cet ordinateur ont été remplacés par d’autres. Demandez à la personne qui le gère de remettre une sauvegarde.',
};
const STUCK: Problem = {
  kind: 'damaged',
  message: 'L’endroit où l’équipe échange a perdu des envois que cet ordinateur ne peut plus remettre. Demandez à la personne qui le gère de remettre une sauvegarde.',
};
const HELD_IN: Problem = { kind: 'other', message: 'Des envois de l’équipe attendent depuis plus d’une heure. Il manque une clé ou l’envoi d’un autre ordinateur. Prévenez un administrateur de l’équipe.' };
const OUTDATED: Problem = { kind: 'other', message: 'Des envois de l’équipe viennent d’une version plus récente de Project OS. Mettez Project OS à jour sur cet ordinateur. Si cela continue, prévenez un administrateur de l’équipe.' };
const HELD_OUT: Problem = {
  kind: 'other',
  message: 'Des enregistrements faits ici attendent une clé de l’équipe depuis plus d’une heure. Ils partiront après le prochain échange d’un administrateur ou d’un responsable du projet.',
};
const BROKEN: Problem = { kind: 'other', message: 'Les échanges de l’équipe se sont arrêtés sur une erreur. Project OS réessaiera.' };

const anyTransport: TransportMaker = (session, place, who) => transportTo(session, place, who, who.door);

/** « équipe » d'abord : ses lots disent les droits et portent les clés des autres. */
const rank = (scope: string): number => (scope === 'team' ? 0 : 1);

export class TeamExchange {
  private who: ExchangeIdentity | null = null;
  private held: string | null = null;
  private place: TeamPlaceSetting | null = null;
  private transport: TeamTransport | null = null;
  private stopped = new AbortController();
  private unwatch: (() => void) | null = null;
  private timers: { any?: Planned; send?: Planned } = {};
  /** Demandé pendant un passage. */
  private again = false;
  /** Passages de suite qui ont laissé quelque chose en suspens. */
  private unfinished = 0;
  /** Lots restés à envoyer après le dernier passage entier. */
  private left = 0;
  private signs = new Map<string, string>();
  private signsAt = 0;
  private pass: Promise<void> | null = null;
  private problem: TeamExchangeView['problem'] = null;
  /** Envois restés en attente, sans panne, et depuis quand ils ne diminuent plus. */
  private waits: { n: number; at: number } | null = null;
  private failures = 0;
  private lastOkAt: string | null = null;
  /** Dernier échange réussi depuis l'ouverture. */
  private heard: string | null = null;
  private noted = 0;
  private said: { text: string; at: number } | null = null;
  private readonly unlisten: () => void;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly settings: AppSettingsStore,
    private readonly make: TransportMaker = anyTransport,
  ) {
    this.unlisten = s.onChange(() => {
      // Pendant une panne, un geste n'avance pas le prochain essai.
      if (this.failures === 0) this.wake('send', EXCHANGE_TIMES.soonMs);
    });
  }

  /** Identité sous laquelle les échanges se font ici ; `null` : aucun. */
  get deviceId(): string | null {
    return this.who?.deviceId ?? null;
  }

  /** Commence les échanges de cette équipe, ou les reprend à une autre place. `held` : ce qui les empêche pour l'instant, dit à l'écran. */
  start(who: ExchangeIdentity, held: string | null = null): void {
    this.stop();
    this.who = who;
    this.held = held;
    this.place = teamPlaceOf(this.settings, this.s.info.id, who.teamId);
    this.lastOkAt = this.place?.lastOkAt ?? null;
    if (held !== null) {
      this.fail({ kind: 'other', message: held });
      return;
    }
    if (this.place === null) {
      this.fail(NO_PLACE);
      return;
    }
    this.transport = this.make(this.s, this.place, who);
    this.unwatch = this.transport.watch(() => this.wake('any', 0));
    this.wake('any', EXCHANGE_TIMES.openMs);
  }

  /** Équipe quittée, ou Espace de travail qui se ferme. */
  stop(): void {
    this.stopped.abort();
    this.stopped = new AbortController();
    this.unwatch?.();
    for (const planned of Object.values(this.timers)) clearTimeout(planned.handle);
    this.timers = {};
    this.again = false;
    this.signs = new Map();
    this.waits = null;
    this.who = this.place = this.heard = this.transport = this.unwatch = this.pass = this.problem = this.said = this.lastOkAt = this.held = null;
    this.failures = this.unfinished = this.left = this.noted = this.signsAt = 0;
  }

  dispose(): void {
    this.unlisten();
    this.stop();
  }

  /** Dernier passage connu : rien n'est demandé au réseau. */
  view(): TeamExchangeView {
    if (this.who === null) return { place: null, running: false, lastOkAt: null, toSend: 0, waiting: 0, problem: null };
    const { toSend, waiting } = this.who.ledger.counts();
    return {
      place: this.place === null ? null : 'server' in this.place ? { kind: 'server', address: this.place.server } : { kind: 'folder', folderPath: this.place.folder },
      running: this.pass !== null,
      lastOkAt: this.lastOkAt,
      toSend,
      waiting,
      problem: this.problem,
    };
  }

  /** Mène un passage, ou attend celui qui court, `answerMs` au plus. */
  async now(): Promise<TeamExchangeView> {
    // Dans une opération en plusieurs étapes, le passage attendrait la fin de celle qui l'attend.
    if (this.transport !== null && !this.s.inBatch) await within(EXCHANGE_TIMES.answerMs, async () => {
      // Celui qui court a pu lire avant le dernier geste : un second le suit.
      await this.pass;
      await this.run();
    });
    return this.view();
  }

  /** Avant la fermeture : un dernier dépôt, s'il reste quelque chose à envoyer et que rien ne dit que la place est en panne. */
  async settle(ms: number): Promise<void> {
    if (this.who === null) return;
    if (this.transport !== null && this.failures === 0) await within(ms, async () => {
      // Le passage qui court a pu déposer avant le dernier geste.
      for (let i = 0; i < 2 && this.failures === 0 && this.toSend() > 0; i++) await this.run();
    });
    this.note(true);
  }

  /**
   * Adopte la place donnée par la personne, si elle est bien celle de cette équipe. Un dossier déplacé porte tout avec lui ; entre un dossier et un
   * serveur, ce que l'ancienne place a de plus est porté d'abord, et l'ancienne n'est pas touchée.
   */
  async move(chosen: string): Promise<TeamMoveView> {
    const { who, held, s, place: old } = this;
    if (who === null) throw new PosError('CONFLICT', 'Cet Espace de travail n’a pas d’équipe.');
    const { signal } = this.stopped;
    // Un serveur ne parle qu'à qui signe : sans les clés, rien ne serait porté.
    if (held !== null && (isServerPlace(chosen) || (old !== null && 'server' in old))) throw new PosError('CONFLICT', held, { reason: 'teamHeld' });
    const place = isServerPlace(chosen) ? await this.enterServer(chosen, who, signal) : await this.checkFolder(chosen, who);
    const { door } = who;
    let carried: TeamCarried = 'whole';
    if (old !== null && ('server' in place || 'server' in old) && door !== undefined && door.offer() === null) {
      const [before, to] = [this.make(s, old, who), this.make(s, place, who)];
      carried = await awayFromQueue(() => readable(() => carryTeam(who.teamId, before, to, door, signal)));
      // Le même serveur, à une nouvelle adresse : l'ancienne ne répond plus, et il a déjà tout.
      if (carried === 'nothing' && isSameServer(old, place)) carried = 'whole';
    }
    if (s.isClosed || this.who !== who) throw new PosError('CONFLICT', 'L’équipe ou l’Espace de travail a changé entre-temps. Recommencez.');
    storeTeamPlace(this.settings, s.info.id, { ...place, lastOkAt: this.lastOkAt });
    this.start(who, held);
    return { ...(await this.now()), carried };
  }
  private async checkFolder(chosen: string, who: ExchangeIdentity): Promise<TeamPlaceSetting> {
    const seen = await lookAtTeamPlace(chosen, this.s.info.directory);
    if (seen.teamId !== who.teamId) throw teamFolderRefusal(seen.teamId === null ? 'noTeam' : 'otherTeam');
    return { teamId: who.teamId, folder: seen.folder, real: seen.real, lastOkAt: null };
  }
  /** Un serveur neuf s'ouvre avec son code d'installation, par un administrateur ; sur un autre, cet ordinateur doit déjà être connu, ou avoir ce code. */
  private async enterServer(chosen: string, who: ExchangeIdentity, signal: AbortSignal): Promise<TeamPlaceSetting> {
    const address = addressOf(chosen);
    const { code } = address;
    const there = await lookAtServer(address, signal);
    if (there.teamId !== null && there.teamId !== who.teamId) throw teamServerRefusal('otherTeam');
    const place = serverSetting(address, who.teamId);
    const door = who.door!;
    if (there.teamId === null && !door.isAdmin()) throw teamServerRefusal('onlyAdmin');
    if (there.teamId === null && code === null) throw teamServerRefusal('codeNeeded');
    const transport = this.make(this.s, place, who);
    if (transport instanceof ServerTransport) await readable(async () => {
      const role = there.teamId === null ? await transport.enter(signal, code!) : await transport.enter(signal);
      if (role === 'admin' || role === 'member' || door.offer() !== null) return;
      if (code === null || !door.isAdmin()) throw new TeamServerAway(role === 'gone' ? 'gone' : 'notAdmitted');
      await transport.enter(signal, code);
    });
    return place;
  }

  /** Un passage bientôt, même sans rien à envoyer. */
  soon(): void {
    this.wake('any', 0);
  }

  /** Dernier échange réussi depuis l'ouverture : avant lui, ce que les autres ont fait entre-temps n'est pas connu ici. */
  heardAt(): string | null {
    return this.heard;
  }

  /** Dernier signe connu d'un ordinateur, sans rien demander au réseau. */
  lastSeenAt(deviceId: string): string | null {
    return this.signs.get(deviceId) ?? null;
  }

  /**
   * Un échange à côté des passages (D-540) : ne les retarde pas, ne change rien à ce que l'écran en dit. `null` : rien à joindre, place en panne, ou
   * échec. Ne lève jamais.
   */
  async beside<T>(work: (transport: TeamTransport, signal: AbortSignal, who: Pick<ExchangeIdentity, 'teamId' | 'deviceId'>) => Promise<T>): Promise<T | null> {
    const { transport, who, failures } = this;
    if (transport === null || who === null || failures > 0) return null;
    try {
      return await inBackground(() => work(transport, this.stopped.signal, who));
    } catch {
      return null;
    }
  }

  /* ------------------------------------------------------------------ Quand */

  /** Prévoit un passage : `any`, quoi qu'il arrive ; `send`, seulement s'il y a alors du neuf à envoyer. L'un ne cache jamais l'autre. */
  private wake(why: 'any' | 'send', ms: number): void {
    if (this.transport === null) return;
    const at = Date.now() + ms;
    const planned = this.timers[why];
    if (planned !== undefined) {
      if (planned.at <= at) return;
      clearTimeout(planned.handle);
    }
    const handle = inBackground(() =>
      setTimeout(() => {
        delete this.timers[why];
        // Bloqué ou en panne, ce qui attendait déjà ne fait pas repartir un passage : l'essai suivant est prévu à part.
        if (why === 'send' && this.toSend() <= this.left) return;
        if (this.pass === null) void this.run();
        // Celui qui court a pu lire ou déposer avant cette nouveauté.
        else this.again = true;
      }, ms));
    handle.unref();
    this.timers[why] = { at, handle };
  }

  private toSend(): number {
    return this.who?.ledger.counts().toSend ?? 0;
  }

  /** Un passage à la fois. Ne lève jamais. */
  private run(): Promise<void> {
    const { transport, who } = this;
    if (transport === null || who === null) return Promise.resolve();
    this.pass ??= inBackground(async () => {
      const { signal } = this.stopped;
      let done: PassEnd = { problem: null, unfinished: true };
      let whole = true;
      this.again = false;
      try {
        done = await new Pass(this.s, transport, who, signal, this.said, (said) => (this.said = said)).run();
        await this.readSigns(transport, signal);
      } catch (e) {
        whole = false;
        done = { problem: problemOf(e), unfinished: true };
        if (done.problem === BROKEN && !signal.aborted && !this.s.isClosed) console.error('[team] échange', e);
      }
      // Arrêté ou repris ailleurs entre-temps : l'état n'est plus le sien.
      if (signal.aborted || this.s.isClosed) return;
      this.pass = null;
      this.failures = whole ? 0 : this.failures + 1;
      this.unfinished = done.unfinished ? this.unfinished + 1 : 0;
      this.left = whole ? this.toSend() : 0;
      if (done.problem === null) {
        this.lastOkAt = this.heard = this.s.now();
        this.note(false);
        const held = this.heldBack();
        if (held) this.fail(held);
        else this.problem = null;
      } else this.fail(done.problem);
      this.planNext(whole);
    });
    return this.pass;
  }

  private heldBack(): Problem | null {
    const { toSend, waiting, outdated } = this.who!.ledger.counts();
    const n = toSend + waiting;
    if (n === 0) this.waits = null;
    else if (this.waits === null || n < this.waits.n) this.waits = { n, at: performance.now() };
    if (this.waits === null || performance.now() - this.waits.at < EXCHANGE_TIMES.heldMs) return null;
    if (outdated) return OUTDATED;
    return waiting > 0 ? HELD_IN : HELD_OUT;
  }

  /** Panne : de plus en plus tard. Lecture ou portée restée en suspens : de même, mais plus tôt. Sinon, un passage de temps en temps, quoi qu'il arrive. */
  private planNext(whole: boolean): void {
    const T = EXCHANGE_TIMES;
    const later = (first: number, times: number) => Math.min(T.retryAtMostMs, first * 2 ** Math.min(times - 1, 10));
    if (!whole) this.wake('any', later(T.retryMs, this.failures));
    else if (this.again) this.wake('any', T.soonMs);
    else this.wake('any', this.unfinished > 0 ? later(T.soonMs, this.unfinished) : T.retryAtMostMs);
  }

  private async readSigns(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    if (this.signs.size > 0 && Date.now() - this.signsAt < EXCHANGE_TIMES.noteMs) return;
    let signs;
    try {
      signs = await transport.signs(signal);
    } catch {
      // Les changements sont passés ; ces dates peuvent attendre le prochain passage, qui dira la panne s'il y en a une.
      return;
    }
    this.signsAt = Date.now();
    this.signs = new Map(signs.map((s) => [s.deviceId, s.at]));
  }

  private fail({ kind, message }: Problem): void {
    this.problem = { kind, message, since: this.problem?.kind === kind ? this.problem.since : this.s.now() };
  }

  private note(force: boolean): void {
    if (this.place === null || this.lastOkAt === null || this.place.lastOkAt === this.lastOkAt || (!force && Date.now() - this.noted < EXCHANGE_TIMES.noteMs)) return;
    this.noted = Date.now();
    this.place = { ...this.place, lastOkAt: this.lastOkAt };
    try {
      storeTeamPlace(this.settings, this.s.info.id, this.place);
    } catch {
      /* réglages impossibles à écrire pour l'instant : la date sera notée au prochain passage */
    }
  }
}

/** Un passage. Rend la panne qui n'a pas empêché le reste ; lève celle qui l'a arrêté. */
class Pass {
  private readonly ledger: TeamLedger;
  private problem: Problem | null = null;
  private unfinished = false;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly transport: TeamTransport,
    private readonly who: ExchangeIdentity,
    private readonly signal: AbortSignal,
    private readonly said: { text: string; at: number } | null,
    private readonly say: (said: { text: string; at: number }) => void,
  ) {
    this.ledger = who.ledger;
  }

  async run(): Promise<PassEnd> {
    const { transport, ledger, signal, local, said, say } = this;
    const heads = (await transport.heads(signal)).sort((a, b) => rank(a.scope) - rank(b.scope));
    const stuck = await this.settleOwn(heads.filter((h) => h.deviceId === this.who.deviceId));
    for (const head of heads) if (head.deviceId !== this.who.deviceId) await this.take(head);
    await ledger.prepare?.(transport, signal, local);
    await this.deposit(stuck);
    const received = await local(() => ledger.received());
    const text = JSON.stringify(received);
    if (received !== null && (said?.text !== text || Date.now() - said.at >= EXCHANGE_TIMES.signMs)) {
      await transport.acknowledge(received, signal);
      say({ text, at: Date.now() });
    }
    try {
      await ledger.tend?.(transport, signal, local);
    } catch (e) {
      // Le fichier d'un seul ordinateur : les lots, eux, sont passés.
      if (!isOneDevice(e)) throw e;
      this.unfinished = true;
      this.problem ??= problemOf(e);
    }
    return { problem: this.problem, unfinished: this.unfinished || stuck.size > 0 };
  }

  private readonly local: InBase = async (fn) => {
    while (!this.s.isClosed && !this.signal.aborted && this.s.inBatch) await new Promise((done) => setTimeout(done, 100));
    this.signal.throwIfAborted();
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail est fermé.');
    return this.s.outsideOperation(fn);
  };

  /** Lots d'un ordinateur, tranche par tranche. */
  private async take(head: TeamHead): Promise<void> {
    const { scope, deviceId, seq } = head;
    try {
      for (let before = 0; ; ) {
        const from = await this.local(() => this.ledger.next(head));
        if (from === null || from > seq || from <= before) return;
        if (from < head.first) return await this.local(() => this.ledger.needsSnapshot(head));
        const envelopes = await this.transport.read({ scope, deviceId, from, to: seq }, this.signal);
        // Annoncés mais pas encore visibles : au passage suivant.
        if (envelopes.length === 0) {
          this.unfinished = true;
          return;
        }
        await this.local(() => this.ledger.receive(scope, deviceId, from, envelopes));
        before = from;
      }
    } catch (e) {
      const reason = e instanceof TeamTransportError ? e.reason : null;
      if (reason === 'retired') await this.local(() => this.ledger.needsSnapshot(head));
      else if (reason === 'damaged' || isOneDevice(e)) {
        this.unfinished = true;
        this.problem ??= problemOf(e);
      } else throw e;
    }
  }

  /** Ce que le transport a de cet ordinateur est-il ce qu'il a déposé ? Rend les portées où rien ne doit être déposé pendant ce passage. */
  private async settleOwn(heads: readonly TeamHead[]): Promise<Set<string>> {
    const stuck = new Set<string>();
    const own = await this.local(() => this.ledger.own());
    const there = new Map(heads.map((h) => [h.scope, h]));
    // Une portée que le transport connaît et pas la base : base restaurée d'avant elle.
    for (const scope of new Set([...Object.keys(own), ...there.keys()])) {
      const mine = own[scope] ?? { made: 0, deposited: 0, sha256: null };
      const head = there.get(scope);
      if ((head?.seq ?? 0) < mine.deposited) await this.local(() => this.ledger.rewind(scope, head?.seq ?? 0));
      else if (head !== undefined && head.seq > mine.made) await this.compare(scope, Math.max(head.first, mine.made + 1), head.seq, stuck);
      else if (head !== undefined && head.seq === mine.deposited && head.sha256 !== mine.sha256) await this.compare(scope, head.seq, head.seq, stuck);
    }
    return stuck;
  }

  private async compare(scope: string, from: number, to: number, stuck: Set<string>): Promise<void> {
    stuck.add(scope);
    try {
      const envelopes = await this.transport.read({ scope, deviceId: this.who.deviceId, from, to }, this.signal);
      if (envelopes.length === 0) return;
      const verdict = await this.local(() => this.ledger.compare(scope, from, envelopes));
      if (verdict === 'same') stuck.delete(scope);
      if (verdict === 'foreign') this.problem ??= FOREIGN;
    } catch (e) {
      if (!(e instanceof TeamTransportError) || e.reason === 'away') throw e;
      this.problem ??= e.reason === 'damaged' ? problemOf(e) : STUCK;
    }
  }

  private async deposit(stuck: Set<string>): Promise<void> {
    /** Premier numéro proposé par portée : une portée qui n'avance pas attend le passage suivant. */
    const tried = new Map<string, number>();
    const rewound = new Set<string>();
    for (;;) {
      const batch = (await this.local(() => this.ledger.outgoing())).filter((o) => o.envelopes.length > 0 && !stuck.has(o.scope));
      if (batch.length === 0) return;
      for (const { scope, from, envelopes } of batch) {
        if ((tried.get(scope) ?? 0) >= from) {
          stuck.add(scope);
          continue;
        }
        tried.set(scope, from);
        try {
          await this.transport.append(scope, from, envelopes, this.signal);
        } catch (e) {
          if (!(e instanceof TeamTransportError) || e.reason === 'away') throw e;
          // `retired` : il manque des lots avant ceux qu'on propose, ou l'on repart de trop loin ; `last` dit d'où reprendre.
          if ((e.reason === 'gap' || e.reason === 'retired') && !rewound.has(scope)) {
            rewound.add(scope);
            tried.delete(scope);
            await this.local(() => this.ledger.rewind(scope, e.last ?? 0));
          } else if (e.reason === 'taken') await this.compare(scope, from, from + envelopes.length - 1, stuck);
          else {
            stuck.add(scope);
            this.problem ??= e.reason === 'damaged' ? problemOf(e) : STUCK;
          }
          continue;
        }
        await this.local(() => this.ledger.deposited(scope, from + envelopes.length - 1));
      }
    }
  }
}

function problemOf(e: unknown): Problem {
  if (e instanceof TeamFolderAway) return folderProblem(e.why);
  if (e instanceof TeamServerAway) return serverProblem(e.why);
  if (e instanceof TeamTransportError) return { kind: e.reason === 'away' ? 'unreachable' : 'damaged', message: e.message };
  return PosError.is(e) ? { kind: 'other', message: e.message } : BROKEN;
}

/** Attend `work`, `ms` au plus ; il continue ensuite sans personne. */
async function within(ms: number, work: () => Promise<void>): Promise<void> {
  await awayFromQueue(async () => {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([work(), new Promise<void>((done) => (timer = setTimeout(done, ms)))]);
    } finally {
      clearTimeout(timer);
    }
  });
}

/** Transport vers une place contrôlée par `lookAtTeamPlace`, sans rien en retenir. */
export const openTeamTransport = (session: WorkspaceSession, place: PlaceAt, who: Pick<ExchangeIdentity, 'teamId' | 'deviceId' | 'door'>): TeamTransport => anyTransport(session, place, who);

const live = new WeakMap<WorkspaceSession, TeamExchange>();
export function teamExchangeOf(session: WorkspaceSession, settings: AppSettingsStore): TeamExchange {
  return session.service('team.exchange', (s) => {
    const made = new TeamExchange(s, settings);
    live.set(s, made);
    return made;
  });
}

/** Dernier échange réussi depuis l'ouverture ; `null` : aucun, ou pas d'équipe. */
export const lastExchangeAt = (session: WorkspaceSession): string | null => live.get(session)?.heardAt() ?? null;

/** À appeler quand l'Espace de travail a une équipe active : à l'ouverture, après une création et après une entrée. */
export const startTeamExchange = (ctx: ModuleContext, session: WorkspaceSession, who: ExchangeIdentity, held: string | null = null): void => teamExchangeOf(session, ctx.app.settings).start({ ...who, door: who.door ?? teamDoor(session, ctx, who) }, held);
/** Équipe quittée : plus rien ne s'échange, et le poste oublie la place. */
export function stopTeamExchange(ctx: ModuleContext, session: WorkspaceSession): void {
  teamExchangeOf(session, ctx.app.settings).stop();
  storeTeamPlace(ctx.app.settings, session.info.id, null);
}

/** Avant la fermeture de l'Espace de travail (`BackendModule.beforeClose`) ; `hurry` : le système n'attend pas. */
export const settleTeamExchange = async (session: WorkspaceSession, hurry: boolean): Promise<void> => live.get(session)?.settle(hurry ? EXCHANGE_TIMES.lockMs : EXCHANGE_TIMES.closeMs);
