/** Liaison avec un proxy et lecture de ses réponses avant tout échange avec le serveur (D-652, D-749). */
import { connect as netConnect, isIP, type Socket } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { ProxyFailure } from './proxy-failure';

export interface ProxyHop {
  kind: 'proxy';
  secure: boolean;
  host: string;
  port: number;
}

/** Attente la plus longue de la liaison avec un proxy. */
const REACH_TIMEOUT_MS = 10_000;
/** En-têtes de la réponse d'un proxy : au-delà, ce n'est pas un proxy. Un jeton Kerberos y tient. */
const MAX_HEAD_BYTES = 96 * 1024;
/** Page jointe à un refus : lue pour garder la liaison, jamais au-delà. */
const MAX_PAGE_BYTES = 256 * 1024;
/** Page envoyée par miettes : abandonnée. */
const MAX_PAGE_READS = 500;

/** Nom de serveur donné à TLS : une adresse IP n'en est pas un. */
export const serverName = (host: string): { servername?: string } => (isIP(host) ? {} : { servername: host });

/** Délai de l'appelant écoulé, ou arrêt demandé, avant que la demande parte. */
export const aborted = (): Error => new ProxyFailure('POS_PROXY_SLOW');

/** Liaison avec le proxy lui-même. */
export function dial(hop: ProxyHop, signal?: AbortSignal | null): Promise<Socket> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const at = { host: hop.host, port: hop.port };
    const socket: Socket = hop.secure ? tlsConnect({ ...at, ...serverName(hop.host), rejectUnauthorized: true, ALPNProtocols: ['http/1.1'] }) : netConnect(at);
    const done = (e: Error | null) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      socket.removeListener('error', lost);
      // Écouteur gardé : une coupure ne doit jamais rester sans lecteur, elle arrêterait la partie locale.
      socket.on('error', () => undefined);
      if (!e) return resolve(socket);
      socket.destroy();
      reject(e);
    };
    const lost = () => done(new ProxyFailure('POS_PROXY_UNREACHABLE'));
    const stop = () => done(aborted());
    const timer = setTimeout(lost, REACH_TIMEOUT_MS);
    signal?.addEventListener('abort', stop, { once: true });
    socket.once('error', lost);
    socket.once(hop.secure ? 'secureConnect' : 'connect', () => done(null));
  });
}

export interface ProxyReply {
  status: number;
  /** Valeurs de `Proxy-Authenticate`, dans l'ordre. */
  challenges: string[];
  /** La même liaison peut porter la demande suivante. */
  keep: boolean;
}

/** Fin du corps par morceaux dans `body`, ou `-1` s'il n'est pas complet. */
function chunkedEnd(body: Buffer): number {
  for (let at = 0; ; ) {
    const line = body.indexOf('\r\n', at);
    if (line < 0) return -1;
    const size = /^([0-9a-f]{1,8})\s*(;|$)/i.exec(body.toString('latin1', at, line))?.[1];
    if (size === undefined) return Number.NaN;
    const n = parseInt(size, 16);
    if (n === 0) {
      // Suites éventuelles, puis ligne vide.
      if (body.toString('latin1', line, line + 4) === '\r\n\r\n') return line + 4;
      const end = body.indexOf('\r\n\r\n', line);
      return end < 0 ? -1 : end + 4;
    }
    at = line + 2 + n + 2;
    if (at > body.length) return -1;
  }
}

/** Réponse dont la page n'est pas à lire : passage ouvert, ou demande `HEAD`. */
const pageless = (method: string, status: number): boolean => method === 'HEAD' || (status >= 200 && status <= 299) || status === 304;

/**
 * Écrit `lines` et lit la réponse du proxy. Passage ouvert : les octets déjà venus du serveur sont remis dans la liaison. Refus : sa page est lue
 * et oubliée, pour que l'identification continue sur la même liaison. La liaison n'est jamais fermée ici sauf en cas d'échec.
 */
export function askProxy(socket: Socket, method: 'CONNECT' | 'HEAD', lines: string, signal?: AbortSignal | null): Promise<ProxyReply> {
  return new Promise((resolve, reject) => {
    let got = Buffer.alloc(0);
    let reply: ProxyReply | null = null;
    let bodyAt = 0;
    let length: number | 'chunked' | 'none' = 'none';
    const done = (e: Error | null) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      socket.removeListener('data', read);
      socket.removeListener('error', lost);
      socket.removeListener('close', lost);
      if (!e) return resolve(reply!);
      socket.destroy();
      reject(e);
    };
    // Refus déjà lu, page coupée : la réponse vaut, la liaison non.
    const lost = () => {
      if (!reply) return done(new ProxyFailure('POS_PROXY_UNREACHABLE'));
      reply.keep = false;
      done(null);
    };
    const stop = () => done(aborted());
    const finish = (rest: Buffer) => {
      socket.removeListener('data', read);
      socket.pause();
      if (rest.length > 0) socket.unshift(rest);
      done(null);
    };
    const page = () => {
      const body = got.subarray(bodyAt);
      const end = length === 'chunked' ? chunkedEnd(body) : length === 'none' ? Number.NaN : body.length >= length ? length : -1;
      if (Number.isNaN(end) || body.length > MAX_PAGE_BYTES) {
        reply!.keep = false;
        return finish(Buffer.alloc(0));
      }
      if (end >= 0) finish(body.subarray(end));
    };
    let reads = 0;
    const read = (chunk: Buffer) => {
      got = Buffer.concat([got, chunk]);
      if (reply && ++reads > MAX_PAGE_READS) {
        reply.keep = false;
        return finish(Buffer.alloc(0));
      }
      if (reply) return page();
      const end = got.indexOf('\r\n\r\n');
      if (end < 0 ? got.length > MAX_HEAD_BYTES : end > MAX_HEAD_BYTES) return done(new ProxyFailure('POS_PROXY_UNREACHABLE'));
      if (end < 0) return;
      const [first = '', ...fields] = got.toString('latin1', 0, end).split('\r\n');
      const [, minor, status] = /^HTTP\/1\.([01]) (\d{3})\b/.exec(first) ?? [];
      if (!status) return done(new ProxyFailure('POS_PROXY_UNREACHABLE'));
      const values = (name: string) => fields.flatMap((f) => (f.slice(0, f.indexOf(':')).trim().toLowerCase() === name ? [f.slice(f.indexOf(':') + 1).trim()] : []));
      const link = [...values('connection'), ...values('proxy-connection')].join(',').toLowerCase();
      reply = { status: Number(status), challenges: values('proxy-authenticate'), keep: !/\bclose\b/.test(link) && (minor === '1' || /\bkeep-alive\b/.test(link)) };
      bodyAt = end + 4;
      if (pageless(method, reply.status)) return finish(got.subarray(bodyAt));
      const declared = values('content-length')[0];
      length = /\bchunked\b/i.test(values('transfer-encoding').join(',')) ? 'chunked' : declared !== undefined && /^\d{1,9}$/.test(declared) ? Number(declared) : 'none';
      // Liaison perdue de toute façon : la page ne sert à rien.
      if (!reply.keep) return finish(Buffer.alloc(0));
      page();
    };
    // Le proxy cherche le serveur lui-même : cela peut durer autant qu'une liaison directe.
    const timer = setTimeout(lost, 3 * REACH_TIMEOUT_MS);
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop, { once: true });
    socket.on('data', read);
    socket.once('error', lost);
    socket.once('close', lost);
    socket.resume();
    // Octets latins : un nom accentué est déjà codé dans l'en-tête.
    socket.write(lines, 'latin1');
  });
}
