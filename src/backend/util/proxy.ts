/**
 * Passage par le proxy réglé dans Windows (D-652). Le processus principal, seul à pouvoir lire ce réglage (script de configuration et liste des
 * adresses sans proxy compris), répond pour une adresse ; ce fichier ouvre la liaison. Vers un serveur chiffré, le proxy ne relaie que des octets
 * (`CONNECT`) : le certificat du serveur est contrôlé ici, comme sans proxy, et le proxy ne voit que le nom du serveur.
 *
 * Un proxy qui refuse, manque ou demande une identification arrête l'échange **avant** que la demande parte : l'issue n'est jamais inconnue.
 */
import { isIP, connect as netConnect, type Socket } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { isLoopbackHost } from '../../core/providers/endpoint';
import { errorFieldsOf, logTech } from '../app/tech-log';

/** Étape proposée par Windows : liaison directe, proxy, ou un genre de proxy non géré (SOCKS). */
export type Hop = { kind: 'direct' } | { kind: 'proxy'; secure: boolean; host: string; port: number } | { kind: 'other' };

const DIRECT: readonly Hop[] = [{ kind: 'direct' }];
/** Attente la plus longue de la réponse de Windows (le processus principal l'arrête avant), puis de chaque proxy. */
const FIND_TIMEOUT_MS = 7_000;
const REACH_TIMEOUT_MS = 10_000;
/** En-têtes de la réponse d'un proxy à `CONNECT` : au-delà, ce n'est pas un proxy. */
const MAX_HEAD_BYTES = 16 * 1024;

export type ProxyCode = 'POS_PROXY_AUTH' | 'POS_PROXY_UNREACHABLE' | 'POS_PROXY_KIND' | 'POS_PROXY_SLOW' | `POS_PROXY_REFUSED_${number}`;

/** Échec du passage par le proxy : rien n'est parti vers le serveur. */
export class ProxyFailure extends Error {
  constructor(readonly code: ProxyCode) {
    super(proxyCause(code));
    this.name = 'ProxyFailure';
  }
}

export const isProxyFailure = (code: string | null): boolean => code !== null && code.startsWith('POS_PROXY_');

/** Cause dite à la personne, sans le nom du proxy. */
export function proxyCause(code: string): string {
  if (code === 'POS_PROXY_AUTH') return 'le proxy de votre réseau demande une identification, que Project OS ne sait pas donner';
  if (code === 'POS_PROXY_UNREACHABLE') return 'le proxy réglé dans Windows ne répond pas';
  if (code === 'POS_PROXY_KIND') return 'le proxy réglé dans Windows est d’un genre que Project OS ne gère pas (SOCKS)';
  if (code === 'POS_PROXY_SLOW') return 'le passage par le proxy n’a pas été trouvé à temps';
  const status = code.replace('POS_PROXY_REFUSED_', '');
  return /^50[234]$/.test(status) ? `le proxy de votre réseau n’a pas pu joindre ce serveur (réponse ${status})` : `le proxy de votre réseau refuse cette adresse (réponse ${status})`;
}

/** Réponse de Chromium (« PROXY a:8080;HTTPS b:443;DIRECT ») ; une réponse vide ou illisible vaut une liaison directe. */
export function parseProxyList(answer: string): Hop[] {
  const hops: Hop[] = [];
  for (const part of answer.split(';')) {
    const [kind = '', where = ''] = part.trim().split(/\s+/);
    if (/^DIRECT$/i.test(kind)) hops.push({ kind: 'direct' });
    else if (/^(PROXY|HTTPS)$/i.test(kind)) {
      const at = /^(\[[0-9a-fA-F:.]+\]|[^:\s/@]+):(\d{1,5})$/.exec(where);
      const port = Number(at?.[2]);
      if (at && port >= 1 && port <= 65535) hops.push({ kind: 'proxy', secure: /^HTTPS$/i.test(kind), host: at[1]!.replace(/^\[|\]$/g, ''), port });
    } else if (kind !== '') hops.push({ kind: 'other' });
  }
  return hops.length > 0 ? hops : [...DIRECT];
}

type ProxyLookup = (origin: string) => Promise<string>;
let lookup: ProxyLookup | null = null;

/** Branché au démarrage de la partie locale ; sans lui (essais, `null`), toute liaison est directe. */
export function registerProxyLookup(fn: ProxyLookup | null): void {
  lookup = fn;
}

/** Délai de l'appelant écoulé, ou arrêt demandé, avant que la demande parte. */
const aborted = (): Error => new ProxyFailure('POS_PROXY_SLOW');

/** Chemin vers `origin` (« https://hote:port »), jamais l'adresse entière. Ce poste est toujours joint directement. */
export async function hopsTo(origin: string, signal?: AbortSignal | null): Promise<readonly Hop[]> {
  const find = lookup;
  if (!find || isLoopbackHost(new URL(origin).hostname)) return DIRECT;
  if (signal?.aborted) throw aborted();
  let timer: NodeJS.Timeout | undefined;
  let stop: (() => void) | undefined;
  try {
    return parseProxyList(
      await Promise.race([
        find(origin),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('délai dépassé')), FIND_TIMEOUT_MS);
          stop = () => reject(aborted());
          signal?.addEventListener('abort', stop, { once: true });
        }),
      ]),
    );
  } catch (e) {
    if (signal?.aborted) throw e;
    // Réglage de Windows illisible : liaison directe, comme sans proxy.
    logTech({ code: 'PROXY_SETTING_UNREAD', process: 'backend', ...errorFieldsOf(e) });
    return DIRECT;
  } finally {
    clearTimeout(timer);
    if (stop) signal?.removeEventListener('abort', stop);
  }
}

/** Nom de serveur donné à TLS : une adresse IP n'en est pas un. */
export const serverName = (host: string): { servername?: string } => (isIP(host) ? {} : { servername: host });

/** Liaison avec le proxy lui-même. */
function dial(hop: Extract<Hop, { kind: 'proxy' }>, signal?: AbortSignal | null): Promise<Socket> {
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

/** `CONNECT` : rend quand le proxy a ouvert le passage ; les octets déjà venus du serveur sont remis dans la liaison. */
function tunnel(socket: Socket, authority: string, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    let head = Buffer.alloc(0);
    const done = (e: Error | null) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      socket.removeListener('data', read);
      socket.removeListener('error', lost);
      socket.removeListener('close', lost);
      if (!e) return resolve();
      socket.destroy();
      reject(e);
    };
    const lost = () => done(new ProxyFailure('POS_PROXY_UNREACHABLE'));
    const stop = () => done(aborted());
    const read = (chunk: Buffer) => {
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf('\r\n\r\n');
      if (end < 0) return head.length > MAX_HEAD_BYTES ? lost() : undefined;
      const status = Number(/^HTTP\/1\.[01] (\d{3})\b/.exec(head.toString('latin1'))?.[1] ?? 0);
      if (status === 0) return lost();
      if (status === 407) return done(new ProxyFailure('POS_PROXY_AUTH'));
      if (status < 200 || status > 299) return done(new ProxyFailure(`POS_PROXY_REFUSED_${status}`));
      const rest = head.subarray(end + 4);
      socket.removeListener('data', read);
      socket.pause();
      if (rest.length > 0) socket.unshift(rest);
      done(null);
    };
    // Le proxy cherche le serveur lui-même : cela peut durer autant qu'une liaison directe.
    const timer = setTimeout(lost, 3 * REACH_TIMEOUT_MS);
    signal?.addEventListener('abort', stop, { once: true });
    socket.on('data', read);
    socket.once('error', lost);
    socket.once('close', lost);
    socket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`);
  });
}

/**
 * Liaison par le premier proxy qui répond, dans l'ordre donné par Windows ; `null` : la liaison directe vient à son tour. `target` : serveur à
 * joindre par `CONNECT` ; `null` : liaison avec le proxy seul, à qui la demande est alors adressée (serveur non chiffré). Un refus du proxy est
 * une réponse : le suivant n'est pas essayé.
 */
export async function reachThrough(hops: readonly Hop[], target: { host: string; port: number } | null, signal?: AbortSignal | null): Promise<Socket | null> {
  let failure: ProxyFailure | null = null;
  for (const hop of hops) {
    if (hop.kind === 'direct') return null;
    if (hop.kind === 'other') {
      failure ??= new ProxyFailure('POS_PROXY_KIND');
      continue;
    }
    try {
      const socket = await dial(hop, signal);
      if (target) await tunnel(socket, `${isIP(target.host) === 6 ? `[${target.host}]` : target.host}:${target.port}`, signal);
      return socket;
    } catch (e) {
      if (!(e instanceof ProxyFailure) || e.code !== 'POS_PROXY_UNREACHABLE') throw e;
      failure = e;
    }
  }
  throw failure ?? new ProxyFailure('POS_PROXY_UNREACHABLE');
}
