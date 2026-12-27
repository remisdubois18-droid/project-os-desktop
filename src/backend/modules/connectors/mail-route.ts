/**
 * Chemin de la messagerie (D-652). Un réseau d'organisation règle souvent son proxy pour le web seul : la messagerie y passe **si le proxy
 * l'accepte**, et reste sinon en liaison directe, comme avant. Un proxy peut ouvrir le passage puis le couper en voyant autre chose que du web : la
 * liaison n'est retenue qu'une fois le serveur entendu. Le proxy ne voit que le nom du serveur ; rien ne lui est confié avant ce choix.
 */
import type { ImapFlowOptions } from 'imapflow';
import type { Socket } from 'node:net';
import { connect as tlsConnect, type ConnectionOptions } from 'node:tls';
import { isLinkRefusal, linkCause } from '../../util/link-refusal';
import { secured } from '../../util/outbound';
import { hopsTo, ProxyFailure, reachThrough } from '../../util/proxy';

export interface MailRoute {
  /** Liaison ouverte par le proxy, chiffrée si la connexion est en TLS directe ; `null` : liaison directe. */
  socket: Socket | null;
  /** Le proxy réglé n'a pas laissé passer : à dire si la liaison directe échoue aussi. */
  refused: string | null;
}

/** Premiers octets du serveur (il parle le premier), remis dans la liaison pour l'appelant. */
function heard(socket: Socket, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (e: Error | null) => {
      signal.removeEventListener('abort', slow);
      socket.removeListener('close', cut);
      socket.removeListener('data', first);
      if (e) reject(e);
      else resolve();
    };
    const cut = () => done(new ProxyFailure('POS_PROXY_UNREACHABLE'));
    const slow = () => done(new ProxyFailure('POS_PROXY_SLOW'));
    const first = (d: Buffer) => {
      socket.pause();
      done(null);
      socket.unshift(d);
    };
    if (signal.aborted) return slow();
    if (socket.destroyed) return cut();
    signal.addEventListener('abort', slow, { once: true });
    socket.once('close', cut);
    socket.on('data', first);
    socket.resume();
  });
}

/** Le proxy a au plus le tiers du délai : la liaison directe garde le reste. */
export async function mailRoute(host: string, port: number, secure: boolean, timeoutMs: number): Promise<MailRoute> {
  const signal = AbortSignal.timeout(Math.max(1, Math.round(timeoutMs / 3)));
  let socket: Socket | null = null;
  try {
    const hops = await hopsTo(`https://${host.includes(':') ? `[${host}]` : host}:${port}`, signal);
    socket = await reachThrough(hops, { host, port }, signal);
    if (!socket) return { socket: null, refused: null };
    if (secure) socket = await secured(socket, host, signal);
    await heard(socket, signal);
    return { socket, refused: null };
  } catch (e) {
    socket?.destroy();
    const code = (e as { code?: unknown }).code;
    return { socket: null, refused: linkCause(typeof code === 'string' && isLinkRefusal(code) ? code : 'POS_PROXY_UNREACHABLE') };
  }
}

/** Ajout au message d'une liaison directe échouée. */
export const alsoRefused = (route: MailRoute | null): string => (route?.refused ? ` ; ${route.refused}` : '');

/** Transport d'imapflow sur une liaison déjà ouverte ; `check` : contrôle du certificat après STARTTLS, le même que pour l'envoi. */
export function openedTransport(socket: Socket, check: ConnectionOptions): NonNullable<ImapFlowOptions['transport']> {
  return {
    connect: (_options, onConnect) => {
      setImmediate(onConnect);
      return socket;
    },
    upgrade: (plain, _options, onSecure) => tlsConnect({ ...check, socket: plain as Socket }, onSecure),
  };
}
