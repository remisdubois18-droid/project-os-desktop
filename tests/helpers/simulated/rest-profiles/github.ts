/**
 * Profil simulé **GitHub** (CF-FINALISATION T3, UC-39) : un serveur local (127.0.0.1, aucun jeton réel, aucun appel à
 * github.com) qui répond comme l'API REST de GitHub d'après sa documentation publique (« List repository issues »,
 * « Using pagination in the REST API », « Rate limits for the REST API », « Authenticating to the REST API ») :
 *
 * - `GET <préfixe>/repos/:owner/:repo/issues` : préfixe vide (github.com, `https://api.github.com`) ou `/api/v3` (GitHub
 *   Enterprise Server, `https://<instance>/api/v3`) ; réponse = **tableau JSON à la racine** ;
 * - la liste mêle **tickets et demandes de fusion** (une demande de fusion porte une clé `pull_request`) ;
 * - pagination `page` et `per_page` (30 par défaut, 100 au plus), en-tête `Link` (`next`, `last`, `first`, `prev`) dont
 *   l'adresse suivante est de la forme **`<préfixe>/repositories/<id>/issues?…`** (chemin différent de la première page) ;
 *   ce chemin est servi aussi ;
 * - filtre `state` (`open` par défaut, `closed`, `all`) ;
 * - jeton lu dans `Authorization` (`Bearer` ou `token`) seulement ; 401 si absent ou inconnu, 404 si le dépôt est inconnu ;
 *   `User-Agent` exigé (403 sinon, comme GitHub) ;
 * - réglages d'essai : `redirectTo` (301 vers une autre adresse, comme un dépôt renommé) et `nextOrigin` (adresse suivante
 *   sur une autre origine).
 *
 * Il **enregistre chaque requête** (méthode, chemin, en-têtes). Aucun nom d'étiquette ni d'état n'est imposé par le profil.
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface GithubUser { login: string; id: number }
export interface GithubIssue {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  state_reason: string | null;
  user: GithubUser;
  assignee: GithubUser | null;
  assignees: GithubUser[];
  labels: { id: number; name: string; color: string }[];
  milestone: { number: number; title: string; due_on: string | null } | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  html_url: string;
  pull_request?: { url: string; html_url: string; merged_at: string | null };
}

export const GITHUB_TOKEN = 'ghp_jetonGithubEssai0000000000000000005150';
export const GITHUB_OWNER = 'societe-exemple';
export const GITHUB_REPO = 'intranet.portail';
export const GITHUB_REPO_ID = 777001;
const ALICE: GithubUser = { login: 'alice-m', id: 3 };
const BRUNO: GithubUser = { login: 'bruno-p', id: 9 };

/** `n` tickets, numéros `from` à `from + n - 1`, le deuxième sans responsable ; `pr` : demandes de fusion à la place. */
export function githubIssues(n: number, from = 1, opts: { state?: 'open' | 'closed'; pr?: boolean } = {}): GithubIssue[] {
  const state = opts.state ?? 'open';
  return Array.from({ length: n }, (_, i) => {
    const number = from + i;
    const issue: GithubIssue = {
      id: 50_000 + number,
      number,
      title: opts.pr ? `Demande de fusion ${number}` : `Ticket ${number}`,
      body: 'Texte du ticket.',
      state,
      state_reason: state === 'closed' ? 'completed' : null,
      user: ALICE,
      assignee: i === 1 ? null : BRUNO,
      assignees: i === 1 ? [] : [BRUNO],
      labels: [{ id: 1, name: 'interface', color: 'ededed' }, { id: 2, name: 'urgent', color: 'ff0000' }],
      milestone: { number: 1, title: 'Version 1', due_on: '2026-11-15T07:00:00Z' },
      created_at: `2026-10-01T08:${String(number % 60).padStart(2, '0')}:${String(Math.floor(number / 60) % 60).padStart(2, '0')}Z`,
      updated_at: '2026-10-05T09:30:00Z',
      closed_at: state === 'closed' ? '2026-10-06T10:00:00Z' : null,
      html_url: `https://github.exemple/${GITHUB_OWNER}/${GITHUB_REPO}/${opts.pr ? 'pull' : 'issues'}/${number}`,
    };
    if (opts.pr) issue.pull_request = { url: `https://api.github.exemple/repos/${GITHUB_OWNER}/${GITHUB_REPO}/pulls/${number}`, html_url: issue.html_url, merged_at: null };
    return issue;
  });
}

export interface GithubLogEntry { method: string; path: string; headers: IncomingHttpHeaders }

export interface SimulatedGithub {
  /** Adresse du serveur (`http://127.0.0.1:<port>`, sans « / » final). */
  url: string;
  /** Racine de l'API à saisir comme adresse de base : `url` (github.com) ou `url + '/api/v3'` (Enterprise Server). */
  apiUrl: string;
  issues: GithubIssue[];
  log: GithubLogEntry[];
  /** Jeton reconnu ; `null` : aucun. */
  token: string | null;
  /** Adresse d'une redirection 301 rendue à toute requête (dépôt renommé ou déplacé) ; `null` : aucune. */
  redirectTo: string | null;
  /** Origine de l'adresse suivante de l'en-tête `Link` (une autre origine pour l'essai) ; `null` : la sienne. */
  nextOrigin: string | null;
  reset(): void;
  close(): Promise<void>;
}

/** `enterprise` : l'API est servie sous `/api/v3` (GitHub Enterprise Server) ; sinon à la racine (github.com). */
export async function startSimulatedGithub(opts: { enterprise?: boolean } = {}): Promise<SimulatedGithub> {
  const prefix = opts.enterprise ? '/api/v3' : '';
  const sim: SimulatedGithub = { url: '', apiUrl: '', issues: [], log: [], token: GITHUB_TOKEN, redirectTo: null, nextOrigin: null, reset: () => undefined, close: async () => undefined };
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
      res.end(JSON.stringify(body));
    };
    if (sim.redirectTo !== null) return send(301, { message: 'Moved Permanently', url: sim.redirectTo }, { location: sim.redirectTo });
    if (!req.headers['user-agent']) return send(403, { message: 'Request forbidden by administrative rules. Please make sure your request has a User-Agent header.' });
    const byName = new RegExp(`^${prefix}/repos/([^/]+)/([^/]+)/issues$`).exec(u.pathname);
    const byId = new RegExp(`^${prefix}/repositories/(\\d+)/issues$`).exec(u.pathname);
    if ((!byName && !byId) || req.method !== 'GET') return send(404, { message: 'Not Found', documentation_url: 'https://docs.github.com/rest' });
    const auth = req.headers.authorization ?? '';
    const supplied = /^(?:Bearer|token) (.+)$/.exec(auth)?.[1];
    if (sim.token === null || supplied !== sim.token) return send(401, { message: 'Bad credentials', documentation_url: 'https://docs.github.com/rest' });
    const known = byName ? decodeURIComponent(byName[1]!) === GITHUB_OWNER && decodeURIComponent(byName[2]!) === GITHUB_REPO : Number(byId![1]) === GITHUB_REPO_ID;
    if (!known) return send(404, { message: 'Not Found', documentation_url: 'https://docs.github.com/rest' });
    const page = Math.max(1, Number(u.searchParams.get('page') ?? '1') || 1);
    const perPage = Math.min(100, Math.max(1, Number(u.searchParams.get('per_page') ?? '30') || 30));
    const state = u.searchParams.get('state') ?? 'open';
    const asc = (u.searchParams.get('direction') ?? 'desc') === 'asc';
    const matching = sim.issues
      .filter((i) => state === 'all' || i.state === state)
      .sort((a, b) => (asc ? 1 : -1) * (a.created_at.localeCompare(b.created_at) || a.number - b.number));
    const lastPage = Math.max(1, Math.ceil(matching.length / perPage));
    const href = (p: number) => {
      const q = new URLSearchParams(u.searchParams);
      q.set('page', String(p));
      return `${sim.nextOrigin ?? sim.url}${prefix}/repositories/${GITHUB_REPO_ID}/issues?${q.toString()}`;
    };
    const links = [
      ...(page > 1 ? [`<${href(page - 1)}>; rel="prev"`] : []),
      ...(page < lastPage ? [`<${href(page + 1)}>; rel="next"`, `<${href(lastPage)}>; rel="last"`] : []),
      ...(page > 1 ? [`<${href(1)}>; rel="first"`] : []),
    ];
    send(200, matching.slice((page - 1) * perPage, page * perPage), {
      ...(links.length ? { link: links.join(', ') } : {}),
      'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': '4990', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600), 'x-ratelimit-resource': 'core',
      'x-github-api-version-selected': '2022-11-28',
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.apiUrl = `${sim.url}${prefix}`;
  sim.reset = () => {
    sim.issues.length = 0;
    sim.log.length = 0;
    sim.token = GITHUB_TOKEN;
    sim.redirectTo = null;
    sim.nextOrigin = null;
  };
  sim.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return sim;
}
