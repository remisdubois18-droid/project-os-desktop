/**
 * Point de synchronisation de l'équipe — **squelette** (chantier K, mission 2, UC-42 ; ADR-K3 ; décision R-22 :
 * installable là où l'équipe le décide, aucun service de l'éditeur). État : **conçu**. Ce processus est séparé de
 * l'application (D2-4) ; il n'expose que son protocole, jamais l'API interne générique ni `shell.*`, et ne réplique
 * **aucune donnée métier** dans cette mission (hors mission : capture et réplication, C3 suite, C4, C5).
 *
 * Sécurité du squelette :
 * - jeton exigé sur toute requête (`Authorization: Bearer …`), comparé en temps constant sur son empreinte ;
 * - essais d'authentification limités par adresse (429 au-delà, fenêtre glissante) ;
 * - corps de requête borné (413) ; méthodes et chemins inconnus refusés (404, 405) ;
 * - écoute sur la boucle locale par défaut ; toute autre adresse exige HTTPS (certificat et clé fournis), sinon le
 *   démarrage est refusé (la liaison hors du poste n'est jamais en clair) ;
 * - le jeton n'est jamais écrit dans un journal ni renvoyé.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { isIP } from 'node:net';
import { classifyAddress } from '../../core/extensions/addresses';
import { isLoopbackHost } from '../../core/providers/endpoint';
import { SYNC_PROTOCOL } from '../../core/sync';

export { SYNC_PROTOCOL };


export interface SyncServerOptions {
  /** Jeton d'accès du point (au moins 24 caractères). Jamais journalisé. */
  token: string;
  host?: string;
  port?: number;
  /** Certificat et clé TLS (PEM) : obligatoires hors de la boucle locale. */
  tls?: { cert: string; key: string } | undefined;
  maxBodyBytes?: number;
  /** Essais d'authentification refusés autorisés par adresse et par fenêtre. */
  maxFailedAuth?: number;
  failedAuthWindowMs?: number;
  /** Horloge (tests). */
  now?: () => number;
}

export class SyncServerConfigError extends Error {}

export const MIN_TOKEN_LENGTH = 24;

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();

/** Vérifie la configuration avant tout démarrage ; lève une erreur lisible sinon. */
export function checkServerOptions(opts: SyncServerOptions): void {
  if (typeof opts.token !== 'string' || opts.token.length < MIN_TOKEN_LENGTH) {
    throw new SyncServerConfigError(`Jeton du point absent ou trop court (${MIN_TOKEN_LENGTH} caractères au moins) : démarrage refusé.`);
  }
  const host = opts.host ?? '127.0.0.1';
  // Hôte vide ou crochets mal formés, avec ou sans TLS (M2R6-K-1) : refus lisible avant l'écoute.
  const bound = listenHost(host, !!opts.tls);
  if (bound.trim() === '' || /[[\]]/.test(bound)) {
    throw new SyncServerConfigError(`Écoute sur « ${host} » refusée : hôte vide ou crochets mal formés (entre crochets, seule une adresse IPv6 : écrivez par exemple 127.0.0.1, ::1 ou [::1]).`);
  }
  if (!isLoopbackHost(host) && !opts.tls) {
    throw new SyncServerConfigError(`Écoute sur « ${host} » sans HTTPS refusée : hors de la boucle locale, fournissez un certificat et une clé (la liaison n’est jamais en clair).`);
  }
  // Sans TLS, aucun nom n'est envoyé au résolveur (M2R4-K-2) : seulement `localhost` (écouté sur 127.0.0.1) ou une
  // adresse IP littérale.
  if (!opts.tls && host.toLowerCase() !== 'localhost' && isIP(listenHost(host, false)) === 0) {
    throw new SyncServerConfigError(`Écoute sur « ${host} » refusée : sans HTTPS, indiquez localhost ou une adresse IP de ce poste écrite en chiffres (127.0.0.1 ou ::1).`);
  }
}

function send(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(text) });
  res.end(text);
}

/**
 * Contrôle après l'écoute (revue M2-K-11) : sans TLS, l'adresse **réellement liée** doit être la boucle locale (un nom
 * comme `localhost` redéfini ne suffit pas). Rend un message d'erreur, ou `null` si l'écoute est acceptable.
 */
export function checkBoundAddress(address: string, tls: boolean): string | null {
  if (tls) return null;
  // Classification unique des adresses IP (`addresses.ts`, N ; décision M2R2-K-5), en lecture seule.
  return classifyAddress(address) === 'loopback' ? null : `Écoute sur l’adresse ${address} sans HTTPS refusée : hors de la boucle locale, fournissez un certificat et une clé.`;
}

/**
 * Adresse d'écoute (décision M2R3-K-3) : sans TLS, `localhost` n'est jamais résolu, le point écoute sur `127.0.0.1`,
 * l'adresse que le poste contacte (`plainLocalhostTarget`) ; une adresse IPv6 entre crochets (`[::1]`) est ramenée à
 * sa forme littérale (`::1`, M2R4-K-2 ; aussi sous TLS, M2R5-K-2) ; entre crochets, seule une adresse IPv6 est admise
 * (`[0]`, `[127.0.0.1]`, `[localhost]` refusés, M2R7-K-1). Toute autre valeur est rendue telle quelle.
 */
export function listenHost(host: string, tls: boolean): string {
  if (!tls && host.toLowerCase() === 'localhost') return '127.0.0.1';
  // Crochets retirés avec ou sans TLS (M2R5-K-2) : `listen` attend la forme littérale d'une adresse IPv6.
  // Crochets retirés seulement autour d'une adresse IPv6 littérale : `[]` (M2R6-K-1) ou `[0]` (M2R7-K-1, sinon toutes
  // les interfaces) restent tels quels et sont refusés par `checkServerOptions`.
  const inner = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : null;
  return inner !== null && isIP(inner) === 6 ? inner : host;
}

/** Limiteur purgé (revue M2-K-10) : ne garde que les adresses qui ont des échecs dans la fenêtre. */
export function pruneFailures(failures: Map<string, number[]>, now: number, windowMs: number): void {
  for (const [addr, times] of failures) {
    const kept = times.filter((t) => now - t < windowMs);
    if (kept.length) failures.set(addr, kept);
    else failures.delete(addr);
  }
}

/** Crée le serveur (non démarré) du point de synchronisation. */
export function createSyncServer(opts: SyncServerOptions): Server {
  checkServerOptions(opts);
  const expected = digest(opts.token);
  const maxBody = opts.maxBodyBytes ?? 64 * 1024;
  const maxFailed = opts.maxFailedAuth ?? 5;
  const windowMs = opts.failedAuthWindowMs ?? 60_000;
  const now = opts.now ?? (() => Date.now());
  const failures = new Map<string, number[]>();

  const handler = (req: IncomingMessage, res: ServerResponse) => {
    const who = req.socket.remoteAddress ?? '?';
    pruneFailures(failures, now(), windowMs);
    const recent = failures.get(who) ?? [];
    const fail = () => {
      recent.push(now());
      failures.set(who, recent);
    };
    if (recent.length >= maxFailed) {
      send(res, 429, { error: 'too_many_attempts', message: 'Trop d’essais d’authentification refusés : réessayez plus tard.' });
      return;
    }
    const auth = req.headers.authorization ?? '';
    const m = /^Bearer (.+)$/.exec(auth);
    if (!m) {
      fail();
      send(res, 401, { error: 'unauthenticated', message: 'Jeton du point exigé.' });
      return;
    }
    if (!timingSafeEqual(digest(m[1]!), expected)) {
      fail();
      send(res, 403, { error: 'forbidden', message: 'Jeton refusé.' });
      return;
    }
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBody && !tooLarge) {
        tooLarge = true;
        send(res, 413, { error: 'too_large', message: `Requête trop volumineuse (limite : ${maxBody} octets).` });
        req.destroy();
      }
    });
    req.on('end', () => {
      if (tooLarge) return;
      const path = (req.url ?? '/').split('?')[0];
      if (path === '/v1/health') {
        if (req.method !== 'GET') return send(res, 405, { error: 'method', message: 'Méthode non permise.' });
        // Aucune donnée métier : protocole, état du point (conçu) et heure du point (horodatage logique, ADR-K3).
        return send(res, 200, { protocol: SYNC_PROTOCOL, state: 'designed', time: now() });
      }
      send(res, 404, { error: 'not_found', message: 'Point de synchronisation : seul le protocole est exposé.' });
    });
  };
  return opts.tls ? createHttpsServer({ cert: opts.tls.cert, key: opts.tls.key }, handler) : createHttpServer(handler);
}
