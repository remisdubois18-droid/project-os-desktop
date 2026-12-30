/**
 * Profil simulé **GLPI 11, API récente** (D-585) : serveur local (127.0.0.1, aucun compte réel), écrit d'après la lecture du
 * code de GLPI `11.0/bugfixes` (aucune ligne copiée).
 *
 * - `GET api.php/authorize` : la personne accepte (`approve`) ou refuse ; adresse de retour comparée sans le port (RFC 8252).
 * - `POST api.php/token` : client confidentiel (`client_id` et `client_secret` dans le corps), PKCE S256, code à usage unique ;
 *   `refresh_token` remplacé à chaque renouvellement, l'ancien est refusé (`invalid_grant`).
 * - `GET api.php/v2.3/Project/{id}/Ticket` : liens `{ id, project, itemtype, items_id }`.
 * - `GET api.php/v2.3/Assistance/Ticket?filter=id=in=(…)` ; `start`, `limit`, `Content-Range: <début>-<début+limite-1>/<total>`
 *   (la fin n'est pas ramenée au total), 206 si d'autres pages suivent.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

export const GLPI_CLIENT = 'client-glpi-essai';
export const GLPI_CLIENT_SECRET = 'secret-client-glpi-essai-9911';
export const GLPI_REDIRECT = 'http://127.0.0.1/project-os';

export interface Glpi11Ticket {
  id: number;
  name: string;
  status: number;
  projects: number[];
  deleted?: boolean;
}

export interface SimulatedGlpi11 {
  url: string;
  tickets: Glpi11Ticket[];
  log: { method: string; path: string; headers: IncomingHttpHeaders }[];
  /** Jetons, codes et secrets émis : à ne trouver nulle part ailleurs que dans le coffre. */
  issued: string[];
  /** Durée d'un jeton d'accès, en secondes. */
  expiresIn: number;
  /** API plus ancienne que 2.3 : l'adresse des tickets d'un projet n'existe pas. */
  old: boolean;
  scope: string;
  /** Retire l'accord : tout renouvellement est refusé. */
  revoke(): void;
  /** Oublie les jetons d'accès, comme après le retour d'une sauvegarde de GLPI. */
  forgetAccess(): void;
  /** Refuse tout jeton d'accès, même nouveau. */
  refuseAll: boolean;
  /** Ce que fait la personne sur la page de GLPI ; rend la page de retour de Project OS. */
  approve(authorizationUrl: string, deny?: boolean): Promise<Response>;
  reset(): void;
  close(): Promise<void>;
}

const withoutPort = (u: string) => u.replace(/^(http:\/\/127\.0\.0\.1):\d+/, '$1');

export async function startSimulatedGlpi11(): Promise<SimulatedGlpi11> {
  const codes = new Map<string, { challenge: string; redirect: string }>();
  const access = new Set<string>();
  const refresh = new Set<string>();
  const secret = (prefix: string) => {
    const v = `${prefix}-${randomBytes(18).toString('hex')}`;
    sim.issued.push(v);
    return v;
  };
  const server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(JSON.stringify(body));
    };
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      if (u.pathname === '/glpi/api.php/token' && req.method === 'POST') {
        const f = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
        if (f.get('client_id') !== GLPI_CLIENT || f.get('client_secret') !== GLPI_CLIENT_SECRET) return send(401, { error: 'invalid_client', error_description: 'Client authentication failed' });
        if (f.get('grant_type') === 'authorization_code') {
          const c = codes.get(f.get('code') ?? '');
          codes.delete(f.get('code') ?? '');
          if (!c || c.redirect !== f.get('redirect_uri') || createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url') !== c.challenge) return send(400, { error: 'invalid_grant' });
        } else if (f.get('grant_type') !== 'refresh_token' || !refresh.delete(f.get('refresh_token') ?? '')) return send(400, { error: 'invalid_grant', error_description: 'The refresh token is invalid.' });
        const a = secret('acces');
        const r = secret('renouvellement');
        access.add(a);
        refresh.add(r);
        return send(200, { token_type: 'Bearer', expires_in: sim.expiresIn, access_token: a, refresh_token: r, ...(sim.scope ? { scope: sim.scope } : {}) });
      }
      if (!req.headers.authorization) return send(401, { status: 'ERROR_UNAUTHENTICATED' });
      // Relevé sur GLPI 11.0.14 : un jeton inconnu reçoit 400, pas 401.
      if (sim.refuseAll || !access.has(req.headers.authorization.replace(/^Bearer /, ''))) return send(400, { status: 'ERROR_INVALID_PARAMETER', title: 'Invalid OAuth token', detail: 'The JWT string must have two dots' });
      const list = (rows: unknown[]) => {
        const start = Number(u.searchParams.get('start') ?? 0);
        const limit = Number(u.searchParams.get('limit') ?? 100);
        send(start + limit < rows.length ? 206 : 200, rows.slice(start, start + limit), { 'content-range': `${start}-${Math.max(0, start + limit - 1)}/${rows.length}` });
      };
      const project = /^\/glpi\/api\.php\/v2\.3\/Project\/(\d+)\/Ticket$/.exec(u.pathname);
      if (project && !sim.old) return list(sim.tickets.filter((t) => t.projects.includes(Number(project[1]))).map((t) => ({ id: 9000 + t.id, project: { id: Number(project[1]), name: 'Projet' }, itemtype: 'Ticket', items_id: t.id })));
      const ids = /^id=in=\(([\d,]+)\)$/.exec(u.searchParams.get('filter') ?? '');
      if (u.pathname === '/glpi/api.php/v2.3/Assistance/Ticket' && ids) {
        const wanted = new Set(ids[1]!.split(',').map(Number));
        return list(
          sim.tickets.filter((t) => wanted.has(t.id)).map((t) => ({
            id: t.id, name: t.name, content: 'Texte libre du ticket.', is_deleted: t.deleted ?? false, type: 2, priority: 4, urgency: 3, status: { id: t.status, name: 'Nom affiché' },
            category: { id: 3, name: 'Wifi' }, entity: { id: 0, name: 'Maison', completename: 'Entité racine > Maison' }, date: '2026-11-02T09:15:00+01:00', date_mod: '2026-12-01T10:00:00+01:00',
            resolution_date: '2026-12-20T18:00:00+01:00', date_solve: null, date_close: null, team: [{ id: 5, name: 'Camille Durand', role: 'requester' }],
          })),
        );
      }
      return send(404, { status: 'ERROR_ITEM_NOT_FOUND' });
    });
  });
  const sim: SimulatedGlpi11 = {
    url: '', tickets: [], log: [], issued: [], expiresIn: 3600, old: false, scope: '', refuseAll: false,
    revoke: () => refresh.clear(),
    forgetAccess: () => access.clear(),
    async approve(authorizationUrl, deny = false) {
      const u = new URL(authorizationUrl);
      const q = u.searchParams;
      if (`${u.origin}${u.pathname}` !== `${sim.url}/api.php/authorize` || q.get('client_id') !== GLPI_CLIENT || q.get('response_type') !== 'code' || q.get('scope') !== 'api' || q.get('code_challenge_method') !== 'S256') throw new Error(`Demande inattendue : ${authorizationUrl}`);
      const redirect = q.get('redirect_uri') ?? '';
      if (withoutPort(redirect) !== GLPI_REDIRECT) throw new Error(`Adresse de retour non déclarée : ${redirect}`);
      const back = new URL(redirect);
      back.searchParams.set('state', q.get('state') ?? '');
      if (deny) back.searchParams.set('error', 'access_denied');
      else {
        const code = secret('code');
        codes.set(code, { challenge: q.get('code_challenge') ?? '', redirect });
        back.searchParams.set('code', code);
      }
      return fetch(back);
    },
    reset() {
      sim.tickets.length = 0;
      sim.log.length = 0;
      sim.issued.length = 0;
      codes.clear();
      access.clear();
      refresh.clear();
      Object.assign(sim, { expiresIn: 3600, old: false, scope: '', refuseAll: false });
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/glpi`;
  return sim;
}
