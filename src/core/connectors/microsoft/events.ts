/**
 * Événements d'agenda Microsoft Graph → agenda iCalendar (chantier CONN-M365, UC-39) : le relevé d'une période est écrit
 * comme un fichier `.ics`, lu ensuite par **l'agenda entrant existant** (`UC39.agenda-entrant` : `ics.ts`, analyse puis
 * application confirmée). Aucun second mécanisme de proposition : ce fichier ne fait que traduire. Fonctions pures.
 *
 * - identité : `iCalUId` (propre à chaque occurrence d'une série), sinon l'identifiant Graph ;
 * - dates : gardées telles que rendues par Graph dans le fuseau demandé (jour civil et heure), `TZID` écrit ; `UTC` → `Z` ;
 * - journée entière : `VALUE=DATE`, fin exclusive ;
 * - lieu : ajouté à la description (l'agenda entrant n'a pas de colonne « lieu ») ;
 * - événement annulé : `STATUS:CANCELLED` (l'agenda entrant le signale, sans rien supprimer) ;
 * - une réponse mal formée est refusée, jamais devinée.
 */
import { escapeText, foldLine, icsTimestamp } from '../ics';

export const M365_ICS_PRODID = '-//Project OS//Agenda Outlook//FR';

export interface GraphEvent {
  uid: string;
  subject: string;
  description: string;
  location: string;
  allDay: boolean;
  cancelled: boolean;
  /** `AAAA-MM-JJTHH:MM:SS` (heure civile dans `timeZone`). */
  start: string;
  end: string;
  timeZone: string;
  categories: string[];
  lastModified: string | null;
}

const LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/;
/** Nom de fuseau sûr pour un paramètre `TZID` (IANA ou nom Windows) : jamais de guillemet, de « ; » ni de « : ». */
const TZ = /^[A-Za-z0-9_+\-/. ()]{1,80}$/;

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

/** Lecture stricte d'un événement rendu par Graph ; `null` avec la cause si la forme est inattendue. */
export function readGraphEvent(raw: unknown): { event: GraphEvent | null; problem: string | null } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const id = text(r.iCalUId, 500) || text(r.id, 500);
  const start = (r.start ?? {}) as Record<string, unknown>;
  const end = (r.end ?? {}) as Record<string, unknown>;
  const s = LOCAL.exec(text(start.dateTime, 40));
  const e = LOCAL.exec(text(end.dateTime, 40));
  const tz = text(start.timeZone, 80) || 'UTC';
  if (!id) return { event: null, problem: 'événement sans identifiant' };
  if (!s || !e) return { event: null, problem: `événement « ${text(r.subject, 80) || id.slice(0, 20)} » : date illisible` };
  if (!TZ.test(tz)) return { event: null, problem: `événement « ${text(r.subject, 80) || id.slice(0, 20)} » : fuseau illisible` };
  const location = text(((r.location ?? {}) as Record<string, unknown>).displayName, 500);
  return {
    event: {
      uid: id,
      subject: text(r.subject, 500),
      description: text(r.bodyPreview, 2000),
      location,
      allDay: r.isAllDay === true,
      cancelled: r.isCancelled === true,
      start: `${s[1]}T${s[2]}`,
      end: `${e[1]}T${e[2]}`,
      timeZone: tz,
      categories: Array.isArray(r.categories) ? r.categories.filter((c): c is string => typeof c === 'string').slice(0, 25).map((c) => c.slice(0, 100)) : [],
      lastModified: typeof r.lastModifiedDateTime === 'string' && !Number.isNaN(Date.parse(r.lastModifiedDateTime)) ? r.lastModifiedDateTime : null,
    },
    problem: null,
  };
}

const compact = (local: string) => local.replace(/[-:]/g, '');

function dateLine(name: 'DTSTART' | 'DTEND', e: GraphEvent, local: string): string {
  if (e.allDay) return `${name};VALUE=DATE:${compact(local.slice(0, 10))}`;
  if (e.timeZone.toUpperCase() === 'UTC') return `${name}:${compact(local)}Z`;
  return `${name};TZID=${e.timeZone}:${compact(local)}`;
}

/** UID sans caractère de contrôle ni retour à la ligne (une ligne de contenu par propriété). */
const safeUid = (uid: string) => uid.replace(/[\u0000-\u001F\u007F]/g, '');

/**
 * Fichier ICS du relevé. `stamp` : horodatage du relevé. Deux événements de même identifiant : seul le premier est
 * gardé (rendu dans `duplicates`), jamais deux lignes de même identité.
 */
export function graphEventsToIcs(p: { calendarName: string; events: readonly GraphEvent[]; stamp: string }): { ics: string; written: number; duplicates: number } {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${M365_ICS_PRODID}`, 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${escapeText(p.calendarName)}`];
  const seen = new Set<string>();
  let duplicates = 0;
  for (const e of p.events) {
    const uid = safeUid(e.uid);
    if (seen.has(uid)) {
      duplicates += 1;
      continue;
    }
    seen.add(uid);
    const description = [e.description, e.location ? `Lieu : ${e.location}` : ''].filter(Boolean).join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${icsTimestamp(p.stamp)}`,
      ...(e.lastModified ? [`LAST-MODIFIED:${icsTimestamp(e.lastModified)}`] : []),
      dateLine('DTSTART', e, e.start),
      dateLine('DTEND', e, e.end),
      `SUMMARY:${escapeText(e.subject || '(sans objet)')}`,
      ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
      ...(e.categories.length ? [`CATEGORIES:${e.categories.map(escapeText).join(',')}`] : []),
      ...(e.cancelled ? ['STATUS:CANCELLED'] : []),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return { ics: lines.map(foldLine).join('\r\n') + '\r\n', written: seen.size, duplicates };
}
