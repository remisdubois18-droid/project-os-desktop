/**
 * Profil simulé **Jira Cloud** (fiche CONN-JT, UC-39) : un serveur local (127.0.0.1, aucun compte ni jeton réel) qui répond
 * comme la recherche de tickets de l'API REST v3 de Jira Cloud, telle qu'on la connaît sans avoir pu ouvrir la documentation
 * d'Atlassian depuis la session (accès web refusé, 2026-11-18 ; seuls des extraits de recherche et de forums ont été lus) :
 *
 * - `GET /rest/api/3/search/jql?jql=…&fields=…&maxResults=…[&nextPageToken=…]` ; réponse
 *   `{ issues: [{ id, key, self, fields }], nextPageToken?, isLast }` : `nextPageToken` absent sur la dernière page ;
 * - `fields` : seuls les champs demandés sont rendus ; sans `fields`, le ticket ne porte que `id` (comportement rapporté
 *   par des extraits de documentation de tiers, [H]) ;
 * - `maxResults` : 50 par défaut, plafonné à 100 ici ([H] : la borne réelle dépend des champs demandés) ;
 * - JQL **bornée** exigée : une requête sans restriction avant `ORDER BY` est refusée (400, `errorMessages`) [H : règle
 *   rapportée par des extraits, non lue à la source] ; clauses comprises ici : `project = CLE` (guillemets permis) et
 *   `created >= "AAAA-MM-JJ"`, reliées par `AND` ; depuis CONN-JT2, aussi `status = "<nom>"` et la forme
 *   `project = "CLE" AND (<clauses reliées par AND>)` qu'envoie le descripteur « requête JQL ajoutée au projet » ; toute
 *   autre clause : 400 (le simulateur ne prétend pas lire tout JQL) ;
 * - authentification **Basic** `adresse électronique:jeton d'API` seulement ; tout autre en-tête `Authorization` (dont
 *   `Bearer`), ou aucun : 401 ;
 * - `X-RateLimit-*` jamais envoyés ; `Retry-After` et 429 seulement sur demande du test (`limitNext`).
 *
 * Il **enregistre chaque requête**. Les noms de statut, de type et de priorité sont ceux que le test donne (ceux d'un site
 * sont modifiables par son administrateur) ; seule la catégorie de statut (`new`, `indeterminate`, `done`) est fixée par Jira.
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface JiraUser { accountId: string; displayName: string }
export interface JiraStatus { id: string; name: string; statusCategory: { id: number; key: 'new' | 'indeterminate' | 'done'; name: string } }
export interface JiraIssue {
  id: string;
  key: string;
  fields: {
    summary: string;
    description: unknown;
    status: JiraStatus;
    issuetype: { id: string; name: string };
    priority: { id: string; name: string } | null;
    reporter: JiraUser | null;
    assignee: JiraUser | null;
    project: { id: string; key: string; name: string };
    labels: string[];
    duedate: string | null;
    created: string;
    updated: string;
  };
}

export const JIRA_EMAIL = 'recette.fictive@example.test';
export const JIRA_TOKEN = 'ATATT-jeton-jira-essai-5150';
/** Statuts d'un site fictif : noms volontairement différents de ceux d'un site par défaut. */
export const JIRA_OPEN: JiraStatus = { id: '10001', name: 'À étudier', statusCategory: { id: 2, key: 'new', name: 'To Do' } };
export const JIRA_DONE: JiraStatus = { id: '10003', name: 'Livré', statusCategory: { id: 3, key: 'done', name: 'Done' } };

/** `n` tickets du projet `project`, numéros `from` à `from + n - 1` ; le deuxième sans responsable ni priorité. */
export function jiraIssues(n: number, from = 1, status: JiraStatus = JIRA_OPEN, project = 'INTRA'): JiraIssue[] {
  return Array.from({ length: n }, (_, i) => {
    const num = from + i;
    return {
      id: String(20000 + num + (project === 'INTRA' ? 0 : 50000)),
      key: `${project}-${num}`,
      fields: {
        summary: `Ticket ${num}`,
        description: { type: 'doc', version: 1, content: [] },
        status: structuredClone(status),
        issuetype: { id: '10002', name: 'Tâche' },
        priority: i === 1 ? null : { id: '3', name: 'Moyenne' },
        reporter: { accountId: 'a-1', displayName: 'Alice Martin' },
        assignee: i === 1 ? null : { accountId: 'a-2', displayName: 'Bruno Petit' },
        project: { id: project === 'INTRA' ? '10000' : '10100', key: project, name: project === 'INTRA' ? 'Intranet' : 'Autre' },
        labels: i === 0 ? ['web', 'urgent'] : [],
        duedate: '2026-11-15',
        created: '2026-10-01T08:00:00.000+0200',
        updated: '2026-10-05T09:30:00.000+0200',
      },
    };
  });
}

export interface JiraLogEntry { method: string; path: string; headers: IncomingHttpHeaders }

export interface SimulatedJira {
  /** Adresse du site (`http://127.0.0.1:<port>`, sans « / » final). */
  url: string;
  issues: JiraIssue[];
  log: JiraLogEntry[];
  /** Prochaine réponse : 429 avec `Retry-After` (secondes), puis normal. */
  limitNext: number | null;
  reset(): void;
  close(): Promise<void>;
}

type Clause = { kind: 'project'; key: string } | { kind: 'created'; from: string } | { kind: 'status'; name: string };

/** JQL comprise par le simulateur, ou motif du refus (400). */
function parseJql(jql: string): Clause[] | string {
  const [where] = jql.split(/\s+ORDER\s+BY\s+/i);
  const text = (where ?? '').trim();
  if (text === '' || /^ORDER\s+BY/i.test(text)) return 'Unbounded JQL queries are not allowed here. Please add a search restriction to your query.';
  const clauses: Clause[] = [];
  // `project = "CLE" AND (<clauses>)` : le groupe entre parenthèses est lu comme une suite de clauses reliées par `AND`.
  const grouped = /^(project\s*=\s*"?[A-Z][A-Z0-9_]{0,9}"?)\s+AND\s+\(([^()]*)\)$/i.exec(text);
  for (const part of (grouped ? `${grouped[1]} AND ${grouped[2]}` : text).split(/\s+AND\s+/i)) {
    const p = /^project\s*=\s*"?([A-Z][A-Z0-9_]{0,9})"?$/i.exec(part.trim());
    if (p) {
      clauses.push({ kind: 'project', key: p[1]!.toUpperCase() });
      continue;
    }
    const c = /^created\s*>=\s*"(\d{4}-\d{2}-\d{2})"$/i.exec(part.trim());
    if (c) {
      clauses.push({ kind: 'created', from: c[1]! });
      continue;
    }
    const s = /^status\s*=\s*"([^"]+)"$/i.exec(part.trim());
    if (s) {
      clauses.push({ kind: 'status', name: s[1]! });
      continue;
    }
    return `Error in the JQL Query: clause not understood by the simulated site (${part.trim()}).`;
  }
  return clauses;
}

function pick(issue: JiraIssue, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { id: issue.id, key: issue.key, self: `/rest/api/3/issue/${issue.id}` };
  if (fields.length === 0) return { id: issue.id };
  const f: Record<string, unknown> = {};
  for (const name of fields) if (name in issue.fields) f[name] = (issue.fields as Record<string, unknown>)[name];
  out.fields = f;
  return out;
}

export async function startSimulatedJira(): Promise<SimulatedJira> {
  const sim: SimulatedJira = { url: '', issues: [], log: [], limitNext: null, reset: () => undefined, close: async () => undefined };
  const expected = `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`, 'utf8').toString('base64')}`;
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'application/json;charset=UTF-8', ...headers });
      res.end(JSON.stringify(body));
    };
    if (u.pathname !== '/rest/api/3/search/jql' || req.method !== 'GET') return send(404, { errorMessages: ['Not Found'] });
    if (req.headers.authorization !== expected) return send(401, { errorMessages: ['Client must be authenticated to access this resource.'] }, { 'www-authenticate': 'Basic realm="protected-area"' });
    if (sim.limitNext !== null) {
      const s = sim.limitNext;
      sim.limitNext = null;
      return send(429, { errorMessages: ['Rate limit exceeded.'] }, { 'retry-after': String(s) });
    }
    const clauses = parseJql(u.searchParams.get('jql') ?? '');
    if (typeof clauses === 'string') return send(400, { errorMessages: [clauses], warningMessages: [] });
    const fields = (u.searchParams.get('fields') ?? '').split(',').map((s) => s.trim()).filter((s) => s !== '');
    const max = Math.min(100, Math.max(1, Number(u.searchParams.get('maxResults') ?? '50') || 50));
    const token = u.searchParams.get('nextPageToken');
    const start = token === null ? 0 : Number(/^p(\d+)$/.exec(token)?.[1] ?? NaN);
    if (!Number.isInteger(start)) return send(400, { errorMessages: ['Invalid nextPageToken.'] });
    const matching = sim.issues
      .filter((i) => clauses.every((c) => (c.kind === 'project' ? i.fields.project.key === c.key : c.kind === 'status' ? i.fields.status.name === c.name : i.fields.created.slice(0, 10) >= c.from)))
      .sort((a, b) => Number(a.id) - Number(b.id));
    const page = matching.slice(start, start + max);
    const isLast = start + max >= matching.length;
    send(200, { issues: page.map((i) => pick(i, fields)), ...(isLast ? {} : { nextPageToken: `p${start + max}` }), isLast });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.reset = () => {
    sim.issues.length = 0;
    sim.log.length = 0;
    sim.limitNext = null;
  };
  sim.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return sim;
}
