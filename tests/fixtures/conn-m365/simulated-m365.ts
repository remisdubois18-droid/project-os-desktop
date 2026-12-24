/**
 * Chantier CONN-M365 — faux fournisseur d'identité (OAuth 2.0, code d'autorisation avec PKCE S256, jetons renouvelés
 * avec rotation, révocation RFC 7009) et faux serveur Microsoft Graph (profil, agenda d'une période paginé, création
 * d'un événement avec invités, envoi d'un courriel MIME), sur deux origines `http://127.0.0.1:<port>` distinctes.
 * Aucun compte réel, aucune donnée réelle. Chaque requête est enregistrée (en-tête `authorization`, corps), pour
 * prouver ce qui est parti et ce qui n'est jamais parti.
 *
 * D-358 (US-039) : réunion Teams (lien rendu à la création d'un événement en ligne), bibliothèques OneDrive et SharePoint
 * (sites trouvés par leur nom, dossiers paginés, dépôt sans remplacement, téléchargement par une adresse pré-autorisée
 * servie par une **autre origine** que Graph — celle du fournisseur d'identité —, sans jeton), plans et tâches Planner.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface SimulatedEvent {
  id: string;
  iCalUId: string;
  subject: string;
  bodyPreview?: string;
  start: { dateTime: string; timeZone?: string };
  end: { dateTime: string; timeZone?: string };
  isAllDay?: boolean;
  isCancelled?: boolean;
  location?: { displayName: string };
  categories?: string[];
  lastModifiedDateTime?: string;
  /** `normal`, `personal`, `private` ou `confidential` ; rendu seulement si la demande le sélectionne (`$select`). */
  sensitivity?: string;
}

/** Élément d'une bibliothèque simulée (dossier ou fichier). */
export interface SimulatedDriveItem {
  id: string;
  name: string;
  /** Dossier parent (`null` : racine). */
  parent: string | null;
  folder: boolean;
  content?: Buffer;
  modified?: string;
}

export interface SimulatedDrive {
  id: string;
  name: string;
  /** Site SharePoint de la bibliothèque ; absent : OneDrive de la personne. */
  siteId?: string;
  items: SimulatedDriveItem[];
}

export interface SimulatedPlannerTask {
  id: string;
  planId: string;
  title: string;
  bucketId?: string;
  percentComplete?: number;
  dueDateTime?: string;
  startDateTime?: string;
}

export interface IdpLogEntry {
  method: string;
  path: string;
  params: Record<string, string>;
}

export interface GraphLogEntry {
  method: string;
  path: string;
  authorization: string | undefined;
  prefer: string | undefined;
  contentType: string | undefined;
  body: string;
}

export interface SimulatedM365 {
  /** Origine du fournisseur d'identité et origine de Graph (distinctes). */
  authority: string;
  graph: string;
  tenant: string;
  clientId: string;
  user: { displayName: string; mail: string; userPrincipalName: string };
  idpLog: IdpLogEntry[];
  graphLog: GraphLogEntry[];
  events: SimulatedEvent[];
  created: Record<string, unknown>[];
  /** D-358 : bibliothèques (OneDrive : sans `siteId`), sites SharePoint, plans, compartiments et tâches Planner. */
  drives: SimulatedDrive[];
  sites: { id: string; displayName: string }[];
  plans: { id: string; title: string }[];
  buckets: { id: string; planId: string; name: string }[];
  tasks: SimulatedPlannerTask[];
  /** Téléchargements servis par l'adresse pré-autorisée : en-tête `authorization` reçu (jamais attendu). */
  downloads: { path: string; authorization: string | undefined }[];
  /** Courriels reçus : message MIME décodé. */
  mails: string[];
  revoked: string[];
  options: {
    expiresIn: number;
    /** Prochaine réponse du point de jetons imposée (consommée une fois). */
    tokenError: { status: number; body: Record<string, unknown> } | null;
    /** Réponses de Graph imposées, consommées une à une. */
    graphRespond: { status: number; body?: string; headers?: Record<string, string> }[];
    /** Coupe la connexion après lecture du corps (issue inconnue) pour la prochaine requête de ce chemin. */
    graphCut: string | null;
    pageSize: number;
    /** Lien suivant imposé (autre origine, hors du chemin) ; `null` : lien normal. */
    nextLink: string | null;
    /** Portées accordées (défaut : celles demandées). */
    grantedScope: string | null;
    /** Jeton de rafraîchissement absent de la réponse. */
    omitRefresh: boolean;
    /** Délai de réponse du point de jetons, en millisecondes. */
    tokenDelayMs: number;
    /** Création d'événement : réponse sans identifiants (forme inattendue). */
    omitEventIds: boolean;
    /** Création d'une réunion Teams : réponse sans lien pour rejoindre. */
    omitJoinUrl: boolean;
    /** Adresse de téléchargement imposée (autre origine refusée, par exemple). */
    downloadUrl: string | null;
  };
  /** D-586 : route de plus posée par un essai (agendas) ; `cut` : traitée, puis connexion coupée ; `null` : pas la sienne. */
  route: ((method: string, url: URL, headers: IncomingMessage['headers'], body: string) => { status: number; body: unknown } | 'cut' | null) | null;
  /** Jetons d'accès acceptés par Graph. */
  validAccess: Set<string>;
  /** Tous les jetons émis (accès et rafraîchissement), pour chercher une fuite. */
  issued: string[];
  /**
   * Joue le navigateur : suit l'adresse d'autorisation, « accepte », puis appelle l'adresse de retour locale.
   * Rend le statut et le texte de la page de retour.
   */
  approve(authorizationUrl: string, opts?: { deny?: boolean; tamperState?: boolean }): Promise<{ status: number; text: string; location: string }>;
  reset(): void;
  close(): Promise<void>;
}

/** Requête GET brute sur la boucle locale, avec un en-tête `Host` choisi (le `fetch` de Node ne le permet pas). */
export function rawGet(url: string, host?: string, rawPath?: string): Promise<{ status: number; text: string; location: string }> {
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: Number(u.port), path: rawPath ?? `${u.pathname}${u.search}`, method: 'GET', headers: { host: host ?? u.host, connection: 'close' } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8'), location: String(res.headers.location ?? '') }));
    });
    req.on('error', reject);
    req.end();
  });
}

function readRaw(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(Buffer.alloc(0)));
  });
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });
}

const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
};

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));
}

export async function startSimulatedM365(): Promise<SimulatedM365> {
  const tenant = '11111111-2222-4333-8444-555555555555';
  const clientId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const codes = new Map<string, { challenge: string; redirectUri: string; scope: string }>();
  const refreshTokens = new Map<string, string>();
  let counter = 0;
  const defaults = (): SimulatedM365['options'] => ({ expiresIn: 3600, tokenError: null, graphRespond: [], graphCut: null, pageSize: 100, nextLink: null, grantedScope: null, omitRefresh: false, tokenDelayMs: 0, omitEventIds: false, omitJoinUrl: false, downloadUrl: null });

  const sim = {
    tenant,
    clientId,
    user: { displayName: 'Camille Essai', mail: 'camille.essai@exemple.test', userPrincipalName: 'camille.essai@exemple.test' },
    idpLog: [] as IdpLogEntry[],
    graphLog: [] as GraphLogEntry[],
    events: [] as SimulatedEvent[],
    created: [] as Record<string, unknown>[],
    drives: [] as SimulatedDrive[],
    sites: [] as { id: string; displayName: string }[],
    plans: [] as { id: string; title: string }[],
    buckets: [] as { id: string; planId: string; name: string }[],
    tasks: [] as SimulatedPlannerTask[],
    downloads: [] as { path: string; authorization: string | undefined }[],
    mails: [] as string[],
    revoked: [] as string[],
    options: defaults(),
    route: null,
    validAccess: new Set<string>(),
    issued: [] as string[],
  } as SimulatedM365;

  const issue = (scope: string) => {
    counter += 1;
    const access = `acces-${counter}-${randomBytes(18).toString('hex')}`;
    const refresh = `rafraichi-${counter}-${randomBytes(18).toString('hex')}`;
    sim.validAccess.add(access);
    refreshTokens.set(refresh, scope);
    sim.issued.push(access, refresh);
    return {
      token_type: 'Bearer',
      access_token: access,
      expires_in: sim.options.expiresIn,
      scope: sim.options.grantedScope ?? scope,
      ...(sim.options.omitRefresh ? {} : { refresh_token: refresh }),
    };
  };

  const idp = createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    const body = req.method === 'POST' ? await readBody(req) : '';
    const params = Object.fromEntries(req.method === 'POST' ? new URLSearchParams(body) : u.searchParams);
    sim.idpLog.push({ method: req.method ?? 'GET', path: u.pathname, params });
    if (req.method === 'GET' && u.pathname === `/${tenant}/oauth2/v2.0/authorize`) {
      const redirect = params.redirect_uri ?? '';
      const okRedirect = /^http:\/\/localhost:\d+\/$/.test(redirect) || /^http:\/\/localhost:\d+$/.test(redirect);
      if (params.client_id !== clientId || params.response_type !== 'code' || params.code_challenge_method !== 'S256' || !params.code_challenge || !params.state || !okRedirect) {
        res.writeHead(400, { 'content-type': 'text/plain' });
        res.end('demande refusée par le faux fournisseur');
        return;
      }
      const back = new URL(redirect);
      if (u.searchParams.get('x_deny') === '1') {
        back.searchParams.set('error', 'access_denied');
        back.searchParams.set('error_description', 'La personne a refusé.');
      } else {
        const code = `code-${randomBytes(12).toString('hex')}`;
        codes.set(code, { challenge: params.code_challenge, redirectUri: redirect, scope: params.scope ?? '' });
        back.searchParams.set('code', code);
      }
      back.searchParams.set('state', params.state);
      res.writeHead(302, { location: back.toString() });
      res.end();
      return;
    }
    if (req.method === 'POST' && u.pathname === `/${tenant}/oauth2/v2.0/token`) {
      if (sim.options.tokenDelayMs) await new Promise((r) => setTimeout(r, sim.options.tokenDelayMs));
      if (sim.options.tokenError) {
        const e = sim.options.tokenError;
        sim.options.tokenError = null;
        return json(res, e.status, e.body);
      }
      if (params.client_id !== clientId) return json(res, 400, { error: 'unauthorized_client' });
      if (params.grant_type === 'authorization_code') {
        const c = codes.get(params.code ?? '');
        codes.delete(params.code ?? '');
        const challenge = createHash('sha256').update(params.code_verifier ?? '').digest('base64url');
        if (!c || c.challenge !== challenge || c.redirectUri !== params.redirect_uri) return json(res, 400, { error: 'invalid_grant', error_description: `code refusé ${params.code ?? ''}` });
        return json(res, 200, issue(c.scope));
      }
      if (params.grant_type === 'refresh_token') {
        const scope = refreshTokens.get(params.refresh_token ?? '');
        // Rotation : un jeton de rafraîchissement ne sert qu'une fois.
        refreshTokens.delete(params.refresh_token ?? '');
        if (scope === undefined) return json(res, 400, { error: 'invalid_grant', error_description: `AADSTS70000: jeton refusé ${params.refresh_token ?? ''}` });
        return json(res, 200, issue(scope));
      }
      return json(res, 400, { error: 'unsupported_grant_type' });
    }
    // Adresse de téléchargement pré-autorisée (autre origine que Graph, comme SharePoint) : aucun jeton attendu.
    const dl = /^\/download\/([^/]+)\/([^/]+)$/.exec(u.pathname);
    if (req.method === 'GET' && dl) {
      sim.downloads.push({ path: u.pathname, authorization: req.headers.authorization });
      const item = sim.drives.find((d) => d.id === decodeURIComponent(dl[1]!))?.items.find((i) => i.id === decodeURIComponent(dl[2]!));
      if (!item?.content || u.searchParams.get('t') !== 'pre-autorise') {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/octet-stream' });
      res.end(item.content);
      return;
    }
    if (req.method === 'POST' && u.pathname === '/revoke') {
      sim.revoked.push(params.token ?? '');
      refreshTokens.delete(params.token ?? '');
      res.writeHead(200);
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const graph = createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    const raw = await readRaw(req);
    const body = raw.toString('utf8');
    const auth = req.headers.authorization;
    sim.graphLog.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, authorization: auth, prefer: req.headers.prefer as string | undefined, contentType: req.headers['content-type'], body });
    if (sim.options.graphCut && u.pathname === sim.options.graphCut) {
      sim.options.graphCut = null;
      req.socket.destroy();
      return;
    }
    const forced = sim.options.graphRespond.shift();
    if (forced) {
      res.writeHead(forced.status, { 'content-type': 'application/json', ...(forced.headers ?? {}) });
      res.end(forced.body ?? '');
      return;
    }
    const token = auth?.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!sim.validAccess.has(token)) return json(res, 401, { error: { code: 'InvalidAuthenticationToken', message: `Jeton refusé : ${token}` } });
    if (req.method === 'GET' && u.pathname === '/v1.0/me') return json(res, 200, sim.user);
    const more = sim.route?.(req.method ?? 'GET', u, req.headers, body) ?? null;
    if (more === 'cut') return void req.socket.destroy();
    if (more) return json(res, more.status, more.body);
    if (req.method === 'GET' && u.pathname === '/v1.0/me/calendarView') {
      const from = u.searchParams.get('startDateTime') ?? '';
      const to = u.searchParams.get('endDateTime') ?? '';
      const skip = Number(u.searchParams.get('$skip') ?? '0');
      const tz = /outlook\.timezone="([^"]+)"/.exec((req.headers.prefer as string | undefined) ?? '')?.[1] ?? 'UTC';
      const all = sim.events.filter((e) => e.start.dateTime >= from.slice(0, 19) && e.start.dateTime < to.slice(0, 19));
      // Comme Graph : seules les propriétés demandées par `$select` sont rendues (la confidentialité n'est lue que si elle est demandée).
      const selected = new Set((u.searchParams.get('$select') ?? '').split(','));
      const page = all.slice(skip, skip + sim.options.pageSize).map((e) => {
        const { sensitivity, ...rest } = e;
        return { ...rest, ...(selected.has('sensitivity') ? { sensitivity: sensitivity ?? 'normal' } : {}), start: { timeZone: tz, ...e.start }, end: { timeZone: tz, ...e.end } };
      });
      const more = skip + sim.options.pageSize < all.length;
      const next = new URL(`${sim.graph}/v1.0/me/calendarView${u.search}`);
      next.searchParams.set('$skip', String(skip + sim.options.pageSize));
      return json(res, 200, { value: page, ...(more ? { '@odata.nextLink': sim.options.nextLink ?? next.toString() } : {}) });
    }
    if (req.method === 'POST' && u.pathname === '/v1.0/me/events') {
      const event = JSON.parse(body) as Record<string, unknown>;
      const same = sim.created.find((c) => c.transactionId === event.transactionId);
      if (!same) {
        sim.created.push(event);
        // Comme Outlook : l'événement créé figure ensuite dans l'agenda de la personne, sous son identifiant.
        const n = sim.created.length;
        const at = (k: 'start' | 'end') => String((event[k] as { dateTime?: string } | undefined)?.dateTime ?? '');
        sim.events.push({ id: `evenement-${n}`, iCalUId: `uid-cree-${n}`, subject: String(event.subject ?? ''), start: { dateTime: at('start') }, end: { dateTime: at('end') } });
      }
      const n = same ? sim.created.indexOf(same) + 1 : sim.created.length;
      // Réunion Teams (D-358) : Microsoft crée la réunion en ligne et rend le lien pour la rejoindre.
      const online = event.isOnlineMeeting === true && event.onlineMeetingProvider === 'teamsForBusiness' && !sim.options.omitJoinUrl ? { onlineMeeting: { joinUrl: `https://teams.exemple.test/l/meetup-join/reunion-${n}` } } : {};
      if (sim.options.omitEventIds) return json(res, 201, { webLink: 'https://outlook.exemple.test/evenement', ...online });
      return json(res, 201, { id: `evenement-${n}`, iCalUId: `uid-cree-${n}`, webLink: 'https://outlook.exemple.test/evenement', ...online });
    }
    if (req.method === 'POST' && u.pathname === '/v1.0/me/sendMail') {
      if (!String(req.headers['content-type'] ?? '').startsWith('text/plain')) return json(res, 400, { error: { code: 'BadRequest', message: 'MIME attendu en text/plain' } });
      sim.mails.push(Buffer.from(body, 'base64').toString('utf8'));
      res.writeHead(202);
      res.end();
      return;
    }
    const files = filesRoute(req.method ?? 'GET', u, raw);
    if (files) return json(res, files.status, files.body);
    const planner = plannerRoute(req.method ?? 'GET', u);
    if (planner) return json(res, planner.status, planner.body);
    return json(res, 404, { error: { code: 'NotFound', message: 'inconnu' } });
  });

  /* ---------------------------------------------------- D-358 : OneDrive, SharePoint, Planner (réponses de Graph) */
  const page = (u: URL, all: unknown[]) => {
    const skip = Number(u.searchParams.get('$skip') ?? '0');
    const more = skip + sim.options.pageSize < all.length;
    const next = new URL(`${sim.graph}${u.pathname}${u.search}`);
    next.searchParams.set('$skip', String(skip + sim.options.pageSize));
    return { value: all.slice(skip, skip + sim.options.pageSize), ...(more ? { '@odata.nextLink': next.toString() } : {}) };
  };
  const rootId = (d: SimulatedDrive) => `racine-${d.id}`;
  const itemJson = (d: SimulatedDrive, i: SimulatedDriveItem | 'root') => {
    if (i === 'root') return { id: rootId(d), name: 'root', root: {}, folder: { childCount: d.items.filter((x) => x.parent === null).length }, webUrl: `https://exemple.sharepoint.test/${d.id}` };
    return {
      id: i.id,
      name: i.name,
      lastModifiedDateTime: i.modified ?? '2026-12-01T10:00:00Z',
      webUrl: `https://exemple.sharepoint.test/${d.id}/${encodeURIComponent(i.name)}`,
      parentReference: { id: i.parent ?? rootId(d), driveId: d.id },
      ...(i.folder ? { folder: { childCount: d.items.filter((x) => x.parent === i.id).length } } : { file: { mimeType: 'application/octet-stream' }, size: i.content?.byteLength ?? 0 }),
      ...(!i.folder ? { '@microsoft.graph.downloadUrl': sim.options.downloadUrl ?? `${sim.authority}/download/${encodeURIComponent(d.id)}/${encodeURIComponent(i.id)}?t=pre-autorise` } : {}),
    };
  };
  const notFound = { status: 404, body: { error: { code: 'itemNotFound', message: 'élément introuvable' } } };
  function filesRoute(method: string, u: URL, raw: Buffer): { status: number; body: unknown } | null {
    const path = u.pathname;
    if (method === 'GET' && path === '/v1.0/me/drive') {
      const d = sim.drives.find((x) => !x.siteId);
      return d ? { status: 200, body: { id: d.id, name: d.name, webUrl: `https://exemple-my.sharepoint.test/${d.id}` } } : notFound;
    }
    if (method === 'GET' && path === '/v1.0/sites') {
      const q = (u.searchParams.get('search') ?? '').toLowerCase();
      return { status: 200, body: page(u, sim.sites.filter((x) => x.displayName.toLowerCase().includes(q)).map((x) => ({ id: x.id, displayName: x.displayName, webUrl: `https://exemple.sharepoint.test/sites/${x.id}` }))) };
    }
    const siteDrives = /^\/v1\.0\/sites\/([^/]+)\/drives$/.exec(path);
    if (method === 'GET' && siteDrives) {
      const site = decodeURIComponent(siteDrives[1]!);
      if (!sim.sites.some((x) => x.id === site)) return notFound;
      return { status: 200, body: page(u, sim.drives.filter((d) => d.siteId === site).map((d) => ({ id: d.id, name: d.name, webUrl: `https://exemple.sharepoint.test/sites/${site}/${d.id}` }))) };
    }
    const m = /^\/v1\.0\/drives\/([^/]+)\/(root|items\/([^/:]+))(?::\/([^:]+)(:\/content)?)?(\/children)?$/.exec(path);
    if (!m) return null;
    const d = sim.drives.find((x) => x.id === decodeURIComponent(m[1]!));
    if (!d) return notFound;
    const folderRef = m[2] === 'root' ? rootId(d) : decodeURIComponent(m[3]!);
    const parent = folderRef === rootId(d) ? null : folderRef;
    const target = parent === null ? 'root' : d.items.find((i) => i.id === parent);
    if (!target) return notFound;
    const named = m[4] !== undefined ? decodeURIComponent(m[4]) : null;
    if (named !== null) {
      const existing = d.items.find((i) => i.parent === parent && i.name.toLowerCase() === named.toLowerCase());
      if (method === 'PUT' && m[5]) {
        if (existing && (u.searchParams.get('@microsoft.graph.conflictBehavior') ?? 'replace') === 'fail') return { status: 409, body: { error: { code: 'nameAlreadyExists', message: 'Un élément de ce nom existe déjà.' } } };
        const item: SimulatedDriveItem = { id: `fichier-${d.items.length + 1}-${randomBytes(3).toString('hex')}`, name: named, parent, folder: false, content: Buffer.from(raw) };
        if (existing) d.items.splice(d.items.indexOf(existing), 1, { ...item, id: existing.id });
        else d.items.push(item);
        return { status: existing ? 200 : 201, body: itemJson(d, existing ? { ...item, id: existing.id } : item) };
      }
      if (method === 'GET') return existing ? { status: 200, body: itemJson(d, existing) } : notFound;
      return null;
    }
    if (method === 'GET' && m[6]) {
      if (target !== 'root' && !target.folder) return { status: 400, body: { error: { code: 'invalidRequest', message: 'pas un dossier' } } };
      return { status: 200, body: page(u, d.items.filter((i) => i.parent === parent).map((i) => itemJson(d, i))) };
    }
    if (method === 'GET') return { status: 200, body: itemJson(d, target) };
    return null;
  }
  function plannerRoute(method: string, u: URL): { status: number; body: unknown } | null {
    if (method !== 'GET') return null;
    if (u.pathname === '/v1.0/me/planner/plans') return { status: 200, body: page(u, sim.plans) };
    const m = /^\/v1\.0\/planner\/plans\/([^/]+)(\/tasks|\/buckets)?$/.exec(u.pathname);
    if (!m) return null;
    const plan = sim.plans.find((x) => x.id === decodeURIComponent(m[1]!));
    if (!plan) return notFound;
    if (m[2] === '/tasks') return { status: 200, body: page(u, sim.tasks.filter((t) => t.planId === plan.id)) };
    if (m[2] === '/buckets') return { status: 200, body: page(u, sim.buckets.filter((b) => b.planId === plan.id)) };
    return { status: 200, body: plan };
  }

  const [idpPort, graphPort] = [await listen(idp), await listen(graph)];
  (sim as { authority: string }).authority = `http://127.0.0.1:${idpPort}`;
  (sim as { graph: string }).graph = `http://127.0.0.1:${graphPort}`;

  sim.approve = async (authorizationUrl, opts = {}) => {
    const url = new URL(authorizationUrl);
    if (opts.deny) url.searchParams.set('x_deny', '1');
    // Connexion fermée après chaque requête (D-453) : un `fetch` réutilisait une connexion gardée ouverte que le simulateur
    // venait de fermer (ECONNRESET sous Windows, recette du 17/12, run 50176895400).
    const first = await rawGet(url.toString());
    if (first.status !== 302) return { status: first.status, text: first.text, location: '' };
    const back = new URL(first.location);
    if (opts.tamperState) back.searchParams.set('state', 'autre-etat');
    // `localhost` peut se résoudre en ::1 : l'écoute locale est sur 127.0.0.1, l'en-tête Host garde `localhost`.
    const second = await rawGet(back.toString(), back.host);
    return { status: second.status, text: second.text, location: back.toString() };
  };
  sim.reset = () => {
    sim.idpLog.length = 0;
    sim.graphLog.length = 0;
    sim.events.length = 0;
    sim.created.length = 0;
    sim.drives.length = 0;
    sim.sites.length = 0;
    sim.plans.length = 0;
    sim.buckets.length = 0;
    sim.tasks.length = 0;
    sim.downloads.length = 0;
    sim.mails.length = 0;
    sim.revoked.length = 0;
    sim.issued.length = 0;
    sim.validAccess.clear();
    refreshTokens.clear();
    codes.clear();
    sim.options = defaults();
    sim.route = null;
  };
  sim.close = () =>
    new Promise<void>((resolve) => {
      idp.closeAllConnections();
      graph.closeAllConnections();
      idp.close(() => graph.close(() => resolve()));
    });
  return sim;
}
