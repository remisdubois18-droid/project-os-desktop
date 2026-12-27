/**
 * Demandes HTTP de la partie locale vers un serveur (connecteurs, IA en ligne, modèle de transcription). Sans proxy, c'est le `fetch` de Node,
 * inchangé. Avec un proxy réglé dans Windows (D-652), la même demande passe par lui, avec les mêmes règles : certificat contrôlé, redirection
 * jamais suivie quand l'appelant le demande, erreur au même endroit (`cause.code`).
 */
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { Socket } from 'node:net';
import { pipeline, Readable } from 'node:stream';
import { connect as tlsConnect } from 'node:tls';
import { constants, createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { firstPassage, hopsTo, ProxyFailure, reachThrough, serverName, type Hop } from './proxy';
import { mustLogIn, noteChallenge, passThrough, type ProxyTarget } from './proxy-login';
import { dial } from './proxy-wire';

export interface OutboundInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Uint8Array | ReadableStream<Uint8Array>;
  redirect?: 'manual' | 'follow';
  signal?: AbortSignal;
  duplex?: 'half';
}

const MAX_REDIRECTS = 5;
const PIECE_BYTES = 64 * 1024;
const IDLE_MS = 300_000;
/** Corps vide annoncé compressé (réponse à `HEAD`, par exemple) : lu comme vide, comme par `fetch`. */
const LENIENT = { finishFlush: constants.Z_SYNC_FLUSH };
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
/** Réponses sans corps : `Response` refuse d'en recevoir un. */
const BODYLESS = new Set([204, 205, 304]);

export async function outboundFetch(url: string, init: OutboundInit = {}): Promise<Response> {
  const hops = await hopsTo(new URL(url).origin, init.signal).catch((e: unknown) => {
    throw failed(e);
  });
  if (hops[0]?.kind === 'direct') return fetch(url, init as RequestInit);
  if (init.redirect === 'manual') return throughProxy(url, init, hops);
  return following(url, init, hops);
}

/** Lecture qui suit les redirections (modèle de transcription) : chaque adresse est cherchée à neuf, une adresse chiffrée n'en désigne pas une en clair. */
async function following(url: string, init: OutboundInit, first: readonly Hop[]): Promise<Response> {
  if ((init.method ?? 'GET') !== 'GET' || init.headers) throw new TypeError('Redirections suivies pour une lecture simple seulement.');
  let at = url;
  for (let n = 0; ; n++) {
    const res = await (n === 0 ? throughProxy(at, init, first) : outboundFetch(at, { ...init, redirect: 'manual' }));
    const to = REDIRECTS.has(res.status) ? res.headers.get('location') : null;
    if (to === null) return res;
    await res.body?.cancel();
    const next = new URL(to, at);
    if (n >= MAX_REDIRECTS || (next.protocol !== 'https:' && next.protocol !== new URL(at).protocol)) throw new TypeError('Redirection refusée.');
    at = next.toString();
  }
}

/** Serveur chiffré : certificat contrôlé avec les autorités de la partie locale (D-617). */
export function secured(socket: Socket, host: string, signal?: AbortSignal): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const tls = tlsConnect({ socket, host, ...serverName(host), rejectUnauthorized: true });
    tls.on('error', () => undefined);
    const done = (e: Error | null) => {
      signal?.removeEventListener('abort', stop);
      tls.removeListener('error', done);
      tls.removeListener('close', closed);
      if (!e) return resolve(tls);
      tls.destroy();
      socket.destroy();
      reject(e);
    };
    const stop = () => done(new ProxyFailure('POS_PROXY_SLOW'));
    const closed = () => done(Object.assign(new Error('liaison coupée'), { code: 'ECONNRESET' }));
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop, { once: true });
    tls.once('error', done);
    tls.once('close', closed);
    tls.once('secureConnect', () => done(null));
  });
}

async function throughProxy(url: string, init: OutboundInit, hops: readonly Hop[]): Promise<Response> {
  const u = new URL(url);
  const secure = u.protocol === 'https:';
  const host = u.hostname.replace(/^\[|\]$/g, '');
  // Avant toute liaison : un en-tête invalide est refusé ici, comme par `fetch`.
  const headers = headersOf(u, init);
  let socket: Socket | null = null;
  try {
    if (!secure) return await inClear(u, init, hops, headers);
    socket = await reachThrough(hops, { host, port: Number(u.port) || 443 }, init.signal);
    // Aucun proxy ne répond et Windows permet alors la liaison directe.
    if (!socket) return await fetch(url, { ...init, redirect: 'manual' } as RequestInit);
    socket = await secured(socket, host, init.signal);
    return answered(await send(u, secure, init, headers, socket));
  } catch (e) {
    socket?.destroy();
    // Même forme que l'échec de `fetch` : la cause porte le code.
    if (e instanceof TypeError) throw e;
    throw failed(e);
  }
}

/**
 * Serveur non chiffré : la demande est adressée au proxy. S'il exige une identification, il répond à la place du serveur, sans rien transmettre :
 * la demande est alors refaite après l'identification. Un envoi en flux ne se refait pas : l'identification passe donc avant lui.
 */
async function inClear(u: URL, init: OutboundInit, hops: readonly Hop[], headers: Headers): Promise<Response> {
  const target: ProxyTarget = { secure: false, authority: `${u.hostname}:${u.port || 80}` };
  const method = (init.method ?? 'GET').toUpperCase();
  const uri = `${u.origin}${u.pathname}${u.search}`;
  let socket: Socket | null = null;
  try {
    for (let again = false; ; again = true) {
      const way = await firstPassage(hops, async (hop) => {
        const passage = again || mustLogIn(hop) || init.body instanceof ReadableStream ? await passThrough(hop, target, init.signal) : null;
        return { hop, passage, socket: passage?.socket ?? (await dial(hop, init.signal)) };
      });
      if (!way) return await fetch(u, { ...init, redirect: 'manual' } as RequestInit);
      socket = way.socket;
      const proof = way.passage?.header({ method, uri });
      if (proof) headers.set('proxy-authorization', proof);
      // Laissée en pause par l'identification ; le proxy ne dit rien avant la demande.
      socket.resume();
      const res = await send(u, false, init, headers, socket);
      if (res.statusCode !== 407) return answered(res);
      noteChallenge(way.hop, res.headersDistinct['proxy-authenticate'] ?? [], target);
      res.resume();
      socket.destroy();
      if (way.passage) throw new ProxyFailure('POS_PROXY_AUTH_KIND');
    }
  } catch (e) {
    socket?.destroy();
    throw e;
  }
}

const failed = (cause: unknown): TypeError => new TypeError('fetch failed', { cause });

/**
 * En-têtes que `fetch` aurait envoyés. `connection` : un serveur à qui l'on annonce une fermeture coupe dès sa réponse, qui peut alors se perdre
 * pendant un gros envoi ; la liaison est fermée ici, la réponse une fois lue.
 */
function headersOf(u: URL, { headers: given, body }: OutboundInit): Headers {
  const headers = new Headers({ accept: '*/*', 'user-agent': 'node', 'accept-encoding': 'gzip', connection: 'keep-alive' });
  for (const [name, value] of Object.entries(given ?? {})) headers.set(name, value);
  if (typeof body === 'string' && !headers.has('content-type')) headers.set('content-type', 'text/plain;charset=UTF-8');
  if (typeof body === 'string' || body instanceof Uint8Array) headers.set('content-length', String(Buffer.byteLength(body)));
  headers.set('host', u.host);
  return headers;
}

/** Corps connu, remis par morceaux : un refus du serveur est lu avant la fin d'un gros envoi. */
function* pieces(body: string | Uint8Array): Generator<Buffer> {
  const all = typeof body === 'string' ? Buffer.from(body) : Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  for (let i = 0; i < all.length; i += PIECE_BYTES) yield all.subarray(i, i + PIECE_BYTES);
}

/** Une liaison par demande, jamais gardée. */
function send(u: URL, secure: boolean, { body, method = 'GET', signal }: OutboundInit, headers: Headers, socket: Socket): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    // Serveur devenu muet : `fetch` a la même limite.
    socket.setTimeout(IDLE_MS, () => socket.destroy(new Error('serveur muet')));
    const req = (secure ? httpsRequest : httpRequest)({
      method: method.toUpperCase(),
      path: secure ? `${u.pathname}${u.search}` : `${u.origin}${u.pathname}${u.search}`,
      headers: Object.fromEntries(headers),
      createConnection: () => socket,
      ...(signal ? { signal } : {}),
    });
    const source = body instanceof ReadableStream ? Readable.fromWeb(body as never) : body === undefined || body.length === 0 ? null : Readable.from(pieces(body));
    req.once('response', (res) => {
      // Refus avant la fin de l'envoi : le reste ne sert plus. Une réponse favorable peut commencer plus tôt, l'envoi continue alors.
      if ((res.statusCode ?? 0) >= 400) {
        source?.unpipe(req);
        source?.destroy();
      }
      res.once('close', () => {
        source?.destroy();
        socket.destroy();
      });
      resolve(res);
    });
    req.on('error', (e) => {
      source?.destroy();
      reject(e);
    });
    if (!source) return void req.end();
    source.on('error', (e) => req.destroy(e));
    source.pipe(req);
  });
}

/** Réponse lue comme `fetch` la rend : décompressée. */
function answered(res: IncomingMessage): Response {
  const headers = new Headers();
  for (let i = 0; i + 1 < res.rawHeaders.length; i += 2) headers.append(res.rawHeaders[i]!, res.rawHeaders[i + 1]!);
  const status = res.statusCode ?? 0;
  if (BODYLESS.has(status)) {
    res.resume();
    return new Response(null, { status, headers });
  }
  const packed = headers.get('content-encoding')?.trim().toLowerCase();
  const unpack = packed === 'gzip' || packed === 'x-gzip' ? createGunzip(LENIENT) : packed === 'deflate' ? createInflate(LENIENT) : packed === 'br' ? createBrotliDecompress({ finishFlush: constants.BROTLI_OPERATION_FLUSH }) : null;
  const body = unpack ? pipeline(res, unpack, () => undefined) : res;
  return new Response(Readable.toWeb(body) as unknown as ReadableStream<Uint8Array>, { status, headers });
}
