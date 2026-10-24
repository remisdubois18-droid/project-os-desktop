/**
 * Serveur REST simulé local (127.0.0.1, aucun identifiant réel), profil générique (`rest-profiles/generique.ts`) : liste
 * de tickets paginée par l'en-tête `Link`. Il **enregistre chaque requête** (méthode, chemin et requête, en-tête
 * `authorization`). Réglages : authentification attendue, taille des pages, ordre des tickets servis, quota annoncé (fixe
 * ou qui baisse à chaque requête), réponses imposées (429, 403…) consommées une fois, lien suivant imposé (autre origine,
 * hors du chemin de base), remplissage des tickets (pages lourdes), délai, et **coupures** sur demande par méthode, chemin
 * et rang de la requête : `after-body` (corps de la requête lu, puis connexion fermée sans réponse) ou `mid-body` (début de
 * la réponse envoyé, puis connexion fermée).
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { GENERIC_BASE_PATH, genericProject, type GenericIssue } from './rest-profiles/generique';

export interface RestLogEntry {
  method: string;
  /** Chemin et requête, tels que reçus. */
  path: string;
  authorization: string | undefined;
  headers: Record<string, string | string[] | undefined>;
}

export type RestCut = 'after-body' | 'mid-body' | null;

export interface RestOptions {
  /** `bearer:<jeton>` ou `basic:<utilisateur>:<mot de passe>` ; `null` : aucune authentification. */
  auth: string | null;
  pageSize: number;
  /** Ordre des tickets servis : celui de la liste, ou inversé (pages rendues dans un autre ordre). */
  order: 'normal' | 'reverse';
  /** Quota annoncé à chaque réponse ; `decrement` : il baisse de 1 à chaque requête. `null` : aucun en-tête. */
  quota: { header: string; remaining: number; decrement: boolean } | null;
  /** Réponses imposées, consommées une à une, dans l'ordre, par la prochaine requête. */
  respond: { status: number; headers?: Record<string, string>; body?: string }[];
  /** Coupure d'une requête (rang : 1 pour la première requête de même méthode et même chemin, requête comprise). */
  cut: (r: { method: string; pathname: string; query: URLSearchParams; rank: number }) => RestCut;
  /** Lien suivant imposé après la page `page` (adresse rendue telle quelle) ; `undefined` : lien normal. */
  nextLink: ((page: number, origin: string) => string | null | undefined) | null;
  /** Caractères ajoutés à chaque ticket (`description`), pour des pages lourdes. */
  padBytes: number;
  delayMs: number;
}

export interface SimulatedRest {
  /** Origine (`http://127.0.0.1:<port>`). */
  url: string;
  /** Adresse de base de l'API (`<origine>/api/v4`, sans « / » final). */
  base: string;
  issues: GenericIssue[];
  log: RestLogEntry[];
  set(o: Partial<RestOptions>): void;
  /** Réglages par défaut, journal vidé, aucun ticket. */
  reset(): void;
  close(): Promise<void>;
}

const DEFAULTS = (): RestOptions => ({ auth: null, pageSize: 100, order: 'normal', quota: null, respond: [], cut: () => null, nextLink: null, padBytes: 0, delayMs: 0 });

function drain(req: IncomingMessage): Promise<void> {
  return new Promise((resolve) => {
    req.on('data', () => undefined);
    req.on('end', () => resolve());
    req.on('error', () => resolve());
  });
}

export async function startSimulatedRest(initial: Partial<RestOptions> = {}): Promise<SimulatedRest> {
  let opts: RestOptions = { ...DEFAULTS(), ...initial };
  const issues: GenericIssue[] = [];
  const log: RestLogEntry[] = [];
  const ranks = new Map<string, number>();
  let quotaLeft = opts.quota?.remaining ?? 0;

  const server: Server = createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    const method = req.method ?? 'GET';
    log.push({ method, path: `${u.pathname}${u.search}`, authorization: req.headers.authorization, headers: { ...req.headers } });
    const key = `${method} ${u.pathname}`;
    const rank = (ranks.get(key) ?? 0) + 1;
    ranks.set(key, rank);
    const cut = opts.cut({ method, pathname: u.pathname, query: u.searchParams, rank });
    await drain(req);
    if (cut === 'after-body') return void req.socket.destroy();
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    const quotaHeaders: Record<string, string> = {};
    if (opts.quota) {
      quotaHeaders[opts.quota.header.toLowerCase()] = String(Math.max(0, quotaLeft));
      if (opts.quota.decrement) quotaLeft--;
    }
    const imposed = opts.respond.shift();
    if (imposed) {
      res.writeHead(imposed.status, { 'content-type': 'application/json', ...quotaHeaders, ...(imposed.headers ?? {}) });
      return void res.end(imposed.body ?? '{"message":"réponse imposée"}');
    }
    if (opts.auth) {
      const [kind, ...rest] = opts.auth.split(':');
      const expected = kind === 'basic' ? `Basic ${Buffer.from(rest.join(':')).toString('base64')}` : `Bearer ${rest.join(':')}`;
      if (req.headers.authorization !== expected) {
        res.writeHead(401, { 'content-type': 'application/json', 'www-authenticate': 'Bearer realm="simulé"' });
        return void res.end('{"message":"401 Unauthorized"}');
      }
    }
    const origin = `http://${req.headers.host}`;
    let body: string;
    const headers: Record<string, string> = { 'content-type': 'application/json', ...quotaHeaders };
    if (method !== 'GET') body = '{}';
    else if (genericProject(u.pathname) !== null) {
      const page = Math.max(1, Number(u.searchParams.get('page') ?? '1') || 1);
      const all = opts.order === 'reverse' ? [...issues].reverse() : issues;
      const slice = all.slice((page - 1) * opts.pageSize, page * opts.pageSize);
      const pad = opts.padBytes > 0 ? 'x'.repeat(opts.padBytes) : null;
      body = JSON.stringify(pad ? slice.map((i) => ({ ...i, description: pad })) : slice);
      const imposedNext = opts.nextLink ? opts.nextLink(page, origin) : undefined;
      if (imposedNext !== undefined) {
        if (imposedNext !== null) headers.link = `<${imposedNext}>; rel="next"`;
      } else if (page * opts.pageSize < all.length) {
        const next = new URL(`${origin}${u.pathname}${u.search}`);
        next.searchParams.set('page', String(page + 1));
        headers.link = `<${next.toString()}>; rel="next", <${origin}${u.pathname}?page=1>; rel="first"`;
      }
    } else if (u.pathname.startsWith(`${GENERIC_BASE_PATH}/`)) body = '[]';
    else {
      res.writeHead(404, headers);
      return void res.end('{"message":"404 Not Found"}');
    }
    if (cut === 'mid-body') {
      const bytes = Buffer.from(body);
      res.writeHead(200, { ...headers, 'content-length': String(bytes.length) });
      res.write(bytes.subarray(0, Math.max(1, Math.floor(bytes.length / 2))));
      setTimeout(() => req.socket.destroy(), 20).unref();
      return;
    }
    res.writeHead(200, headers);
    res.end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url,
    base: `${url}${GENERIC_BASE_PATH}`,
    issues,
    log,
    set(o) {
      opts = { ...opts, ...o };
      if (o.quota) quotaLeft = o.quota.remaining;
    },
    reset() {
      opts = DEFAULTS();
      issues.length = 0;
      log.length = 0;
      ranks.clear();
      quotaLeft = 0;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
