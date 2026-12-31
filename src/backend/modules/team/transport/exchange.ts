/**
 * Boucle d'échange de l'équipe (D-534), la même pour tout transport : prendre les nouveautés, déposer ce qui a été fait ici, dire ce qui est reçu.
 * Travail de fond : aucun geste de la personne ne l'attend, et une panne se lit dans `view().problem`, avec un nouvel essai plus tard.
 *
 * Rien n'est retenu ici d'un passage à l'autre, hors ce que l'écran montre : la base (`TeamLedger`) et le transport font foi, et un passage coupé
 * se rejoue. Le lot abîmé d'un ordinateur n'arrête pas les échanges des autres.
 */
import type { TeamCarried, TeamExchangeView, TeamMoveView, TeamPlaceCheck, TeamProblemKind } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import { TeamTransportError, type TeamHead, type TeamTransport } from '../../../../core/contracts/team';
import type { TeamState } from '../../../../core/team/acts';
import type { AppSettingsStore } from '../../../app/settings';
import { awayFromQueue, inBackground } from '../../../shared/call-place';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { teamHere } from '../rights/port';
import { folderProblem, isOneDevice, TEAM_FOLDER_CAUSES, TeamFolderAway, teamFolderRefusal } from './folder/causes';
import { FolderTransport } from './folder/transport';
import { bringBack, carryTeam } from './carry';
import { deviceNamed, heldProblem } from './held';
import { Incoming, receiveInParts } from './incoming';
import type { InBase, TeamLedger } from './ledger';
import { lookAtTeamPlace, storeTeamPlace, teamPlaceOf, type LookedPlace, type TeamPlaceSetting } from './place';
import { Reread, REREAD_TIMES } from './reread';
import { addressOf, isServerPlace, lookAtServer, readable, serverSetting, transportTo, type PlaceAt } from './places';
import { serverProblem, TeamServerAway, teamServerRefusal } from './server/causes';
import { teamDoor, type TeamDoor } from './server/door';
import { ServerTransport } from './server/transport';

/** Durées ; les essais les raccourcissent. */
export const EXCHANGE_TIMES = {
  /** Travail dans la base au plus, avant de laisser passer un geste de la personne. */
  workMs: 40,
  /** Après un geste, le temps que les suivants le rejoignent. */
  soonMs: 2_000,
  /** Après un passage pendant lequel une nouveauté est arrivée. */
  againMs: 2_000,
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
  /** Des lots reçus qui en attendent un autre depuis ce délai, et depuis `STALLED_PASSES` passages : l'écran le dit. */
  stalledMs: 60 * 60_000,
  /** Pertes comptées ensemble ; plus dites quand la dernière date de `lostSaidMs`. */
  lostMs: 60 * 60_000,
  lostSaidMs: 15 * 60_000,
};

export interface ExchangeIdentity {
  teamId: string;
  deviceId: string;
  /** Feuille de secours au nom de laquelle cet ordinateur lit, tant qu'il n'est pas de l'équipe (D-547) : la place ne connaît qu'elle. */
  as?: string | null;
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
  /** Des envois déposés d'ici n'y étaient plus. */
  lost: boolean;
  /** Des envois annoncés par un autre ne se lisent pas, ou ne font pas avancer. */
  missing: boolean;
  /** À dire, sans que rien ait été empêché. */
  notice: Problem | null;
  /** Ordinateurs dont un envoi s'est lu abîmé. */
  damaged: ReadonlySet<string>;
  heads: readonly TeamHead[];
}
type Problem = { kind: TeamProblemKind; message: string };
/** Même certificat : même serveur, même données. Sans empreinte (`--sans-tls`), rien ne le prouve. */
function isSameServer(a: PlaceAt, b: PlaceAt): boolean {
  if (!('server' in a) || !('server' in b)) return false;
  const { pin } = addressOf(a.server);
  return pin !== null && pin === addressOf(b.server).pin;
}
const isSamePlace = (a: PlaceAt, b: PlaceAt): boolean => isSameServer(a, b) || ('server' in a ? 'server' in b && a.server === b.server : 'real' in b && a.real === b.real);
export type TransportMaker = (session: WorkspaceSession, place: PlaceAt, who: Pick<ExchangeIdentity, 'teamId' | 'deviceId' | 'door'>) => TeamTransport;

const ONLY_ADMIN = 'L’équipe n’est pas dans ce dossier. Si le sien est perdu, seul un administrateur peut la faire repartir. Demandez-lui, puis choisissez le même dossier que lui.';
const NOT_BARE = 'L’équipe n’est pas dans ce dossier, qui contient autre chose. Déplacez-y d’abord le dossier de l’équipe en entier. S’il est perdu, choisissez un dossier vide.';
const NO_PLACE: Problem = { kind: 'other', message: 'Cet ordinateur ne sait pas où l’équipe échange. Montrez le dossier partagé, ou donnez l’adresse du serveur.' };
const FOREIGN: Problem = {
  kind: 'damaged',
  message: 'À l’endroit où l’équipe échange, des envois de cet ordinateur ont été remplacés par d’autres. Demandez à la personne qui le gère de remettre une sauvegarde.',
};
const STUCK: Problem = {
  kind: 'damaged',
  message: 'L’endroit où l’équipe échange a perdu des envois que cet ordinateur ne peut plus remettre. Demandez à la personne qui le gère de remettre une sauvegarde.',
};
const WAITING: Problem = {
  kind: 'other',
  message: 'Des changements reçus attendent depuis un moment un envoi qui n’arrive pas. Si cela dure, prévenez un administrateur de l’équipe.',
};
const LOST: Problem = {
  kind: 'damaged',
  message: 'Ce que cet ordinateur envoie disparaît de l’endroit où l’équipe échange. Demandez à la personne qui le gère de vérifier qui peut y écrire.',
};
/** Passages de suite avant de tenir une attente pour anormale. */
const STALLED_PASSES = 3;
/** Autant de pertes en `lostMs` se disent ; une seule, comme après une sauvegarde remise, jamais. */
const LOST_LIMIT = 3;
const elsewhere = (name: string | null): Problem | null =>
  name === null ? null : { kind: 'other', message: `${name} échange maintenant à un autre endroit. Demandez-lui lequel, puis choisissez « Changer d’endroit… » en bas de cette page.` };
/** Un mot laissé à l'ancienne place ne retient pas le changement plus longtemps. */
const LEAVE_MS = 4_000;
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
  /** Passages entiers de suite qui ont laissé des lots en attente, et depuis quand ; moments où des envois d'ici avaient disparu. */
  private waited = { passes: 0, since: 0 };
  private losses: number[] = [];
  private signs = new Map<string, string>();
  private signsAt = 0;
  private pass: Promise<void> | null = null;
  private incoming: TeamExchangeView['incoming'];
  private problem: TeamExchangeView['problem'] = null;
  private failures = 0;
  private lastOkAt: string | null = null;
  /** Ce que les ordinateurs montrent, comparé (D-1360) ; `null` : pas d'équipe. */
  get same(): TeamLedger['same'] | null {
    return this.who?.ledger.same ?? null;
  }

  /** Dernier échange depuis l'ouverture qui n'a rien laissé en attente. */
  private heard: string | null = null;
  private noted = 0;
  /** Au dernier passage entier. */
  private damaged: ReadonlySet<string> = new Set();
  private heads: readonly TeamHead[] = [];
  /** Relecture de ce qui est déposé (D-1213) ; `null` : un serveur, ou pas encore de l'équipe. */
  private reread: Reread | null = null;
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
    this.signs = new Map(Object.entries(this.place?.seen ?? {}));
    if (held !== null) {
      this.fail({ kind: 'other', message: held });
      return;
    }
    if (this.place === null) {
      this.fail(NO_PLACE);
      return;
    }
    this.transport = this.make(this.s, this.place, { ...who, deviceId: who.as ?? who.deviceId });
    const { door } = who;
    if (this.transport instanceof FolderTransport && door !== undefined && who.as == null) this.reread = new Reread(this.transport, who.ledger, { isKnown: (id) => id === who.deviceId || door.signKeyOf(id) !== null, isAdmin: door.isAdmin }, inBaseOf(this.s, this.stopped.signal), this.stopped.signal, { kept: this.place.reread ?? {}, keep: (reread) => this.keep({ reread }) });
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
    this.who = this.place = this.heard = this.transport = this.reread = this.unwatch = this.pass = this.problem = this.said = this.lastOkAt = this.held = null;
    this.failures = this.unfinished = this.left = this.noted = this.signsAt = 0;
    this.losses = [];
    this.waited = { passes: 0, since: 0 };
    this.damaged = new Set();
    this.heads = [];
  }

  dispose(): void {
    this.unlisten();
    this.stop();
  }

  /** Dernier passage connu : rien n'est demandé au réseau. */
  view(): TeamExchangeView {
    if (this.who === null) return { place: null, running: false, lastOkAt: null, toSend: 0, waiting: 0, problem: null };
    const { toSend, waiting, filesLeft = false, files } = this.who.ledger.counts();
    const bytes = this.transport instanceof FolderTransport ? this.transport.weight() : null;
    return {
      place: this.place === null ? null : 'server' in this.place ? { kind: 'server', address: this.place.server } : { kind: 'folder', folderPath: this.place.folder },
      running: this.pass !== null,
      lastOkAt: this.lastOkAt,
      toSend,
      waiting,
      ...(filesLeft && { filesLeft }),
      // Sorti de l'équipe, et il le sait : ce qui arrive aux échanges ne le regarde plus.
      problem: this.who.door?.isOut() === true ? null : this.problem,
      ...(files ? { files } : {}),
      ...(this.pass !== null && this.incoming !== undefined && { incoming: this.incoming }),
      ...(bytes !== null && { placeBytes: bytes }),
    };
  }

  /** Mène un passage, ou attend celui qui court, `answerMs` au plus. */
  async now(): Promise<TeamExchangeView> {
    // Dans une opération en plusieurs étapes, le passage attendrait la fin de celle qui l'attend.
    if (this.transport !== null && !this.s.inBatch) await within(EXCHANGE_TIMES.answerMs, async () => {
      // Celui qui court a pu lire avant le dernier geste : un second le suit.
      await this.pass;
      this.who?.ledger.lookAgain?.();
      await this.run();
      if (this.failures === 0) await within(REREAD_TIMES.waitMs, async () => this.reread?.run(this.heads, 'mine'));
    });
    return this.view();
  }

  /** Premier lot d'équipe de chacun de ces ordinateurs, si la place en annonce un : `null`, annoncé mais illisible pour le moment. Rien si la place ne répond pas. */
  async firstLots(of: readonly string[]): Promise<ReadonlyMap<string, Uint8Array | null> | null> {
    const { transport } = this;
    if (transport === null) return null;
    try {
      return await awayFromQueue(async () => {
        const signal = AbortSignal.any([this.stopped.signal, AbortSignal.timeout(EXCHANGE_TIMES.answerMs)]);
        const said = (await transport.heads(signal)).flatMap((head) => (head.scope === 'team' && of.includes(head.deviceId) ? [head.deviceId] : []));
        const lots = new Map<string, Uint8Array | null>();
        for (const deviceId of said) {
          const [lot] = await transport.read({ scope: 'team', deviceId, from: 1, to: 1 }, signal).catch((): Uint8Array[] => []);
          lots.set(deviceId, lot ?? null);
        }
        return lots;
      });
    } catch {
      return null;
    }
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
   * serveur, ce que l'ancienne place a de plus est porté d'abord, et l'ancienne n'est pas touchée. `restart` : voir `restartAt`.
   */
  async move(chosen: string, restart = false): Promise<TeamMoveView> {
    const { who, held, s, place: old } = this;
    if (who === null) throw new PosError('CONFLICT', 'Cet Espace de travail n’a pas d’équipe.');
    // Retour avec une feuille de secours : il se poursuit dans le dossier où l'équipe échange maintenant. Le reste attend qu'il soit fini.
    if (who.as != null && (restart || isServerPlace(chosen) || (old !== null && 'server' in old))) throw new PosError('CONFLICT', 'Cet ordinateur n’est pas encore dans l’équipe. Terminez d’abord son retour, ou renoncez-y.', { reason: 'teamSheet' });
    const { signal } = this.stopped;
    // Un serveur ne parle qu'à qui signe : sans les clés, rien ne serait porté.
    if (held !== null && (isServerPlace(chosen) || (old !== null && 'server' in old))) throw new PosError('CONFLICT', held, { reason: 'teamHeld' });
    const { place, isOut } = isServerPlace(chosen) ? await this.enterServer(chosen, who, signal) : { place: await this.checkFolder(chosen, who, restart), isOut: false };
    const { door } = who;
    // Retiré de l'équipe, il ne porte rien : ne pas dire que tout a suivi.
    let carried: TeamCarried = isOut ? 'nothing' : 'whole';
    if (old !== null && ('server' in place || 'server' in old) && door !== undefined && door.offer() === null && !isOut) {
      const [before, to, stays] = [this.make(s, old, who), this.make(s, place, who), who.ledger.localNames?.()];
      carried = await awayFromQueue(() => readable(() => carryTeam(who.teamId, before, to, door, signal, stays)));
      // Le même serveur, à une nouvelle adresse : l'ancienne ne répond plus, et il a déjà tout.
      if (carried === 'nothing' && isSameServer(old, place)) carried = 'whole';
    }
    if (s.isClosed || this.who !== who) throw new PosError('CONFLICT', 'L’équipe ou l’Espace de travail a changé entre-temps. Recommencez.');
    const { transport: left } = this;
    storeTeamPlace(this.settings, s.info.id, { ...place, lastOkAt: this.lastOkAt, seen: Object.fromEntries(this.signs) });
    // Qui reste à l'ancienne place y lit que cet ordinateur n'y passe plus. Déplacée ou en panne, il n'y a personne à prévenir.
    // Son signe de présence part aussi : personne n'y est plus vu « là maintenant ».
    if (left !== null && old !== null && !isSamePlace(old, place)) await within(LEAVE_MS, async () => {
      const inTime = AbortSignal.timeout(LEAVE_MS);
      await Promise.allSettled([who.ledger.leave?.(left, inTime), left.pulse(null, inTime)]);
    });
    if (s.isClosed || this.who !== who) throw new PosError('CONFLICT', 'L’équipe ou l’Espace de travail a changé entre-temps. Recommencez.');
    this.start(who, held);
    return { ...(await this.now()), carried };
  }
  private async checkFolder(chosen: string, who: ExchangeIdentity, restart: boolean): Promise<TeamPlaceSetting> {
    let seen = await lookAtTeamPlace(chosen, this.s.info.directory);
    if (seen.teamId === null && restart) {
      const { canRestart, message } = this.restartAt(seen);
      if (canRestart !== true) throw new PosError('CONFLICT', message ?? TEAM_FOLDER_CAUSES.noTeam, { reason: 'teamRestart' });
      seen = await lookAtTeamPlace(chosen, this.s.info.directory, who.teamId);
    }
    if (seen.teamId !== who.teamId) throw teamFolderRefusal(seen.teamId === null ? 'noTeam' : 'otherTeam');
    return { teamId: who.teamId, folder: seen.folder, real: seen.real, lastOkAt: null };
  }
  /**
   * Dossier de l'équipe perdu ou vidé (D-546) : peut-elle repartir dans celui-ci, qui n'en a aucune ? Un administrateur en décide, et le dossier est vide,
   * ou c'est celui d'avant, où d'autres fichiers ont pu rester. Chaque ordinateur y redépose ensuite ses lots, comme vers une place neuve.
   */
  restartAt({ folder, real, isBare }: LookedPlace): Pick<TeamPlaceCheck, 'message' | 'canRestart'> {
    const { who, place } = this;
    if (who?.door === undefined) return { message: null };
    if (!who.door.isAdmin()) return { canRestart: false, message: ONLY_ADMIN };
    const isSame = place !== null && 'folder' in place && (place.folder === folder || place.real === real);
    return isBare || isSame ? { canRestart: true, message: null } : { canRestart: false, message: NOT_BARE };
  }
  /** Vrai si cette équipe n'est pas celle d'ici : y changer d'endroit serait refusé. */
  strange(teamId: string): Pick<TeamPlaceCheck, 'isOther'> {
    return this.who !== null && this.who.teamId !== teamId ? { isOther: true } : {};
  }
  /**
   * Un serveur neuf s'ouvre avec son code d'installation, par un administrateur ; sur un autre, cet ordinateur doit déjà être connu, ou avoir ce code.
   * `isOut` : retiré de l'équipe pendant qu'il échangeait encore ailleurs. Il entre quand même : le passage suivant lui apprend sa sortie.
   */
  private async enterServer(chosen: string, who: ExchangeIdentity, signal: AbortSignal): Promise<{ place: TeamPlaceSetting; isOut: boolean }> {
    const address = addressOf(chosen);
    const { code } = address;
    const there = await lookAtServer(address, signal);
    if (there.teamId !== null && there.teamId !== who.teamId) throw teamServerRefusal('otherTeam');
    const place = serverSetting(address, who.teamId);
    const door = who.door!;
    if (there.teamId === null && !door.isAdmin()) throw teamServerRefusal('onlyAdmin');
    if (there.teamId === null && code === null) throw teamServerRefusal('codeNeeded');
    const transport = this.make(this.s, place, who);
    let isOut = false;
    if (transport instanceof ServerTransport) await readable(async () => {
      if (there.teamId === null) return void (await transport.enter(signal, code!));
      const role = await transport.enter(signal);
      if (door.offer() !== null) return;
      const isKnown = role === 'admin' || role === 'member';
      // Même déjà reconnu : la liste du serveur peut le dire simple membre à tort. L'ancienne adresse recollée, elle, porte un code qui a déjà servi.
      if (code !== null && door.isAdmin()) {
        await transport.enter(signal, code).catch((e: unknown) => {
          if (!isKnown || !(e instanceof TeamServerAway) || e.why !== 'code') throw e;
        });
      } else if (role === 'gone') isOut = true;
      else if (!isKnown) throw new TeamServerAway('notAdmitted');
    });
    return { place, isOut };
  }

  /** Un passage bientôt, même sans rien à envoyer. */
  soon(): void {
    this.wake('any', 0);
  }

  /** De quoi dire l'état du dossier (D-1042). `measure` : il est mesuré et relu d'abord, `answerMs` au plus ; une panne laisse la mesure d'avant. */
  async state(measure: boolean): Promise<{ place: 'folder' | 'server' | null; weights: ReturnType<FolderTransport['weights']>; damaged: ReadonlySet<string>; rereadAt: string | null; expected: number }> {
    const { transport } = this;
    const folder = transport instanceof FolderTransport ? transport : null;
    if (measure && folder !== null) await within(EXCHANGE_TIMES.answerMs, async () => {
      await folder.weigh(this.stopped.signal).catch(() => undefined);
      await this.reread?.run(this.heads, 'all');
    });
    const place = this.place === null ? null : 'server' in this.place ? 'server' : 'folder';
    return { place, weights: folder?.weights() ?? null, damaged: new Set([...this.damaged, ...(this.reread?.damaged() ?? [])]), rereadAt: this.reread?.since(this.heads) ?? null, expected: this.who?.ledger.counts().files?.expected ?? 0 };
  }

  /** Dernier échange depuis l'ouverture qui n'a rien laissé en attente ; `null` : ce que les autres ont fait n'est pas tout connu ici. */
  heardAt(): string | null {
    return this.heard;
  }

  /** Dernier signe connu d'un ordinateur, sans rien demander au réseau. */
  lastSeenAt(deviceId: string): string | null {
    return this.signs.get(deviceId) ?? null;
  }
  /** Un signe venu à côté des passages (`life/presence.ts`) : qui ne fait que lire n'envoie rien d'autre. */
  heardFrom(deviceId: string, at: string): void {
    if (at > (this.signs.get(deviceId) ?? '')) this.signs.set(deviceId, at);
  }

  /**
   * Un échange à côté des passages (D-540) : ne les retarde pas, ne change rien à ce que l'écran en dit. `null` : rien à joindre, place en panne, ou
   * échec. Ne lève jamais.
   */
  async beside<T>(work: (transport: TeamTransport, signal: AbortSignal, who: Pick<ExchangeIdentity, 'teamId' | 'deviceId'>) => Promise<T>): Promise<T | null> {
    const { transport, who, failures } = this;
    if (transport === null || who === null || who.as != null || failures > 0) return null;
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
      let done: PassEnd = { problem: null, unfinished: true, lost: false, missing: false, notice: null, damaged: this.damaged, heads: this.heads };
      let whole = true;
      this.again = false;
      this.incoming = undefined;
      const incoming = new Incoming((id) => !who.door || who.door.signKeyOf(id) !== null, (view) => {
        if (!signal.aborted) this.incoming = view;
      });
      try {
        done = await new Pass(this.s, transport, who, signal, this.said, (said) => (this.said = said), incoming).run();
        await this.readSigns(transport, signal);
      } catch (e) {
        whole = false;
        done = { ...done, problem: problemOf(e), unfinished: true };
        if (done.problem === BROKEN && !signal.aborted && !this.s.isClosed) console.error('[team] échange', e);
      }
      // Arrêté ou repris ailleurs entre-temps : l'état n'est plus le sien.
      if (signal.aborted || this.s.isClosed) return;
      this.pass = null;
      this.failures = whole ? 0 : this.failures + 1;
      this.unfinished = done.unfinished ? this.unfinished + 1 : 0;
      this.left = whole ? this.toSend() : 0;
      this.damaged = done.damaged;
      this.heads = done.heads;
      if (whole) void this.reread?.run(done.heads, 'due');
      if (done.problem === null) {
        this.lastOkAt = this.s.now();
        // Des lots manquent, attendent ou ne sont pas tous lus : cet ordinateur ne sait pas tout ce que les autres ont fait.
        this.heard = done.missing || done.notice !== null || who.ledger.counts().waiting > 0 ? null : this.lastOkAt;
        this.note(false);
        const slow = this.stalled(who, done) ?? done.notice ?? (this.reread?.isStuck(who.deviceId) ? STUCK : null) ?? elsewhere(who.ledger.gone?.() ?? null);
        if (slow === null) this.recover();
        else this.fail(slow);
      } else this.fail(done.problem);
      this.planNext(whole);
    });
    return this.pass;
  }

  /** Tout s'est échangé, et pourtant rien n'avance : le dire, sans arrêter les échanges. */
  private stalled({ ledger }: ExchangeIdentity, { lost, missing }: PassEnd): Problem | null {
    const now = Date.now();
    const { waiting } = ledger.counts();
    this.losses = [...this.losses, ...(lost ? [now] : [])].filter((at) => now - at < EXCHANGE_TIMES.lostMs).slice(-LOST_LIMIT);
    this.waited = waiting === 0 && !missing ? { passes: 0, since: 0 } : { passes: this.waited.passes + 1, since: this.waited.since || now };
    if (this.losses.length >= LOST_LIMIT && (lost || now - this.losses.at(-1)! < EXCHANGE_TIMES.lostSaidMs)) return LOST;
    const held = ledger.held?.() ?? null;
    const sure = held && heldProblem(held, teamHere(this.s)?.state);
    if (sure) return sure;
    return this.waited.passes >= STALLED_PASSES && now - this.waited.since >= EXCHANGE_TIMES.stalledMs ? WAITING : null;
  }

  /** Panne : de plus en plus tard. Lecture ou portée restée en suspens : de même, mais plus tôt. Sinon, un passage de temps en temps, quoi qu'il arrive. */
  private planNext(whole: boolean): void {
    const T = EXCHANGE_TIMES;
    const later = (first: number, times: number) => Math.min(T.retryAtMostMs, first * 2 ** Math.min(times - 1, 10));
    if (!whole) this.wake('any', later(T.retryMs, this.failures));
    else if (this.again) this.wake('any', T.againMs);
    else this.wake('any', this.unfinished > 0 ? later(T.soonMs, this.unfinished) : T.retryAtMostMs);
  }

  private async readSigns(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    if (this.signsAt > 0 && Date.now() - this.signsAt < EXCHANGE_TIMES.noteMs) return;
    let signs;
    try {
      signs = await transport.signs(signal);
    } catch {
      // Les changements sont passés ; ces dates peuvent attendre le prochain passage, qui dira la panne s'il y en a une.
      return;
    }
    this.signsAt = Date.now();
    for (const { deviceId, at } of signs) this.heardFrom(deviceId, at);
    // Place vidée (D-546) : le prochain passage redira ce qui est reçu ici, même sans rien de neuf.
    if (this.who !== null && !signs.some((s) => s.deviceId === this.who?.deviceId)) this.said = null;
  }

  private recover(): void {
    this.problem = null;
    if (this.place?.failing !== undefined) this.keep({ failing: undefined });
  }
  private fail({ kind, message }: Problem): void {
    const known = this.problem ?? this.place?.failing;
    this.problem = { kind, message, since: known?.kind === kind ? known.since : this.s.now() };
    if (this.place !== null && this.place.failing?.since !== this.problem.since) this.keep({ failing: { kind, since: this.problem.since } });
  }
  private keep(change: Pick<TeamPlaceSetting, 'lastOkAt' | 'seen'> | Pick<TeamPlaceSetting, 'failing'> | Pick<TeamPlaceSetting, 'reread'>): void {
    if (this.place === null) return;
    this.place = { ...this.place, ...change };
    try {
      storeTeamPlace(this.settings, this.s.info.id, this.place);
    } catch {
      /* réglages impossibles à écrire pour l'instant : au prochain passage */
    }
  }

  private note(force: boolean): void {
    if (this.place === null || this.lastOkAt === null || this.place.lastOkAt === this.lastOkAt || (!force && Date.now() - this.noted < EXCHANGE_TIMES.noteMs)) return;
    this.noted = Date.now();
    const known = new Set(this.who?.door?.access()?.devices.map((d) => d.id));
    this.keep({ lastOkAt: this.lastOkAt, seen: Object.fromEntries([...this.signs].filter(([id]) => known.has(id))) });
  }
}

/**
 * Entre dans la base. La boucle y revient sans cesse : passé `EXCHANGE_TIMES.workMs`, elle laisse d'abord passer les gestes de la personne (D-1323).
 * Attendre une promesse déjà tenue ne rend pas la main.
 */
const inBaseOf = (s: WorkspaceSession, signal: AbortSignal): InBase => {
  let rested = performance.now();
  return async (fn) => {
    if (performance.now() - rested >= EXCHANGE_TIMES.workMs) {
      await new Promise<void>((done) => setImmediate(done));
      rested = performance.now();
    }
    while (!s.isClosed && !signal.aborted && s.inBatch) await new Promise((done) => setTimeout(done, 100));
    signal.throwIfAborted();
    if (s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail est fermé.');
    return s.outsideOperation(fn);
  };
};

/** Un passage. Rend la panne qui n'a pas empêché le reste ; lève celle qui l'a arrêté. */
class Pass {
  private readonly ledger: TeamLedger;
  private problem: Problem | null = null;
  private unfinished = false;
  /** Dernier lot écrit ici, par portée. */
  private made = new Map<string, number>();
  private lost = false;
  private missing = false;
  private readonly damaged = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly transport: TeamTransport,
    private readonly who: ExchangeIdentity,
    private readonly signal: AbortSignal,
    private readonly said: { text: string; at: number } | null,
    private readonly say: (said: { text: string; at: number }) => void,
    private readonly incoming: Incoming,
  ) {
    this.ledger = who.ledger;
    this.local = inBaseOf(s, signal);
  }

  async run(): Promise<PassEnd> {
    const { transport, ledger, signal, local, said, say } = this;
    const heads = (await transport.heads(signal)).sort((a, b) => rank(a.scope) - rank(b.scope));
    const stuck = await this.settleOwn(heads.filter((h) => h.deviceId === this.who.deviceId));
    const others = heads.filter((h) => h.deviceId !== this.who.deviceId);
    // La portée « équipe » dit lesquelles des autres se lisent ici : le compte se fait en deux fois.
    for (const wave of [others.filter((h) => rank(h.scope) === 0), others.filter((h) => rank(h.scope) > 0)]) {
      await this.incoming.count(ledger, local, wave);
      for (const head of wave) await this.take(head);
    }
    this.incoming.end();
    // Le contenu d'un seul lot ne se dépose pas : ce lot attend, les autres portées passent.
    await this.unlessOneFile(async () => ledger.prepare?.(transport, signal, local, this.incoming));
    await this.deposit(stuck);
    await bringBack(ledger, transport, heads, this.who.door, signal, local);
    const received = await local(() => ledger.received());
    const text = JSON.stringify(received);
    if (received !== null && (said?.text !== text || Date.now() - said.at >= EXCHANGE_TIMES.signMs)) {
      // Cette fiche tenue par un autre logiciel : elle se réécrit au passage suivant, et le reste passe.
      await this.unlessOneFile(async () => {
        await transport.acknowledge(received, signal);
        say({ text, at: Date.now() });
      });
    }
    // Le fichier d'un seul ordinateur : les lots, eux, sont passés.
    await this.unlessOneFile(async () => ledger.tend?.(transport, signal, local));
    const notice = transport instanceof FolderTransport ? transport.notice() : null;
    return { lost: this.lost, missing: this.missing, notice: notice && problemOf(notice), problem: this.problem, unfinished: this.unfinished || stuck.size > 0, damaged: this.damaged, heads };
  }

  private async unlessOneFile(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (e) {
      if (!isOneDevice(e)) throw e;
      this.unfinished = true;
      this.problem ??= problemOf(e);
    }
  }

  private readonly local: InBase;

  /** Lots d'un ordinateur, tranche par tranche. */
  private async take(head: TeamHead): Promise<void> {
    const { scope, deviceId, seq } = head;
    const isPast = (): Promise<boolean> => this.local(() => this.ledger.isPast?.(head) ?? false);
    /** Abîmé là où il est déposé ; sinon, c'est la base qui n'en veut pas, et elle dit pourquoi. */
    let reading = true;
    try {
      for (let before = 0; ; ) {
        const from = await this.local(() => this.ledger.next(head));
        if (from === null || from > seq) return;
        if (from <= before) {
          if (!(await isPast())) this.stall(deviceId);
          return;
        }
        if (from < head.first && (await isPast())) return;
        if (from < head.first) return await this.gap(head);
        const envelopes = await this.transport.read({ scope, deviceId, from, to: seq }, this.signal);
        // Annoncés mais pas encore visibles : au passage suivant.
        if (envelopes.length === 0) {
          if (await isPast()) return;
          this.unfinished = true;
          this.stall(deviceId);
          return;
        }
        reading = false;
        await receiveInParts(this.ledger, this.local, head, from, envelopes, this.incoming);
        reading = true;
        before = from;
      }
    } catch (e) {
      const reason = e instanceof TeamTransportError ? e.reason : null;
      const isOne = reason === 'retired' || reason === 'damaged' || isOneDevice(e);
      if (isOne && (await isPast())) return;
      if (reason === 'retired') await this.gap(head);
      else if (isOne) {
        this.unfinished = true;
        if (reason === 'damaged' && reading) this.damaged.add(deviceId);
        this.problem ??= reason === 'damaged' && reading ? this.spoiled(deviceId) : problemOf(e);
      } else throw e;
    }
  }

  /** Un envoi abîmé : de qui, et quoi faire. */
  private spoiled(deviceId: string): Problem {
    const state = teamHere(this.s)?.state;
    const device = state?.listDevices().find((d) => d.device.id === deviceId)?.device;
    const member = state?.listMembers().find((m) => m.id === device?.memberId);
    if (!device || !member) return { kind: 'damaged', message: 'Un envoi d’un autre ordinateur est abîmé. Les suivants attendent ; le reste arrive. Prévenez un administrateur de l’équipe.' };
    const said = `Un envoi de ${deviceNamed(state, deviceId)!} est abîmé. Ses envois suivants attendent.`;
    // Dans un dossier, l'auteur contrôle ses fichiers et les redépose ; un serveur garde ce qu'il a reçu.
    if (!(this.transport instanceof FolderTransport)) return { kind: 'damaged', message: `${said} Prévenez la personne qui gère le serveur de l’équipe.` };
    return { kind: 'damaged', message: `${said} ${device.memberId === this.meIn(state!) ? 'Ouvrez-y' : `Demandez à ${member.name} d’y ouvrir`} Project OS : il le remettra tout seul.` };
  }
  private meIn(state: TeamState): string | undefined {
    return state.listDevices().find((d) => d.device.id === this.who.deviceId)?.device.memberId;
  }

  /** Il manque des lots avant ceux qui sont là : un instantané les remplace ; d'ici là, cet ordinateur attend. */
  private gap(head: TeamHead): Promise<void> {
    this.stall(head.deviceId);
    return this.local(() => this.ledger.needsSnapshot(head));
  }
  /** Rien n'avance chez cet ordinateur. Celui qui n'est pas de l'équipe ne compte pas : n'importe qui peut poser une fiche. */
  private stall(deviceId: string): void {
    if (this.who.door === undefined || this.who.door.signKeyOf(deviceId) !== null) this.missing = true;
  }

  /** Ce que le transport a de cet ordinateur est-il ce qu'il a déposé ? Rend les portées où rien ne doit être déposé pendant ce passage. */
  private async settleOwn(heads: readonly TeamHead[]): Promise<Set<string>> {
    const stuck = new Set<string>();
    const own = await this.local(() => this.ledger.own());
    this.made = new Map(Object.entries(own).map(([scope, { made }]) => [scope, made]));
    const there = new Map(heads.map((h) => [h.scope, h]));
    // Une portée que le transport connaît et pas la base : base restaurée d'avant elle.
    for (const scope of new Set([...Object.keys(own), ...there.keys()])) {
      const mine = own[scope] ?? { made: 0, deposited: 0, sha256: null };
      const head = there.get(scope);
      if ((head?.seq ?? 0) < mine.deposited) {
        this.lost = true;
        await this.local(() => this.ledger.rewind(scope, head?.seq ?? 0));
      }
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
      for (const { scope, from, envelopes, afterErased = false } of batch) {
        if ((tried.get(scope) ?? 0) >= from) {
          stuck.add(scope);
          continue;
        }
        tried.set(scope, from);
        try {
          await (this.transport instanceof FolderTransport ? this.transport.append(scope, from, envelopes, this.signal, afterErased) : this.transport.append(scope, from, envelopes, this.signal));
        } catch (e) {
          if (isOneDevice(e)) {
            stuck.add(scope);
            this.problem ??= problemOf(e);
            continue;
          }
          if (!(e instanceof TeamTransportError) || e.reason === 'away') throw e;
          // `retired` : il manque des lots avant ceux qu'on propose, ou l'on repart de trop loin ; `last` dit d'où reprendre.
          if (((e.reason === 'gap' && !afterErased) || e.reason === 'retired') && !rewound.has(scope)) {
            rewound.add(scope);
            tried.delete(scope);
            const last = e.last ?? 0;
            // Plus loin que ce qui a été écrit ici : le dossier ment, et rien ne doit passer pour envoyé.
            if (last > Math.max(this.made.get(scope) ?? 0, from - 1)) {
              stuck.add(scope);
              this.problem ??= STUCK;
            } else await this.local(() => this.ledger.rewind(scope, last));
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
  if (e instanceof TeamFolderAway) return folderProblem(e);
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
export const startTeamExchange = (ctx: ModuleContext, session: WorkspaceSession, who: ExchangeIdentity, held: string | null = null): void => teamExchangeOf(session, ctx.app.settings).start({ ...who, door: who.door ?? teamDoor(session, ctx, { teamId: who.teamId, deviceId: who.as ?? who.deviceId }) }, held);
/** Équipe quittée : plus rien ne s'échange, et le poste oublie la place. */
export function stopTeamExchange(ctx: ModuleContext, session: WorkspaceSession): void {
  teamExchangeOf(session, ctx.app.settings).stop();
  storeTeamPlace(ctx.app.settings, session.info.id, null);
}

/** Avant la fermeture de l'Espace de travail (`BackendModule.beforeClose`) ; `hurry` : le système n'attend pas. */
export const settleTeamExchange = async (session: WorkspaceSession, hurry: boolean): Promise<void> => live.get(session)?.settle(hurry ? EXCHANGE_TIMES.lockMs : EXCHANGE_TIMES.closeMs);
