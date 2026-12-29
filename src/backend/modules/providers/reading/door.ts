/**
 * Adresse locale où Claude et ChatGPT viennent lire (D-740) : `http://127.0.0.1:<numéro>`, jamais joignable d'un autre poste. Sans état, et sans rien
 * savoir des projets : elle contrôle la demande, reconnaît l'application à son code, puis passe la main.
 *
 * Refusés avant toute lecture : un autre nom d'hôte, toute page web (`Origin`), un code absent ou faux, un corps trop gros ou trop lent, un lot de
 * demandes. Une demande à la fois est servie ; la file est bornée. L'écoute ne retient jamais le processus.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { KEY_HEADER } from '../../../../core/providers/reading/codex-config';
import { answered, answerWithoutData, headerRefusal, readMessage, RPC, rpcError, type ReadAnswer, type RpcReply } from '../../../../core/providers/reading/protocol';
import { isReadTool, READER_APPS, type ReaderApp, type ReadToolName } from '../../../../core/providers/reading/tools';

export const DOOR = { bodyMax: 64 * 1024, waitingMax: 20, headersMs: 5_000, requestMs: 10_000, idleMs: 5_000, connectionsMax: 32 };

export interface DoorKeys {
  /** Empreinte du code de l'application, relue à chaque demande ; `null` : aucun accès. */
  hashOf(app: ReaderApp): string | null;
}
export type DoorRead = (app: ReaderApp, tool: ReadToolName, args: unknown) => Promise<ReadAnswer>;

export const hashOfCode = (code: string): string => createHash('sha256').update(code, 'utf8').digest('hex');
/** Preuve que Project OS tient cette adresse, demandée par le fichier pour Claude avant de donner son code (`claude-bridge.ts` fait le même calcul). */
export const proofOf = (codeHash: string, port: number, nonce: string): string => createHmac('sha256', Buffer.from(codeHash, 'hex')).update(`project-os:${port}:${nonce}`, 'utf8').digest('hex');

class Refused extends Error {
  constructor(
    readonly status: number,
    readonly body: RpcReply | null = null,
  ) {
    super('refusé');
  }
}

export class ReadingDoor {
  #server: Server | null = null;
  #port = 0;
  #waiting = 0;
  /** Liaisons dont la demande en cours porte un code reconnu. */
  readonly #serving = new WeakSet<Socket>();
  #queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly keys: DoorKeys,
    private readonly read: DoorRead,
    private readonly appVersion: string,
  ) {}

  get isOpen(): boolean {
    return this.#server?.listening === true;
  }

  /** Faux : l'adresse est déjà prise. */
  async open(port: number): Promise<boolean> {
    if (this.isOpen && this.#port === port) return true;
    this.close();
    const server = createServer({ headersTimeout: DOOR.headersMs, requestTimeout: DOOR.requestMs, keepAliveTimeout: DOOR.idleMs, connectionsCheckingInterval: 2_000 });
    // Places comptées ; une application reconnue garde la sienne (D-849).
    const sockets = new Set<Socket>();
    server.on('connection', (socket) => {
      if (sockets.size >= DOOR.connectionsMax) {
        const oldest = [...sockets].find((x) => !this.#serving.has(x));
        (oldest ?? socket).destroy();
        if (!oldest) return;
        sockets.delete(oldest);
      }
      sockets.add(socket);
      socket.once('close', () => sockets.delete(socket));
    });
    this.#server = server;
    this.#port = port;
    server.on('request', (req, res) => void this.#serve(req, res));
    server.on('clientError', (_e, socket) => socket.destroy());
    const ok = await new Promise<boolean>((resolve) => {
      server.once('error', () => resolve(false));
      server.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(true));
    });
    server.on('error', () => undefined);
    server.unref();
    if (!ok && this.#server === server) this.#server = null;
    // Fermée pendant l'ouverture : elle ne reste pas ouverte derrière.
    if (ok && this.#server !== server) {
      server.close();
      return false;
    }
    return ok;
  }

  /** Coupe aussi les demandes en cours. */
  close(): void {
    const server = this.#server;
    this.#server = null;
    server?.close();
    server?.closeAllConnections();
  }

  async #serve(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const { status, body } = await this.#answer(req);
      send(res, status, body);
    } catch (e) {
      const refused = e instanceof Refused ? e : new Refused(500, rpcError(null, RPC.internal, 'La lecture n’a pas abouti.'));
      send(res, refused.status, refused.body);
    } finally {
      // Une réponse longue finit de partir après cet appel.
      if (res.closed) this.#serving.delete(req.socket);
      else res.once('close', () => this.#serving.delete(req.socket));
    }
  }

  async #answer(req: IncomingMessage): Promise<{ status: number; body: unknown }> {
    const header = (name: string): string | undefined => {
      const v = req.headers[name];
      return typeof v === 'string' ? v : undefined;
    };
    if (![`127.0.0.1:${this.#port}`, `localhost:${this.#port}`].includes((header('host') ?? '').toLowerCase())) throw new Refused(403);
    // Une page web n'a rien à faire ici, quelle que soit son adresse.
    if (req.headers.origin !== undefined) throw new Refused(403);
    if (req.url !== '/mcp' && req.url !== '/preuve') throw new Refused(404);
    if (req.method !== 'POST') throw new Refused(405);
    if (!/^application\/json(?:;|$)/i.test(header('content-type') ?? '')) throw new Refused(415);
    if (req.url === '/preuve') {
      const hash = this.keys.hashOf('claude');
      const sent = await bodyOf(req);
      const nonce = typeof sent === 'object' && sent !== null ? (sent as { nonce?: unknown }).nonce : undefined;
      if (hash === null || typeof nonce !== 'string' || !/^[0-9a-f]{64}$/.test(nonce)) throw new Refused(404);
      return { status: 200, body: { preuve: proofOf(hash, this.#port, nonce) } };
    }
    const app = this.#appOf(header(KEY_HEADER.toLowerCase()) ?? /^Bearer ([A-Za-z0-9_-]+)$/.exec(header('authorization') ?? '')?.[1]);
    if (app === null) throw new Refused(401);
    this.#serving.add(req.socket);
    const read = readMessage(await bodyOf(req));
    if ('refusal' in read) throw new Refused(400, read.refusal);
    const m = read.message;
    const wrong = headerRefusal(m, header);
    if (wrong) throw new Refused(400, wrong);
    const reply = answerWithoutData(m, this.appVersion);
    if (reply === null) return { status: 202, body: null };
    if (reply !== 'call') return { status: m.version === null || !reply.error ? 200 : reply.error.code === RPC.unknownMethod ? 404 : 400, body: reply };
    const tool = m.params.name;
    if (!isReadTool(tool)) return { status: m.version === null ? 200 : 400, body: rpcError(m.id, RPC.params, 'Lecture inconnue.') };
    return { status: 200, body: answered(m, this.appVersion, await this.#inTurn(() => this.read(app, tool, m.params.arguments))) };
  }

  /** Les deux empreintes sont toujours comparées, en temps constant. */
  #appOf(code: string | undefined): ReaderApp | null {
    if (code === undefined || code.length > 200) return null;
    const given = Buffer.from(hashOfCode(code), 'hex');
    let found: ReaderApp | null = null;
    for (const app of READER_APPS) {
      const hash = this.keys.hashOf(app);
      if (timingSafeEqual(given, hash === null ? Buffer.alloc(32) : Buffer.from(hash, 'hex')) && hash !== null) found = app;
    }
    return found;
  }

  async #inTurn<T>(work: () => Promise<T>): Promise<T> {
    if (this.#waiting >= DOOR.waitingMax) throw new Refused(503);
    this.#waiting += 1;
    const turn = this.#queue.then(work);
    this.#queue = turn.catch(() => undefined);
    try {
      return await turn;
    } finally {
      this.#waiting -= 1;
    }
  }
}

function bodyOf(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > DOOR.bodyMax) {
        reject(new Refused(413));
        req.pause();
        return;
      }
      chunks.push(c);
    });
    req.on('error', () => reject(new Refused(400)));
    req.on('aborted', () => reject(new Refused(400)));
    req.on('end', () => {
      try {
        resolve(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
      } catch {
        reject(new Refused(400, rpcError(null, RPC.parse, 'Demande illisible.')));
      }
    });
  });
}

function send(res: ServerResponse, status: number, body: unknown): void {
  if (res.headersSent || res.destroyed) return;
  const text = body === null || body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(text),
    ...(text ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
    ...(status === 405 ? { Allow: 'POST' } : {}),
    // Un corps refusé avant d'être lu en entier ne sert pas de début à la demande suivante.
    ...(status >= 400 ? { Connection: 'close' } : {}),
  });
  res.end(text);
}
