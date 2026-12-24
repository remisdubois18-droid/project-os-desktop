/**
 * Serveur WebDAV simulé local (127.0.0.1, aucun identifiant réel) : fichiers en mémoire, `GET`, `PUT` conditionnel
 * (`If-Match`, `If-None-Match: *` → 412), `DELETE`, `PROPFIND` (profondeur 0 ; avec `folder()`, profondeur 1 et propriétés), ETag par
 * contenu, authentification Basic ou jeton facultative, pannes simulables (erreur, délai, refus d'une écriture, serveur
 * sans ETag, redirection, connexion coupée net à l'arrivée d'une requête, connexion inactive fermée plus tôt qu'annoncé).
 */
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface WebdavOptions {
  /** `basic:<utilisateur>:<mot de passe>` ou `bearer:<jeton>` ; `null` : aucune authentification. */
  auth: string | null;
  /**
   * Panne de la prochaine requête d'une méthode (ex. `{ PUT: 500 }`), consommée une fois. `'reset'` : la connexion est
   * coupée net (TCP RST) dès l'arrivée de la requête, sans réponse et sans rien traiter — comme un serveur qui ferme une
   * connexion gardée ouverte au moment où le client la réutilise.
   */
  failNext: Partial<Record<string, number | 'reset'>>;
  delayMs: number;
  /** Serveur qui ne donne pas d'ETag. */
  noEtag: boolean;
  redirect: boolean;
  /** Serveur qui ignore `If-None-Match` et remplace (204). */
  ignoreNoneMatch: boolean;
  /** Corps de la réponse `GET` envoyé lentement : début tout de suite, fin après ce délai (ms). */
  slowBodyMs: number;
  /** Appelé avant le traitement d'une requête (ex. modifier le projet pendant une écriture), consommé une fois par méthode. */
  hooks: Partial<Record<string, () => Promise<void> | void>>;
  /**
   * Lu au démarrage seulement. `0` (défaut) : le serveur ne ferme jamais une connexion inactive, le client ferme les
   * siennes. Sinon, serveur (ou intermédiaire) qui ferme une connexion inactive après ce délai (ms) tout en annonçant
   * `Keep-Alive: timeout=60` : le client la croit encore ouverte.
   */
  idleCloseMs: number;
}

export interface SimulatedWebdav {
  url: string;
  files: Map<string, Uint8Array>;
  /** Requêtes reçues ; `reused` : arrivée sur une connexion qui avait déjà servi une requête. */
  log: { method: string; path: string; headers: Record<string, string | string[] | undefined>; reused: boolean }[];
  set(o: Partial<WebdavOptions>): void;
  /** Modification « par un autre utilisateur » (ETag changé). */
  put(path: string, content: string | Uint8Array): void;
  /** Ajoute un dossier (chemin terminé par « / »). */
  folder(path: string): void;
  text(path: string): string | null;
  /** Borne haute du délai réel (ms) après lequel le serveur ferme une connexion inactive (marge de Node comprise) ; `null` : jamais. */
  idleDeadlineMs: number | null;
  close(): Promise<void>;
}

const etagOf = (b: Uint8Array) => `"${createHash('sha256').update(b).digest('hex').slice(0, 16)}"`;

function body(req: IncomingMessage): Promise<Uint8Array> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
  });
}

export async function startSimulatedWebdav(initial: Partial<WebdavOptions> = {}): Promise<SimulatedWebdav> {
  const opts: WebdavOptions = { auth: null, failNext: {}, delayMs: 0, noEtag: false, redirect: false, ignoreNoneMatch: false, slowBodyMs: 0, hooks: {}, idleCloseMs: 0, ...initial };
  const files = new Map<string, Uint8Array>();
  const folders = new Set<string>(['/', '/dav/', '/dav/equipe/']);
  const log: SimulatedWebdav['log'] = [];
  const served = new WeakSet<object>();
  const idleCloseMs = opts.idleCloseMs;

  const server: Server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const method = req.method ?? 'GET';
    log.push({ method, path, headers: { ...req.headers }, reused: served.has(req.socket) });
    served.add(req.socket);
    if (opts.failNext[method] === 'reset') {
      delete opts.failNext[method];
      req.socket.resetAndDestroy();
      return;
    }
    if (idleCloseMs) {
      res.setHeader('connection', 'keep-alive');
      res.setHeader('keep-alive', 'timeout=60');
    }
    const content = await body(req);
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    const hook = opts.hooks[method];
    if (hook) {
      delete opts.hooks[method];
      await hook();
    }
    if (opts.redirect) {
      res.writeHead(301, { location: 'http://127.0.0.1:9/ailleurs' });
      return res.end();
    }
    if (opts.auth) {
      const [kind, ...rest] = opts.auth.split(':');
      const expected = kind === 'basic' ? `Basic ${Buffer.from(rest.join(':')).toString('base64')}` : `Bearer ${rest.join(':')}`;
      if (req.headers.authorization !== expected) {
        res.writeHead(401, { 'www-authenticate': 'Basic realm="simulé"' });
        return res.end();
      }
    }
    const fail = opts.failNext[method];
    if (typeof fail === 'number') {
      delete opts.failNext[method];
      res.writeHead(fail);
      return res.end();
    }
    const current = files.get(path) ?? null;
    const etag = current ? etagOf(current) : null;
    const withEtag = (h: Record<string, string>, b: Uint8Array | null) => (opts.noEtag || !b ? h : { ...h, etag: etagOf(b) });

    if (method === 'GET') {
      if (!current) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, withEtag({ 'content-type': 'application/octet-stream' }, current));
      if (opts.slowBodyMs > 0 && current.length > 1) {
        res.write(Buffer.from(current.subarray(0, 1)));
        setTimeout(() => res.end(Buffer.from(current.subarray(1))), opts.slowBodyMs).unref();
        return;
      }
      return res.end(Buffer.from(current));
    }
    if (method === 'PUT') {
      const parent = path.replace(/[^/]+$/, '');
      if (!folders.has(parent)) {
        res.writeHead(409);
        return res.end();
      }
      const ifMatch = req.headers['if-match'];
      const ifNone = req.headers['if-none-match'];
      if ((ifMatch && ifMatch !== etag) || (ifNone === '*' && current && !opts.ignoreNoneMatch)) {
        res.writeHead(412);
        return res.end();
      }
      files.set(path, content);
      res.writeHead(current ? 204 : 201, withEtag({}, content));
      return res.end();
    }
    if (method === 'DELETE') {
      const ifMatch = req.headers['if-match'];
      if (!current) res.writeHead(404);
      else if (ifMatch && ifMatch !== etag) res.writeHead(412);
      else {
        files.delete(path);
        res.writeHead(204);
      }
      return res.end();
    }
    if (method === 'PROPFIND') {
      if (!current && !folders.has(path.endsWith('/') ? path : `${path}/`)) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(207, { 'content-type': 'application/xml; charset=utf-8' });
      const asFolder = folders.has(path.endsWith('/') ? path : `${path}/`);
      const at = asFolder && !path.endsWith('/') ? `${path}/` : path;
      const inside = (p: string) => p !== at && p.startsWith(at) && !p.slice(at.length).replace(/\/$/, '').includes('/');
      const listed = [at, ...(asFolder && req.headers.depth === '1' ? [...folders, ...files.keys()].filter(inside) : [])];
      return res.end(
        `<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:">${listed
          .map((p) => {
            const b = files.get(p) ?? null;
            const props = b ? `<d:resourcetype/><d:getcontentlength>${b.length}</d:getcontentlength><d:getlastmodified>Thu, 24 Dec 2026 08:00:00 GMT</d:getlastmodified>${opts.noEtag ? '' : `<d:getetag>${etagOf(b)}</d:getetag>`}` : '<d:resourcetype><d:collection/></d:resourcetype>';
            const missing = b ? '' : '<d:propstat><d:prop><d:getcontentlength/></d:prop><d:status>HTTP/1.1 404 Not Found</d:status></d:propstat>';
            return `<d:response><d:href>${p.split('/').map(encodeURIComponent).join('/')}</d:href><d:propstat><d:prop>${props}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>${missing}</d:response>`;
          })
          .join('')}</d:multistatus>`,
      );
    }
    res.writeHead(405);
    res.end();
  });

  // Par défaut, aucune fermeture d'une connexion inactive par le serveur (comme `assistant-server.ts`, MC27-M-1) : le
  // serveur simulé partage la boucle d'événements du client ; quand un travail synchrone la retient au-delà du délai
  // (5 s par défaut, plus 1 s de marge), la minuterie du serveur, en retard, ferme la connexion juste après que le client
  // y a écrit sa requête et avant que le serveur l'ait lue (recette Windows 38948936384 : « injoignable (ECONNRESET) »).
  // Un vrai serveur ferme à l'heure, de son côté : cette fermeture-là est simulée explicitement (`idleCloseMs`).
  // Marge que Node ajoute à `keepAliveTimeout` : réglable quand la version de Node l'expose (`keepAliveTimeoutBuffer`,
  // 1 s par défaut), sinon comptée pour 1 s (borne haute).
  const node = server as Server & { keepAliveTimeoutBuffer?: number };
  const bufferSettable = typeof node.keepAliveTimeoutBuffer === 'number';
  server.keepAliveTimeout = idleCloseMs;
  if (idleCloseMs && bufferSettable) node.keepAliveTimeoutBuffer = 0;
  const idleDeadlineMs = idleCloseMs ? idleCloseMs + (bufferSettable ? node.keepAliveTimeoutBuffer! : 1000) : null;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url,
    files,
    log,
    idleDeadlineMs,
    // Les crochets s'ajoutent à ceux déjà armés ; `hooks: {}` les retire tous.
    set: (o) => {
      const { hooks, ...rest } = o;
      Object.assign(opts, rest);
      if (hooks) opts.hooks = Object.keys(hooks).length ? { ...opts.hooks, ...hooks } : {};
    },
    put: (path, c) => void files.set(path, typeof c === 'string' ? new TextEncoder().encode(c) : c),
    folder: (path) => void folders.add(path),
    text: (path) => {
      const b = files.get(path);
      return b ? new TextDecoder().decode(b) : null;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
