/**
 * Le petit serveur d'équipe (D-541) : il garde et rend, sans rien lire ni juger des lots. Chaque demande dit qui elle est (`Bearer`), et ce qu'elle a
 * le droit de faire se relit à ce moment-là : un ordinateur écarté est coupé tout de suite, même si son accès de 24 heures court encore.
 */
import { randomUUID } from 'node:crypto';
import { createServer as createHttp, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createServer as createHttps } from 'node:https';
import type { AddressInfo, Socket } from 'node:net';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { isBlobName, isDeviceId, isScope, sealDigest } from '../backend/modules/team/transport/folder/layout';
import { deviceIdOf, isLotOf } from '../backend/modules/team/keys/envelope';
import { TEAM_LIMITS, teamSeenSchema, type TeamBlobRef, type TeamHead, type TeamSeen, type TeamSign } from '../core/contracts/team';
import {
  accessAddSchema, accessListSchema, blobKindSchema, helloSchema, openFrames, packFrames, pinnedAudience, scopeKeySchema, SERVER_REFUSALS, TEAM_SERVER_FORMAT, TEAM_SERVER_LIMITS, TEAM_SERVER_VERSION,
  type DeviceKey, type ServerHeads, type ServerRole, type ServerState, type ServerWelcome,
} from '../core/contracts/team-server';
import { Access } from './access';
import { Refusal } from './refusal';
import { Sessions } from './sessions';
import { Seats } from './seats';
import { Slots } from './slots';
import type { AppendOptions, Depositor, TeamStore } from './store';

export interface TeamServerOptions {
  store: TeamStore;
  access: Access;
  /** `null` : le chiffrement de la connexion est fait devant ce serveur (hébergeur, relais). */
  tls: { key: string; cert: string; pin: string } | null;
  /** Adresse publique (`https://nom[:port]`), exigée sans `tls` : c'est elle que signent les ordinateurs. */
  origin: string | null;
  /** Durée d'une écoute ; les essais la raccourcissent. */
  listenMs?: number;
  now?: () => number;
}

interface Caller {
  device: DeviceKey;
  role: ServerRole;
}
interface Demand {
  req: IncomingMessage;
  res: ServerResponse;
  parts: string[];
  query: URLSearchParams;
}
interface Talk {
  isWaiting: boolean;
  isOver: boolean;
  over: Promise<void>;
}
const receivedSchema = z.record(scopeKeySchema, teamSeenSchema);

export class TeamServer {
  private readonly server: Server;
  private readonly sessions: Sessions;
  /** Nouveautés : un numéro qui avance. Un redémarrage change `epoch`. */
  private readonly epoch = randomUUID();
  private count = 0;
  /** Dernier changement, et dernier qui ne vienne pas du même ordinateur. */
  private last = { by: '', at: 0, otherAt: 0 };
  private readonly waiting = new Set<() => void>();
  /** Dépôts d'invités en route, et invitation de ceux en place (oubliée par un redémarrage). */
  private readonly arriving = new Set<{ deviceId: string; door: string; isAdmins: boolean }>();
  private readonly doors = new Map<string, { door: string; isAdmins: boolean }>();
  /** Par personne : ses ordinateurs ne font garder en mémoire que quelques réponses et quelques envois. */
  private readonly answers = new Slots(TEAM_SERVER_LIMITS.personAnswers);
  private readonly arrivals = new Slots(TEAM_SERVER_LIMITS.personAnswers);
  /** La présence n'attend pas derrière de gros échanges : elle a ses places. */
  private readonly presence = new Slots(TEAM_SERVER_LIMITS.personAnswers);
  private readonly seats: Seats;
  /** La demande en cours de chaque connexion. */
  private readonly talks = new WeakMap<Socket, Talk>();
  /** Ordinateur de chaque demande qui occupe, ou attend, une place de sa personne, et de chaque contenu qui arrive. */
  private readonly taking = new Map<ServerResponse, string>();
  /** Dernier signe passager de chaque ordinateur (D-540) : en mémoire, sans réveiller personne. */
  private readonly pulses = new Map<string, { at: number; data: string }>();
  private readonly now: () => number;

  constructor(private readonly o: TeamServerOptions) {
    if (o.tls === null && o.origin === null) throw new Error('Sans certificat, l’adresse publique du serveur est nécessaire.');
    this.now = o.now ?? Date.now;
    this.sessions = new Sessions(o.now);
    const answer = (req: IncomingMessage, res: ServerResponse): void => void this.answer(req, res);
    this.server = o.tls === null ? createHttp({ connectionsCheckingInterval: 5_000 }, answer) : (createHttps({ connectionsCheckingInterval: 5_000, key: o.tls.key, cert: o.tls.cert, minVersion: 'TLSv1.2', handshakeTimeout: 10_000 }, answer) as unknown as Server);
    this.seats = new Seats(o.tls !== null);
    this.server.on('connection', (socket: Socket) => this.seats.arrive(socket));
    Object.assign(this.server, { headersTimeout: 15_000, requestTimeout: TEAM_SERVER_LIMITS.requestMs, keepAliveTimeout: 65_000, maxConnections: 2_000 });
    o.store.onChange((deviceId) => this.tell(deviceId));
  }

  /** Un inconnu envoie toute sa demande sans traîner, et personne ne laisse une demande dormir. */
  private hurry(req: IncomingMessage): void {
    const { socket } = req;
    // Node coupe de lui-même une connexion restée muette ce temps-là, et règle sa propre attente entre deux demandes.
    socket.setTimeout(TEAM_SERVER_LIMITS.stallMs);
    const timer = setTimeout(() => {
      if (!req.complete && this.seats.isStranger(socket)) socket.destroy();
    }, TEAM_SERVER_LIMITS.strangerMs).unref();
    // Sinon elle retiendrait la demande, déjà servie, jusqu'à son terme.
    req.once('close', () => clearTimeout(timer));
  }
  /**
   * Une demande à la fois par connexion. Enchaînées sans attendre la réponse, elles ne sauraient pas que la connexion est tombée, et garderaient ce
   * qu'elles tiennent. Une peut attendre ; une de plus, et la connexion est coupée. Faux : plus personne n'écoute.
   */
  private async isTurn({ socket }: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const before = this.talks.get(socket);
    const mine: Talk = { isWaiting: before?.isOver === false, isOver: false, over: Promise.resolve() };
    mine.over = new Promise((done) => {
      const end = (): void => {
        res.off('close', end);
        socket.off('close', end);
        mine.isOver = true;
        done();
      };
      res.once('close', end);
      socket.once('close', end);
    });
    this.talks.set(socket, mine);
    if (mine.isWaiting) {
      if (before!.isWaiting) return void socket.destroy(), false;
      await before!.over;
      mine.isWaiting = false;
    }
    return !socket.destroyed;
  }

  /** Réveille les ordinateurs à l'écoute, sauf celui qui vient de changer quelque chose. */
  private tell(by: string): void {
    this.count += 1;
    this.last = { by, at: this.count, otherAt: by === this.last.by ? this.last.otherAt : this.last.at };
    for (const wake of [...this.waiting]) wake();
  }

  listen(port: number, host?: string): Promise<number> {
    return new Promise((done, fail) => {
      this.server.once('error', fail);
      this.server.listen(port, host, () => {
        this.server.off('error', fail);
        done((this.server.address() as AddressInfo).port);
      });
    });
  }
  async close(): Promise<void> {
    const closed = new Promise<void>((done) => this.server.close(() => done()));
    for (const wake of [...this.waiting]) wake();
    this.server.closeIdleConnections();
    // Le temps de finir un dépôt en cours.
    const timer = setTimeout(() => this.server.closeAllConnections(), 5_000);
    await closed;
    clearTimeout(timer);
  }

  /* ------------------------------------------------------------------ Demandes */

  private async answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    this.hurry(req);
    if (!(await this.isTurn(req, res))) return;
    this.seats.belongsTo(req.socket, null);
    try {
      const url = new URL(req.url ?? '/', 'http://serveur');
      const [version, ...parts] = url.pathname.split('/').slice(1).map(decodeURIComponent);
      if (version !== `v${TEAM_SERVER_VERSION}`) throw new Refusal('absent');
      await this.route({ req, res, parts, query: url.searchParams });
    } catch (e) {
      this.refuse(req, res, e);
    }
  }

  private refuse(req: IncomingMessage, res: ServerResponse, e: unknown): void {
    const refusal = e instanceof Refusal ? e : e instanceof URIError || e instanceof TypeError ? new Refusal('bad') : ['ENOSPC', 'EDQUOT'].includes((e as NodeJS.ErrnoException).code ?? '') ? new Refusal('full') : null;
    if (refusal === null && !req.destroyed) console.error(new Date().toISOString(), req.method, 'demande en échec :', e);
    if (res.headersSent || res.destroyed) return void res.destroy();
    const { reason, last } = refusal ?? new Refusal('broken');
    const rest = !req.complete;
    this.json(res, { reason, ...(last === undefined ? {} : { last }) }, SERVER_REFUSALS[reason], rest);
    // Ce qui arrivait encore est jeté, le temps que la réponse soit lue.
    if (rest) {
      req.resume();
      setTimeout(() => req.destroy(), 2_000).unref();
    }
  }
  private json(res: ServerResponse, value: unknown, status = 200, last = false): void {
    const body = Buffer.from(JSON.stringify(value));
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-store', ...(last ? { connection: 'close' } : {}) }).end(body);
  }

  /** Une réponse qui peut être grosse : préparée seulement quand elle peut partir, et par morceaux, au rythme de qui la lit. */
  private deliver(d: Demand, { device, role }: Caller, make: (now: Caller) => unknown, slots = this.answers): Promise<void> {
    return this.inTurn(slots, d.res, { device, role }, async () => {
      // Relu : l'attente a pu durer.
      const made = await make({ device, role: this.o.access.roleOf(device) });
      const isBytes = made instanceof Uint8Array;
      const parts = isBytes ? [made] : made instanceof Texts ? made.parts : [Buffer.from(JSON.stringify(made))];
      d.res.writeHead(200, { 'content-type': isBytes ? 'application/octet-stream' : 'application/json; charset=utf-8', 'content-length': parts.reduce((n, p) => n + p.length, 0), 'cache-control': 'no-store' });
      await pipeline(Readable.from(slices(parts), { objectMode: false }), d.res);
    });
  }

  /** Un ordinateur écarté, volé peut-être, ne prend pas les places de ceux que la personne garde. */
  private async inTurn(slots: Slots, res: ServerResponse, { device, role }: Caller, work: () => Promise<void>): Promise<void> {
    this.taking.set(res, device.id);
    try {
      await slots.take(`${role === 'gone' ? 'gone ' : ''}${this.o.access.personOf(device.id)}`, res, work);
    } finally {
      this.taking.delete(res);
    }
  }
  /** Un ordinateur qui sort rend les places qu'il tient. Il redemandera, et apprendra son retrait. */
  private cutLeavers(asking: ServerResponse): void {
    for (const [res, deviceId] of this.taking) {
      // Qui se retire lui-même reçoit sa réponse.
      if (res === asking || this.o.access.isActive(deviceId)) continue;
      if (res.req.complete) res.destroy();
      // Ce qu'il envoie encore sera refusé à l'arrivée : le même temps qu'à un inconnu pour finir.
      else setTimeout(() => this.taking.has(res) && res.destroy(), TEAM_SERVER_LIMITS.strangerMs).unref();
    }
  }

  private async route(d: Demand): Promise<void> {
    const { req, res, parts } = d;
    const what = `${req.method} ${parts[0] ?? ''}`;
    if (what === 'GET etat') return this.json(res, this.state());
    if (what === 'POST defi') return this.json(res, { nonce: this.sessions.challenge() });
    if (what === 'POST entree') return this.json(res, await this.welcome(d));
    // Le nom d'une demande d'entrée est tiré du code d'invitation (128 bits) : le connaître, c'est avoir le code.
    if (what === 'GET contenus' && parts[2] === 'join' && parts[3] !== undefined && req.headers.authorization === undefined) return this.sendBlob(d);
    const caller = this.callerOf(req);
    const known = caller.role === 'admin' || caller.role === 'member';
    if (what === 'GET lots' && parts.length === 1) return this.deliver(d, caller, (now) => this.headsFor(now, d.query.get('depuis') ?? ''));
    if (what === 'GET lots' && (known || caller.role === 'gone')) return this.sendLots(d, caller);
    if (what === 'GET nouvelles' && caller.role !== 'gone') return this.news(d, caller);
    if (what === 'GET contenus' && parts[2] === 'join' && parts[3] !== undefined && caller.role === 'guest') return this.sendBlob(d);
    if ((what === 'PUT contenus' || what === 'DELETE contenus') && caller.role === 'guest') return this.guestBlob(d, caller);
    if (!known) throw new Refusal('denied');
    if (req.method === 'GET') return this.give(d, caller);
    // Un contenu va droit au disque ; le reste passe par la mémoire.
    if (parts[0] === 'contenus') await this.takeContent(d, caller);
    else await this.inTurn(parts[0] === 'ici' ? this.presence : this.arrivals, res, caller, () => this.take(d, caller));
    this.json(res, {});
  }

  /** Ce qu'un ordinateur admis vient lire. */
  private give(d: Demand, caller: Caller): Promise<void> {
    const { parts } = d;
    const still = this.stillIn(caller.device, parts[2] === 'join');
    const list = (make: () => unknown, slots?: Slots): Promise<void> => this.deliver(d, caller, () => (still(), make()), slots);
    if (parts[0] === 'signes') return list(() => this.signs());
    if (parts[0] === 'ici') return list(() => this.pulsesNow(), this.presence);
    if (parts[0] !== 'contenus') throw new Refusal('absent');
    if (parts[3] !== undefined) return this.sendBlob(d);
    // Un nom de demande d'entrée ouvre un dépôt à un inconnu : seuls les administrateurs, qui portent tout d'une place à l'autre, en ont la liste.
    if (parts[2] === 'join' && caller.role !== 'admin') throw new Refusal('denied');
    const [scope, kind] = [this.scopeOf(parts[1]), this.kindOf(parts[2])];
    return list(() => this.o.store.listBlobs(scope, kind));
  }
  private async takeContent(d: Demand, { device }: Caller): Promise<void> {
    const ref = this.blobOf(d.parts);
    if (d.req.method === 'PUT') {
      this.taking.set(d.res, device.id);
      try {
        return await this.takeBlob(d, device.id, ref, TEAM_SERVER_LIMITS.blobBytes, this.stillIn(device));
      } finally {
        this.taking.delete(d.res);
      }
    }
    if (d.req.method !== 'DELETE') throw new Refusal('absent');
    return this.o.store.removeBlob(device.id, ref);
  }
  private async take(d: Demand, caller: Caller): Promise<void> {
    const { req, parts } = d;
    const { store, access } = this.o;
    const { id } = caller.device;
    const still = this.stillIn(caller.device);
    switch (`${req.method} ${parts[0]}`) {
      case 'POST lots':
        return this.append(id, this.scopeOf(parts[1]), this.numberOf(d, 'de'), await this.framesOf(d), { check: still }, caller.device);
      case 'DELETE lots':
        still();
        return store.retire(id, this.scopeOf(parts[1]), this.numberOf(d, 'jusque'));
      case 'POST reprise':
        return this.takeOver(d, caller);
      case 'PUT recu':
        return store.acknowledge(id, await this.bodyOf(req, receivedSchema), still, access.devicesWith(id));
      case 'PUT ici': {
        const bytes = await this.bytesOf(req, TEAM_LIMITS.pulseBytes);
        still();
        if (bytes.length === 0) this.pulses.delete(id);
        else this.pulses.set(id, { at: this.now(), data: bytes.toString('base64') });
        return;
      }
      case 'PUT acces': {
        if (caller.role !== 'admin') throw new Refusal('denied');
        const list = await this.bodyOf(req, accessListSchema);
        if (!(await access.replace(id, list, this.teamSeqs()))) return;
        this.cutLeavers(d.res);
        // La personne admise attend peut-être. Dit avant le ménage, qui peut échouer.
        this.tell(id);
        return store.forgetSigns((deviceId) => access.isActive(deviceId));
      }
      case 'POST acces':
        return access.add(id, await this.bodyOf(req, accessAddSchema), this.teamSeqs());
      default:
        throw new Refusal('absent');
    }
  }

  /* ------------------------------------------------------------------ Entrée */

  private state(): ServerState {
    // Ouverte mais encore vide : un autre essai peut la remplacer.
    return { format: TEAM_SERVER_FORMAT, version: TEAM_SERVER_VERSION, teamId: this.o.store.isEmpty ? null : this.o.store.teamId };
  }

  private async welcome({ req }: Demand): Promise<ServerWelcome> {
    const { store, access, tls, origin } = this.o;
    const hello = await this.bodyOf(req, helloSchema, TEAM_SERVER_LIMITS.helloBytes);
    const audience = tls === null ? origin! : pinnedAudience(tls.pin);
    if (!this.sessions.proves(hello, audience)) throw new Refusal('session');
    if (hello.code !== undefined) {
      if (!store.isEmpty && store.teamId !== hello.teamId) throw new Refusal('otherTeam');
      // Tant que rien n'est déposé, le code reste bon : une création interrompue se refait.
      await access.claim(hello.teamId, hello.device, hello.code, !store.isEmpty, () => store.setTeam(hello.teamId));
    } else if (store.teamId === null) throw new Refusal('noTeam');
    else if (store.teamId !== hello.teamId) throw new Refusal('otherTeam');
    const role = access.roleOf(hello.device);
    return { token: this.sessions.start(hello.device, role !== 'guest'), role };
  }

  private callerOf(req: IncomingMessage): Caller {
    const [, token] = /^Bearer ([\w-]{20,200})$/.exec(req.headers.authorization ?? '') ?? [];
    const device = token === undefined ? null : this.sessions.deviceOf(token);
    if (device === null) throw new Refusal('session');
    const role = this.o.access.roleOf(device);
    if (role === 'admin' || role === 'member') this.seats.belongsTo(req.socket, this.o.access.personOf(device.id));
    return { device, role };
  }

  /** Relu au moment d'écrire : un envoi peut durer, et son auteur être écarté pendant ce temps. */
  private stillIn = (device: DeviceKey, asAdmin = false) => (): void => {
    const role = this.o.access.roleOf(device);
    if (role !== 'admin' && (asAdmin || role !== 'member')) throw new Refusal('denied');
  };

  /* ------------------------------------------------------------------ Lots */

  private teamSeqs(): TeamSeen {
    return Object.fromEntries(this.o.store.heads().filter((h) => h.scope === 'team').map((h) => [h.deviceId, h.seq]));
  }

  /** `since` : repère d'une réponse précédente ; seules les suites changées depuis repartent. */
  private async headsFor({ device, role }: Caller, since: string): Promise<ServerHeads | Texts> {
    const { store, access } = this.o;
    if (role === 'guest') return { role, heads: [], access: null };
    if (role !== 'gone') {
      const [epoch, n] = since.split('.');
      const partial = epoch === this.epoch && /^\d{1,15}$/.test(n ?? '');
      const { mark } = store;
      return new Texts([Buffer.from('{"heads":'), store.headsText(partial ? Number(n) : -1), Buffer.from(`,${JSON.stringify({ role, access: access.viewFor(device.id), at: `${this.epoch}.${mark}`, partial }).slice(1)}`)]);
    }
    // Un ordinateur écarté voit l'équipe telle qu'à son retrait. Ses propres lots restent annoncés : il ne croira pas à une sauvegarde remise.
    const until = access.untilOf(device.id);
    const heads: TeamHead[] = [];
    for (const h of store.heads()) {
      const seq = h.deviceId === device.id ? h.seq : h.scope === 'team' ? Math.min(h.seq, until[h.deviceId] ?? 0) : 0;
      if (seq < 1) continue;
      const [last] = seq === h.seq ? [] : await store.read(h.deviceId, h.scope, seq, seq);
      heads.push(last === undefined ? h : { ...h, seq, sha256: sealDigest(last)! });
    }
    return { role, heads, access: null };
  }

  private sendLots(d: Demand, caller: Caller): Promise<void> {
    const [, scope, deviceId] = d.parts;
    if (deviceId === undefined || !isDeviceId(deviceId)) throw new Refusal('bad');
    const at = this.scopeOf(scope);
    const from = this.numberOf(d, 'de');
    const upTo = this.numberOf(d, 'a');
    return this.deliver(d, caller, async ({ device, role }) => {
      let to = upTo;
      if (role === 'guest') throw new Refusal('denied');
      if (role === 'gone' && deviceId !== device.id) {
        if (at !== 'team') throw new Refusal('denied');
        to = Math.min(to, this.o.access.untilOf(device.id)[deviceId] ?? 0);
      }
      return to < from ? new Uint8Array() : packFrames(await this.o.store.read(deviceId, at, from, to));
    });
  }

  /** Dates des signes de vie. Ce que chacun a reçu reste sur le disque : personne ne s'en sert encore, et tout redire à tous arrêterait le serveur. */
  private signs(): TeamSign[] {
    return this.o.store.signs().filter((s) => this.o.access.isActive(s.deviceId)).map((s) => ({ ...s, received: {} }));
  }

  private pulsesNow(): { deviceId: string; at: string; data: string }[] {
    for (const [id, { at }] of this.pulses) if (this.now() - at > TEAM_SERVER_LIMITS.pulseMs || !this.o.access.isActive(id)) this.pulses.delete(id);
    return this.o.access.inTurn([...this.pulses.keys()]).slice(0, TEAM_LIMITS.devices).map((deviceId) => {
      const { at, data } = this.pulses.get(deviceId)!;
      return { deviceId, at: new Date(at).toISOString(), data };
    });
  }

  /** Reprise d'une autre place par un administrateur : lots d'un autre ordinateur, chacun signé de sa clé. */
  private async takeOver(d: Demand, { device, role }: Caller): Promise<void> {
    if (role !== 'admin') throw new Refusal('denied');
    const scope = this.scopeOf(d.parts[1]);
    const signKey = String(d.req.headers['x-cle'] ?? '');
    const deviceId = deviceIdOf(signKey);
    const envelopes = await this.framesOf(d);
    const from = this.numberOf(d, 'de');
    envelopes.forEach((bytes, i) => {
      if (!isLotOf(bytes, { teamId: this.o.store.teamId ?? '', deviceId, scope, seq: from + i, signKey })) throw new Refusal('bad');
    });
    await this.append(deviceId, scope, from, envelopes, { anywhere: true, check: this.stillIn(device, true) }, device);
  }

  /** Le premier dépôt donne le serveur à l'équipe : le code d'installation ne sert plus. */
  private async append(deviceId: string, scope: string, from: number, envelopes: Uint8Array[], how: AppendOptions, giver: DeviceKey): Promise<void> {
    const isFirst = this.o.store.isEmpty;
    await this.o.store.append(deviceId, scope, from, envelopes, { ...how, by: this.depositor(giver, scope) });
    if (isFirst) await this.o.access.spend();
  }

  /** Un administrateur dépose sans compter ; ses lots d'équipe, qui écartent quelqu'un, passent même sur un disque plein. */
  private depositor(device: DeviceKey, scope: string): Depositor {
    const isAdmin = this.o.access.roleOf(device) === 'admin';
    return { ...this.shareOf(device.id, isAdmin), isVital: isAdmin && (scope === 'team' || scope === 'admins') };
  }

  private shareOf(deviceId: string, isAdmin: boolean): Depositor {
    return isAdmin ? { devices: null } : { devices: this.o.access.devicesWith(deviceId), ever: this.o.access.everWith(deviceId) };
  }

  private async framesOf({ req }: Demand): Promise<Uint8Array[]> {
    const parts = openFrames(await this.bytesOf(req, TEAM_SERVER_LIMITS.framesBytes));
    if (parts === null || parts.length === 0 || parts.length > TEAM_SERVER_LIMITS.lots || parts.some((p) => p.length > TEAM_SERVER_LIMITS.envelopeBytes || sealDigest(p) === null)) throw new Refusal('bad');
    return parts;
  }

  /* ------------------------------------------------------------------ Contenus */

  /** `rang` : le n-ième exemplaire, quand plusieurs ordinateurs ont déposé ce nom. */
  private async sendBlob(d: Demand): Promise<void> {
    const ref = this.blobOf(d.parts);
    const deviceId = this.o.access.inTurn(this.o.store.copiesOf(ref))[d.query.has('rang') ? this.numberOf(d, 'rang', 0) : 0];
    if (deviceId === undefined) throw new Refusal('absent');
    const blob = await this.o.store.openBlob(deviceId, ref);
    if (blob === null) throw new Refusal('damaged');
    try {
      d.res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': blob.size, 'x-empreinte': blob.sha256 });
      if (blob.size === 0) d.res.end();
      else await pipeline(blob.file.createReadStream({ start: blob.at, end: blob.at + blob.size - 1, autoClose: false }), d.res);
    } finally {
      await blob.file.close();
    }
  }

  private async takeBlob({ req }: Demand, deviceId: string, ref: TeamBlobRef, most: number, check: () => void): Promise<void> {
    const size = Number(req.headers['content-length']);
    const sha256 = String(req.headers['x-empreinte'] ?? '');
    if (!Number.isSafeInteger(size) || size < 0 || !/^[0-9a-f]{64}$/.test(sha256)) throw new Refusal('bad');
    if (size > most) throw new Refusal('tooBig');
    await this.o.store.putBlob(deviceId, ref, { size, sha256 }, req, check, this.shareOf(deviceId, this.o.access.isAdmin(deviceId)));
  }

  /**
   * Un invité ne dépose que sa demande, et prouve qu'il a le code en citant l'invitation (`x-porte`) déposée par un ordinateur admis. Ses dépôts se
   * comptent par ordinateur, par invitation et en tout, avant d'arriver : ni changer d'identité, ni tout envoyer d'un coup ne donne plus de place.
   */
  private async guestBlob(d: Demand, { device }: Caller): Promise<void> {
    const { store, access } = this.o;
    const ref = this.blobOf(d.parts);
    const door = String(d.req.headers['x-porte'] ?? '');
    const check = (): void => {
      if (ref.scope !== 'team' || ref.kind !== 'join' || !this.isDoor(door) || access.roleOf(device) === 'gone') throw new Refusal('denied');
    };
    check();
    if (d.req.method === 'DELETE') await store.removeBlob(device.id, ref);
    else {
      const placed = (await this.guestCopies()).filter((g) => g.deviceId !== device.id || g.name !== ref.name);
      const all = [...placed.map((g) => ({ deviceId: g.deviceId, ...(this.doors.get(`${g.deviceId} ${g.name}`) ?? { door: null, isAdmins: false }) })), ...this.arriving];
      const { guestBlobs, doorBlobs, allGuestBlobs } = TEAM_SERVER_LIMITS;
      // Moitié pour les invitations des administrateurs : celles d'un membre ne ferment pas l'entrée aux leurs.
      const isAdmins = store.copiesOf({ scope: 'team', kind: 'join', name: door }).some((id) => access.isAdmin(id));
      if (all.filter((g) => g.deviceId === device.id).length >= guestBlobs || all.filter((g) => g.door === door).length >= doorBlobs || all.filter((g) => g.isAdmins === isAdmins).length >= allGuestBlobs / 2) throw new Refusal('denied');
      const mine = { deviceId: device.id, door, isAdmins };
      this.arriving.add(mine);
      try {
        await this.takeBlob(d, device.id, ref, TEAM_SERVER_LIMITS.guestBlobBytes, check);
        this.doors.set(`${device.id} ${ref.name}`, { door, isAdmins });
      } finally {
        this.arriving.delete(mine);
      }
    }
    this.json(d.res, {});
  }
  /** Invitation déposée par un ordinateur admis. */
  private isDoor(name: string): boolean {
    return isBlobName(name) && this.o.store.copiesOf({ scope: 'team', kind: 'join', name }).some((id) => this.o.access.isActive(id));
  }
  /** Demandes en place de qui n'est pas admis ; celles restées sans suite sont retirées. */
  private async guestCopies(): Promise<{ deviceId: string; name: string }[]> {
    const { store, access } = this.o;
    const guests = store.copies('team', 'join').filter((c) => !access.isActive(c.deviceId));
    const isOld = ({ at }: { at: number }): boolean => this.now() - at >= TEAM_SERVER_LIMITS.guestMs;
    for (const { deviceId, name } of guests.filter(isOld)) await store.removeBlob(deviceId, { scope: 'team', kind: 'join', name });
    const left = guests.filter((g) => !isOld(g));
    const keys = new Set(left.map((g) => `${g.deviceId} ${g.name}`));
    for (const key of this.doors.keys()) if (!keys.has(key)) this.doors.delete(key);
    return left;
  }

  /* ------------------------------------------------------------------ Nouveautés */

  /** Répond dès qu'un autre ordinateur change quelque chose, sinon au bout de `listenMs`. */
  private async news(d: Demand, { device, role }: Caller): Promise<void> {
    // Un inconnu ne suit pas le rythme de l'équipe : il attend une réponse à son invitation, ou rien.
    if (role === 'guest' && !this.isDoor(String(d.req.headers['x-porte'] ?? ''))) throw new Refusal('denied');
    const [epoch, n] = (d.query.get('depuis') ?? '').split('.');
    const since = epoch === this.epoch ? Number(n) : -1;
    const isNew = (): boolean => since < 0 || (this.last.by === device.id ? this.last.otherAt : this.last.at) > since;
    if (!isNew()) {
      await new Promise<void>((done) => {
        const end = (): void => {
          clearTimeout(timer);
          this.waiting.delete(wake);
          d.res.off('close', end);
          done();
        };
        const wake = (): void => void ((isNew() || !this.server.listening) && end());
        const timer = setTimeout(end, this.o.listenMs ?? TEAM_SERVER_LIMITS.listenMs);
        this.waiting.add(wake);
        d.res.once('close', end);
      });
    }
    if (!d.res.destroyed) this.json(d.res, { at: `${this.epoch}.${this.count}`, news: isNew() });
  }

  /* ------------------------------------------------------------------ Lecture des demandes */

  private scopeOf(text: string | undefined): string {
    if (text === undefined || !isScope(text)) throw new Refusal('bad');
    return text;
  }
  private kindOf(text: string | undefined): TeamBlobRef['kind'] {
    const { data } = blobKindSchema.safeParse(text);
    if (data === undefined) throw new Refusal('bad');
    return data;
  }
  private blobOf([, scope, kind, name]: string[]): TeamBlobRef {
    if (name === undefined || !isBlobName(name)) throw new Refusal('bad');
    return { scope: this.scopeOf(scope), kind: this.kindOf(kind), name };
  }
  private numberOf({ query }: Demand, name: string, least = 1): number {
    const text = query.get(name) ?? '';
    if (!/^\d{1,10}$/.test(text) || Number(text) < least || Number(text) >= 9_999_999_999) throw new Refusal('bad');
    return Number(text);
  }
  private async bytesOf(req: IncomingMessage, most: number): Promise<Buffer> {
    if (Number(req.headers['content-length'] ?? 0) > most) throw new Refusal('tooBig');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > most) throw new Refusal('tooBig');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  private async bodyOf<T>(req: IncomingMessage, shape: z.ZodType<T>, most: number = TEAM_SERVER_LIMITS.jsonBytes): Promise<T> {
    const bytes = await this.bytesOf(req, most);
    try {
      return shape.parse(JSON.parse(bytes.toString('utf8')));
    } catch {
      throw new Refusal('bad');
    }
  }
}

/** JSON déjà écrit, en morceaux : le gros est le même pour tous, et ne se garde qu'une fois. */
class Texts {
  constructor(readonly parts: readonly Uint8Array[]) {}
}
function* slices(parts: readonly Uint8Array[]): Generator<Uint8Array> {
  for (const bytes of parts) for (let at = 0; at < bytes.length; at += 256 * 1024) yield bytes.subarray(at, at + 256 * 1024);
}
