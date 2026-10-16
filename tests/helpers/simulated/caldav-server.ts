/**
 * Serveur CalDAV simulé local (127.0.0.1, aucun identifiant réel ; mission 4 (b)) : collections d'agenda en mémoire,
 * `PROPFIND` (profondeur 0 : type de la collection ; profondeur 1 : ressources et ETag), `GET`, `PUT` conditionnel
 * (`If-Match`, `If-None-Match: *` → 412), `DELETE` conditionnel, ETag par contenu, authentification Basic facultative,
 * pannes simulables (erreur d'une méthode, serveur sans ETag, collection qui n'est pas un agenda, crochets).
 */
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface CaldavOptions {
  /** `basic:<utilisateur>:<mot de passe>` ; `null` : aucune authentification. */
  auth: string | null;
  /** Panne de la prochaine requête d'une méthode (ex. `{ PUT: 500 }`), consommée une fois ; `PUT#2` : la deuxième. */
  failNext: Partial<Record<string, number>>;
  noEtag: boolean;
  /** Collections présentes mais qui ne sont pas des agendas (resourcetype sans `calendar`). */
  plainCollections: string[];
  hooks: Partial<Record<string, () => Promise<void> | void>>;
  /** Adresses de ressources ajoutées telles quelles à la réponse PROPFIND de profondeur 1 (autre origine, hors collection…). */
  extraHrefs: string[];
}

export interface SimulatedCaldav {
  url: string;
  resources: Map<string, Uint8Array>;
  collections: Set<string>;
  log: { method: string; path: string; headers: Record<string, string | string[] | undefined> }[];
  set(o: Partial<CaldavOptions>): void;
  /** Modification « par un autre agenda » (ETag changé). */
  put(path: string, content: string): void;
  text(path: string): string | null;
  close(): Promise<void>;
}

const etagOf = (b: Uint8Array) => `"${createHash('sha256').update(b).digest('hex').slice(0, 16)}"`;
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function body(req: IncomingMessage): Promise<Uint8Array> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
  });
}

export async function startSimulatedCaldav(initial: Partial<CaldavOptions> = {}): Promise<SimulatedCaldav> {
  const opts: CaldavOptions = { auth: null, failNext: {}, noEtag: false, plainCollections: [], hooks: {}, extraHrefs: [], ...initial };
  const resources = new Map<string, Uint8Array>();
  const collections = new Set<string>(['/cal/equipe/projet/']);
  const log: SimulatedCaldav['log'] = [];
  const counts: Record<string, number> = {};

  const server: Server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const method = req.method ?? 'GET';
    log.push({ method, path, headers: { ...req.headers } });
    counts[method] = (counts[method] ?? 0) + 1;
    const content = await body(req);
    const hook = opts.hooks[method];
    if (hook) {
      delete opts.hooks[method];
      await hook();
    }
    if (opts.auth) {
      const [, ...rest] = opts.auth.split(':');
      if (req.headers.authorization !== `Basic ${Buffer.from(rest.join(':')).toString('base64')}`) {
        res.writeHead(401, { 'www-authenticate': 'Basic realm="simulé"' });
        return res.end();
      }
    }
    const fail = opts.failNext[method] ?? opts.failNext[`${method}#${counts[method]}`];
    if (fail) {
      delete opts.failNext[method];
      delete opts.failNext[`${method}#${counts[method]}`];
      res.writeHead(fail);
      return res.end();
    }
    const current = resources.get(path) ?? null;
    const etag = current ? etagOf(current) : null;
    const withEtag = (h: Record<string, string>, b: Uint8Array | null) => (opts.noEtag || !b ? h : { ...h, etag: etagOf(b) });

    if (method === 'PROPFIND') {
      const dir = path.endsWith('/') ? path : `${path}/`;
      const plain = opts.plainCollections.includes(dir);
      if (!collections.has(dir) && !plain) {
        res.writeHead(404);
        return res.end();
      }
      const type = `<d:resourcetype><d:collection/>${plain ? '' : '<cal:calendar/>'}</d:resourcetype>`;
      const responses = [`<d:response><d:href>${xml(dir)}</d:href><d:propstat><d:prop>${type}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`];
      if (req.headers.depth === '1') {
        for (const h of opts.extraHrefs) {
          responses.push(`<d:response><d:href>${xml(h)}</d:href><d:propstat><d:prop><d:resourcetype/><d:getetag>"x"</d:getetag></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`);
        }
        for (const [p, b] of resources) {
          if (!p.startsWith(dir) || p.slice(dir.length).includes('/')) continue;
          responses.push(
            `<D:response><D:href>${xml(p)}</D:href><D:propstat><D:prop><D:resourcetype/>${opts.noEtag ? '' : `<D:getetag>${xml(etagOf(b))}</D:getetag>`}</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`,
          );
        }
      }
      res.writeHead(207, { 'content-type': 'application/xml; charset=utf-8' });
      return res.end(`<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:" xmlns:D="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav">${responses.join('')}</d:multistatus>`);
    }
    if (method === 'GET') {
      if (!current) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, withEtag({ 'content-type': 'text/calendar; charset=utf-8' }, current));
      return res.end(Buffer.from(current));
    }
    if (method === 'PUT') {
      if (!collections.has(path.replace(/[^/]+$/, ''))) {
        res.writeHead(409);
        return res.end();
      }
      const ifMatch = req.headers['if-match'];
      const ifNone = req.headers['if-none-match'];
      if ((ifMatch && ifMatch !== etag) || (ifNone === '*' && current)) {
        res.writeHead(412);
        return res.end();
      }
      resources.set(path, content);
      res.writeHead(current ? 204 : 201, withEtag({}, content));
      return res.end();
    }
    if (method === 'DELETE') {
      const ifMatch = req.headers['if-match'];
      if (!current) res.writeHead(404);
      else if (ifMatch && ifMatch !== etag) res.writeHead(412);
      else {
        resources.delete(path);
        res.writeHead(204);
      }
      return res.end();
    }
    res.writeHead(405);
    res.end();
  });

  // Aucune fermeture d'une connexion inactive par le serveur simulé (comme `webdav-server.ts` et `assistant-server.ts`) :
  // il partage la boucle d'événements du client ; retenue par un travail synchrone au-delà du délai par défaut (5 s, plus
  // 1 s de marge), sa minuterie en retard fermait la connexion juste après que le client y avait écrit sa requête
  // (recette Windows 38948936384, côté WebDAV) — une fermeture qu'un vrai serveur ne produit pas ainsi.
  server.keepAliveTimeout = 0;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url,
    resources,
    collections,
    log,
    set: (o) => {
      const { hooks, ...rest } = o;
      Object.assign(opts, rest);
      if (hooks) opts.hooks = Object.keys(hooks).length ? { ...opts.hooks, ...hooks } : {};
      for (const k of Object.keys(counts)) delete counts[k];
    },
    put: (path, c) => void resources.set(path, new TextEncoder().encode(c)),
    text: (path) => {
      const b = resources.get(path);
      return b ? new TextDecoder().decode(b) : null;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
