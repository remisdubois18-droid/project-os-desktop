/**
 * Profil simulé **Redmine** (fiche CONN-S2b, UC-39) : un serveur local (127.0.0.1, aucune clé réelle) qui répond comme le
 * code de Redmine lu à l'étape 0 (`issues_controller.rb`, `index.api.rsb`, `application_controller.rb`) :
 * `GET /issues.json`, réponse `{ issues, total_count, offset, limit }`, `offset` ≥ 0, `limit` plafonné à 100 (25 par défaut),
 * filtres courts `status_id` (`o` ouvertes par défaut, `c`, `*`) et `project_id`, clé d'API lue dans l'en-tête
 * `X-Redmine-API-Key` seulement (jamais `Authorization`, jamais `?key=`), 401 si la clé est inconnue ou absente, 403 si
 * l'API REST n'est pas activée par l'administrateur. Il **enregistre chaque requête**. Les noms de statut et de priorité
 * sont ceux que le test donne (ceux d'une installation sont modifiables par son administrateur).
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface RedmineIssue {
  id: number;
  project: { id: number; name: string };
  tracker: { id: number; name: string };
  status: { id: number; name: string; is_closed: boolean };
  priority: { id: number; name: string };
  author: { id: number; name: string };
  assigned_to?: { id: number; name: string };
  subject: string;
  description: string;
  start_date: string | null;
  due_date: string | null;
  done_ratio: number;
  created_on: string;
  updated_on: string;
  closed_on?: string;
}

export const REDMINE_API_KEY = 'cle-api-redmine-essai-5150';
/** Noms de statut d'une installation fictive : volontairement différents de ceux d'une installation par défaut. */
export const REDMINE_OPEN = { id: 1, name: 'À instruire', is_closed: false };
export const REDMINE_DONE = { id: 5, name: 'Clôturée', is_closed: true };

/** `n` demandes, identifiants `from` à `from + n - 1`, la première assignée, la deuxième sans assigné. */
export function redmineIssues(n: number, from = 1, status = REDMINE_OPEN): RedmineIssue[] {
  return Array.from({ length: n }, (_, i) => {
    const id = from + i;
    return {
      id,
      project: { id: 7, name: 'Intranet' },
      tracker: { id: 2, name: 'Évolution' },
      status: { ...status },
      priority: { id: 4, name: 'Haute' },
      author: { id: 3, name: 'Alice Martin' },
      ...(i === 1 ? {} : { assigned_to: { id: 9, name: 'Bruno Petit' } }),
      subject: `Demande ${id}`,
      description: 'Texte de la demande.',
      start_date: '2026-10-01',
      due_date: '2026-11-15',
      done_ratio: 30,
      created_on: '2026-10-01T08:00:00Z',
      updated_on: '2026-10-05T09:30:00Z',
    };
  });
}

export interface RedmineLogEntry {
  method: string;
  /** Chemin et requête, tels que reçus. */
  path: string;
  headers: IncomingHttpHeaders;
}

export interface SimulatedRedmine {
  /** Adresse de l'instance (`http://127.0.0.1:<port>`, sans « / » final). */
  url: string;
  issues: RedmineIssue[];
  log: RedmineLogEntry[];
  /** Réglage `rest_api_enabled` de l'instance : faux → 403 sur toute demande d'API. */
  restApiEnabled: boolean;
  /** Clé reconnue ; `null` : aucune clé n'est reconnue. */
  apiKey: string | null;
  reset(): void;
  close(): Promise<void>;
}

export async function startSimulatedRedmine(): Promise<SimulatedRedmine> {
  const sim: SimulatedRedmine = { url: '', issues: [], log: [], restApiEnabled: true, apiKey: REDMINE_API_KEY, reset: () => undefined, close: async () => undefined };
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(JSON.stringify(body));
    };
    if (u.pathname !== '/issues.json' || req.method !== 'GET') return send(404, { errors: ['Not Found'] });
    if (!sim.restApiEnabled) return send(403, { errors: ['Forbidden'] });
    const key = req.headers['x-redmine-api-key'];
    if (sim.apiKey === null || key !== sim.apiKey) return send(401, { errors: ['Unauthorized'] }, { 'www-authenticate': 'Basic realm="Redmine API"' });
    const offset = Math.max(0, Number(u.searchParams.get('offset') ?? '0') || 0);
    const limit = Math.min(100, Math.max(1, Number(u.searchParams.get('limit') ?? '25') || 25));
    const st = u.searchParams.get('status_id') ?? 'o';
    const project = u.searchParams.get('project_id');
    const matching = sim.issues
      .filter((i) => (st === '*' ? true : st === 'c' ? i.status.is_closed : st === 'o' ? !i.status.is_closed : String(i.status.id) === st))
      .filter((i) => project === null || String(i.project.id) === project)
      .sort((a, b) => a.id - b.id);
    send(200, { issues: matching.slice(offset, offset + limit), total_count: matching.length, offset, limit });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.reset = () => {
    sim.issues.length = 0;
    sim.log.length = 0;
    sim.restApiEnabled = true;
    sim.apiKey = REDMINE_API_KEY;
  };
  sim.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return sim;
}
