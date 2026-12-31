/**
 * Serveur CalDAV simulé pour l'agenda dans les deux sens (D-586), sur 127.0.0.1 : découverte (`current-user-principal`,
 * `calendar-home-set`), liste des agendas, `calendar-query` par période (avec `expand`), écritures conditionnelles. Aucun
 * compte réel. Chaque requête est gardée ; les pannes sont commandées par l'essai.
 */
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface AgendaCaldav {
  origin: string;
  /** Adresse saisie par la personne. */
  url: string;
  calendar: string;
  username: string;
  password: string;
  /** Chemin → ressource. */
  resources: Map<string, { text: string; etag: string }>;
  log: { method: string; path: string; authorization: string | undefined; ifMatch: string | undefined; ifNoneMatch: string | undefined; body: string }[];
  options: {
    /** Prochaine écriture : `after` = faite puis connexion coupée ; `before` = coupée sans rien faire. */
    cutWrite: 'after' | 'before' | null;
    /** Appelé avant chaque écriture (modification concurrente). */
    beforeWrite: ((path: string) => void | Promise<void>) | null;
    /** Réponse de `calendar-query` coupée au milieu. */
    truncate: boolean;
    readOnly: boolean;
    putWithoutEtag: boolean;
    /** Redirection rendue à `/.well-known/caldav`. */
    wellKnown: string | null;
    /** Réponse donnée à toute demande identifiée (403, 429…). */
    status: number | null;
    /** `gone` : agenda supprimé, les autres restent ; `full` : trop d'événements pour ce serveur. */
    lost: 'gone' | 'full' | null;
    /** Ressource en série : texte rendu quand la demande développe les occurrences. */
    expanded: Map<string, string>;
  };
  put(name: string, text: string): string;
  eventOf(name: string): string;
  close(): Promise<void>;
}

export const vevent = (p: { uid: string; summary: string; start: string; end?: string; extra?: string[] }): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Essai//FR', 'BEGIN:VEVENT', `UID:${p.uid}`, 'DTSTAMP:20260101T000000Z', `DTSTART${p.start}`, ...(p.end ? [`DTEND${p.end}`] : []), `SUMMARY:${p.summary}`, ...(p.extra ?? []), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
const read = (req: IncomingMessage) =>
  new Promise<string>((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });

export async function startAgendaCaldav(): Promise<AgendaCaldav> {
  const calendar = '/dav/calendars/camille/projets/';
  let n = 0;
  const sim = { calendar, username: 'camille', password: 'motdepasse-essai', resources: new Map(), log: [] } as unknown as AgendaCaldav;
  sim.options = { cutWrite: null, beforeWrite: null, truncate: false, readOnly: false, putWithoutEtag: false, wellKnown: null, status: null, lost: null, expanded: new Map() };
  sim.put = (name, text) => {
    const path = name.startsWith('/') ? name : `${calendar}${name}`;
    sim.resources.set(path, { text, etag: `"r${++n}"` });
    return path;
  };
  sim.eventOf = (name) => sim.resources.get(name.startsWith('/') ? name : `${calendar}${name}`)?.text ?? '';
  const server = createServer(async (req, res) => {
    const body = await read(req);
    const path = decodeURI(new URL(req.url ?? '/', 'http://x').pathname).replace(/%40/gi, '@');
    const method = req.method ?? 'GET';
    sim.log.push({ method, path, authorization: req.headers.authorization, ifMatch: req.headers['if-match'], ifNoneMatch: req.headers['if-none-match'], body });
    const end = (status: number, text = '', headers: Record<string, string> = {}) => {
      res.writeHead(status, headers);
      res.end(text);
    };
    if (path === '/.well-known/caldav' && sim.options.wellKnown) return end(301, '', { location: sim.options.wellKnown });
    if (req.headers.authorization !== `Basic ${Buffer.from(`${sim.username}:${sim.password}`).toString('base64')}`) return end(401, `refusé : ${req.headers.authorization}`);
    if (sim.options.status) return end(sim.options.status, 'refusé');
    const multi = (parts: string[]) => end(207, `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav">${parts.join('')}</d:multistatus>`, { 'content-type': 'application/xml' });
    const part = (href: string, props: string) => `<d:response><d:href>${href}</d:href><d:propstat><d:prop>${props}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat><d:propstat><d:prop><d:inconnu/></d:prop><d:status>HTTP/1.1 404 Not Found</d:status></d:propstat></d:response>`;
    const calendarPart = (href: string, name: string, comp: string) =>
      part(href, `<d:resourcetype><d:collection/><cal:calendar/></d:resourcetype><d:displayname>${name}</d:displayname><d:current-user-privilege-set>${sim.options.readOnly ? '<d:privilege><d:read/></d:privilege>' : '<d:privilege><d:read/></d:privilege><d:privilege><d:write-content/></d:privilege>'}</d:current-user-privilege-set><cal:supported-calendar-component-set><cal:comp name="${comp}"/></cal:supported-calendar-component-set>`);
    if (method === 'PROPFIND') {
      if (path === '/dav/') return multi([part('/dav/', '<d:resourcetype><d:collection/></d:resourcetype><d:current-user-principal><d:href>/dav/principals/camille/</d:href></d:current-user-principal>')]);
      if (path === '/dav/principals/camille/') return multi([part(path, '<cal:calendar-home-set><d:href>/dav/calendars/camille/</d:href></cal:calendar-home-set>')]);
      if (path === '/dav/calendars/camille/') return multi([part(path, '<d:resourcetype><d:collection/></d:resourcetype>'), ...(sim.options.lost === 'gone' ? [] : [calendarPart(calendar, 'Projets &amp; réunions', 'VEVENT')]), calendarPart('/dav/calendars/camille/taches/', 'Tâches', 'VTODO')]);
      if (path === calendar) return multi([calendarPart(calendar, 'Projets &amp; réunions', 'VEVENT')]);
      return end(404);
    }
    if (method === 'REPORT' && sim.options.lost) return sim.options.lost === 'gone' ? end(404) : multi([`<d:response><d:href>${path}</d:href><d:status>HTTP/1.1 507 Insufficient Storage</d:status></d:response>`]);
    if (method === 'REPORT' && path === calendar) {
      const range = /time-range start="(\d{8})\w+" end="(\d{8})/.exec(body)!;
      const expand = body.includes('expand');
      const parts = [...sim.resources].filter(([p, r]) => {
        if (/RRULE/.test(r.text)) return true;
        const day = /DTSTART[^:]*:(\d{8})/.exec(r.text)![1]!;
        return p.startsWith(calendar) && day >= range[1]! && day < range[2]!;
      });
      const texts = parts.map(([p, r]) => part(encodeURI(p), `<d:getetag>${r.etag}</d:getetag><cal:calendar-data>${xml(expand ? (sim.options.expanded.get(p) ?? r.text) : r.text)}</cal:calendar-data>`));
      if (sim.options.truncate) return end(207, `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${texts.slice(0, 1).join('')}`);
      return multi(texts);
    }
    if (method === 'GET') {
      const r = sim.resources.get(path);
      return r ? end(200, r.text, { etag: r.etag, 'content-type': 'text/calendar' }) : end(404);
    }
    if (method === 'PUT' || method === 'DELETE') {
      await sim.options.beforeWrite?.(path);
      const cut = sim.options.cutWrite;
      sim.options.cutWrite = null;
      if (cut === 'before') return void req.socket.destroy();
      if (sim.options.readOnly) return end(403);
      const cur = sim.resources.get(path);
      if (req.headers['if-none-match'] === '*' && cur) return end(412);
      if (req.headers['if-match'] !== undefined && cur?.etag !== req.headers['if-match']) return end(cur ? 412 : 404);
      if (method === 'PUT') sim.put(path, body);
      else sim.resources.delete(path);
      if (cut === 'after') return void req.socket.destroy();
      return end(method === 'PUT' ? (cur ? 204 : 201) : 204, '', method === 'PUT' && !sim.options.putWithoutEtag ? { etag: sim.resources.get(path)!.etag } : {});
    }
    return end(405);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  sim.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.url = `${sim.origin}/dav/`;
  sim.close = () => new Promise((r) => (server.closeAllConnections(), server.close(() => r())));
  return sim;
}
