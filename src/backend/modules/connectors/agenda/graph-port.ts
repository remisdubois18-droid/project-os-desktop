/**
 * Agenda dans les deux sens (D-586), port Microsoft 365 par Microsoft Graph, avec le compte déjà relié au poste (usage
 * « agenda dans les deux sens », permission déléguée `Calendars.ReadWrite`). Lu le 23 et le 24/12/2026 :
 * - https://learn.microsoft.com/en-us/graph/api/calendar-list-calendarview : bornes en temps universel sans décalage écrit,
 *   heures rendues dans le fuseau de `Prefer: outlook.timezone`, pages suivies par `@odata.nextLink`, séries développées ;
 * - https://learn.microsoft.com/en-us/graph/api/resources/event : `changeKey` change à chaque modification ; journée entière à
 *   minuit ; `type`, `sensitivity`, `isOrganizer` ;
 * - https://learn.microsoft.com/en-us/graph/api/singlevaluelegacyextendedproperty-get : la clé de Project OS est une propriété
 *   étendue, relue par `$expand`.
 *
 * **`If-Match` n'est pas décrit par Microsoft pour un événement.** Il est envoyé, et la révision est relue juste avant chaque
 * écriture : une modification arrivée entre cette relecture et l'écriture pourrait ne pas être vue si Outlook ignore l'en-tête.
 */
import { PosError } from '../../../../core/contracts/errors';
import { civilOf, isDay, momentInstant, touches } from '../../../../core/connectors/agenda/moments';
import { AgendaConflictError, AgendaExistsError, AgendaRefusedError, AgendaUnknownOutcomeError, AgendaUnreadError, UNREAD_DATES, UNREAD_NO_ID, type AgendaCalendar, type AgendaDraft, type AgendaEvent, type AgendaMoment, type AgendaPort, type AgendaWritten } from '../../../../core/connectors/agenda/port';
import { isKnownTimeZone } from '../../../../core/connectors/ics';
import { ianaZone } from '../../../../core/connectors/agenda/ics-resource';
import { addDays } from '../../../../core/domain/dates';
import { GraphTransportFailure, graphJson, graphProblem, type GraphRequest } from '../microsoft/graph';
import type { BoundedResponse } from '../../../../core/providers/transport';

/** Propriété étendue qui porte la clé de Project OS sur un événement (identifiant propre au produit, stable). */
export const GRAPH_KEY_PROPERTY = 'String {5d2c7b0e-6a4f-4c1d-9e38-0f7a51c2d586} Name ProjectOSKey';
const PAGE = 100;
const MAX_PAGES = 30;
const SELECT = 'id,iCalUId,changeKey,subject,bodyPreview,location,start,end,isAllDay,isCancelled,isOrganizer,sensitivity,type,seriesMasterId';
const EXPAND = `singleValueExtendedProperties($filter=id eq '${GRAPH_KEY_PROPERTY}')`;

export type GraphExchange = (req: GraphRequest) => Promise<{ status: number; res: BoundedResponse; secrets: string[] }>;

export function graphAgendaPort(p: { exchange: GraphExchange; stationZone: string }): AgendaPort {
  // Identifiants stables même si l'événement est rangé ailleurs ; heures dans le fuseau du poste.
  const prefer = { prefer: `outlook.timezone="${p.stationZone}", IdType="ImmutableId"` };
  const query = `$select=${SELECT}&$expand=${encodeURIComponent(EXPAND)}`;
  const calendar = (id: string) => `me/calendars/${encodeURIComponent(id)}`;
  const eventAt = (calendarId: string, id: string) => `${calendar(calendarId)}/events/${encodeURIComponent(id)}`;

  const read = async (target: string, what: string, missing = false): Promise<Record<string, unknown> | null> => {
    let r: Awaited<ReturnType<GraphExchange>>;
    try {
      r = await p.exchange({ method: 'GET', target, headers: prefer });
    } catch (e) {
      if (e instanceof GraphTransportFailure) throw new PosError('CONFLICT', `${what} : ${e.message} Rien n’a été modifié.`);
      throw e;
    }
    if (missing && (r.status === 404 || r.status === 410)) return null;
    if (r.status !== 200) throw AgendaRefusedError.of(graphProblem(r.res, what, r.secrets));
    return graphJson(r.res);
  };
  const readAll = async (first: string, what: string): Promise<unknown[]> => {
    const out: unknown[] = [];
    let target: string | null = first;
    for (let page = 0; target; page++) {
      if (page >= MAX_PAGES) throw new AgendaRefusedError('VALIDATION', 'Trop d’événements dans cette période : réduisez-la dans les réglages de la connexion. Rien n’a été modifié.');
      const body: Record<string, unknown> = (await read(target, what))!;
      if (!Array.isArray(body.value)) throw new PosError('CONFLICT', `${what} : réponse inattendue de Microsoft Graph. Rien n’a été modifié.`);
      out.push(...body.value);
      const next = body['@odata.nextLink'];
      target = typeof next === 'string' && next ? next : null;
    }
    return out;
  };
  const write = async (req: GraphRequest, what: string): Promise<BoundedResponse> => {
    let r: Awaited<ReturnType<GraphExchange>>;
    try {
      r = await p.exchange({ ...req, headers: { ...prefer, ...(req.body !== undefined ? { 'content-type': 'application/json' } : {}), ...req.headers } });
    } catch (e) {
      if (e instanceof GraphTransportFailure) {
        if (e.sent === 'maybe') throw new AgendaUnknownOutcomeError();
        throw new PosError('CONFLICT', `${what} : ${e.message} Rien n’a été écrit.`);
      }
      throw e;
    }
    // Une erreur du serveur ne dit pas si l'écriture a eu lieu ; 507 (plus de place) est un refus net.
    if (r.status >= 500 && r.status !== 507) throw new AgendaUnknownOutcomeError();
    if (r.status === 409 || r.status === 412) throw new AgendaConflictError();
    if (r.status === 404 || r.status === 410) throw new AgendaConflictError('L’événement n’existe plus dans l’agenda. Rien n’a été écrit.');
    if (r.status < 200 || r.status >= 300) throw graphProblem(r.res, what, r.secrets);
    return r.res;
  };

  const eventOf = (raw: unknown): AgendaEvent => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : '';
    const allDay = r.isAllDay === true;
    const moment = (v: unknown): AgendaMoment | null => {
      const m = (v ?? {}) as Record<string, unknown>;
      const at = typeof m.dateTime === 'string' ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(m.dateTime) : null;
      const zone = ianaZone(typeof m.timeZone === 'string' && m.timeZone ? m.timeZone : 'UTC');
      if (!at || !zone) return null;
      return allDay ? { date: at[1]! } : { dateTime: `${at[1]}T${at[2]}`, timeZone: zone };
    };
    const [start, end] = [moment(r.start), moment(r.end)];
    const sensitivity = typeof r.sensitivity === 'string' ? r.sensitivity.toLowerCase() : 'normal';
    const hidden = sensitivity !== 'normal' && sensitivity !== '';
    const text = (v: unknown) => (typeof v === 'string' && !hidden ? v : '');
    const key = (Array.isArray(r.singleValueExtendedProperties) ? (r.singleValueExtendedProperties as Record<string, unknown>[]) : []).find((x) => String(x?.id).toLowerCase() === GRAPH_KEY_PROPERTY.toLowerCase())?.value;
    if (!id || !start || !end) {
      const day = /^\d{4}-\d{2}-\d{2}/.exec(String((r.start as Record<string, unknown> | null | undefined)?.dateTime ?? ''))?.[0] ?? null;
      throw new AgendaUnreadError({ id, ownKey: typeof key === 'string' && key ? key : null, title: text(r.subject), private: hidden, date: day, reason: id ? UNREAD_DATES : UNREAD_NO_ID });
    }
    const revision = typeof r['@odata.etag'] === 'string' ? r['@odata.etag'] : typeof r.changeKey === 'string' && r.changeKey ? `W/"${r.changeKey}"` : null;
    return {
      id,
      uid: typeof r.iCalUId === 'string' ? r.iCalUId : id,
      // Événement organisé par quelqu'un d'autre : seul son organisateur le change.
      etag: r.isOrganizer === false ? null : revision,
      ownKey: typeof key === 'string' && key ? key : null,
      title: text(r.subject),
      description: text(r.bodyPreview),
      location: text((r.location as Record<string, unknown> | null)?.displayName),
      start,
      end: isDay(start) && isDay(end) && end.date <= start.date ? { date: addDays(start.date, 1) } : end,
      cancelled: r.isCancelled === true,
      private: hidden,
      recurring: r.type !== undefined && r.type !== 'singleInstance',
    };
  };

  const graphMoment = (m: AgendaMoment) => {
    if (isDay(m)) return { dateTime: `${m.date}T00:00:00`, timeZone: p.stationZone };
    // Fuseau du poste à défaut : même instant.
    if (isKnownTimeZone(m.timeZone)) return { dateTime: `${m.dateTime}:00`, timeZone: m.timeZone };
    const c = civilOf(momentInstant(m), p.stationZone);
    return { dateTime: `${c.date}T${c.time}:00`, timeZone: p.stationZone };
  };
  const when = (d: Pick<AgendaDraft, 'start' | 'end'>) => ({ start: graphMoment(d.start), end: graphMoment(d.end), isAllDay: isDay(d.start) });
  const written = (res: BoundedResponse, fallback?: AgendaEvent): AgendaWritten => {
    const body = graphJson(res);
    const id = typeof body.id === 'string' && body.id ? body.id : fallback?.id;
    // Écrit, mais réponse sans identifiant : l'analyse suivante retrouvera l'événement par sa clé.
    if (!id) throw new AgendaUnknownOutcomeError();
    return { id, uid: typeof body.iCalUId === 'string' ? body.iCalUId : (fallback?.uid ?? id), etag: typeof body['@odata.etag'] === 'string' ? body['@odata.etag'] : null };
  };

  const get = async (calendarId: string, id: string): Promise<AgendaEvent | null> => {
    const body = await read(`${eventAt(calendarId, id)}?${query}`, 'Lecture d’un événement', true);
    return body ? eventOf(body) : null;
  };
  /** Relecture juste avant l'écriture : la révision doit être celle de l'analyse. */
  const fresh = async (calendarId: string, id: string, etag: string): Promise<AgendaEvent> => {
    const e = await get(calendarId, id);
    if (!e) throw new AgendaConflictError('L’événement n’existe plus dans l’agenda. Rien n’a été écrit.');
    if (e.etag !== etag) throw new AgendaConflictError();
    return e;
  };

  return {
    provider: 'microsoft',
    async calendars(): Promise<AgendaCalendar[]> {
      const found = await readAll('me/calendars?$select=id,name,canEdit&$top=100', 'Liste des agendas');
      const calendars = found.flatMap((raw) => {
        const r = (raw ?? {}) as Record<string, unknown>;
        if (typeof r.id !== 'string' || !r.id) return [];
        return [{ id: r.id, label: (typeof r.name === 'string' && r.name.trim() ? r.name.trim() : 'Agenda').slice(0, 200), writable: r.canEdit !== false }];
      });
      // Un agenda illisible n'empêche pas les autres (D-1021) ; aucun lisible : la réponse n'est pas celle attendue.
      if (found.length > 0 && calendars.length === 0) throw new PosError('CONFLICT', 'Liste des agendas : réponse inattendue de Microsoft Graph.');
      return calendars;
    },
    async list({ calendarId, from, to, unread }) {
      const range = `startDateTime=${addDays(from, -1)}T00:00:00Z&endDateTime=${addDays(to, 1)}T00:00:00Z`;
      const events = (await readAll(`${calendar(calendarId)}/calendarView?${range}&${query}&$top=${PAGE}`, 'Lecture de l’agenda Outlook')).flatMap((raw) => {
        try {
          return [eventOf(raw)];
        } catch (e) {
          if (!unread || !(e instanceof AgendaUnreadError)) throw e;
          unread(e.event);
          return [];
        }
      });
      return [...new Map(events.map((e) => [e.id, e])).values()].filter((e) => touches(e, from, to));
    },
    get: ({ calendarId, id }) => get(calendarId, id),
    async create({ calendarId, draft }) {
      const same = `singleValueExtendedProperties/Any(ep: ep/id eq '${GRAPH_KEY_PROPERTY}' and ep/value eq '${draft.ownKey.replace(/'/g, "''")}')`;
      const there = (await readAll(`${calendar(calendarId)}/events?$filter=${encodeURIComponent(same)}&${query}`, 'Lecture de l’agenda Outlook')).map(eventOf).find((e) => !e.cancelled);
      if (there) throw new AgendaExistsError(there);
      const body = {
        subject: draft.title,
        body: { contentType: 'text', content: draft.description },
        ...when(draft),
        ...(draft.location ? { location: { displayName: draft.location } } : {}),
        showAs: isDay(draft.start) ? 'free' : 'busy',
        singleValueExtendedProperties: [{ id: GRAPH_KEY_PROPERTY, value: draft.ownKey }],
      };
      return written(await write({ method: 'POST', target: `${calendar(calendarId)}/events`, body: JSON.stringify(body) }, 'Création de l’événement'));
    },
    async update({ calendarId, id, etag, draft }) {
      const now = await fresh(calendarId, id, etag);
      // Seuls les champs changés partent : le texte mis en forme, les invités et les rappels d'Outlook ne sont pas touchés.
      const moved = JSON.stringify([draft.start, draft.end]) !== JSON.stringify([now.start, now.end]);
      const body = {
        ...(draft.title !== now.title ? { subject: draft.title } : {}),
        ...(draft.description !== now.description ? { body: { contentType: 'text', content: draft.description } } : {}),
        ...(draft.location !== now.location ? { location: { displayName: draft.location } } : {}),
        ...(moved ? when(draft) : {}),
      };
      if (!Object.keys(body).length) return { id, uid: now.uid, etag };
      return written(await write({ method: 'PATCH', target: eventAt(calendarId, id), headers: { 'if-match': etag }, body: JSON.stringify(body) }, 'Modification de l’événement'), now);
    },
    async remove({ calendarId, id, etag }) {
      await fresh(calendarId, id, etag);
      await write({ method: 'DELETE', target: eventAt(calendarId, id), headers: { 'if-match': etag } }, 'Retrait de l’événement');
    },
  };
}
