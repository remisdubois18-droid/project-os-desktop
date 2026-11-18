/**
 * Profil simulé **Trello** (fiche CONN-JT2, UC-39) : un serveur local (127.0.0.1, aucun compte, aucune clé ni jeton réels)
 * qui répond comme l'API REST v1 de Trello, telle qu'on la connaît **sans avoir pu ouvrir la documentation d'Atlassian**
 * depuis la session (accès web refusé le 2026-11-18, « CONNECT 403 ») : chaque point marqué [H] est une hypothèse à
 * confirmer lors de l'essai réel du propriétaire.
 *
 * - `GET /1/members/me/boards`, `GET /1/boards/{id}/lists`, `GET /1/boards/{id}/cards` : **tableau JSON à la racine** ;
 *   `{id}` = identifiant long ou identifiant court de l'adresse du tableau (`shortLink`) [H] ;
 * - `fields` : seuls les champs demandés sont rendus, avec `id` toujours [H] ;
 * - cartes et listes archivées (`closed`) : non rendues par défaut [H] ; `archivedToo` les rend quand même (le
 *   descripteur les écarte alors par `skipIf`) ;
 * - authentification : **seulement** l'en-tête `Authorization: OAuth oauth_consumer_key="<clé>", oauth_token="<jeton>"` ;
 *   tout autre en-tête, ou aucun : 401, corps texte (« invalid key », « invalid token », « unauthorized permission
 *   requested ») [H]. Une requête qui porte `key=` ou `token=` dans l'adresse est **refusée (400) et comptée**
 *   (`leakedInUrl`) : le produit ne doit jamais en envoyer ;
 * - 429 avec `Retry-After` seulement sur demande du test (`limitNext`) ; redirection (`redirectNext`) et en-tête `Link`
 *   hostile (`linkNext`) seulement sur demande du test.
 *
 * Il **enregistre chaque requête** (méthode, chemin et requête, en-têtes).
 */
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Valeurs fictives, à l'allure de celles de Trello [H] (clé : 32 caractères ; jeton : 64) ; aucun compte n'existe. */
export const TRELLO_KEY = 'c1ef1ct1ve0tre11o0essa10conn0jt2x';
export const TRELLO_TOKEN = 'jet0nf1ct1ftre11o0essa10conn0jt2x9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d';

export interface TrelloBoard { id: string; name: string; desc: string; closed: boolean; url: string; shortLink: string; dateLastActivity: string }
export interface TrelloList { id: string; name: string; closed: boolean; idBoard: string; pos: number }
export interface TrelloCard {
  id: string;
  name: string;
  desc: string;
  idList: string;
  idBoard: string;
  due: string | null;
  dueComplete: boolean;
  start: string | null;
  closed: boolean;
  dateLastActivity: string;
  labels: { id: string; name: string; color: string | null }[];
  shortUrl: string;
}

const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;

export const BOARD: TrelloBoard = { id: hex('b0a', 1), name: 'Intranet', desc: 'Refonte de l’intranet', closed: false, url: 'https://trello.example.test/b/AbCd1234/intranet', shortLink: 'AbCd1234', dateLastActivity: '2026-10-05T07:30:00.000Z' };
export const OTHER_BOARD: TrelloBoard = { id: hex('b0a', 2), name: 'Autre', desc: '', closed: false, url: 'https://trello.example.test/b/ZyXw9876/autre', shortLink: 'ZyXw9876', dateLastActivity: '2026-09-01T10:00:00.000Z' };
export const LIST_TODO: TrelloList = { id: hex('115', 1), name: 'À étudier', closed: false, idBoard: BOARD.id, pos: 1024 };
export const LIST_DONE: TrelloList = { id: hex('115', 2), name: 'Livré', closed: false, idBoard: BOARD.id, pos: 2048 };

/** `n` cartes du tableau, numéros `from` à `from + n - 1` ; la deuxième sans échéance, sans étiquette ni description. */
export function trelloCards(n: number, from = 1, list: TrelloList = LIST_TODO, board: TrelloBoard = BOARD): TrelloCard[] {
  return Array.from({ length: n }, (_, i) => {
    const num = from + i;
    return {
      id: hex(board === BOARD ? 'ca4' : 'cb4', num),
      name: `Carte ${num}`,
      desc: i === 1 ? '' : `Description de la carte ${num}`,
      idList: list.id,
      idBoard: board.id,
      due: i === 1 ? null : '2026-11-15T10:00:00.000Z',
      dueComplete: false,
      start: null,
      closed: false,
      dateLastActivity: '2026-10-05T07:30:00.000Z',
      labels: i === 0 ? [{ id: hex('1ab', 1), name: 'web', color: 'green' }, { id: hex('1ab', 2), name: '', color: 'red' }, { id: hex('1ab', 3), name: 'urgent', color: null }] : [],
      shortUrl: `https://trello.example.test/c/c${num}`,
    };
  });
}

export interface TrelloLogEntry { method: string; path: string; headers: IncomingHttpHeaders }

export interface SimulatedTrello {
  /** Adresse de l'API (`http://127.0.0.1:<port>`, sans « / » final). */
  url: string;
  boards: TrelloBoard[];
  lists: TrelloList[];
  cards: TrelloCard[];
  log: TrelloLogEntry[];
  /** Requêtes reçues avec `key=` ou `token=` dans l'adresse (toujours 0 attendu). */
  leakedInUrl: number;
  /** Rend aussi les cartes et les listes archivées. */
  archivedToo: boolean;
  /** Prochaine réponse : 429 avec `Retry-After` (secondes), puis normal. */
  limitNext: number | null;
  /** Prochaine réponse : 302 vers cette adresse. */
  redirectNext: string | null;
  /** Réponses 200 : en-tête `Link: <…>; rel="next"` vers cette adresse (serveur hostile ou défaillant). */
  linkNext: string | null;
  reset(): void;
  close(): Promise<void>;
}

export const trelloAuthorization = (key: string, token: string) => `OAuth oauth_consumer_key="${key}", oauth_token="${token}"`;

function pick<T extends { id: string }>(record: T, fields: string[] | null): Record<string, unknown> {
  if (fields === null) return { ...record };
  const out: Record<string, unknown> = { id: record.id };
  for (const f of fields) if (f in record) out[f] = (record as Record<string, unknown>)[f];
  return out;
}

export async function startSimulatedTrello(): Promise<SimulatedTrello> {
  const sim: SimulatedTrello = { url: '', boards: [], lists: [], cards: [], log: [], leakedInUrl: 0, archivedToo: false, limitNext: null, redirectNext: null, linkNext: null, reset: () => undefined, close: async () => undefined };
  const expected = trelloAuthorization(TRELLO_KEY, TRELLO_TOKEN);
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    sim.log.push({ method: req.method ?? 'GET', path: `${u.pathname}${u.search}`, headers: { ...req.headers } });
    const text = (status: number, body: string, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...headers });
      res.end(body);
    };
    const json = (body: unknown) => {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', ...(sim.linkNext ? { link: `<${sim.linkNext}>; rel="next"` } : {}) });
      res.end(JSON.stringify(body));
    };
    if (u.searchParams.has('key') || u.searchParams.has('token')) {
      sim.leakedInUrl++;
      return text(400, 'key and token must not be sent in the address (simulated site)');
    }
    if (req.method !== 'GET') return text(405, 'read only (simulated site)');
    const auth = req.headers.authorization;
    if (auth === undefined) return text(401, 'unauthorized permission requested');
    if (auth !== expected) return text(401, /oauth_consumer_key="([^"]*)"/.exec(auth)?.[1] === TRELLO_KEY ? 'invalid token' : 'invalid key');
    if (sim.redirectNext !== null) {
      const location = sim.redirectNext;
      sim.redirectNext = null;
      return text(302, '', { location });
    }
    if (sim.limitNext !== null) {
      const s = sim.limitNext;
      sim.limitNext = null;
      return text(429, 'Rate limit exceeded', { 'retry-after': String(s) });
    }
    const raw = u.searchParams.get('fields');
    const fields = raw === null || raw === 'all' ? null : raw.split(',').map((s) => s.trim()).filter((s) => s !== '');
    const visible = <T extends { closed: boolean }>(list: T[]) => (sim.archivedToo ? list : list.filter((x) => !x.closed));
    if (u.pathname === '/1/members/me/boards') return json(visible(sim.boards).map((b) => pick(b, fields)));
    const m = /^\/1\/boards\/([^/]+)\/(lists|cards)$/.exec(u.pathname);
    if (!m) return text(404, 'Cannot GET (simulated site)');
    const board = sim.boards.find((b) => b.id === m[1] || b.shortLink === m[1]);
    if (!board) return text(404, 'board not found');
    if (m[2] === 'lists') return json(visible(sim.lists.filter((l) => l.idBoard === board.id)).map((l) => pick(l, fields)));
    return json(visible(sim.cards.filter((c) => c.idBoard === board.id)).map((c) => pick(c, fields)));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.reset = () => {
    sim.boards = [structuredClone(BOARD), structuredClone(OTHER_BOARD)];
    sim.lists = [structuredClone(LIST_TODO), structuredClone(LIST_DONE)];
    sim.cards = [];
    sim.log.length = 0;
    sim.leakedInUrl = 0;
    sim.archivedToo = false;
    sim.limitNext = null;
    sim.redirectNext = null;
    sim.linkNext = null;
  };
  sim.reset();
  sim.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return sim;
}
