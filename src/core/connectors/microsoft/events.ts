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
 * - confidentialité (`sensitivity` de Graph) : lue pour chaque événement ; tout ce qui n'est pas `normal` (privé,
 *   personnel, confidentiel, ou valeur inconnue — tenue pour privée) est **écarté par défaut** par le relevé ;
 * - une réponse mal formée est refusée, jamais devinée.
 */
import { escapeText, foldLine, icsTimestamp } from '../ics';

export const M365_ICS_PRODID = '-//Project OS//Agenda Outlook//FR';

export const M365_SENSITIVITIES = ['normal', 'personal', 'private', 'confidential'] as const;
export type M365Sensitivity = (typeof M365_SENSITIVITIES)[number];

export interface GraphEvent {
  uid: string;
  /** Identifiant Graph de l'événement (`id`), `''` s'il manque ; sert à reconnaître un événement créé par une invitation. */
  graphId: string;
  /** `normal` si Graph ne dit rien ; une valeur inconnue est tenue pour `private` (écartée par défaut). */
  sensitivity: M365Sensitivity;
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
  const declared = typeof r.sensitivity === 'string' ? r.sensitivity.trim().toLowerCase() : null;
  const sensitivity: M365Sensitivity = declared === null || declared === '' ? 'normal' : ((M365_SENSITIVITIES as readonly string[]).includes(declared) ? (declared as M365Sensitivity) : 'private');
  return {
    event: {
      uid: id,
      graphId: text(r.id, 500),
      sensitivity,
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
 * Tri du relevé avant toute écriture : `kept` (à écrire et à proposer), `withheld` (nombre d'événements non `normal`
 * écartés, sauf demande explicite `includeSensitive`), `linked` (nombre d'événements déjà créés par une invitation
 * envoyée depuis une réunion du projet — reconnus par leur `iCalUId` ou leur identifiant Graph —, jamais reproposés).
 * Un événement déjà lié n'est compté qu'à ce titre.
 */
export function selectAgendaEvents(
  events: readonly GraphEvent[],
  p: { includeSensitive: boolean; linkedUids: ReadonlySet<string>; linkedIds: ReadonlySet<string> },
): { kept: GraphEvent[]; withheld: number; linked: number } {
  const kept: GraphEvent[] = [];
  let withheld = 0;
  let linked = 0;
  for (const e of events) {
    if (p.linkedUids.has(e.uid) || (e.graphId !== '' && p.linkedIds.has(e.graphId))) linked += 1;
    else if (e.sensitivity !== 'normal' && !p.includeSensitive) withheld += 1;
    else kept.push(e);
  }
  return { kept, withheld, linked };
}

/**
 * Fichier ICS du relevé. `stamp` : horodatage du relevé. Deux événements de même identifiant : seul le premier est
 * gardé (rendu dans `duplicates`), jamais deux lignes de même identité.
 */
export function graphEventsToIcs(p: { calendarName: string; events: readonly GraphEvent[]; stamp: string; prodId?: string }): { ics: string; written: number; duplicates: number; writtenEvents: GraphEvent[] } {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${p.prodId ?? M365_ICS_PRODID}`, 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${escapeText(p.calendarName)}`];
  const seen = new Set<string>();
  const writtenEvents: GraphEvent[] = [];
  let duplicates = 0;
  for (const e of p.events) {
    const uid = safeUid(e.uid);
    if (seen.has(uid)) {
      duplicates += 1;
      continue;
    }
    seen.add(uid);
    writtenEvents.push(e);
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
  return { ics: lines.map(foldLine).join('\r\n') + '\r\n', written: seen.size, duplicates, writtenEvents };
}

const frDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

/**
 * Date et heure d'un événement du relevé, telles que la personne les lit (heures civiles du fuseau du relevé) :
 * « 20/11/2026, 09:30 – 10:30 », « 23/11/2026, journée entière », « du 20/11/2026 09:30 au 21/11/2026 10:00 ».
 * Journée entière : la fin rendue par Graph est exclusive (le lendemain à minuit), elle est ramenée au dernier jour.
 */
export function agendaWhen(e: { start: string; end: string; allDay: boolean }): string {
  const [d1, d2] = [e.start.slice(0, 10), e.end.slice(0, 10)];
  const [t1, t2] = [e.start.slice(11, 16), e.end.slice(11, 16)];
  if (e.allDay) {
    const last = new Date(Date.parse(`${d2}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    return last > d1 ? `du ${frDate(d1)} au ${frDate(last)}, journées entières` : `${frDate(d1)}, journée entière`;
  }
  return d1 === d2 ? `${frDate(d1)}, ${t1} – ${t2}` : `du ${frDate(d1)} ${t1} au ${frDate(d2)} ${t2}`;
}
