/**
 * Agenda dans les deux sens (D-586), port CalDAV (Nextcloud et autres serveurs du même standard). Lu le 24/12/2026 :
 * - RFC 4791 (https://datatracker.ietf.org/doc/html/rfc4791) : `calendar-query` obligatoire (§ 7.8), période (§ 9.9), séries
 *   développées par le serveur (`expand`, § 9.6.5), une ressource par UID (§ 4.1), ETag d'un `PUT` parfois absent (§ 5.3.4) ;
 * - RFC 6764 § 6 (https://datatracker.ietf.org/doc/html/rfc6764) : découverte par `current-user-principal`, puis
 *   `calendar-home-set`. L'adresse `/.well-known/caldav` répond par une redirection : elle est **montrée**, jamais suivie.
 *
 * Les échanges sont ceux de `remote.ts` (délai, taille, aucune redirection, même origine). Écriture toujours conditionnelle :
 * `If-None-Match: *` pour créer, `If-Match` pour modifier ou retirer.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { RemoteConfig } from '../../../../core/contracts/api/connectors';
import { IcsUnreadable, editResource, isRecurring, newResource, occurrenceOf, readResource } from '../../../../core/connectors/agenda/ics-resource';
import { isDay, touches } from '../../../../core/connectors/agenda/moments';
import { AgendaConflictError, AgendaExistsError, AgendaUnknownOutcomeError, type AgendaCalendar, type AgendaDraft, type AgendaEvent, type AgendaMoment, type AgendaPort, type AgendaWritten } from '../../../../core/connectors/agenda/port';
import { addDays } from '../../../../core/domain/dates';
import { elementContent, elementContents, withoutCdata } from '../../../../core/domain/linear-text';
import { hostOf } from '../../../../core/providers/endpoint';
import { resourceName } from '../caldav';
import { certificateCause } from '../../../util/certificate';
import { exchange, exchangeTyped, type TypedExchange } from '../remote';

export interface CaldavServer {
  url: string;
  auth: 'none' | 'basic' | 'bearer';
  username?: string | undefined;
  allowInsecure?: boolean | undefined;
}

/** Au-delà, la lecture est refusée : jamais une liste coupée. */
export const CALDAV_MAX_RESOURCES = 2000;

const decoder = new TextDecoder();

function xmlText(s: string): string {
  const whole = s.trim();
  if (whole.startsWith('<![CDATA[') && whole.endsWith(']]>')) return withoutCdata(whole);
  const point = (all: string, n: number) => (Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all);
  return s
    .replace(/&#x([0-9a-f]+);/gi, (all, n: string) => point(all, parseInt(n, 16)))
    .replace(/&#(\d+);/g, (all, n: string) => point(all, Number(n)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const has = (xml: string, name: string): boolean => new RegExp(`<(?:[\\w-]+:)?${name}[\\s/>]`, 'i').test(xml);

interface DavEntry {
  href: string;
  status: number;
  /** Propriétés trouvées (réponses 2xx seulement). */
  props: string;
}

/** Éléments d'une réponse ; `null` si elle est coupée par un intermédiaire : refusée, jamais prise pour une liste plus courte. */
export function davEntries(xml: string): DavEntry[] | null {
  if (!/<\/(?:[\w-]+:)?multistatus>$/i.test(xml.trimEnd()) && !/<(?:[\w-]+:)?multistatus[^<>]*\/>$/i.test(xml.trimEnd())) return null;
  const out: DavEntry[] = [];
  for (const block of elementContents(xml, 'response')) {
    const href = elementContent(block, 'href');
    if (href === null) continue;
    const stats = elementContents(block, 'propstat');
    const codeOf = (s: string) => Number(/\s(\d{3})(?:\s|$)/.exec(elementContent(s, 'status') ?? '')?.[1] ?? 200);
    const status = stats.length ? 200 : codeOf(block);
    out.push({ href: xmlText(href).trim(), status, props: stats.filter((s) => codeOf(s) < 300).join('') });
  }
  return out;
}

export function caldavPort(p: { server: CaldavServer; secret: string | null; stationZone: string; now: () => string }): AgendaPort {
  const base = new URL(p.server.url.trim());
  // Racine du serveur : les agendas d'une personne sont souvent hors du chemin saisi ; l'origine, elle, ne change jamais.
  const remote: RemoteConfig = {
    kind: 'caldav',
    url: `${base.origin}/`,
    auth: p.server.auth,
    ...(p.server.username ? { username: p.server.username } : {}),
    ...(p.server.allowInsecure ? { allowInsecure: true } : {}),
  };
  const host = hostOf(p.server.url);
  const absolute = (href: string, from: string = base.toString()): string => {
    try {
      return new URL(href, from).toString();
    } catch {
      throw new PosError('CONFLICT', `Le serveur « ${host} » a rendu une adresse illisible. Rien n’a été modifié.`);
    }
  };

  const refused = (status: number, what: string): PosError => {
    if (status === 401 || status === 403) return new PosError('CONFLICT', `${what} : accès refusé par le serveur (${status}). Vérifiez l’identifiant, le mot de passe d’application, et que cet agenda vous est ouvert. Rien n’a été modifié.`);
    if (status >= 300 && status < 400) return new PosError('CONFLICT', `${what} : le serveur renvoie vers une autre adresse (${status}), jamais suivie. Saisissez l’adresse complète de l’agenda. Rien n’a été modifié.`);
    if (status === 404) return new PosError('NOT_FOUND', `${what} : cette adresse n’existe pas sur « ${host} ». Rien n’a été modifié.`);
    if (status === 507) return new PosError('CONFLICT', `${what} : plus de place sur le serveur. Rien n’a été modifié.`);
    return new PosError('CONFLICT', `${what} : réponse ${status} du serveur « ${host} ». Rien n’a été modifié.`);
  };

  const dav = async (method: 'PROPFIND' | 'REPORT', url: string, depth: '0' | '1', body: string, what: string): Promise<DavEntry[]> => {
    const res = await exchange(remote, p.secret, method, { depth, 'content-type': 'application/xml; charset=utf-8' }, body, url);
    if (res.status !== 207) throw refused(res.status, what);
    const text = decoder.decode(res.body);
    const entries = davEntries(text);
    if (!entries) throw new PosError('CONFLICT', `${what} : réponse incomplète du serveur « ${host} ». Rien n’a été modifié.`);
    return entries;
  };
  const propfind = (url: string, depth: '0' | '1', what: string) =>
    dav(
      'PROPFIND',
      url,
      depth,
      '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:resourcetype/><d:displayname/><d:current-user-principal/><d:current-user-privilege-set/><c:calendar-home-set/><c:supported-calendar-component-set/></d:prop></d:propfind>',
      what,
    );

  const calendarOf = (e: DavEntry, from: string): AgendaCalendar | null => {
    if (!has(elementContent(e.props, 'resourcetype') ?? '', 'calendar')) return null;
    const components = elementContent(e.props, 'supported-calendar-component-set');
    if (components !== null && has(components, 'comp') && !/name=["']VEVENT["']/i.test(components)) return null;
    const id = new URL(absolute(e.href, from));
    if (id.origin !== base.origin) return null;
    const rights = elementContent(e.props, 'current-user-privilege-set');
    const label = xmlText(elementContent(e.props, 'displayname') ?? '').trim();
    return {
      id: id.pathname.endsWith('/') ? id.pathname : `${id.pathname}/`,
      label: (label || decodeSafe(id.pathname.split('/').filter(Boolean).at(-1) ?? 'Agenda')).slice(0, 200),
      // Droits non dits par le serveur : l'écriture sera tentée, et refusée par lui s'il le faut.
      writable: rights === null || !has(rights, 'privilege') ? true : ['all', 'write', 'write-content', 'bind'].some((r) => has(rights, r)),
    };
  };

  const read = (text: string, id: string, etag: string | null): AgendaEvent[] => {
    try {
      return readResource({ text, id, etag, stationZone: p.stationZone });
    } catch (e) {
      if (e instanceof IcsUnreadable) throw new PosError('CONFLICT', `${e.message} La lecture est refusée plutôt qu’incomplète. Rien n’a été modifié.`);
      throw e;
    }
  };

  /** Issue d'une écriture : refus net, conflit, ou inconnue si la réponse manque. */
  const settled = (r: TypedExchange, what: string): Extract<TypedExchange, { ok: true }>['response'] => {
    if (!r.ok) {
      if (r.failure.sent === 'maybe') throw new AgendaUnknownOutcomeError();
      const why = r.failure.kind === 'certificate' ? ` : ${certificateCause(r.failure.code)}` : ' injoignable';
      throw new PosError('CONFLICT', `${what} : serveur « ${host} »${why}. Rien n’a été écrit.`);
    }
    const s = r.response.status;
    // Une erreur du serveur ne dit pas si l'écriture a eu lieu ; 507 (plus de place) est un refus net.
    if (s >= 500 && s !== 507) throw new AgendaUnknownOutcomeError();
    if (s === 412 || s === 409) throw new AgendaConflictError();
    if (s === 404 || s === 410) throw new AgendaConflictError('L’événement n’existe plus dans l’agenda. Rien n’a été écrit.');
    if (s < 200 || s >= 300) throw refused(s, what);
    return r.response;
  };
  const etagOf = (h: { get(name: string): string | null }): string | null => h.get('etag');
  const resourceUrl = (id: string) => absolute(id.split('#')[0]!);
  const load = async (id: string): Promise<{ text: string; etag: string | null } | null> => {
    const res = await exchange(remote, p.secret, 'GET', { accept: 'text/calendar' }, undefined, resourceUrl(id));
    if (res.status === 404 || res.status === 410) return null;
    if (res.status !== 200) throw refused(res.status, 'Lecture d’un événement');
    return { text: decoder.decode(res.body), etag: etagOf(res.headers) };
  };

  return {
    provider: 'caldav',

    async calendars() {
      let first: DavEntry[];
      try {
        first = await propfind(base.toString(), '0', 'Recherche des agendas');
      } catch (e) {
        // Adresse du serveur seule : la bonne adresse, annoncée par `/.well-known/caldav`, est dite à la personne.
        if (e instanceof PosError && base.pathname === '/') {
          const known = await exchange(remote, p.secret, 'PROPFIND', { depth: '0' }, undefined, `${base.origin}/.well-known/caldav`);
          const target = known.status >= 300 && known.status < 400 ? known.headers.get('location') : null;
          const url = target ? new URL(absolute(target)) : null;
          if (url && url.origin === base.origin) throw new PosError('CONFLICT', `Ce serveur range ses agendas à une autre adresse : saisissez ${url.origin}${url.pathname}. Rien n’a été lu.`);
        }
        throw e;
      }
      const self = first[0];
      if (!self) throw new PosError('CONFLICT', `Le serveur « ${host} » n’a rien rendu à cette adresse. Rien n’a été modifié.`);
      const direct = calendarOf(self, base.toString());
      if (direct) return [direct];
      let home = elementContent(elementContent(self.props, 'calendar-home-set') ?? '', 'href');
      let from = base.toString();
      const principal = elementContent(elementContent(self.props, 'current-user-principal') ?? '', 'href');
      if (home === null && principal !== null) {
        from = absolute(xmlText(principal).trim());
        const me = await propfind(from, '0', 'Recherche des agendas');
        home = elementContent(elementContent(me[0]?.props ?? '', 'calendar-home-set') ?? '', 'href');
      }
      const folder = home !== null ? absolute(xmlText(home).trim(), from) : base.toString();
      const found = (await propfind(folder, '1', 'Liste des agendas')).map((e) => calendarOf(e, folder)).filter((c): c is AgendaCalendar => c !== null);
      if (!found.length) throw new PosError('NOT_FOUND', `Aucun agenda trouvé sur « ${host} » à cette adresse. Saisissez l’adresse de l’agenda lui-même, donnée par votre service.`);
      return found;
    },

    async list({ calendarId, from, to }) {
      const url = absolute(calendarId);
      // Marge d'un jour de chaque côté : la période est civile, celle du standard est en temps universel.
      const [start, end] = [`${addDays(from, -1).replace(/-/g, '')}T000000Z`, `${addDays(to, 1).replace(/-/g, '')}T000000Z`];
      const query = async (expand: boolean) => {
        const data = expand ? `<c:calendar-data><c:expand start="${start}" end="${end}"/></c:calendar-data>` : '<c:calendar-data/>';
        const entries = await dav(
          'REPORT',
          url,
          '1',
          `<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/>${data}</d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${xmlEscape(start)}" end="${xmlEscape(end)}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`,
          'Lecture de l’agenda',
        );
        if (entries.length > CALDAV_MAX_RESOURCES || entries.some((e) => e.status === 507)) throw new PosError('VALIDATION', 'Trop d’événements dans cette période : réduisez-la dans les réglages de la connexion. Rien n’a été modifié.');
        return entries.map((e) => {
          const text = elementContent(e.props, 'calendar-data');
          if (e.status !== 200 || text === null) throw new PosError('CONFLICT', `Lecture de l’agenda : un événement n’a pas pu être lu sur « ${host} ». Rien n’a été modifié.`);
          const etag = elementContent(e.props, 'getetag');
          return { id: new URL(absolute(e.href, url)).pathname, etag: etag === null ? null : xmlText(etag).trim() || null, text: xmlText(text) };
        });
      };
      const plain = await query(false);
      const series = new Set(plain.filter((r) => isRecurring(r.text)).map((r) => r.id));
      const events = plain.filter((r) => !series.has(r.id)).flatMap((r) => read(r.text, r.id, r.etag));
      if (series.size) {
        const seen = new Set<string>();
        for (const r of await query(true)) {
          if (!series.has(r.id)) continue;
          for (const e of read(r.text, r.id, r.etag)) {
            // Occurrences développées : le serveur peut retirer la règle ; elles restent celles d'une série.
            const id = e.id.includes('#') ? e.id : `${r.id}#${occurrenceKey(e.start)}`;
            if (!seen.has(id)) events.push({ ...e, id, recurring: true });
            seen.add(id);
          }
        }
      }
      return events.filter((e) => touches(e, from, to));
    },

    async get({ id }) {
      const r = await load(id);
      if (!r) return null;
      const events = read(r.text, id.split('#')[0]!, r.etag);
      return id.includes('#') ? occurrenceOf(r.text, id, events) : (events[0] ?? null);
    },

    async create({ calendarId, draft }): Promise<AgendaWritten> {
      const url = new URL(resourceName(draft.ownKey), absolute(calendarId)).toString();
      const r = await exchangeTyped(remote, p.secret, 'PUT', { 'content-type': 'text/calendar; charset=utf-8', 'if-none-match': '*' }, newResource(draft, p.now()), url);
      if (r.ok && r.response.status === 412) {
        const there = await load(new URL(url).pathname);
        const event = there && read(there.text, new URL(url).pathname, there.etag)[0];
        if (event && !event.cancelled) throw new AgendaExistsError(event);
        throw new AgendaConflictError('Cet événement existe déjà dans l’agenda. Rien n’a été écrit : cliquez sur « Comparer ».');
      }
      const res = settled(r, 'Création de l’événement');
      return { id: new URL(url).pathname, uid: draft.ownKey, etag: etagOf(res.headers) };
    },

    async update({ id, etag, draft }: { calendarId: string; id: string; etag: string; draft: AgendaDraft }): Promise<AgendaWritten> {
      const now = await load(id);
      if (!now) throw new AgendaConflictError('L’événement n’existe plus dans l’agenda. Rien n’a été écrit.');
      // Serveur sans ETag à la lecture seule : `If-Match` reste le garde.
      if (now.etag !== null && sameTag(now.etag) !== sameTag(etag)) throw new AgendaConflictError();
      const current = read(now.text, id, now.etag)[0]!;
      let next: string;
      try {
        next = editResource(now.text, current, draft, p.now());
      } catch (e) {
        if (e instanceof IcsUnreadable) throw new PosError('CONFLICT', `${e.message} Rien n’a été écrit.`);
        throw e;
      }
      const res = settled(await exchangeTyped(remote, p.secret, 'PUT', { 'content-type': 'text/calendar; charset=utf-8', 'if-match': etag }, next, resourceUrl(id)), 'Modification de l’événement');
      return { id, uid: current.uid, etag: etagOf(res.headers) };
    },

    async remove({ id, etag }) {
      settled(await exchangeTyped(remote, p.secret, 'DELETE', { 'if-match': etag }, undefined, resourceUrl(id)), 'Retrait de l’événement');
    },
  };
}

/** Forme de `RECURRENCE-ID` d'une occurrence rendue sans elle. */
function occurrenceKey(m: AgendaMoment): string {
  if (isDay(m)) return m.date.replace(/-/g, '');
  return `${m.dateTime.replace(/[-:]/g, '')}00${m.timeZone === 'UTC' ? 'Z' : ''}`;
}

/** Un intermédiaire qui compresse affaiblit l'ETag (`W/`) ou le suffixe (`-gzip`) : même révision. */
const sameTag = (t: string): string => t.replace(/^W\//, '').replace(/-(?:gzip|br|deflate)("?)$/, '$1');

function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
