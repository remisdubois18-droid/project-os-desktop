/**
 * Événements Google Agenda ↔ contrat `agenda/port.ts` (D-587). Fonctions pures.
 *
 * - Clé de Project OS : propriété étendue **privée** `projectOsKey` (propre à la copie de l'événement dans cet agenda).
 * - `dateTime` est rendu avec un décalage qui peut être celui de l'agenda, pas celui de `timeZone` : l'heure civile est
 *   recalculée depuis l'instant dans le fuseau de l'événement.
 * - Événement privé (`visibility` `private` ou `confidential`) : ni titre, ni description, ni lieu.
 * - Occurrence d'une série : `recurringEventId` ; série elle-même : `recurrence`.
 *
 * Documentation lue le 2026-12-24 : https://developers.google.com/workspace/calendar/api/v3/reference/events/insert et
 * https://developers.google.com/workspace/calendar/api/v3/reference/events/list.
 */
import { UNREAD_DATES, type AgendaCalendar, type AgendaDraft, type AgendaEvent, type AgendaMoment, type AgendaUnread } from '../agenda/port';
import { civilIn, isTimeZone } from '../agenda/civil-time';
import type { GraphEvent } from '../microsoft/events';

export const GOOGLE_KEY_PROPERTY = 'projectOsKey';

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
/** Texte exigé entier : un identifiant coupé en désignerait un autre. */
const whole = (v: unknown, max: number): string | null => (typeof v === 'string' && v !== '' && v.length <= max ? v : null);

const WRITERS = new Set(['owner', 'writer', 'writerWithoutPrivateAccess']);

export function readGoogleCalendar(raw: unknown, canWrite: boolean): AgendaCalendar | null {
  const o = obj(raw);
  const id = whole(o.id, 1000);
  if (!id) return null;
  return { id, label: text(o.summaryOverride, 300).trim() || text(o.summary, 300).trim() || id, writable: canWrite && WRITERS.has(String(o.accessRole)) };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function moment(raw: unknown, fallbackZone: string): { moment: AgendaMoment; seconds: string } | null {
  const o = obj(raw);
  const date = text(o.date, 10);
  if (DAY.test(date)) return { moment: { date }, seconds: `${date}T00:00:00` };
  const instant = Date.parse(text(o.dateTime, 40));
  const own = text(o.timeZone, 100);
  const timeZone = isTimeZone(own) ? own : isTimeZone(fallbackZone) ? fallbackZone : 'UTC';
  const civil = civilIn(instant, timeZone);
  return civil ? { moment: { dateTime: civil.slice(0, 16), timeZone }, seconds: civil } : null;
}

export interface GoogleEventRead {
  event: AgendaEvent;
  /** Heures civiles avec secondes, pour le relevé. */
  start: string;
  end: string;
  updated: string | null;
}

/** Événement lu ; `null` si sa forme est inattendue (jamais deviné). `fallbackZone` : fuseau de l'agenda. */
export function readGoogleEvent(raw: unknown, fallbackZone: string): GoogleEventRead | null {
  const o = obj(raw);
  const id = whole(o.id, 1024);
  const start = moment(o.start, fallbackZone);
  const end = moment(o.end, fallbackZone);
  if (!id || !start || !end || 'date' in start.moment !== 'date' in end.moment) return null;
  const hidden = o.visibility === 'private' || o.visibility === 'confidential';
  const updated = text(o.updated, 40);
  return {
    event: {
      id,
      uid: whole(o.iCalUID, 1024) ?? id,
      etag: whole(o.etag, 500),
      ownKey: whole(obj(obj(o.extendedProperties).private)[GOOGLE_KEY_PROPERTY], 1024),
      title: hidden ? '' : text(o.summary, 1000),
      description: hidden ? '' : text(o.description, 8192),
      location: hidden ? '' : text(o.location, 1000),
      start: start.moment,
      end: end.moment,
      cancelled: o.status === 'cancelled',
      private: hidden,
      recurring: typeof o.recurringEventId === 'string' || (Array.isArray(o.recurrence) && o.recurrence.length > 0),
    },
    start: start.seconds,
    end: end.seconds,
    updated: Number.isNaN(Date.parse(updated)) ? null : updated,
  };
}

/** Événement présent mais illisible (`readGoogleEvent` a rendu `null`) ; `null` : pas même un identifiant. */
export function googleUnread(raw: unknown): AgendaUnread | null {
  const o = obj(raw);
  const id = whole(o.id, 1024);
  if (!id) return null;
  const hidden = o.visibility === 'private' || o.visibility === 'confidential';
  const day = /^\d{4}-\d{2}-\d{2}/.exec(text(obj(o.start).date, 10) || text(obj(o.start).dateTime, 40))?.[0] ?? null;
  return { id, ownKey: whole(obj(obj(o.extendedProperties).private)[GOOGLE_KEY_PROPERTY], 1024), title: hidden ? '' : text(o.summary, 500), private: hidden, date: day, reason: UNREAD_DATES };
}

/** Texte inchangé : rendu tel que Google le garde, même s'il dépasse ce que Project OS lit. */
const unlessSame = (kept: unknown, read: string | undefined, next: string): unknown => (read === next ? kept : next);

const writtenMoment = (m: AgendaMoment) => ('date' in m ? { date: m.date } : { dateTime: `${m.dateTime}:00`, timeZone: m.timeZone });

/**
 * Corps écrit. `current` : événement lu juste avant (le service remplace l'événement entier) ; tout ce que Project OS ne
 * gère pas (invités, rappels, couleur, autres propriétés) est rendu tel quel. Un événement né dans l'agenda ne reçoit jamais
 * la clé de Project OS : il resterait sinon pris pour un événement de Project OS, qu'on propose de retirer.
 */
export function googleEventBody(draft: AgendaDraft, current: Record<string, unknown> = {}): Record<string, unknown> {
  const extended = obj(current.extendedProperties);
  const own = obj(extended.private);
  const read = readGoogleEvent(current, 'UTC')?.event;
  const keyed = !read || own[GOOGLE_KEY_PROPERTY] !== undefined;
  return {
    ...current,
    summary: unlessSame(current.summary, read?.title, draft.title),
    description: unlessSame(current.description, read?.description, draft.description),
    location: unlessSame(current.location, read?.location, draft.location),
    start: writtenMoment(draft.start),
    end: writtenMoment(draft.end),
    ...(keyed ? { extendedProperties: { ...extended, private: { ...own, [GOOGLE_KEY_PROPERTY]: draft.ownKey } } } : {}),
  };
}

const dayOf = (m: AgendaMoment) => ('date' in m ? m.date : m.dateTime.slice(0, 10));

/** L'événement touche `[from, to[` (jours civils) ; un événement sans durée compte pour son jour. */
export function touches(e: Pick<AgendaEvent, 'start' | 'end'>, from: string, to: string): boolean {
  const start = dayOf(e.start);
  if (start >= to) return false;
  if (start >= from) return true;
  return 'date' in e.end ? e.end.date > from : e.end.dateTime > `${from}T00:00`;
}

/** Forme du relevé d'agenda déjà employée pour Outlook (`microsoft/events.ts`), lue ensuite par l'agenda entrant. */
export function toReadingEvent(raw: unknown, read: GoogleEventRead): GraphEvent {
  const { event } = read;
  const o = obj(raw);
  return {
    // Chaque occurrence d'une série porte le même iCalUID : son identifiant propre la distingue.
    uid: event.recurring ? event.id : event.uid,
    graphId: event.id,
    sensitivity: o.visibility === 'confidential' ? 'confidential' : event.private ? 'private' : 'normal',
    subject: text(o.summary, 500),
    description: text(o.description, 2000),
    location: text(o.location, 500),
    allDay: 'date' in event.start,
    cancelled: event.cancelled,
    start: read.start,
    end: read.end,
    timeZone: 'date' in event.start ? 'UTC' : event.start.timeZone,
    categories: [],
    lastModified: read.updated,
  };
}
