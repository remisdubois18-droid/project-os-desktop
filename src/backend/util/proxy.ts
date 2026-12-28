/**
 * Passage par le proxy réglé dans Windows (D-652). Le processus principal, seul à pouvoir lire ce réglage (script de configuration et liste des
 * adresses sans proxy compris), répond pour une adresse ; ce fichier ouvre la liaison. Vers un serveur chiffré, le proxy ne relaie que des octets
 * (`CONNECT`) : le certificat du serveur est contrôlé ici, comme sans proxy, et le proxy ne voit que le nom du serveur.
 *
 * Un proxy qui refuse, manque ou demande une identification impossible à donner (`proxy-login.ts`) arrête l'échange **avant** que la demande parte : l'issue n'est jamais inconnue.
 */
import { isIP, type Socket } from 'node:net';
import { isLoopbackHost } from '../../core/providers/endpoint';
import { errorFieldsOf, logTech } from '../app/tech-log';
import { ProxyFailure } from './proxy-failure';
import { passThrough } from './proxy-login';
import { aborted, type ProxyHop } from './proxy-wire';

export { ProxyFailure } from './proxy-failure';
export { serverName } from './proxy-wire';

/** Étape proposée par Windows : liaison directe, proxy, ou un genre de proxy non géré (SOCKS). */
export type Hop = { kind: 'direct' } | ProxyHop | { kind: 'other' };

const DIRECT: readonly Hop[] = [{ kind: 'direct' }];
/** Attente la plus longue de la réponse de Windows (le processus principal l'arrête avant). */
const FIND_TIMEOUT_MS = 7_000;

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

/**
 * Passage par le premier proxy qui répond, dans l'ordre donné par Windows ; `null` : la liaison directe vient à son tour. Un refus du proxy est
 * une réponse : le suivant n'est pas essayé.
 */
export async function firstPassage<T>(hops: readonly Hop[], pass: (hop: ProxyHop) => Promise<T>): Promise<T | null> {
  let failure: ProxyFailure | null = null;
  for (const hop of hops) {
    if (hop.kind === 'direct') return null;
    if (hop.kind === 'other') {
      failure ??= new ProxyFailure('POS_PROXY_KIND');
      continue;
    }
    try {
      return await pass(hop);
    } catch (e) {
      if (!(e instanceof ProxyFailure) || e.code !== 'POS_PROXY_UNREACHABLE') throw e;
      failure = e;
    }
  }
  throw failure ?? new ProxyFailure('POS_PROXY_UNREACHABLE');
}

/** Liaison avec `target` par `CONNECT` ; `null` : liaison directe. */
export async function reachThrough(hops: readonly Hop[], target: { host: string; port: number }, signal?: AbortSignal | null): Promise<Socket | null> {
  const authority = `${isIP(target.host) === 6 ? `[${target.host}]` : target.host}:${target.port}`;
  return (await firstPassage(hops, (hop) => passThrough(hop, { secure: true, authority }, signal)))?.socket ?? null;
}
