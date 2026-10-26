/**
 * Profil simulé **GitLab auto-hébergé** (fiche CONN-S3a, UC-39) : un serveur local (127.0.0.1, aucun jeton réel) qui répond
 * comme le code de GitLab lu à l'étape 0 (dépôt gitlabhq/gitlabhq, branche `master`, 2026-10-26 : `lib/api/issues.rb`,
 * `lib/gitlab/pagination/offset_header_builder.rb`, `config/initializers/kaminari_config.rb`, `lib/api/entities/issue_basic.rb`,
 * `lib/gitlab/auth/auth_finders.rb`) :
 * `GET /api/v4/projects/:id/issues` (`:id` = numéro ou chemin encodé `groupe%2Fprojet`), réponse = **tableau JSON à la
 * racine**, pagination par décalage (`page`, `per_page` : 20 par défaut, 100 au plus) avec en-têtes `X-Next-Page` (vide sur
 * la dernière page), `X-Page`, `X-Per-Page`, `X-Total`, `X-Total-Pages` et `Link`, filtre `state` (`opened`, `closed`, `all`
 * par défaut), jeton lu dans l'en-tête `PRIVATE-TOKEN` seulement (jamais `?private_token=`), 401 si le jeton est inconnu ou
 * absent, 403 si le compte n'a pas accès au projet. Il **enregistre chaque requête**. Les noms d'étiquettes sont ceux que le
 * test donne.
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface GitlabUser { id: number; username: string; name: string; state: string }
export interface GitlabIssue {
  id: number;
  iid: number;
  project_id: number;
  title: string;
  description: string;
  state: 'opened' | 'closed';
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  labels: string[];
  milestone: { id: number; title: string } | null;
  author: GitlabUser;
  assignees: GitlabUser[];
  assignee: GitlabUser | null;
  start_date: string | null;
  due_date: string | null;
  confidential: boolean;
  web_url: string;
}

export const GITLAB_TOKEN = 'glpat-jeton-gitlab-essai-5150';
export const GITLAB_PROJECT_ID = 42;
export const GITLAB_PROJECT_PATH = 'groupe/projet';
const ALICE: GitlabUser = { id: 3, username: 'alice', name: 'Alice Martin', state: 'active' };
const BRUNO: GitlabUser = { id: 9, username: 'bruno', name: 'Bruno Petit', state: 'active' };

/** `n` tickets, `iid` `from` à `from + n - 1` (`id` global distinct de `iid`), le deuxième sans assigné. */
export function gitlabIssues(n: number, from = 1, state: 'opened' | 'closed' = 'opened'): GitlabIssue[] {
  return Array.from({ length: n }, (_, i) => {
    const iid = from + i;
    return {
      id: 9000 + iid,
      iid,
      project_id: GITLAB_PROJECT_ID,
      title: `Ticket ${iid}`,
      description: 'Texte du ticket.',
      state,
      created_at: `2026-10-01T08:${String(iid % 60).padStart(2, '0')}:00.000Z`,
      updated_at: '2026-10-05T09:30:00.000Z',
      closed_at: state === 'closed' ? '2026-10-06T10:00:00.000Z' : null,
      labels: ['frontend', 'urgent'],
      milestone: { id: 1, title: 'Jalon 1' },
      author: ALICE,
      assignees: i === 1 ? [] : [BRUNO],
      assignee: i === 1 ? null : BRUNO,
      start_date: '2026-10-01',
      due_date: '2026-11-15',
      confidential: false,
      web_url: `http://gitlab.exemple/groupe/projet/-/issues/${iid}`,
    };
  });
}

export interface GitlabLogEntry { method: string; path: string; headers: IncomingHttpHeaders }

export interface SimulatedGitlab {
  /** Adresse de l'instance (`http://127.0.0.1:<port>`, sans « / » final). */
  url: string;
  issues: GitlabIssue[];
  log: GitlabLogEntry[];
  /** Jeton reconnu ; `null` : aucun jeton n'est reconnu. */
  token: string | null;
  /** Vrai : le jeton est reconnu mais n'a pas accès au projet (403). */
  forbidden: boolean;
  reset(): void;
  close(): Promise<void>;
}

export async function startSimulatedGitlab(): Promise<SimulatedGitlab> {
  const sim: SimulatedGitlab = { url: '', issues: [], log: [], token: GITLAB_TOKEN, forbidden: false, reset: () => undefined, close: async () => undefined };
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(JSON.stringify(body));
    };
    const m = /^\/api\/v4\/projects\/([^/]+)\/issues$/.exec(u.pathname);
    if (!m || req.method !== 'GET') return send(404, { message: '404 Not Found' });
    const supplied = req.headers['private-token'];
    if (sim.token === null || supplied !== sim.token) return send(401, { message: '401 Unauthorized' }, { 'www-authenticate': 'Bearer realm="API"' });
    const project = decodeURIComponent(m[1]!);
    if (sim.forbidden || (project !== String(GITLAB_PROJECT_ID) && project !== GITLAB_PROJECT_PATH)) return send(sim.forbidden ? 403 : 404, { message: sim.forbidden ? '403 Forbidden' : '404 Project Not Found' });
    const page = Math.max(1, Number(u.searchParams.get('page') ?? '1') || 1);
    const perPage = Math.min(100, Math.max(1, Number(u.searchParams.get('per_page') ?? '20') || 20));
    const state = u.searchParams.get('state') ?? 'all';
    const matching = sim.issues.filter((i) => state === 'all' || i.state === state).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.iid - b.iid);
    const totalPages = Math.max(1, Math.ceil(matching.length / perPage));
    const next = page < totalPages ? page + 1 : null;
    const href = (p: number) => {
      const q = new URLSearchParams(u.searchParams);
      q.set('page', String(p));
      q.set('per_page', String(perPage));
      return `${sim.url}${u.pathname}?${q.toString()}`;
    };
    const link = [...(next ? [`<${href(next)}>; rel="next"`] : []), `<${href(1)}>; rel="first"`, `<${href(totalPages)}>; rel="last"`].join(', ');
    send(200, matching.slice((page - 1) * perPage, page * perPage), {
      'x-page': String(page), 'x-per-page': String(perPage), 'x-next-page': next ? String(next) : '', 'x-prev-page': page > 1 ? String(page - 1) : '',
      'x-total': String(matching.length), 'x-total-pages': String(totalPages), link,
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.reset = () => {
    sim.issues.length = 0;
    sim.log.length = 0;
    sim.token = GITLAB_TOKEN;
    sim.forbidden = false;
  };
  sim.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return sim;
}
