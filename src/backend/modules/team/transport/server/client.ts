/**
 * Demandes au petit serveur d'équipe (D-541). Quand l'adresse porte l'empreinte du certificat, elle seule fait foi, et elle est contrôlée avant que le
 * premier octet parte ; sans empreinte, les autorités de certification habituelles décident. Aucune redirection n'est suivie.
 */
import { Agent, request } from 'node:https';
import { isIP } from 'node:net';
import type { Duplex } from 'node:stream';
import { connect, type ConnectionOptions } from 'node:tls';
import type { z } from 'zod';
import {
  serverRefusalSchema, serverStateSchema, TEAM_SERVER_FORMAT, TEAM_SERVER_VERSION, type ServerAddress, type ServerRefusal, type ServerState,
} from '../../../../../core/contracts/team-server';
import { TeamServerAway, type TeamServerCause } from './causes';

/** Délais ; les essais les raccourcissent. */
export const SERVER_TIMES = { connectMs: 10_000, silenceMs: 30_000, listenMs: 40_000 };
const STALE = new Error('Connexion refermée par le serveur.');
const ANSWER_BYTES = 32 * 1024 * 1024;

/** Refus dit par le serveur. */
export class ServerRefused extends Error {
  constructor(
    readonly reason: ServerRefusal,
    readonly last?: number,
  ) {
    super(reason);
  }
}

export interface Ask {
  signal: AbortSignal;
  headers?: Record<string, string>;
  body?: Uint8Array | string;
  /** Silence supporté, réponse comprise. */
  silenceMs?: number;
  maxBytes?: number;
}
export interface Answer {
  body: Buffer;
  header: (name: string) => string;
}

class PinnedAgent extends Agent {
  constructor(private readonly pin: string | null) {
    super({ keepAlive: true, maxSockets: 4 });
  }
  override createConnection(options: ConnectionOptions, done: (error: Error | null, socket: Duplex) => void): undefined {
    const host = options.host ?? '';
    const socket = connect({
      host, port: options.port, ALPNProtocols: ['http/1.1'], minVersion: 'TLSv1.2', rejectUnauthorized: this.pin === null, ...(isIP(host) === 0 ? { servername: host } : {}),
    });
    const fail = (e: Error): void => {
      clearTimeout(timer);
      socket.destroy();
      done(e, socket);
    };
    const timer = setTimeout(() => fail(new TeamServerAway('unreachable')), SERVER_TIMES.connectMs);
    socket.once('error', fail);
    socket.once('secureConnect', () => {
      if (this.pin !== null && socket.getPeerCertificate().fingerprint256?.replaceAll(':', '').toLowerCase() !== this.pin) return fail(new TeamServerAway('pin'));
      clearTimeout(timer);
      socket.off('error', fail);
      done(null, socket);
    });
    return undefined;
  }
}

/** Erreurs de la négociation TLS avec un certificat ordinaire. */
const isCertificate = (code: string): boolean => /^(CERT_|ERR_TLS_|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_)/.test(code);

export class ServerClient {
  private readonly agent: PinnedAgent;
  constructor(private readonly address: Pick<ServerAddress, 'origin' | 'pin'>) {
    this.agent = new PinnedAgent(address.pin);
  }
  /** Referme les connexions gardées ouvertes. */
  close(): void {
    this.agent.destroy();
  }

  /** Une connexion gardée que le serveur a refermée entre-temps ne dit rien de lui : la demande, sans effet double, est refaite sur une neuve. */
  async send(method: string, path: string, ask: Ask): Promise<Answer> {
    for (;;) {
      try {
        return await this.once(method, path, ask);
      } catch (e) {
        if (e !== STALE) throw e;
      }
    }
  }
  private once(method: string, path: string, ask: Ask): Promise<Answer> {
    return new Promise((done, fail) => {
      const { signal, body, headers = {}, silenceMs = SERVER_TIMES.silenceMs, maxBytes = ANSWER_BYTES } = ask;
      if (signal.aborted) return fail(signal.reason as Error);
      const stop = (e: unknown): void => {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        req.destroy();
        const isStale = req.reusedSocket && !answered && ['ECONNRESET', 'EPIPE'].includes((e as NodeJS.ErrnoException).code ?? '');
        fail(isStale ? STALE : explained(e));
      };
      let answered = false;
      const abort = (): void => stop(signal.reason);
      // Tout octet qui passe, dans un sens ou dans l'autre, relance l'attente.
      let timer = setTimeout(() => stop(new TeamServerAway('unreachable')), silenceMs + SERVER_TIMES.connectMs);
      const alive = (moreMs = 0): void => {
        clearTimeout(timer);
        timer = setTimeout(() => stop(new TeamServerAway('unreachable')), silenceMs + moreMs);
      };
      const req = request(new URL(`/v${TEAM_SERVER_VERSION}/${path}`, this.address.origin), {
        method, agent: this.agent, headers: { ...headers, ...(body === undefined ? {} : { 'content-length': String(Buffer.byteLength(body)) }) },
      });
      signal.addEventListener('abort', abort, { once: true });
      req.on('error', stop);
      req.on('response', (res) => {
        answered = true;
        const parts: Buffer[] = [];
        let size = 0;
        res.on('error', stop);
        res.on('data', (part: Buffer) => {
          alive();
          size += part.length;
          if (size > maxBytes) return stop(new TeamServerAway('notServer'));
          parts.push(part);
        });
        res.on('end', () => {
          if (!res.complete) return stop(new TeamServerAway('unreachable'));
          clearTimeout(timer);
          signal.removeEventListener('abort', abort);
          // Refusé avant la fin de l'envoi : le reste n'a pas à partir.
          if (!req.writableFinished) req.destroy();
          const whole = Buffer.concat(parts, size);
          if (res.statusCode === 200) return done({ body: whole, header: (name) => String(res.headers[name] ?? '') });
          fail(refusalOf(res.statusCode ?? 0, whole));
        });
      });
      if (body === undefined) req.end();
      else void this.pour(req, body, alive);
    });
  }
  /** Par morceaux : un gros envoi qui avance n'est pas un serveur muet. */
  private async pour(req: ReturnType<typeof request>, body: Uint8Array | string, alive: (moreMs?: number) => void): Promise<void> {
    const bytes = typeof body === 'string' ? Buffer.from(body) : body;
    for (let at = 0; at < bytes.length && !req.destroyed; at += 256 * 1024) {
      if (!req.write(bytes.subarray(at, at + 256 * 1024))) await new Promise<void>((next) => {
        const go = (): void => {
          req.off('drain', go).off('close', go);
          next();
        };
        req.on('drain', go).on('close', go);
      });
      alive();
    }
    if (req.destroyed) return;
    // Le système en garde encore à envoyer, jusqu'à 4 Mo, et cela ne se voit pas d'ici : le temps qu'il lui faut sur une ligne lente.
    alive(Math.min(bytes.length, 4 * 1024 * 1024) / 16);
    req.end();
  }

  async json<T>(method: string, path: string, shape: z.ZodType<T>, ask: Ask & { value?: unknown }): Promise<T> {
    const { value, ...rest } = ask;
    const { body } = await this.send(method, path, value === undefined ? rest : { ...rest, body: JSON.stringify(value), headers: { ...rest.headers, 'content-type': 'application/json' } });
    try {
      return shape.parse(JSON.parse(body.toString('utf8')));
    } catch {
      throw new TeamServerAway('notServer');
    }
  }

  /** Quelle équipe s'en sert ? Ne demande aucune identité. */
  async state(signal: AbortSignal): Promise<ServerState> {
    let answer: Buffer;
    try {
      ({ body: answer } = await this.send('GET', 'etat', { signal, maxBytes: 64 * 1024 }));
    } catch (e) {
      throw e instanceof ServerRefused ? new TeamServerAway(e.reason === 'broken' ? 'broken' : 'notServer') : e;
    }
    let said: unknown;
    try {
      said = JSON.parse(answer.toString('utf8'));
    } catch {
      throw new TeamServerAway('notServer');
    }
    const { format, version } = (said ?? {}) as { format?: unknown; version?: unknown };
    if (format === TEAM_SERVER_FORMAT && typeof version === 'number' && version > TEAM_SERVER_VERSION) throw new TeamServerAway('newer');
    const { data } = serverStateSchema.safeParse(said);
    if (data === undefined) throw new TeamServerAway('notServer');
    return data;
  }
}

/** Un relais ou un tout autre programme peut répondre à la place du serveur : sa réponse n'a pas la forme attendue. */
function refusalOf(status: number, body: Buffer): Error {
  try {
    const { reason, last } = serverRefusalSchema.parse(JSON.parse(body.toString('utf8')));
    return new ServerRefused(reason, last);
  } catch {
    if (status === 413) return new TeamServerAway('relay');
    return new TeamServerAway([408, 429, 502, 503, 504].includes(status) ? 'unreachable' : 'notServer');
  }
}
/** Seules les pannes du réseau sont traduites ; un arrêt demandé garde sa raison. */
function explained(e: unknown): Error {
  const code = (e as NodeJS.ErrnoException).code;
  if (e instanceof TeamServerAway || typeof code !== 'string') return e as Error;
  const why: TeamServerCause = isCertificate(code) ? 'certificate' : code === 'EPROTO' || code.startsWith('ERR_SSL') || code.startsWith('HPE_') ? 'notServer' : 'unreachable';
  return new TeamServerAway(why);
}
