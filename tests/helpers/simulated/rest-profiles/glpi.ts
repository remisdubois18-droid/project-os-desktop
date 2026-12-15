/**
 * Profil simulé **GLPI** (US-042, D-347 ; CF-FINALISATION E7-1) : un serveur local (127.0.0.1, aucune clé réelle) qui
 * répond comme l'API historique de GLPI 10 à 12, **écrit d'après la lecture du code de GLPI** (aucune ligne copiée) :
 * `src/Glpi/Api/API.php` (`initSession`, `searchItems`, `returnError`), `APIRest.php` (Content-Range, 206).
 *
 * - `GET <racine>/apirest.php/initSession/` : `Authorization: user_token <clé>` ; `App-Token` exigé si `appToken` est réglé
 *   (absent → 400 `ERROR_APP_TOKEN_PARAMETERS_MISSING`, faux → 400 `ERROR_WRONG_APP_TOKEN_PARAMETER`) ; connexion par
 *   jeton désactivable (400 `ERROR_LOGIN_WITH_TOKEN_DISABLED`) ; clé inconnue → 401 `ERROR_GLPI_LOGIN_USER_TOKEN` ; API
 *   désactivable (400 `["ERROR", "API disabled"]`) ; réponse `{ session_token }`.
 * - `GET <racine>/apirest.php/search/Ticket/` : `Session-Token` exigé (absent → 401 `ERROR_SESSION_TOKEN_MISSING`, inconnu
 *   → 401 `ERROR_SESSION_TOKEN_INVALID`) ; critère 450 « égal à » un projet ; `forcedisplay` ; `range=<début>-<fin>`
 *   (défaut 0-19) plafonné à `listLimitMax` lignes ; réponse `{ totalcount, count, sort, order, data }`, `data` **absente**
 *   s'il n'y a aucun ticket ; `Content-Range: <début>-<fin>/<total>` seulement si le total est positif ; 206 si la page ne
 *   couvre pas tout ; début au-delà du total → 400 `ERROR_RANGE_EXCEED_TOTAL`. Critère 450 refusé en mode « 9.5 »
 *   (400 `["ERROR", "Bad field ID in search criteria"]`).
 * - `GET <racine>/apirest.php/killSession/` : ferme la session (compteur des sessions ouvertes).
 * Chaque requête est **enregistrée** (méthode, chemin et requête, en-têtes).
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export const GLPI_USER_TOKEN = 'jetonapiGLPIessai5150abc';
export const GLPI_APP_TOKEN = 'jetonappliGLPIessai7788';

export interface GlpiTicket {
  id: number;
  name: string;
  status: number;
  priority: number;
  urgency: number;
  type: number;
  category: string | null;
  date: string;
  timeToResolve: string | null;
  solveDate: string | null;
  closeDate: string | null;
  dateMod: string;
  entity: string;
  /** Projets GLPI liés (lien Itil_Project). */
  projects: number[];
  /** Champs de personnes et texte libre : présents dans GLPI, jamais demandés par le descripteur. */
  requester: string;
  content: string;
}

/** `n` tickets du projet `project`, numéros `from` à `from + n - 1`. */
export function glpiTickets(n: number, from = 1, project = 12, status = 2): GlpiTicket[] {
  return Array.from({ length: n }, (_, i) => {
    const id = from + i;
    return {
      id,
      name: `Ticket ${id}`,
      status,
      priority: 4,
      urgency: 3,
      type: 2,
      category: 'Réseau > Wifi',
      date: '2026-11-02 09:15:00',
      timeToResolve: '2026-12-20 18:00:00',
      solveDate: null,
      closeDate: null,
      dateMod: '2026-12-01 10:00:00',
      entity: 'Entité racine > Structure',
      projects: [project],
      requester: 'Camille Durand',
      content: 'Texte libre du ticket.',
    };
  });
}

export interface GlpiLogEntry {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
}

export interface SimulatedGlpi {
  /** Origine (`http://127.0.0.1:<port>`). */
  origin: string;
  /** Racine de GLPI saisie par la personne (`<origine>/glpi`, sans « / » final). */
  url: string;
  tickets: GlpiTicket[];
  log: GlpiLogEntry[];
  /** Sessions ouvertes et non fermées. */
  openSessions: Set<string>;
  /** Sessions ouvertes depuis le dernier `reset` (compte). */
  sessionsOpened: number;
  apiEnabled: boolean;
  tokenLoginEnabled: boolean;
  /** Clé reconnue. */
  userToken: string;
  /** Jeton d'application exigé ; `null` : aucun. */
  appToken: string | null;
  /** Plafond de lignes d'une page (réglage `list_limit_max`). */
  listLimitMax: number;
  /** Mode GLPI 9.5 : le critère 450 n'existe pas. */
  legacy95: boolean;
  /** Réponses imposées à la recherche, consommées une à une. */
  searchRespond: { status: number; body: unknown }[];
  /** Jeton de session rendu ; `undefined` : jeton tiré au hasard. */
  sessionTokenOverride: unknown;
  /** Nombre de lignes rendues en moins (page tronquée), 0 par défaut. */
  truncate: number;
  reset(): void;
  close(): Promise<void>;
}

const BASE = '/glpi/apirest.php';

export async function startSimulatedGlpi(): Promise<SimulatedGlpi> {
  const sim = {
    origin: '',
    url: '',
    tickets: [] as GlpiTicket[],
    log: [] as GlpiLogEntry[],
    openSessions: new Set<string>(),
    sessionsOpened: 0,
    apiEnabled: true,
    tokenLoginEnabled: true,
    userToken: GLPI_USER_TOKEN,
    appToken: null as string | null,
    listLimitMax: 50,
    legacy95: false,
    searchRespond: [] as { status: number; body: unknown }[],
    sessionTokenOverride: undefined as unknown,
    truncate: 0,
  } as SimulatedGlpi;
  let counter = 0;
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=UTF-8', ...headers });
      res.end(JSON.stringify(body));
    };
    const error = (status: number, code: string, message: string) => send(status, [code, message]);
    if (req.method !== 'GET' || !u.pathname.startsWith(`${BASE}/`)) return send(404, ['ERROR_RESOURCE_NOT_FOUND_NOR_COMMONDBTM', 'resource not found']);
    if (!sim.apiEnabled) return error(400, 'ERROR', 'API disabled');
    const app = req.headers['app-token'];
    if (sim.appToken !== null) {
      if (app === undefined) return error(400, 'ERROR_APP_TOKEN_PARAMETERS_MISSING', 'missing parameter app_token');
      if (app !== sim.appToken) return error(400, 'ERROR_WRONG_APP_TOKEN_PARAMETER', 'parameter app_token seems wrong');
    }
    const resource = u.pathname.slice(BASE.length);
    if (resource === '/initSession/' || resource === '/initSession') {
      const auth = req.headers.authorization ?? '';
      const m = /^user_token (.+)$/.exec(auth);
      if (!m) return error(400, 'ERROR_LOGIN_PARAMETERS_MISSING', 'parameter user_token is missing');
      if (!sim.tokenLoginEnabled) return error(400, 'ERROR_LOGIN_WITH_TOKEN_DISABLED', 'usage of initSession resource with user token is disabled');
      if (m[1] !== sim.userToken) return error(401, 'ERROR_GLPI_LOGIN_USER_TOKEN', 'parameter user_token seems invalid');
      counter++;
      const token = `sess${counter}x${Math.random().toString(36).slice(2, 14)}`;
      sim.openSessions.add(token);
      sim.sessionsOpened++;
      return send(200, { session_token: sim.sessionTokenOverride === undefined ? token : sim.sessionTokenOverride });
    }
    const session = req.headers['session-token'];
    if (session === undefined) return error(401, 'ERROR_SESSION_TOKEN_MISSING', 'parameter session_token is missing or empty');
    if (typeof session !== 'string' || !sim.openSessions.has(session)) return error(401, 'ERROR_SESSION_TOKEN_INVALID', 'session_token seems invalid');
    if (resource === '/killSession/' || resource === '/killSession') {
      sim.openSessions.delete(session);
      return send(200, true);
    }
    if (resource !== '/search/Ticket/' && resource !== '/search/Ticket') return send(400, ['ERROR_RESOURCE_NOT_FOUND_NOR_COMMONDBTM', 'resource not found']);
    const imposed = sim.searchRespond.shift();
    if (imposed) return send(imposed.status, imposed.body);
    const q = u.searchParams;
    const field = q.get('criteria[0][field]');
    if (field !== null && sim.legacy95 && field === '450') return error(400, 'ERROR', 'Bad field ID in search criteria');
    let list = [...sim.tickets];
    if (field === '450' && q.get('criteria[0][searchtype]') === 'equals') list = list.filter((t) => t.projects.includes(Number(q.get('criteria[0][value]'))));
    list.sort((a, b) => a.id - b.id);
    const range = q.get('range') ?? '0-19';
    const rm = /^(\d+)-(\d+)$/.exec(range);
    if (!rm) return error(400, 'ERROR', 'range must be in format : [start-end] with integers');
    const start = Number(rm[1]);
    let end = Number(rm[2]);
    const limit = Math.min(end - start + 1, sim.listLimitMax);
    const total = list.length;
    if (start > total) return error(400, 'ERROR_RANGE_EXCEED_TOTAL', `Provided range exceed total count of data: ${total}`);
    const rows = list.slice(start, start + limit);
    if (sim.truncate > 0) rows.splice(rows.length - sim.truncate, sim.truncate);
    if (end > total - 1) end = total - 1;
    const display = new Set<string>();
    for (const [k, v] of q) if (/^forcedisplay\[\d+\]$/.test(k)) display.add(v);
    // Colonnes par défaut de l'affichage de la personne (titre, numéro, demandeur) + colonnes demandées.
    for (const c of ['1', '2', '4']) display.add(c);
    const value = (t: GlpiTicket, c: string): unknown =>
      ({ '1': t.name, '2': t.id, '3': t.priority, '4': t.requester, '7': t.category, '10': t.urgency, '12': t.status, '14': t.type, '15': t.date, '16': t.closeDate, '17': t.solveDate, '18': t.timeToResolve, '19': t.dateMod, '21': t.content, '80': t.entity })[c] ?? null;
    const body: Record<string, unknown> = { totalcount: total, count: rows.length, sort: [2], order: ['ASC'] };
    if (rows.length > 0) body.data = rows.map((t) => Object.fromEntries([...display].map((c) => [c, value(t, c)])));
    const headers: Record<string, string> = { 'accept-range': 'Ticket 1000' };
    if (total > 0) headers['content-range'] = `${start}-${end}/${total}`;
    return send(rows.length >= total ? 200 : 206, body, headers);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.url = `${sim.origin}/glpi`;
  sim.reset = () => {
    sim.tickets.length = 0;
    sim.log.length = 0;
    sim.openSessions.clear();
    sim.sessionsOpened = 0;
    sim.apiEnabled = true;
    sim.tokenLoginEnabled = true;
    sim.userToken = GLPI_USER_TOKEN;
    sim.appToken = null;
    sim.listLimitMax = 50;
    sim.legacy95 = false;
    sim.searchRespond.length = 0;
    sim.sessionTokenOverride = undefined;
    sim.truncate = 0;
  };
  sim.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return sim;
}
