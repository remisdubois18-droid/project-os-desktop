/**
 * Profil simulé **OpenProject** (fiche CONN-S3b, UC-39) : un serveur local (127.0.0.1, aucune clé réelle) écrit d'après le
 * code d'OpenProject lu à l'étape 0 (dépôt `opf/openproject`, branche `dev`, 2026-10-26) : `lib/api/v3/work_packages/
 * work_packages_api.rb`, `lib/api/decorators/offset_paginated_collection.rb` et `collection.rb`,
 * `app/services/api/v3/work_package_collection_from_query_service.rb`, `lib/api/decorators/query_params_representer.rb`,
 * `lib_static/open_project/authentication/strategies/warden/user_basic_auth.rb`.
 *
 * - `GET /api/v3/work_packages` : réponse HAL `{ _type, total, count, pageSize, offset, _embedded: { elements }, _links }` ;
 * - `offset` est un **numéro de page** (à partir de 1) ; `pageSize` est borné par un réglage de l'instance ;
 * - `_links.nextByOffset.href` (adresse relative à la racine, requête triée : `filters`, `offset`, `pageSize`, `sortBy`)
 *   existe seulement s'il reste des éléments ; la requête reprend `filters` et `sortBy` ;
 * - requête par défaut : statut ouvert seulement ; `filters` (JSON) la remplace (`status` : `o`, `c`, `*`) ;
 * - authentification : Basic dont l'identifiant est le mot `apikey` et le mot de passe la clé de la personne ; un jeton
 *   `Bearer` n'est lu que comme jeton OAuth (refusé ici) ; 401 sinon ; 403 si la personne ne voit aucun lot de travaux.
 * Il **enregistre chaque requête**. Les noms de statut, de type et de priorité sont ceux que le test donne.
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

interface Named {
  id: number;
  name: string;
}
export interface OpenProjectWorkPackage {
  id: number;
  subject: string;
  project: Named;
  type: Named;
  status: Named & { isClosed: boolean };
  priority: Named;
  author: Named;
  assignee?: Named;
  startDate: string | null;
  dueDate: string | null;
  percentageDone: number;
  updatedAt: string;
}

export const OPENPROJECT_API_KEY = 'cle-api-openproject-essai-6262';
/** Identifiant littéral exigé par OpenProject pour une clé d'API en Basic. */
export const OPENPROJECT_USER = 'apikey';
/** Noms d'une installation fictive : volontairement différents de ceux d'une installation par défaut. */
export const OP_OPEN = { id: 1, name: 'À instruire', isClosed: false };
export const OP_DONE = { id: 5, name: 'Clôturé', isClosed: true };

/** `n` lots de travaux, identifiants `from` à `from + n - 1`, le deuxième sans assigné. */
export function openProjectWorkPackages(n: number, from = 1, status = OP_OPEN): OpenProjectWorkPackage[] {
  return Array.from({ length: n }, (_, i) => {
    const id = from + i;
    return {
      id,
      subject: `Lot ${id}`,
      project: { id: 7, name: 'Intranet' },
      type: { id: 2, name: 'Jalon' },
      status: { ...status },
      priority: { id: 4, name: 'Élevée' },
      author: { id: 3, name: 'Alice Martin' },
      ...(i === 1 ? {} : { assignee: { id: 9, name: 'Bruno Petit' } }),
      startDate: '2026-10-01',
      dueDate: '2026-11-15',
      percentageDone: 30,
      updatedAt: '2026-10-05T09:30:00.000Z',
    };
  });
}

export interface OpenProjectLogEntry {
  method: string;
  /** Chemin et requête, tels que reçus. */
  path: string;
  headers: IncomingHttpHeaders;
}

export interface SimulatedOpenProject {
  /** Adresse de l'instance (`http://127.0.0.1:<port>`, sans « / » final). */
  url: string;
  workPackages: OpenProjectWorkPackage[];
  log: OpenProjectLogEntry[];
  /** Clé reconnue ; `null` : aucune clé n'est reconnue. */
  apiKey: string | null;
  /** Plus grande taille de page permise par l'instance (réglage de l'administrateur). */
  maxPageSize: number;
  /** Vrai : la personne n'a le droit de voir aucun lot de travaux (403). */
  forbidden: boolean;
  reset(): void;
  close(): Promise<void>;
}

const link = (title: string | undefined) => (title === undefined ? { href: null } : { href: '/api/v3/x', title });

function element(w: OpenProjectWorkPackage) {
  return {
    _type: 'WorkPackage',
    id: w.id,
    subject: w.subject,
    startDate: w.startDate,
    dueDate: w.dueDate,
    percentageDone: w.percentageDone,
    updatedAt: w.updatedAt,
    _links: {
      self: { href: `/api/v3/work_packages/${w.id}` },
      status: link(w.status.name),
      type: link(w.type.name),
      priority: link(w.priority.name),
      author: link(w.author.name),
      project: link(w.project.name),
      assignee: link(w.assignee?.name),
    },
  };
}

type StatusOp = 'o' | 'c' | '*';

export async function startSimulatedOpenProject(): Promise<SimulatedOpenProject> {
  const sim: SimulatedOpenProject = { url: '', workPackages: [], log: [], apiKey: OPENPROJECT_API_KEY, maxPageSize: 100, forbidden: false, reset: () => undefined, close: async () => undefined };
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'application/hal+json; charset=utf-8', ...headers });
      res.end(JSON.stringify(body));
    };
    if (u.pathname !== '/api/v3/work_packages' || req.method !== 'GET') return send(404, { _type: 'Error', errorIdentifier: 'urn:openproject-org:api:v3:errors:NotFound' });
    const auth = req.headers.authorization ?? '';
    const m = /^Basic (.+)$/.exec(auth);
    const [user, ...rest] = m ? Buffer.from(m[1]!, 'base64').toString('utf8').split(':') : [''];
    if (sim.apiKey === null || user !== OPENPROJECT_USER || rest.join(':') !== sim.apiKey) {
      return send(401, { _type: 'Error', errorIdentifier: 'urn:openproject-org:api:v3:errors:Unauthenticated' }, { 'www-authenticate': 'Basic realm="OpenProject API"' });
    }
    if (sim.forbidden) return send(403, { _type: 'Error', errorIdentifier: 'urn:openproject-org:api:v3:errors:MissingPermission' });
    const page = Math.max(1, Math.trunc(Number(u.searchParams.get('offset') ?? '1')) || 1);
    const pageSize = Math.min(sim.maxPageSize, Math.max(1, Math.trunc(Number(u.searchParams.get('pageSize') ?? '20')) || 20));
    const filtersText = u.searchParams.get('filters') ?? '[{"status":{"operator":"o","values":[]}}]';
    const filters = JSON.parse(filtersText) as { status?: { operator: StatusOp } }[];
    const op = filters.find((f) => f.status)?.status?.operator;
    const matching = sim.workPackages
      .filter((w) => (op === undefined || op === '*' ? true : op === 'c' ? w.status.isClosed : !w.status.isClosed))
      .sort((a, b) => a.id - b.id);
    const elements = matching.slice((page - 1) * pageSize, page * pageSize).map(element);
    const pageLink = (p: number) => `/api/v3/work_packages?${new URLSearchParams({ filters: filtersText, offset: String(p), pageSize: String(pageSize), sortBy: '[["id","asc"]]' }).toString()}`;
    send(200, {
      _type: 'WorkPackageCollection',
      total: matching.length,
      count: elements.length,
      pageSize,
      offset: page,
      _embedded: { elements },
      _links: {
        self: { href: pageLink(page) },
        jumpTo: { href: pageLink(0).replace('offset=0', 'offset={offset}'), templated: true },
        ...(page > 1 ? { previousByOffset: { href: pageLink(page - 1) } } : {}),
        ...(page * pageSize < matching.length ? { nextByOffset: { href: pageLink(page + 1) } } : {}),
      },
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.reset = () => {
    sim.workPackages.length = 0;
    sim.log.length = 0;
    sim.apiKey = OPENPROJECT_API_KEY;
    sim.maxPageSize = 100;
    sim.forbidden = false;
  };
  sim.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return sim;
}
