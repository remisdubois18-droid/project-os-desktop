/**
 * Faux Google local (127.0.0.1, aucun compte réel ; D-587) : page de consentement, service de jetons (code avec PKCE,
 * renouvellement, annulation), Google Agenda et Google Drive en mémoire. Il refuse ce que Google refuse : mauvais
 * identifiant, code ou jeton, événement changé (`If-Match`, 412), portée absente.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

type Json = Record<string, unknown>;

export interface SimulatedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  driveId?: string;
  content?: Buffer;
  /** Créé par l'application (seul visible avec `drive.file`). */
  own?: boolean;
  trashed?: boolean;
  readOnly?: boolean;
}

export interface SimulatedGoogle {
  url: string;
  clientId: string;
  clientSecret: string;
  email: string;
  /** Tous les jetons et codes remis : aucun ne doit sortir du coffre. */
  issued: string[];
  /** Jetons d'accès encore acceptés. */
  valid: Set<string>;
  log: { method: string; path: string; query: URLSearchParams; headers: IncomingMessage['headers']; body: string }[];
  calendars: Json[];
  events: Map<string, Json[]>;
  files: SimulatedDriveFile[];
  drives: { id: string; name: string; readOnly?: boolean }[];
  /** Taille des pages rendues. */
  /** Durée annoncée de la connexion entière, en secondes ; `null` : non dite. */
  refreshExpiresIn: number | null;
  pageSize: number;
  /** Portées décochées par la personne sur la page de consentement. */
  declined: string[];
  refreshFails: 'invalid_grant' | 'server_error' | null;
  revokeFails: boolean;
  /** Panne de la prochaine requête dont « MÉTHODE chemin » commence ainsi ; `reset` : traitée, puis liaison coupée. */
  fail: { match: string; status?: number; reason?: string; reset?: true } | null;
  /** Adresse d'envoi rendue à la place de la bonne. */
  uploadLocation: string | null;
  /** Joue la page de Google avec l'adresse d'autorisation ; `deny` : la personne refuse. */
  approve(authorizationUrl: string, deny?: boolean): Promise<Response>;
  calls(method: string, path: string): SimulatedGoogle['log'];
  reset(): void;
  close(): Promise<void>;
}

const FOLDER = 'application/vnd.google-apps.folder';
const secret = (prefix: string) => `${prefix}${randomBytes(18).toString('base64url')}`;

export async function startSimulatedGoogle(): Promise<SimulatedGoogle> {
  const codes = new Map<string, { challenge: string; redirectUri: string; scope: string }>();
  const refresh = new Map<string, string>();
  const access = new Map<string, string>();
  const uploads = new Map<string, Json>();
  let revision = 0;
  const etag = () => `"rev-${++revision}"`;

  const send = (res: ServerResponse, status: number, body: Json | Buffer | null, headers: Record<string, string> = {}) => {
    res.writeHead(status, { 'content-type': Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json', 'x-content-type-options': 'nosniff', ...headers });
    res.end(body === null ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  const apiError = (res: ServerResponse, status: number, reason: string, message = reason) => send(res, status, { error: { code: status, message, errors: [{ domain: 'global', reason, message }] } });

  const page = (items: unknown[], q: URLSearchParams, key: string): Json => {
    const start = Number(q.get('pageToken') ?? 0);
    const end = start + sim.pageSize;
    return { [key]: items.slice(start, end), ...(end < items.length ? { nextPageToken: String(end) } : {}) };
  };

  const issue = (res: ServerResponse, scope: string, withRefresh: boolean) => {
    const token = secret('ya29.');
    access.set(token, scope);
    sim.valid.add(token);
    sim.issued.push(token);
    const body: Json = { access_token: token, token_type: 'Bearer', expires_in: 3600, scope };
    if (sim.refreshExpiresIn) body.refresh_token_expires_in = sim.refreshExpiresIn;
    if (withRefresh) {
      const r = secret('1//');
      refresh.set(r, scope);
      sim.issued.push(r);
      body.refresh_token = r;
      const claims = Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: sim.clientId, email: sim.email })).toString('base64url');
      body.id_token = `e30.${claims}.c2lnbmF0dXJl`;
    }
    send(res, 200, body);
  };

  const token = (res: ServerResponse, form: URLSearchParams) => {
    const refuse = (error: string, description = 'refusé') => send(res, 400, { error, error_description: description });
    if (form.get('client_id') !== sim.clientId) return refuse('invalid_client');
    if (form.get('client_secret') !== sim.clientSecret) return refuse('invalid_request', 'client_secret is missing.');
    if (form.get('grant_type') === 'refresh_token') {
      const scope = refresh.get(form.get('refresh_token') ?? '');
      if (sim.refreshFails === 'server_error') return send(res, 503, { error: 'server_error' });
      if (sim.refreshFails || scope === undefined) return refuse('invalid_grant', 'Token has been expired or revoked.');
      return issue(res, scope, false);
    }
    const code = codes.get(form.get('code') ?? '');
    codes.delete(form.get('code') ?? '');
    if (!code || code.redirectUri !== form.get('redirect_uri') || createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url') !== code.challenge) return refuse('invalid_grant');
    return issue(res, code.scope, true);
  };

  /** Google rend `dateTime` avec un décalage (ici Paris, hors semaines de changement d'heure). */
  const stored = (body: string): Json => {
    const e = JSON.parse(body) as Json;
    for (const k of ['start', 'end']) {
      const m = e[k] as Json;
      if (typeof m.dateTime !== 'string' || /(Z|[+-]\d\d:\d\d)$/.test(m.dateTime)) continue;
      if (m.timeZone !== 'Europe/Paris') throw new Error('fuseau non prévu par le faux Google');
      const month = Number(m.dateTime.slice(5, 7));
      e[k] = { ...m, dateTime: `${m.dateTime}${month > 3 && month < 11 ? '+02:00' : '+01:00'}` };
    }
    return e;
  };

  const calendar = (req: IncomingMessage, res: ServerResponse, parts: string[], q: URLSearchParams, body: string, scope: string) => {
    if (parts[0] === 'users') return send(res, 200, { kind: 'calendar#calendarList', ...page(sim.calendars, q, 'items') });
    const all = sim.events.get(parts[1]!);
    if (!all) return apiError(res, 404, 'notFound');
    const id = parts[3];
    if (req.method !== 'GET' && !scope.split(' ').includes('https://www.googleapis.com/auth/calendar.events')) return apiError(res, 403, 'insufficientPermissions');
    if (!id && req.method === 'GET') {
      const wanted = q.get('privateExtendedProperty');
      if (wanted) {
        const [name, value] = [wanted.slice(0, wanted.indexOf('=')), wanted.slice(wanted.indexOf('=') + 1)];
        return send(res, 200, { kind: 'calendar#events', timeZone: 'Europe/Paris', ...page(all.filter((e) => e.status !== 'cancelled' && ((e.extendedProperties as Json | undefined)?.private as Json | undefined)?.[name] === value), q, 'items') });
      }
      const at = (e: Json, k: string) => Date.parse(((m) => String(m.dateTime ?? `${String(m.date)}T00:00:00Z`))((e[k] ?? {}) as Json));
      const from = Date.parse(q.get('timeMin')!);
      const to = Date.parse(q.get('timeMax')!);
      return send(res, 200, { kind: 'calendar#events', timeZone: 'Europe/Paris', ...page(all.filter((e) => e.status !== 'cancelled' && !(at(e, 'end') <= from || at(e, 'start') >= to)), q, 'items') });
    }
    if (!id) {
      const e = { ...stored(body), id: `ev${all.length + 1}`, iCalUID: `ev${all.length + 1}@google.com`, etag: etag(), status: 'confirmed' };
      all.push(e);
      return send(res, 200, e);
    }
    const i = all.findIndex((e) => e.id === id);
    if (i < 0) return apiError(res, 404, 'notFound');
    if (req.method === 'GET') return send(res, 200, all[i]!);
    if (req.headers['if-match'] && req.headers['if-match'] !== all[i]!.etag) return apiError(res, 412, 'conditionNotMet');
    if (req.method === 'DELETE') {
      all[i] = { ...all[i], status: 'cancelled', etag: etag() };
      return send(res, 204, null);
    }
    all[i] = { ...stored(body), id, iCalUID: all[i]!.iCalUID, etag: etag() };
    return send(res, 200, all[i]);
  };

  const shown = (f: SimulatedDriveFile): Json => ({ id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents, trashed: !!f.trashed, modifiedTime: '2026-12-20T10:00:00.000Z', webViewLink: `https://drive.google.com/file/d/${f.id}/view`, ...(f.driveId ? { driveId: f.driveId } : {}), ...(f.content && !f.mimeType.startsWith('application/vnd.google-apps') ? { size: String(f.content.length) } : {}), capabilities: { canAddChildren: !f.readOnly } });

  const drive = (res: ServerResponse, parts: string[], q: URLSearchParams, scope: string) => {
    const all = scope.split(' ').some((x) => x === 'https://www.googleapis.com/auth/drive');
    if (parts[0] === 'about') return send(res, 200, { user: { displayName: 'Camille Essai' } });
    if (parts[0] === 'drives') {
      if (!all) return apiError(res, 403, 'insufficientPermissions');
      const one = sim.drives.find((d) => d.id === parts[1]);
      if (parts[1]) return one ? send(res, 200, { id: one.id, name: one.name, capabilities: { canAddChildren: !one.readOnly } }) : apiError(res, 404, 'notFound');
      return send(res, 200, page(sim.drives, q, 'drives'));
    }
    const visible = sim.files.filter((f) => all || f.own);
    if (!parts[1]) {
      const query = q.get('q') ?? '';
      const parent = /'([^']+)' in parents/.exec(query)?.[1];
      const name = /name = '((?:[^'\\]|\\.)*)'/.exec(query)?.[1]?.replace(/\\(.)/g, '$1');
      const found = visible.filter((f) => !f.trashed && (!parent || f.parents.includes(parent)) && (name === undefined || f.name === name) && !(query.includes(`mimeType != '${FOLDER}'`) && f.mimeType === FOLDER) && (f.driveId ? q.get('driveId') === f.driveId && q.get('includeItemsFromAllDrives') === 'true' : !q.get('driveId')));
      return send(res, 200, page(found.map(shown), q, 'files'));
    }
    const f = visible.find((x) => x.id === (parts[1] === 'root' ? 'racine-1' : parts[1]));
    if (!f || (f.driveId && q.get('supportsAllDrives') !== 'true' && !parts[2])) return apiError(res, 404, 'notFound', 'File not found.');
    if (parts[2] === 'export') return send(res, 200, Buffer.from(`export ${q.get('mimeType')} de ${f.name}`));
    if (q.get('alt') === 'media') return f.content ? send(res, 200, f.content) : apiError(res, 403, 'fileNotDownloadable');
    return send(res, 200, shown(f));
  };

  const upload = (req: IncomingMessage, res: ServerResponse, q: URLSearchParams, body: Buffer) => {
    if (req.method === 'POST') {
      const id = `envoi-${uploads.size + 1}`;
      uploads.set(id, JSON.parse(body.toString('utf8')) as Json);
      return send(res, 200, null, { location: sim.uploadLocation ?? `${sim.url}/upload/drive/v3/files?uploadType=resumable&upload_id=${id}` });
    }
    const meta = uploads.get(q.get('upload_id') ?? '');
    if (!meta) return apiError(res, 404, 'notFound');
    const parents = (meta.parents as string[] | undefined) ?? ['racine-1'];
    const parent = sim.files.find((f) => f.id === parents[0]);
    const driveId = sim.drives.find((d) => d.id === parents[0])?.id ?? parent?.driveId;
    const f: SimulatedDriveFile = { id: `depot-${sim.files.length + 1}`, name: String(meta.name), mimeType: 'application/octet-stream', parents, content: body, own: true, ...(driveId ? { driveId } : {}) };
    sim.files.push(f);
    return send(res, 200, shown(f));
  };

  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const u = new URL(req.url ?? '/', 'http://x');
      const body = Buffer.concat(chunks);
      sim.log.push({ method: req.method ?? '', path: u.pathname, query: u.searchParams, headers: { ...req.headers }, body: body.toString('utf8') });
      if (u.pathname === '/token') return token(res, new URLSearchParams(body.toString('utf8')));
      if (u.pathname === '/revoke') {
        if (sim.revokeFails) return send(res, 400, { error: 'invalid_token' });
        const t = new URLSearchParams(body.toString('utf8')).get('token') ?? '';
        refresh.delete(t);
        return send(res, 200, {});
      }
      const bearer = (req.headers.authorization ?? '').replace(/^Bearer /, '');
      if (!sim.valid.has(bearer)) return apiError(res, 401, 'authError', 'Invalid Credentials');
      const fail = sim.fail && `${req.method} ${u.pathname}`.startsWith(sim.fail.match) ? sim.fail : null;
      if (fail) {
        sim.fail = null;
        if (!fail.reset) return apiError(res, fail.status ?? 500, fail.reason ?? 'backendError');
        res.end = (() => req.socket.resetAndDestroy()) as never;
      }
      const scope = access.get(bearer) ?? '';
      const parts = u.pathname.split('/').map(decodeURIComponent);
      if (u.pathname.startsWith('/calendar/v3/')) return calendar(req, res, parts.slice(3), u.searchParams, body.toString('utf8'), scope);
      if (u.pathname.startsWith('/drive/v3/')) return drive(res, parts.slice(3), u.searchParams, scope);
      if (u.pathname === '/upload/drive/v3/files') return upload(req, res, u.searchParams, body);
      return apiError(res, 404, 'notFound');
    });
  });
  server.keepAliveTimeout = 0;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  const sim: SimulatedGoogle = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    clientId: '1234567890-essai.apps.googleusercontent.com',
    clientSecret: 'code-secret-essai',
    email: 'camille.essai@exemple.org',
    issued: [],
    valid: new Set(),
    log: [],
    calendars: [],
    events: new Map(),
    files: [],
    drives: [],
    refreshExpiresIn: null,
    pageSize: 100,
    declined: [],
    refreshFails: null,
    revokeFails: false,
    fail: null,
    uploadLocation: null,
    approve: (authorizationUrl, deny = false) => {
      const u = new URL(authorizationUrl);
      const q = u.searchParams;
      if (u.origin !== sim.url || u.pathname !== '/o/oauth2/v2/auth' || q.get('client_id') !== sim.clientId || q.get('code_challenge_method') !== 'S256' || q.get('access_type') !== 'offline') throw new Error('demande de connexion inattendue');
      const back = new URL(q.get('redirect_uri')!);
      back.searchParams.set('state', q.get('state')!);
      if (deny) back.searchParams.set('error', 'access_denied');
      else {
        const code = secret('4/');
        sim.issued.push(code);
        codes.set(code, { challenge: q.get('code_challenge')!, redirectUri: q.get('redirect_uri')!, scope: q.get('scope')!.split(' ').filter((s) => !sim.declined.includes(s)).join(' ') });
        back.searchParams.set('code', code);
      }
      return fetch(back);
    },
    calls: (method, path) => sim.log.filter((l) => l.method === method && l.path.startsWith(path)),
    reset: () => {
      for (const m of [codes, refresh, access, uploads]) m.clear();
      sim.valid.clear();
      sim.events.clear();
      const root: SimulatedDriveFile = { id: 'racine-1', name: 'My Drive', mimeType: FOLDER, parents: [] };
      Object.assign(sim, { issued: [], log: [], calendars: [], files: [root], drives: [], refreshExpiresIn: null, pageSize: 100, declined: [], refreshFails: null, revokeFails: false, fail: null, uploadLocation: null });
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  sim.reset();
  return sim;
}
