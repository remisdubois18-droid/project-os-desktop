/**
 * Port Google Agenda (D-587) du contrat `core/connectors/agenda/port.ts` : lit et écrit chez Google, sans rien décider. Le
 * moteur d'agenda dans les deux sens (D-586) compare, montre et applique.
 *
 * - Lecture complète : toutes les pages (`nextPageToken`), séries dépliées (`singleEvents`), sinon une erreur.
 * - Écriture conditionnelle : `If-Match` avec l'`etag` lu ; 412 → `AgendaConflictError`. La modification (`PUT`) remplace
 *   l'événement entier : il est relu juste avant, et ce que Project OS ne gère pas (invités, rappels…) est rendu tel quel.
 * - Aucun invité n'est prévenu par Project OS (`sendUpdates=none`).
 * - Une occurrence d'une série n'est jamais modifiée ni retirée.
 *
 * Documentation lue le 2026-12-24 : https://developers.google.com/workspace/calendar/api/v3/reference/events/list,
 * …/events/insert, https://developers.google.com/calendar/api/v3/reference/events/update,
 * https://developers.google.com/calendar/api/v3/reference/calendarList/list et
 * https://developers.google.com/workspace/calendar/api/guides/version-resources.
 */
import { AgendaConflictError, AgendaExistsError, AgendaRefusedError, AgendaUnknownOutcomeError, AgendaUnreadError, UNREAD_NO_ID, type AgendaCalendar, type AgendaDraft, type AgendaEvent, type AgendaPort, type AgendaWritten } from '../../../../core/connectors/agenda/port';
import { GOOGLE_KEY_PROPERTY, googleEventBody, googleUnread, readGoogleCalendar, readGoogleEvent, touches, type GoogleEventRead } from '../../../../core/connectors/google/events';
import { PosError } from '../../../../core/contracts/errors';
import { addDays } from '../../../../core/domain/dates';
import type { BoundedResponse } from '../../../../core/providers/transport';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { googleAccounts, type GoogleAccountService } from './account';
import { GoogleTransportFailure, googleJson, type GoogleRequest } from './api';

const CALENDARS_PAGE = 250;
const EVENTS_PAGE = 2500;
/** Garde contre une pagination sans fin ; au-delà, refus (jamais une liste plus courte). */
const MAX_PAGES = 40;

const eventsPath = (calendarId: string) => `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;

/** Toutes les pages d'une liste ; `head` : champs de la première page. */
async function readPages(accounts: GoogleAccountService, id: string, path: string, query: Record<string, string>, what: string): Promise<{ items: unknown[]; head: Record<string, unknown> }> {
  const items: unknown[] = [];
  let head: Record<string, unknown> | null = null;
  let pageToken: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await accounts.request(id, { method: 'GET', target: `${path}?${new URLSearchParams({ ...query, ...(pageToken ? { pageToken } : {}) }).toString()}` });
    if (res.status !== 200) throw AgendaRefusedError.of(accounts.problem(id, res, what));
    const body = googleJson(res);
    // Google rend toujours `kind` ; `items` manque quand la page est vide.
    if (typeof body.kind !== 'string' || (body.items !== undefined && !Array.isArray(body.items))) throw new PosError('CONFLICT', `${what} : réponse inattendue de Google. Rien n’a été lu.`);
    head ??= body;
    items.push(...((body.items as unknown[] | undefined) ?? []));
    if (typeof body.nextPageToken !== 'string' || !body.nextPageToken) return { items, head };
    pageToken = body.nextPageToken;
  }
  throw new AgendaRefusedError('VALIDATION', `${what} : la liste est trop longue. Réduisez la période.`);
}

/** Événements bruts et lus d'une période, avec le fuseau de l'agenda : port et relevé partagent cette lecture. */
export async function readGoogleEvents(accounts: GoogleAccountService, id: string, p: { calendarId: string; from: string; to: string }): Promise<{ read: { raw: unknown; event: GoogleEventRead | null }[]; timeZone: string }> {
  const query = {
    singleEvents: 'true',
    maxResults: String(EVENTS_PAGE),
    // Un jour de marge de chaque côté : la période est en jours civils, les bornes de Google sont des instants.
    timeMin: `${addDays(p.from, -1)}T00:00:00Z`,
    timeMax: `${addDays(p.to, 1)}T00:00:00Z`,
  };
  const { items, head } = await readPages(accounts, id, eventsPath(p.calendarId), query, 'Lecture de l’agenda');
  const timeZone = typeof head.timeZone === 'string' ? head.timeZone : 'UTC';
  const read = items.map((raw) => ({ raw, event: readGoogleEvent(raw, timeZone) })).filter((x) => !x.event || touches(x.event.event, p.from, p.to));
  return { read, timeZone };
}

export function googleAgendaPort(session: WorkspaceSession, secrets: SecretStore, accountId: string): AgendaPort {
  const accounts = googleAccounts(session, secrets);

  /** Écriture : issue inconnue dite comme telle, conflit reconnu, autres refus lisibles. */
  const write = async (req: GoogleRequest, what: string): Promise<BoundedResponse> => {
    let res: BoundedResponse;
    try {
      res = await accounts.request(accountId, req);
    } catch (e) {
      if (e instanceof GoogleTransportFailure) {
        if (e.sent === 'maybe') throw new AgendaUnknownOutcomeError();
        throw new PosError('CONFLICT', `${e.message} Rien n’a été écrit.`);
      }
      throw e;
    }
    if (res.status >= 500) throw new AgendaUnknownOutcomeError();
    if (res.status >= 200 && res.status < 300) return res;
    if (req.method !== 'POST' && [404, 409, 410, 412].includes(res.status)) throw new AgendaConflictError();
    throw accounts.problem(accountId, res, what);
  };

  const written = (res: BoundedResponse): AgendaWritten => {
    const e = googleJson(res);
    // Écrit chez Google, mais réponse illisible : l'événement existe peut-être, l'analyse le retrouvera par sa clé.
    if (typeof e.id !== 'string' || !e.id) throw new AgendaUnknownOutcomeError();
    return { id: e.id, uid: typeof e.iCalUID === 'string' && e.iCalUID ? e.iCalUID : e.id, etag: typeof e.etag === 'string' && e.etag ? e.etag : null };
  };

  /** Événement brut ; `null` : absent ou supprimé (Google garde un temps un événement supprimé, marqué annulé). */
  const fetchRaw = async (calendarId: string, id: string): Promise<Record<string, unknown> | null> => {
    const res = await accounts.request(accountId, { method: 'GET', target: `${eventsPath(calendarId)}/${encodeURIComponent(id)}` });
    if (res.status === 404 || res.status === 410) return null;
    if (res.status !== 200) throw AgendaRefusedError.of(accounts.problem(accountId, res, 'Lecture d’un événement'));
    const raw = googleJson(res);
    return raw.status === 'cancelled' ? null : raw;
  };

  /** Relecture juste avant une écriture : même révision, et pas une occurrence d'une série. */
  const current = async (p: { calendarId: string; id: string; etag: string }): Promise<Record<string, unknown>> => {
    await accounts.using(accountId, 'agenda-write');
    const raw = await fetchRaw(p.calendarId, p.id);
    if (!raw || raw.etag !== p.etag) throw new AgendaConflictError();
    if (raw.recurringEventId || raw.recurrence) throw new PosError('VALIDATION', 'Cet événement se répète : Project OS ne le modifie pas. Rien n’a été écrit.');
    return raw;
  };

  return {
    provider: 'google',

    async calendars(): Promise<AgendaCalendar[]> {
      const r = await accounts.using(accountId, 'agenda-read');
      const canWrite = accounts.usesOf(r).agenda === 'write';
      const { items } = await readPages(accounts, accountId, '/calendar/v3/users/me/calendarList', { maxResults: String(CALENDARS_PAGE) }, 'Lecture de vos agendas');
      // Un agenda illisible n'empêche pas les autres (D-1021) ; aucun lisible : la réponse n'est pas celle attendue.
      const calendars = items.map((x) => readGoogleCalendar(x, canWrite)).filter((x) => x !== null);
      if (items.length > 0 && calendars.length === 0) throw new PosError('CONFLICT', 'Lecture de vos agendas : réponse inattendue de Google.');
      return calendars;
    },

    async list(p): Promise<AgendaEvent[]> {
      await accounts.using(accountId, 'agenda-read');
      const { read } = await readGoogleEvents(accounts, accountId, p);
      return read.flatMap(({ raw, event }) => {
        if (event) return [event.event];
        // Supprimé chez Google : rien à lire, et rien à dire.
        if ((raw as { status?: unknown } | null)?.status === 'cancelled') return [];
        const u = googleUnread(raw) ?? { id: '', ownKey: null, title: '', private: false, date: null, reason: UNREAD_NO_ID };
        if (!p.unread) throw new AgendaUnreadError(u);
        p.unread(u);
        return [];
      });
    },

    async get(p): Promise<AgendaEvent | null> {
      await accounts.using(accountId, 'agenda-read');
      const raw = await fetchRaw(p.calendarId, p.id);
      if (!raw) return null;
      const read = readGoogleEvent(raw, 'UTC');
      if (!read) {
        const u = googleUnread(raw);
        throw u ? new AgendaUnreadError(u) : new PosError('CONFLICT', 'Lecture d’un événement : réponse inattendue de Google.');
      }
      return read.event;
    },

    async create(p: { calendarId: string; draft: AgendaDraft }): Promise<AgendaWritten> {
      await accounts.using(accountId, 'agenda-write');
      const { items } = await readPages(accounts, accountId, eventsPath(p.calendarId), { privateExtendedProperty: `${GOOGLE_KEY_PROPERTY}=${p.draft.ownKey}`, maxResults: '10' }, 'Lecture de l’agenda');
      const there = items.map((raw) => readGoogleEvent(raw, 'UTC')?.event).find((e) => e && !e.cancelled);
      if (there) throw new AgendaExistsError(there);
      return written(await write({ method: 'POST', target: `${eventsPath(p.calendarId)}?sendUpdates=none`, headers: { 'content-type': 'application/json' }, body: JSON.stringify(googleEventBody(p.draft)) }, 'Création de l’événement'));
    },

    async update(p): Promise<AgendaWritten> {
      const raw = await current(p);
      const target = `${eventsPath(p.calendarId)}/${encodeURIComponent(p.id)}?sendUpdates=none&conferenceDataVersion=1&supportsAttachments=true`;
      return written(await write({ method: 'PUT', target, headers: { 'content-type': 'application/json', 'if-match': p.etag }, body: JSON.stringify(googleEventBody(p.draft, raw)) }, 'Modification de l’événement'));
    },

    async remove(p): Promise<void> {
      await current(p);
      await write({ method: 'DELETE', target: `${eventsPath(p.calendarId)}/${encodeURIComponent(p.id)}?sendUpdates=none`, headers: { 'if-match': p.etag } }, 'Retrait de l’événement');
    },
  };
}
