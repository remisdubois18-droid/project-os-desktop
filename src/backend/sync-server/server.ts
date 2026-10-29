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
import { once } from 'node:events';
import { createReadStream, createWriteStream, unlinkSync } from 'node:fs';
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { isIP } from 'node:net';
import { classifyAddress } from '../../core/extensions/addresses';
import { isLoopbackHost } from '../../core/providers/endpoint';
import { PosError } from '../../core/contracts/errors';
import type { AuthorityAccount, ContentReply, SyncAuthority } from './authority';
import { CONTENT_MAX_BYTES, CONTENT_ROUTE_PREFIX, CONTENT_SCOPE_PARAM, POS_ACCOUNT_HEADER, POS_CAPS_HEADER, POS_COPIES_ACK_HEADER, POS_ERROR_HEADER, POS_NODE_HEADER, POS_PROTOCOL_HEADER, POS_REASON_HEADER, POS_REDUCED_HEADER, POS_TOKEN_EXPIRES_HEADER, POS_TOKEN_ISSUED_HEADER, SYNC_PROTOCOL, SYNC_PROTOCOL_V2 } from '../../core/sync';

export { SYNC_PROTOCOL, SYNC_PROTOCOL_V2 };

/** « /2 » annoncé par le poste (`x-pos-protocol`) : le tirage et l'état initial répondent les formes du protocole 2. */
const speaksV2 = (req: IncomingMessage): boolean => req.headers[POS_PROTOCOL_HEADER] === SYNC_PROTOCOL_V2;

/** Nœud du poste (`x-pos-node`) : portée servie à ce nœud suivie au point (protocole 2, §B.1). */
const nodeOf = (req: IncomingMessage): string | undefined => {
  const v = req.headers[POS_NODE_HEADER];
  return typeof v === 'string' && v.length <= 128 ? v : undefined;
};

/** Accusé du dernier lot de copies appliqué par le poste (`x-pos-copies-ack`, revue du 2026-10-14) : borné. */
const copiesAckOf = (req: IncomingMessage): string | undefined => {
  const v = req.headers[POS_COPIES_ACK_HEADER];
  return typeof v === 'string' && v.length > 0 && v.length <= 64 ? v : undefined;
};

/** Capacités du poste (`x-pos-caps`, lot L5-2 — liste à virgules : `link-end`, …) annoncées au tirage. */
const capsOf = (req: IncomingMessage): string[] => {
  const v = req.headers[POS_CAPS_HEADER];
  const raw = Array.isArray(v) ? v.join(',') : (v ?? '');
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 64)
    .slice(0, 32);
};


export interface SyncServerOptions {
  /**
   * Jeton d'accès du point (au moins 24 caractères). Jamais journalisé. **Vidé par `createSyncServer`** (SEC-F-11 :
   * la propriété est retirée une fois l'empreinte calculée, la closure du traitant ne retient pas le clair).
   */
  token?: string;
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
  /**
   * Autorité (mission 3, C3) : backend embarqué qui inscrit, fournit l'état initial, rejoue et distribue les opérations.
   * Sans autorité : squelette (protocole et heure seulement).
   */
  authority?: SyncAuthority;
  /** Taille maximale du corps d'un envoi d'opérations (défaut : 8 Mio). */
  maxOpsBodyBytes?: number;
  /** Borne de l'état initial servi (SEC-F-3 ; défaut `POINT_SNAPSHOT_MAX_BYTES`) ; au-delà : refus `413` lisible. */
  maxSnapshotBytes?: number;
}

export class SyncServerConfigError extends Error {}

export const MIN_TOKEN_LENGTH = 24;

/**
 * Bornes de durée et de volume posées explicitement à la création du serveur (SEC-F-4) — jamais les valeurs par
 * défaut de Node prises au hasard d'une version :
 * - `headersTimeout` 30 s : en-têtes jamais envoyés → connexion libérée (slowloris ; moitié du défaut Node 60 s) ;
 * - `requestTimeout` 300 s : durée totale d'une requête (défaut Node, conservé — les dépôts volumineux en flux
 *   restent possibles ; le corps est déjà borné en octets, pas en durée utile) ;
 * - `keepAliveTimeout` 5 s : connexions keep-alive libérées vite — le point sert quelques postes, pas un public ;
 * - `maxConnections` 256 : nombre de sockets ouvertes borné ; au-delà, les nouvelles sont refusées.
 */
export const POINT_HEADERS_TIMEOUT_MS = 30_000;
export const POINT_REQUEST_TIMEOUT_MS = 300_000;
export const POINT_KEEP_ALIVE_TIMEOUT_MS = 5_000;
export const POINT_MAX_CONNECTIONS = 256;

/**
 * Borne par défaut de l'état initial servi (SEC-F-3) : 1 Gio — alignée sur la borne de réception côté poste
 * (`service.ts`, l'état initial y est refusé au-delà) ; servir plus ne ferait qu'envoyer une archive que le poste
 * refuserait, en épuisant la mémoire du processus à la fabrication comme à l'envoi. Réglable par
 * `maxSnapshotBytes` (essais).
 */
export const POINT_SNAPSHOT_MAX_BYTES = 1024 * 1024 * 1024;

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();

/** Vérifie la configuration avant tout démarrage ; lève une erreur lisible sinon. */
export function checkServerOptions(opts: SyncServerOptions): void {
  if (typeof opts.token !== 'string' || opts.token.length < MIN_TOKEN_LENGTH) {
    throw new SyncServerConfigError(`Jeton du point absent ou trop court (${MIN_TOKEN_LENGTH} caractères au moins) : démarrage refusé.`);
  }
  // SEC-F-6 : un port illisible ou hors plage refuse le démarrage lisiblement — jamais un `listen(NaN)` ni une
  // écoute sur un port autre que celui annoncé.
  if (opts.port !== undefined && (!Number.isInteger(opts.port) || opts.port < 0 || opts.port > 65535)) {
    throw new SyncServerConfigError(`Port « ${String(opts.port)} » refusé : un numéro de port entier entre 0 et 65535 est attendu (0 : port libre choisi par le système).`);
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

function send(res: ServerResponse, status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(text), ...headers });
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

/** En-tête du code d'erreur pour une route de contenus (K14-2) ; vide pour les autres routes. */
function contentError(req: IncomingMessage, code: string): Record<string, string> {
  return (req.url ?? '/').startsWith(CONTENT_ROUTE_PREFIX) ? { [POS_ERROR_HEADER]: code } : {};
}

/**
 * Réponse d'une route de contenus (lot transport-flux, REP-20261009-2100) : `file` est servie par flux avec
 * `content-length` annoncé (jamais accumulée, descripteur fermé à la fin comme à la coupure) ; `bytes` (forme
 * historique) telle quelle ; sinon JSON ou en-têtes seuls. Code d'erreur en en-tête, `HEAD` compris (K14-2).
 */
function writeContentReply(req: IncomingMessage, res: ServerResponse, r: ContentReply): void {
  if (r.file) {
    // `pipe` (jamais `pipeline`, qui détruirait la réponse et sa socket keep-alive à la fin) : en-têtes posés une
    // fois le fichier ouvert, flux morceau par morceau ; source arrêtée à la coupure du client, socket détruite
    // seulement si les octets ne peuvent plus être lus ni rendus.
    const src = createReadStream(r.file);
    src.once('ready', () => {
      res.writeHead(r.status, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', ...(r.size !== undefined ? { 'content-length': r.size } : {}), ...(r.headers ?? {}) });
      src.pipe(res);
    });
    src.once('error', () => {
      if (res.headersSent || res.destroyed) res.destroy();
      else send(res, 500, { error: 'INTERNAL', message: 'Erreur du point.' }, { [POS_ERROR_HEADER]: 'INTERNAL' });
    });
    res.once('close', () => src.destroy());
    return;
  }
  if (r.bytes) {
    res.writeHead(r.status, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'content-length': r.bytes.length, ...(r.headers ?? {}) });
    return void res.end(r.bytes);
  }
  if (!r.json) {
    res.writeHead(r.status, { 'cache-control': 'no-store', ...(r.headers ?? {}) });
    return void res.end();
  }
  send(res, r.status, r.json, { ...(r.headers ?? {}), ...(typeof r.json.error === 'string' ? { [POS_ERROR_HEADER]: r.json.error } : {}) });
}

/** Limiteur purgé (revue M2-K-10) : ne garde que les adresses qui ont des échecs dans la fenêtre. */
export function pruneFailures(failures: Map<string, number[]>, now: number, windowMs: number): void {
  for (const [addr, times] of failures) {
    const kept = times.filter((t) => now - t < windowMs);
    if (kept.length) failures.set(addr, kept);
    else failures.delete(addr);
  }
}

type RouteName = 'register' | 'push' | 'pull' | 'snapshot' | 'history' | 'issueToken' | 'revokeToken' | 'rotateToken' | 'leave';
const ROUTES: { path: string; method: 'GET' | 'POST'; name: RouteName; who: 'account' | 'bootstrap' }[] = [
  { path: '/v1/register', method: 'POST', name: 'register', who: 'account' },
  { path: '/v1/ops', method: 'POST', name: 'push', who: 'account' },
  { path: '/v1/ops', method: 'GET', name: 'pull', who: 'account' },
  { path: '/v1/snapshot', method: 'GET', name: 'snapshot', who: 'account' },
  { path: '/v1/history', method: 'GET', name: 'history', who: 'account' },
  { path: '/v1/tokens', method: 'POST', name: 'issueToken', who: 'bootstrap' },
  { path: '/v1/tokens/revoke', method: 'POST', name: 'revokeToken', who: 'bootstrap' },
  // Renouvellement par le titulaire du jeton (CH-97, SEC-B-16 — « mono-poste par compte ») : grâce bornée du jeton
  // sortant, jamais infinie.
  { path: '/v1/tokens/rotate', method: 'POST', name: 'rotateToken', who: 'account' },
  { path: '/v1/leave', method: 'POST', name: 'leave', who: 'account' },
];

/** Route du protocole (méthode exacte si elle existe, sinon la première du chemin, pour répondre 405). */
function routeOf(method: string, path: string): (typeof ROUTES)[number] | null {
  return ROUTES.find((r) => r.path === path && r.method === method) ?? ROUTES.find((r) => r.path === path) ?? null;
}

/**
 * Émission et échéance du jeton servi (CH-97) : en-têtes additifs posés sur les réponses d'inscription et de
 * tirage — `x-pos-token-expires` vaut `never` pour un jeton sans échéance (grand-père). Absents chez une autorité
 * qui ne les porte pas : le poste lit alors « échéance inconnue » et ne tente aucun renouvellement.
 */
function tokenHeaders(account: AuthorityAccount): Record<string, string> {
  if (account.tokenIssuedAt === undefined) return {};
  return { [POS_TOKEN_ISSUED_HEADER]: account.tokenIssuedAt, [POS_TOKEN_EXPIRES_HEADER]: account.tokenExpiresAt ?? 'never' };
}

/**
 * Réponses en vol par serveur (SEC-F-1) : l'arrêt d'urgence du processus (`main.ts`, exception ou rejet non
 * rattrapé) y pioche les requêtes encore servies pour répondre `500` avant la fermeture, quand c'est possible.
 */
const inflightResponses = new WeakMap<Server, Set<ServerResponse>>();

/**
 * `500` générique à chaque requête encore en vol (arrêt d'urgence du point, SEC-F-1) ; déjà répondue ou socket
 * partie : rien à faire. Jamais de pile ni de détail interne.
 */
export function failInflightRequests(server: Server): void {
  for (const res of inflightResponses.get(server) ?? []) {
    try {
      if (!res.headersSent && !res.destroyed) send(res, 500, { error: 'INTERNAL', message: 'Erreur du point.' });
    } catch {
      /* socket déjà partie */
    }
  }
}

/** Crée le serveur (non démarré) du point de synchronisation. */
export function createSyncServer(opts: SyncServerOptions): Server {
  checkServerOptions(opts);
  const expected = digest(opts.token!);
  // SEC-F-11 : le jeton d'amorçage en clair n'est pas retenu par la closure du traitant — la propriété est
  // retirée de l'objet d'options dès l'empreinte calculée (comparaisons en temps constant sur l'empreinte seule).
  delete opts.token;
  const maxBody = opts.maxBodyBytes ?? 64 * 1024;
  const maxOpsBody = opts.maxOpsBodyBytes ?? 8 * 1024 * 1024;
  const maxFailed = opts.maxFailedAuth ?? 5;
  const windowMs = opts.failedAuthWindowMs ?? 60_000;
  const now = opts.now ?? (() => Date.now());
  const maxSnapshotBytes = opts.maxSnapshotBytes ?? POINT_SNAPSHOT_MAX_BYTES;
  const failures = new Map<string, number[]>();
  // SEC-F-1 : réponses encore en vol — suivies pour l'arrêt d'urgence du processus (`failInflightRequests`).
  const inflight = new Set<ServerResponse>();

  const handler = (req: IncomingMessage, res: ServerResponse) => {
    inflight.add(res);
    res.once('close', () => inflight.delete(res));
    const who = req.socket.remoteAddress ?? '?';
    pruneFailures(failures, now(), windowMs);
    const recent = failures.get(who) ?? [];
    const fail = () => {
      recent.push(now());
      failures.set(who, recent);
    };
    if (recent.length >= maxFailed) {
      send(res, 429, { error: 'too_many_attempts', message: 'Trop d’essais d’authentification refusés : réessayez plus tard.' }, contentError(req, 'too_many_attempts'));
      return;
    }
    // Identité du point, sans jeton (C7 (d), ADR-K10) : protocole et identité seulement, aucune donnée ; jamais comptée
    // comme un essai d'authentification.
    if ((req.url ?? '/').split('?')[0] === '/v1/identity') {
      if (req.method !== 'GET') return send(res, 405, { error: 'method', message: 'Méthode non permise.' });
      if (!opts.authority) return send(res, 404, { error: 'not_found', message: 'Point de synchronisation : seul le protocole est exposé.' });
      return send(res, 200, { protocol: SYNC_PROTOCOL_V2, pointId: opts.authority.pointId });
    }
    const auth = req.headers.authorization ?? '';
    const m = /^Bearer (.+)$/.exec(auth);
    if (!m) {
      fail();
      send(res, 401, { error: 'unauthenticated', message: 'Jeton du point exigé.' }, contentError(req, 'unauthenticated'));
      return;
    }
    // Jeton d'amorçage (premier administrateur) ou jeton d'un compte émis par le point (mission 3).
    const bootstrap = timingSafeEqual(digest(m[1]!), expected);
    // SEC-F-1 : l'identification lit le fichier des jetons et la base du point — un fichier corrompu ou une base
    // indisponible lève ici ; le point répond `500` générique et reste en marche, jamais l'exception ne remonte
    // au processus (elle fermerait le point entier pour une seule requête).
    let account: AuthorityAccount | null = null;
    if (!bootstrap) {
      try {
        account = opts.authority?.accountOfToken(m[1]!) ?? null;
      } catch (e) {
        console.error(`[point] identification impossible (${e instanceof Error ? e.message : String(e)})`);
        send(res, 500, { error: 'INTERNAL', message: 'Erreur du point.' }, contentError(req, 'INTERNAL'));
        return;
      }
    }
    if (!bootstrap && !account) {
      fail();
      // Motif du refus (lot K-14 ; `token_expired`, CH-97) : champ `reason` et en-tête, code `forbidden` inchangé.
      // Un jeton arrivé à échéance est distingué d'un jeton inconnu ou révoqué : le poste peut dire la
      // ré-authentification (saisir un nouveau jeton) au lieu d'un refus muet.
      let reason: 'token_refused' | 'token_expired' = 'token_refused';
      let message = 'Jeton refusé.';
      try {
        if (opts.authority?.tokenDeniedReason?.(m[1]!) === 'expired') {
          reason = 'token_expired';
          message = 'Jeton arrivé à échéance : demandez un nouveau jeton à la personne qui administre le point.';
        }
      } catch {
        /* motif indécidable : refus ordinaire */
      }
      send(res, 403, { error: 'forbidden', message, reason }, { [POS_REASON_HEADER]: reason, ...contentError(req, 'forbidden') });
      return;
    }
    // Compte désactivé : toutes les routes de compte refusées, lecture comprise (revue M3-K-3). Jamais compté comme un
    // essai d'authentification (le jeton est valable) ; la réactivation du compte lui rend l'accès.
    if (account && !account.active) {
      send(res, 403, { error: 'forbidden', message: 'Compte désactivé : accès au point refusé.', reason: 'account_disabled' }, { [POS_REASON_HEADER]: 'account_disabled', ...contentError(req, 'forbidden') });
      return;
    }
    const [path, query] = (req.url ?? '/').split('?') as [string, string | undefined];
    const a = opts.authority;
    // Dépôt d'un contenu (lot transport-flux, REP-20261009-2100 point 3) : le corps est écrit en flux dans un
    // fichier temporaire du dossier du point — jamais accumulé. Borne dépassée : `413`, requête détruite,
    // temporaire retiré ; coupure ou erreur : temporaire retiré, rien rangé, aucun descripteur laissé.
    if (a && account && path.startsWith(CONTENT_ROUTE_PREFIX) && req.method === 'PUT') {
      const receiveContent = () => {
        const temp = a.contentTempFile();
        // Temporaire privé dès sa création (SEC-F-5, comme le fichier des jetons ; ignoré sous Windows).
        const ws = createWriteStream(temp, { mode: 0o600 });
        /** Temporaire retiré une fois le descripteur fermé (`closed` déjà vrai après une erreur : retrait aussitôt). */
        const dropTemp = () => {
          const rm = () => {
            try {
              unlinkSync(temp);
            } catch {
              /* déjà retiré */
            }
          };
          if (ws.closed) return rm();
          ws.once('close', rm);
          if (!ws.destroyed) ws.destroy();
        };
        let size = 0;
        let tooLarge = false;
        void (async () => {
          try {
            for await (const chunk of req) {
              const b = chunk as Buffer;
              size += b.length;
              if (!tooLarge && size > CONTENT_MAX_BYTES) {
                tooLarge = true;
                // Le refus suffit à condamner ce contenu. Ne pas conserver le fichier jusqu’à la fin
                // du corps : le client peut cesser d’envoyer sans fermer sa requête après le 413.
                dropTemp();
                send(res, 413, { error: 'too_large', message: `Requête trop volumineuse (limite : ${CONTENT_MAX_BYTES} octets).` }, contentError(req, 'too_large'));
                // Le reste du corps est lu puis ignoré (jamais écrit) : détruire la socket tout de suite l'enverrait
                // en RST avec des données non lues, et le `413` serait perdu — le poste le lit toujours.
              }
              if (!tooLarge && !ws.write(b)) await once(ws, 'drain');
            }
          } catch {
            /* coupure ou erreur d'écriture : corps partiel, rien rangé */
          }
          if (tooLarge) {
            dropTemp();
            req.destroy(); // corps entièrement lu : destruction propre, après le `413`
            return;
          }
          // Corps incomplet (connexion perdue avant la fin) : rien à répondre — le poste renverra au cycle suivant.
          // `readableEnded` seul vaut preuve : `req.destroyed` est posé dès le message entièrement lu (message
          // libéré pour la réutilisation keep-alive de la socket), pas seulement sur une coupure.
          if (!req.readableEnded) {
            dropTemp();
            try {
              res.destroy();
            } catch {
              /* socket déjà parti */
            }
            return;
          }
          const flushed = await new Promise<boolean>((ok) => ws.end((e: Error | null | undefined) => ok(!e)));
          if (!flushed) {
            dropTemp();
            return send(res, 500, { error: 'INTERNAL', message: 'Erreur du point.' }, { [POS_ERROR_HEADER]: 'INTERNAL' });
          }
          void a
            .content(account, 'PUT', path.slice(CONTENT_ROUTE_PREFIX.length), new URLSearchParams(query ?? '').get('projectId'), { file: temp, size }, new URLSearchParams(query ?? '').get(CONTENT_SCOPE_PARAM))
            .then((r) => writeContentReply(req, res, r), () => send(res, 500, { error: 'INTERNAL', message: 'Erreur du point.' }, { [POS_ERROR_HEADER]: 'INTERNAL' }));
        })();
        ws.on('error', () => req.destroy());
      };
      // Droit d'écriture connu avant le corps (jeton, projet de la requête) : un refus ne crée aucun temporaire et le corps
      // reçu est jeté sans être écrit (CORR-AUDIT-47, point 6). `content` refait le contrôle sous verrou ; une panne du
      // contrôle préalable laisse ce contrôle décider.
      const params = new URLSearchParams(query ?? '');
      void Promise.resolve(a.contentDepositRefusal?.(account, params.get('projectId'), params.get(CONTENT_SCOPE_PARAM))).then(
        (refusal) => {
          if (!refusal) return receiveContent();
          // Même réponse que le contrôle sous verrou de `content`, sans corps : refus au premier contrôle d'accès, aucun temporaire.
          void a
            .content(account, 'PUT', path.slice(CONTENT_ROUTE_PREFIX.length), params.get('projectId'), null, params.get(CONTENT_SCOPE_PARAM))
            .then((r) => writeContentReply(req, res, r), () => send(res, 500, { error: 'INTERNAL', message: 'Erreur du point.' }, { [POS_ERROR_HEADER]: 'INTERNAL' }));
          req.resume();
        },
        () => receiveContent(),
      );
      return;
    }
    const limit = path === '/v1/ops' ? maxOpsBody : path.startsWith(CONTENT_ROUTE_PREFIX) ? CONTENT_MAX_BYTES : maxBody;
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit && !tooLarge) {
        tooLarge = true;
        send(res, 413, { error: 'too_large', message: `Requête trop volumineuse (limite : ${limit} octets).` }, contentError(req, 'too_large'));
        req.destroy();
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      if (path === '/v1/health') {
        if (req.method !== 'GET') return send(res, 405, { error: 'method', message: 'Méthode non permise.' });
        // Aucune donnée métier : protocole, état du point et heure du point (horodatage logique, ADR-K3). Protocole
        // annoncé : « project-os-sync/2 » (R-48, L2-a) — un poste ancien qui exige « /1 » refuse ici, comme voulu.
        return send(res, 200, { protocol: SYNC_PROTOCOL_V2, state: opts.authority ? 'simulated' : 'designed', time: now(), ...(opts.authority ? { pointId: opts.authority.pointId } : {}) });
      }
      // Contenus (C5, ADR-K8) : jeton d'un compte seulement ; `PUT` est traité plus haut, en flux.
      if (a && path.startsWith(CONTENT_ROUTE_PREFIX)) {
        if (!account) return send(res, 403, { error: 'forbidden', message: 'Jeton d’un compte exigé.' }, { [POS_ERROR_HEADER]: 'forbidden' });
        const m = req.method ?? 'GET';
        if (m !== 'PUT' && m !== 'GET' && m !== 'HEAD') return send(res, 405, { error: 'method', message: 'Méthode non permise.' }, { [POS_ERROR_HEADER]: 'method' });
        const params = new URLSearchParams(query ?? '');
        return void a.content(account, m, path.slice(CONTENT_ROUTE_PREFIX.length), params.get('projectId'), null, params.get(CONTENT_SCOPE_PARAM)).then(
          (r) => writeContentReply(req, res, r),
          () => send(res, 500, { error: 'INTERNAL', message: 'Erreur du point.' }, { [POS_ERROR_HEADER]: 'INTERNAL' }),
        );
      }
      const route = a ? routeOf(req.method ?? 'GET', path) : null;
      if (!a || !route) return send(res, 404, { error: 'not_found', message: 'Point de synchronisation : seul le protocole est exposé.' });
      if (route.method !== req.method) return send(res, 405, { error: 'method', message: 'Méthode non permise.' });
      // Jetons : premier administrateur (jeton d'amorçage) seulement ; opérations et état : jeton d'un compte seulement.
      if (route.who === 'bootstrap' ? !bootstrap : !account) {
        return send(res, 403, { error: 'forbidden', message: route.who === 'bootstrap' ? 'Réservé au premier administrateur (jeton d’amorçage du point).' : 'Jeton d’un compte exigé.' });
      }
      let body: unknown = undefined;
      if (req.method === 'POST') {
        try {
          body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
        } catch {
          return send(res, 400, { error: 'invalid', message: 'Corps illisible (JSON attendu).' });
        }
      }
      const reply = (p: Promise<unknown>, headers: Record<string, string> = {}) =>
        p.then(
          (data) => send(res, 200, data as Record<string, unknown>, headers),
          (e: unknown) => {
            // Jamais de pile ni de détail interne : code et message seulement.
            if (PosError.is(e)) return send(res, e.code === 'FORBIDDEN' ? 403 : e.code === 'NOT_FOUND' ? 404 : e.code === 'INTERNAL' ? 500 : 400, { error: e.code, message: e.message });
            if (e && typeof e === 'object' && 'issues' in e) return send(res, 400, { error: 'VALIDATION', message: 'Requête invalide.' });
            console.error('[point] erreur', e instanceof Error ? e.message : String(e));
            send(res, 500, { error: 'INTERNAL', message: 'Erreur du point.' });
          },
        );
      switch (route.name) {
        case 'register':
          return void reply(a.register(account!, body), tokenHeaders(account!));
        case 'push': {
          // Poste parti avant la réponse (connexion fermée, son délai dépassé ; recette Windows L20) : signal remis à
          // l'autorité, qui arrête le lot entre deux opérations.
          const gone = new AbortController();
          res.once('close', () => {
            if (!res.writableFinished) gone.abort();
          });
          return void reply(a.push(account!, body, gone.signal));
        }
        case 'pull': {
          const after = Number(new URLSearchParams(query ?? '').get('after') ?? '0');
          if (!Number.isInteger(after) || after < 0) return send(res, 400, { error: 'VALIDATION', message: 'Paramètre « after » invalide.' });
          // Compte du jeton en en-tête (MC32-K-3, MC36-KS-1) : confirmation du titulaire sur le poste, sans nouveau
          // nœud ; tirage filtré à sa portée (R-48, lot L1). Protocole 2 (lot L2) : le poste annonce « /2 » et porte
          // son nœud — réponse scopée (`scopes`, `copies`, `scopeChanged`) ; sans l'en-tête, forme 1 inchangée.
          // Capacités (lot L5-2) : `x-pos-caps` annoncé par le poste (`link-end` → documents d'extrémité servis).
          return void reply(a.pull(account!, after, { v2: speaksV2(req), node: nodeOf(req), caps: capsOf(req), ack: copiesAckOf(req) }), { [POS_ACCOUNT_HEADER]: account!.accountId, ...tokenHeaders(account!) });
        }
        case 'snapshot': {
          // État réduit à la portée du compte du jeton (R-48, lot L1) : `?reduced=1` demandé par `sync.join` ; défaut
          // (demande sans le paramètre) : état complet. `x-pos-reduced` dit qu'un état réduit a été servi : un point
          // ancien ignore le paramètre et sert l'état complet sans l'en-tête. `x-pos-node` (protocole 2) : nœud lié
          // pour lequel la portée servie est enregistrée (réalignement, lot L2-c — absent à la jonction).
          const reduced = ['1', 'true', 'oui'].includes((new URLSearchParams(query ?? '').get('reduced') ?? '').toLowerCase());
          // Poste parti avant que l'état soit prêt (jonction ou réalignement, délai dépassé sur un point lent ; relecture
          // croisée du 2026-10-16) : relevé dès la demande — un `close` attendu après la fabrication n'arrivait jamais, le
          // temporaire restait dans le dossier du point, descripteur ouvert, sans trace, jusqu'au redémarrage.
          let gone = false;
          res.once('close', () => {
            if (!res.writableFinished) gone = true;
          });
          return void a.snapshot(account!, { reduced, node: nodeOf(req) }).then(
            (snap) => {
              // SEC-F-3 : le fichier temporaire rendu par l'autorité est **servi en flux** (jamais accumulé en
              // mémoire — un état peut peser des centaines de Mio) puis retiré dans tous les cas. Au-delà de la
              // borne (`maxSnapshotBytes`, défaut aligné sur la borne de réception du poste) : `413` lisible,
              // temporaire retiré, rien servi. Un retrait impossible est consigné, fichier nommé (jamais muet).
              // Rend `true` si le temporaire n'est plus là (retiré ici ou déjà parti), `false` si son retrait a échoué.
              const cleanup = (): boolean => {
                try {
                  unlinkSync(snap.file);
                  return true;
                } catch (e) {
                  const code = (e as NodeJS.ErrnoException | null)?.code ?? 'inconnu';
                  if (code === 'ENOENT') return true;
                  console.error(`[point] Temporaire de l’état initial non retiré (${code}) : ${snap.file} — il contient une copie des données de l’équipe ; supprimez-le.`);
                  return false;
                }
              };
              if (gone || res.destroyed) {
                const removed = cleanup();
                console.error(`[point] État initial abandonné par le poste avant l’envoi (connexion fermée) : ${removed ? 'temporaire retiré' : 'temporaire non retiré (voir la trace précédente)'}.`);
                return;
              }
              if (snap.size > maxSnapshotBytes) {
                cleanup();
                return send(res, 413, { error: 'too_large', message: `État initial trop volumineux pour ce point (limite : ${maxSnapshotBytes} octets).` });
              }
              const src = createReadStream(snap.file);
              src.once('ready', () => {
                res.writeHead(200, { 'content-type': 'application/zip', 'cache-control': 'no-store', 'content-length': snap.size, 'x-pos-sync-seq': String(snap.seq), ...(snap.reduced ? { [POS_REDUCED_HEADER]: '1' } : {}) });
                src.pipe(res);
              });
              src.once('error', () => {
                if (res.headersSent || res.destroyed) res.destroy();
                else send(res, 500, { error: 'INTERNAL', message: 'État du point indisponible.' });
              });
              res.once('close', () => src.destroy());
              src.once('close', cleanup); // descripteur fermé (fin ou destruction) : le temporaire peut être retiré
            },
            (e: unknown) => send(res, 500, { error: 'INTERNAL', message: PosError.is(e) ? e.message : 'État du point indisponible.' }),
          );
        }
        case 'history': {
          // Historique du point filtré pour le compte du jeton (REP-20261009-2230 §2) : paramètres `projectId`,
          // `entityId` (facultatif), `limit` (facultatif, borné à 500 par l'autorité). Jamais de corps. Un point
          // ancien n'a pas cette route : 404 — le poste le rapporte « indisponible », jamais une erreur en clair.
          const q = new URLSearchParams(query ?? '');
          const projectId = q.get('projectId') ?? undefined;
          const entityId = q.get('entityId') ?? undefined;
          const rawLimit = q.get('limit');
          const limit = rawLimit === null ? undefined : Number(rawLimit);
          if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) return send(res, 400, { error: 'VALIDATION', message: 'Paramètre « limit » invalide.' });
          // Page suivante (CH-56) : `before` = curseur opaque `nextBefore` de la page précédente.
          const rawBefore = q.get('before');
          const before = rawBefore === null ? undefined : Number(rawBefore);
          if (before !== undefined && (!Number.isInteger(before) || before < 1)) return send(res, 400, { error: 'VALIDATION', message: 'Paramètre « before » invalide.' });
          return void reply(a.history(account!, { projectId, entityId, limit, before }));
        }
        case 'issueToken':
          return void reply(a.issueToken(body));
        case 'revokeToken':
          return void reply(a.revokeToken(body));
        case 'rotateToken':
          // Route connue du serveur mais non portée par l'autorité (point ancien ou factice) : 404 lisible, jamais
          // une erreur interne — le poste n'en tient pas rigueur (marque « rotation non proposée »).
          if (!a.rotateToken) return send(res, 404, { error: 'not_found', message: 'Renouvellement de jeton non proposé par ce point.' });
          return void reply(a.rotateToken(account!, m[1]!));
        case 'leave':
          return void reply(a.leave(account!, body));
      }
    });
  };
  const server = opts.tls ? createHttpsServer({ cert: opts.tls.cert, key: opts.tls.key }, handler) : createHttpServer(handler);
  // Bornes explicites (SEC-F-4, constantes nommées plus haut) : jamais les valeurs par défaut prises au hasard.
  server.headersTimeout = POINT_HEADERS_TIMEOUT_MS;
  server.requestTimeout = POINT_REQUEST_TIMEOUT_MS;
  server.keepAliveTimeout = POINT_KEEP_ALIVE_TIMEOUT_MS;
  server.maxConnections = POINT_MAX_CONNECTIONS;
  // Arrêt du serveur = arrêt du point : ressources de l'autorité fermées (magasin des contenus, revue MC11-K-11).
  server.on('close', () => opts.authority?.close?.());
  inflightResponses.set(server, inflight);
  return server;
}
