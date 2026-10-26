/**
 * Profil simulé **Azure DevOps Server** (fiche CONN-S3c-2, UC-39) : un serveur local (127.0.0.1, aucun PAT réel) écrit
 * d'après ce qui a été **lu** des clients publics de Microsoft le 2026-10-26 (jamais d'après le descripteur) :
 * - `azure-devops-rust-api` (`main`, `azure_devops_rust_api/src/wit/mod.rs`) : `GET {adresse}/{projet}/_apis/wit/reporting/workitemrevisions`,
 *   paramètres `fields`, `types`, `continuationToken`, `includeLatestOnly`, `$maxPageSize`, `api-version` ;
 * - `azure-devops-python-api` (`dev`, `v7_1` et `v7_0`) et `azure-devops-go-api` (`dev`, `v7`) : mêmes paramètres, projet facultatif,
 *   identifiant d'emplacement `f828fe59-dd87-495d-a17c-7a8d6211ca6c`, versions `7.0` (Python v7_0) et `7.1-preview.2` (Python v7_1, Go) ;
 * - réponse `{ values, continuationToken, isLastBatch, nextLink }` (`StreamedBatch`), un élément porte `id`, `rev` et `fields`.
 * **Hypothèses du simulateur, [N] à la source** (jamais lues, donc non affirmées pour un vrai serveur) : le jeton de reprise
 * est un repère de position ; à la dernière page le jeton peut rester présent (`tokenOnLastPage`) ; un `api-version`
 * hors de `supportedVersions` est refusé en 400 ; le PAT passe en Basic, l'identifiant étant sans effet ; la collection
 * (`/collection-essai`) est une adresse de fantaisie ; les champs rendus sont ceux demandés par `fields`. Il **enregistre
 * chaque requête**.
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export const AZURE_PAT = 'pat-azure-essai-7731';
export const AZURE_COLLECTION = '/collection-essai';
export const AZURE_PROJECT = 'Intranet';

export interface AzureRevision {
  id: number;
  rev: number;
  project: string;
  fields: Record<string, string | number>;
}

/** `n` éléments (révision 1), identifiants `from`…, types alternés ; le deuxième n'est assigné à personne. */
export function azureWorkItems(n: number, from = 1, state = 'Nouveau', project = AZURE_PROJECT): AzureRevision[] {
  return Array.from({ length: n }, (_, i) => {
    const id = from + i;
    return {
      id,
      rev: 1,
      project,
      fields: {
        'System.Id': id,
        'System.Rev': 1,
        'System.Title': `Élément ${id}`,
        'System.State': state,
        'System.WorkItemType': i % 2 === 0 ? 'Task' : 'Bug',
        ...(i === 1 ? {} : { 'System.AssignedTo': 'Bruno Petit <bruno@exemple.test>' }),
        'System.CreatedBy': 'Alice Martin <alice@exemple.test>',
        'System.Tags': 'web; intranet',
        'System.AreaPath': `${project}\\Web`,
        'System.IterationPath': `${project}\\Sprint 1`,
        'System.TeamProject': project,
        'System.Description': 'Texte long, non demandé.',
      },
    };
  });
}

export interface AzureLogEntry {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
}

export interface SimulatedAzureDevOps {
  /** Adresse de la collection (`http://127.0.0.1:<port>/collection-essai`, sans « / » final). */
  url: string;
  /** Toutes les révisions, dans l'ordre de parution du flux (une même `id` peut y figurer plusieurs fois). */
  revisions: AzureRevision[];
  log: AzureLogEntry[];
  /** Le jeton de reprise reste présent à la dernière page (sinon il est absent). */
  tokenOnLastPage: boolean;
  /** Versions d'API acceptées ; une autre est refusée en 400. */
  supportedVersions: string[];
  /** Plafond de `$maxPageSize` côté serveur. */
  maxPageSize: number;
  /** PAT reconnu ; `null` : aucun. */
  pat: string | null;
  /** Droit de lire le flux de rapport : faux → 403 sur toute demande. */
  reportingAllowed: boolean;
  reset(): void;
  close(): Promise<void>;
}

export async function startSimulatedAzureDevOps(): Promise<SimulatedAzureDevOps> {
  const sim: SimulatedAzureDevOps = {
    url: '', revisions: [], log: [], tokenOnLastPage: true, supportedVersions: ['7.0', '7.1-preview.2'], maxPageSize: 200, pat: AZURE_PAT, reportingAllowed: true,
    reset: () => undefined, close: async () => undefined,
  };
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(JSON.stringify(body));
    };
    const m = new RegExp(`^${AZURE_COLLECTION}/([^/]+)/_apis/wit/reporting/workitemrevisions$`).exec(u.pathname);
    if (!m || req.method !== 'GET') return send(404, { message: 'Not Found' });
    const project = decodeURIComponent(m[1]!);
    const basic = /^Basic (.+)$/.exec(req.headers.authorization ?? '');
    const password = basic ? Buffer.from(basic[1]!, 'base64').toString('utf8').split(':').slice(1).join(':') : null;
    if (sim.pat === null || password !== sim.pat) return send(401, { message: 'Unauthorized' }, { 'www-authenticate': 'Basic realm="Azure DevOps Server"' });
    if (!sim.reportingAllowed) return send(403, { message: 'Forbidden' });
    if (!sim.supportedVersions.includes(u.searchParams.get('api-version') ?? '')) return send(400, { message: 'api-version non prise en charge' });
    const wanted = (u.searchParams.get('fields') ?? '').split(',').filter((f) => f !== '');
    const types = (u.searchParams.get('types') ?? '').split(',').filter((t) => t !== '');
    const latestOnly = u.searchParams.get('includeLatestOnly') === 'true';
    const size = Math.min(sim.maxPageSize, Math.max(1, Number(u.searchParams.get('$maxPageSize') ?? '100') || 100));
    const start = Math.max(0, Number(u.searchParams.get('continuationToken') ?? '0') || 0);
    let rows = sim.revisions.filter((r) => r.project === project);
    if (latestOnly) rows = rows.filter((r) => !rows.some((o) => o.id === r.id && o.rev > r.rev));
    if (types.length > 0) rows = rows.filter((r) => types.includes(String(r.fields['System.WorkItemType'])));
    const page = rows.slice(start, start + size);
    const end = start + page.length >= rows.length;
    const token = String(start + page.length);
    const values = page.map((r) => ({ id: r.id, rev: r.rev, fields: Object.fromEntries(Object.entries(r.fields).filter(([k]) => wanted.length === 0 || wanted.includes(k))) }));
    send(200, { values, ...(end && !sim.tokenOnLastPage ? {} : { continuationToken: token }), isLastBatch: end });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${AZURE_COLLECTION}`;
  sim.reset = () => {
    sim.revisions.length = 0;
    sim.log.length = 0;
    sim.tokenOnLastPage = true;
    sim.supportedVersions = ['7.0', '7.1-preview.2'];
    sim.maxPageSize = 200;
    sim.pat = AZURE_PAT;
    sim.reportingAllowed = true;
  };
  sim.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return sim;
}
