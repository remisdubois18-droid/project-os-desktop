/**
 * Une ressource CalDAV (un VCALENDAR) lue, écrite et modifiée pour l'agenda dans les deux sens (D-586). La modification est
 * faite **dans le texte lu** : invités, rappels, pièces, notes et toute propriété que Project OS ne connaît pas sont gardés.
 * Règles : RFC 5545 (journée entière à fin exclusive, SEQUENCE qui monte), RFC 4791 § 4.1 (une ressource = un UID).
 */
import { addDays } from '../../domain/dates';
import { escapeText, foldLine, icsDate, icsTimestamp, icsZonedProperty, isKnownTimeZone, parseIcs, vtimezoneLines } from '../ics';
import { civilOf, isDay, zonedInstant } from './moments';
import type { AgendaDraft, AgendaEvent, AgendaMoment } from './port';

export const OWN_SUFFIX = '@project-os';

/** Noms de fuseau de Windows écrits par Outlook et Exchange (table CLDR `windowsZones`, territoire 001). */
const WINDOWS_ZONES: Readonly<Record<string, string>> = {
  UTC: 'UTC',
  'Romance Standard Time': 'Europe/Paris',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'GTB Standard Time': 'Europe/Bucharest',
  'E. Europe Standard Time': 'Europe/Chisinau',
  'FLE Standard Time': 'Europe/Kiev',
  'Turkey Standard Time': 'Europe/Istanbul',
  'Russian Standard Time': 'Europe/Moscow',
  'Morocco Standard Time': 'Africa/Casablanca',
  'W. Central Africa Standard Time': 'Africa/Lagos',
  'South Africa Standard Time': 'Africa/Johannesburg',
  'Egypt Standard Time': 'Africa/Cairo',
  'Israel Standard Time': 'Asia/Jerusalem',
  'Arab Standard Time': 'Asia/Riyadh',
  'Arabian Standard Time': 'Asia/Dubai',
  'Mauritius Standard Time': 'Indian/Mauritius',
  'India Standard Time': 'Asia/Calcutta',
  'China Standard Time': 'Asia/Shanghai',
  'Singapore Standard Time': 'Asia/Singapore',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'Central Pacific Standard Time': 'Pacific/Guadalcanal',
  'SA Eastern Standard Time': 'America/Cayenne',
  'SA Western Standard Time': 'America/La_Paz',
  'Atlantic Standard Time': 'America/Halifax',
  'Saint Pierre Standard Time': 'America/Miquelon',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles',
  'Hawaiian Standard Time': 'Pacific/Honolulu',
};

/** Fuseau IANA d'un `TZID` : tel quel, nom Windows, ou suffixe d'un identifiant long ; `null` : inconnu, jamais deviné. */
export function ianaZone(tzid: string): string | null {
  const t = tzid.trim();
  if (Object.hasOwn(WINDOWS_ZONES, t)) return WINDOWS_ZONES[t]!;
  if (t && isKnownTimeZone(t)) return t;
  const tail = /([A-Za-z_]+\/[A-Za-z_+\-/]+)$/.exec(t)?.[1];
  for (let s = tail; s; s = s.includes('/') ? s.slice(s.indexOf('/') + 1) : '') if (s.includes('/') && isKnownTimeZone(s)) return s;
  return null;
}

interface Block {
  /** Lignes physiques (indices compris dans `lines`) du VEVENT, bornes comprises. */
  from: number;
  to: number;
  /** Lignes dépliées de premier niveau (jamais celles d'un rappel VALARM). */
  own: { text: string; at: number; until: number }[];
}

/** Découpe en VEVENT, sans rien interpréter d'autre. */
function blocksOf(text: string): { lines: string[]; blocks: Block[] } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  while (lines.length && lines.at(-1) === '') lines.pop();
  const blocks: Block[] = [];
  let cur: Block | null = null;
  let depth = 0;
  for (let i = 0; i < lines.length; ) {
    let until = i + 1;
    let full = lines[i]!;
    while (until < lines.length && /^[ \t]/.test(lines[until]!)) full += lines[until++]!.slice(1);
    if (!cur && /^BEGIN:VEVENT\s*$/i.test(full)) {
      cur = { from: i, to: i, own: [] };
      depth = 0;
    } else if (cur) {
      if (/^BEGIN:/i.test(full)) depth += 1;
      else if (/^END:/i.test(full)) {
        if (depth === 0) {
          cur.to = until - 1;
          blocks.push(cur);
          cur = null;
        } else depth -= 1;
      } else if (depth === 0) cur.own.push({ text: full, at: i, until });
    }
    i = until;
  }
  return { lines, blocks };
}

const nameOf = (line: string): string => /^[A-Za-z0-9-]+/.exec(line)?.[0].toUpperCase() ?? '';
const valueOf = (b: Block, name: string): string | null => {
  const l = b.own.find((x) => nameOf(x.text) === name)?.text;
  if (l === undefined) return null;
  const quoted = l.replace(/"[^"]*"/g, (q) => 'x'.repeat(q.length));
  return l.slice(quoted.indexOf(':') + 1).trim();
};

export const isRecurring = (text: string): boolean => blocksOf(text).blocks.some((b) => b.own.some((l) => ['RRULE', 'RDATE', 'RECURRENCE-ID'].includes(nameOf(l.text))));

/** Durée iCalendar (`P1D`, `PT1H30M`, `P2W`) en jours et minutes ; `null` : illisible. */
export function duration(v: string): { days: number; minutes: number } | null {
  const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(v.trim());
  if (!m) return null;
  return { days: Number(m[1] ?? 0) * 7 + Number(m[2] ?? 0), minutes: Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) };
}

export class IcsUnreadable extends Error {}

/**
 * Événements d'une ressource. `id` : adresse de la ressource, suivie de `#<occurrence>` pour une série. Heure sans fuseau :
 * celle du poste. Un événement illisible lève `IcsUnreadable` : une lecture est complète, ou refusée.
 */
export function readResource(p: { text: string; id: string; etag: string | null; stationZone: string }): AgendaEvent[] {
  const { lines, blocks } = blocksOf(p.text);
  const series = isRecurring(p.text);
  return blocks.map((b) => {
    const body = lines.slice(b.from, b.to + 1).filter((l) => !/^DURATION/i.test(l));
    const e = parseIcs(['BEGIN:VCALENDAR', ...body, 'END:VCALENDAR'].join('\r\n')).events[0];
    if (!e) throw new IcsUnreadable('Un événement de l’agenda est illisible (identifiant ou date de début absents).');
    const zoneOf = (tz: string | null): string => {
      if (tz === null) return p.stationZone;
      const z = ianaZone(tz);
      if (!z) throw new IcsUnreadable(`Un événement du ${e.date} utilise un fuseau horaire inconnu (« ${tz.slice(0, 60)} »).`);
      return z;
    };
    const moment = (date: string, time: string | null, tz: string | null): AgendaMoment => (time === null ? { date } : { dateTime: `${date}T${time.slice(0, 5)}`, timeZone: zoneOf(tz) });
    const start = moment(e.date, e.time ?? null, e.timeZone ?? null);
    let end: AgendaMoment;
    const lasts = valueOf(b, 'DURATION');
    if (e.endDate) end = moment(e.endDate, e.endTime ?? null, e.endTimeZone ?? null);
    else {
      const d = lasts === null ? { days: 0, minutes: 0 } : duration(lasts);
      if (!d) throw new IcsUnreadable(`Un événement du ${e.date} a une durée illisible.`);
      if (isDay(start)) end = { date: addDays(start.date, Math.max(1, d.days)) };
      else {
        const c = civilOf(zonedInstant(addDays(e.date, d.days), start.dateTime.slice(11, 16), start.timeZone) + d.minutes * 60_000, start.timeZone);
        end = { dateTime: `${c.date}T${c.time}`, timeZone: start.timeZone };
      }
    }
    // Forme fautive tolérée : journée entière dont la fin n'est pas après le début.
    if (isDay(start) && isDay(end) && end.date <= start.date) end = { date: addDays(start.date, 1) };
    if (isDay(start) !== isDay(end)) throw new IcsUnreadable(`Un événement du ${e.date} mêle un jour et une heure.`);
    const cls = valueOf(b, 'CLASS')?.toUpperCase() ?? 'PUBLIC';
    const hidden = cls !== 'PUBLIC';
    return {
      id: series ? `${p.id}#${e.recurrenceId ?? icsStart(start)}` : p.id,
      uid: e.uid,
      etag: p.etag,
      ownKey: e.uid.endsWith(OWN_SUFFIX) ? e.uid : null,
      title: hidden ? '' : e.summary,
      description: hidden ? '' : e.description,
      location: hidden ? '' : (e.location ?? ''),
      start,
      end,
      cancelled: e.status === 'CANCELLED',
      private: hidden,
      recurring: series,
    };
  });
}

const icsStart = (m: AgendaMoment): string => (isDay(m) ? icsDate(m.date) : `${icsDate(m.dateTime)}T${m.dateTime.slice(11, 16).replace(':', '')}00`);

function momentLine(name: 'DTSTART' | 'DTEND', m: AgendaMoment): string {
  return isDay(m) ? `${name};VALUE=DATE:${icsDate(m.date)}` : icsZonedProperty(name, m.dateTime.slice(0, 10), m.dateTime.slice(11, 16), m.timeZone);
}

function zoneBlocks(d: Pick<AgendaDraft, 'start' | 'end'>, present: string): string[] {
  const years = new Map<string, Set<number>>();
  for (const m of [d.start, d.end]) if (!isDay(m) && m.timeZone !== 'UTC' && m.timeZone !== 'Etc/UTC') years.set(m.timeZone, (years.get(m.timeZone) ?? new Set()).add(Number(m.dateTime.slice(0, 4))));
  return [...years].filter(([z]) => !present.split(/\r?\n/).some((l) => l.trim() === `TZID:${z}`)).flatMap(([z, y]) => vtimezoneLines(z, [...y]));
}

const file = (lines: readonly string[]): string => `${lines.join('\r\n')}\r\n`;

/** Ressource neuve : l'UID est la clé de Project OS. Une journée entière laisse la personne libre, des heures l'occupent. */
export function newResource(d: AgendaDraft, now: string): string {
  return file(
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Project OS//Agenda dans les deux sens//FR',
      'CALSCALE:GREGORIAN',
      ...zoneBlocks(d, ''),
      'BEGIN:VEVENT',
      `UID:${d.ownKey}`,
      `DTSTAMP:${icsTimestamp(now)}`,
      'SEQUENCE:0',
      momentLine('DTSTART', d.start),
      momentLine('DTEND', d.end),
      `SUMMARY:${escapeText(d.title)}`,
      ...(d.description ? [`DESCRIPTION:${escapeText(d.description)}`] : []),
      ...(d.location ? [`LOCATION:${escapeText(d.location)}`] : []),
      isDay(d.start) ? 'TRANSP:TRANSPARENT' : 'TRANSP:OPAQUE',
      'END:VEVENT',
      'END:VCALENDAR',
    ].map(foldLine),
  );
}

/** Ressource modifiée : seules les propriétés dont la valeur change sont réécrites, tout le reste est gardé tel quel. */
export function editResource(text: string, current: AgendaEvent, d: AgendaDraft, now: string): string {
  const { lines, blocks } = blocksOf(text);
  const b = blocks[0];
  if (blocks.length !== 1 || !b || isRecurring(text)) throw new IcsUnreadable('Un événement en série n’est jamais modifié par Project OS.');
  const same = (a: AgendaMoment, z: AgendaMoment) => JSON.stringify(a) === JSON.stringify(z);
  const next = new Map<string, string | null>();
  if (d.title !== current.title) next.set('SUMMARY', `SUMMARY:${escapeText(d.title)}`);
  if (d.description !== current.description) next.set('DESCRIPTION', d.description ? `DESCRIPTION:${escapeText(d.description)}` : null);
  if (d.location !== current.location) next.set('LOCATION', d.location ? `LOCATION:${escapeText(d.location)}` : null);
  if (!same(d.start, current.start) || !same(d.end, current.end)) {
    next.set('DTSTART', momentLine('DTSTART', d.start));
    next.set('DTEND', momentLine('DTEND', d.end));
    next.set('DURATION', null);
  }
  const sequence = Number(valueOf(b, 'SEQUENCE') ?? 0);
  next.set('SEQUENCE', `SEQUENCE:${(Number.isInteger(sequence) ? sequence : 0) + 1}`);
  next.set('DTSTAMP', `DTSTAMP:${icsTimestamp(now)}`);
  next.set('LAST-MODIFIED', `LAST-MODIFIED:${icsTimestamp(now)}`);
  const skipped = new Set<number>();
  for (const l of b.own) if (next.has(nameOf(l.text))) for (let i = l.at; i < l.until; i++) skipped.add(i);
  const out: string[] = [];
  lines.forEach((l, i) => {
    if (i === b.from) out.push(...zoneBlocks(d, text), l, ...[...next.values()].filter((x): x is string => x !== null).map(foldLine));
    else if (!skipped.has(i)) out.push(l);
  });
  return file(out);
}

/** Occurrence d'une série encore présente dans la ressource : exception écrite, ou date calculée non retirée (`EXDATE`). */
export function occurrenceOf(text: string, id: string, events: readonly AgendaEvent[]): AgendaEvent | null {
  const at = id.slice(id.indexOf('#') + 1);
  const exact = events.find((e) => e.id === id);
  if (exact) return exact;
  const { blocks } = blocksOf(text);
  const i = blocks.findIndex((b) => valueOf(b, 'RECURRENCE-ID') === null);
  const master = events[i];
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/.exec(at);
  if (!master || !m || blocks[i]!.own.some((l) => nameOf(l.text) === 'EXDATE' && l.text.slice(l.text.indexOf(':') + 1).split(',').map((x) => x.trim()).includes(at))) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (isDay(master.start) || isDay(master.end)) {
    if (!isDay(master.start) || !isDay(master.end)) return null;
    const days = Math.round((Date.parse(master.end.date) - Date.parse(master.start.date)) / 86_400_000);
    return { ...master, id, start: { date }, end: { date: addDays(date, days) } };
  }
  if (m[4] === undefined) return null;
  const zone = m[6] ? 'UTC' : master.start.timeZone;
  const from = zonedInstant(date, `${m[4]}:${m[5]}`, zone);
  const lasts = zonedInstant(master.end.dateTime.slice(0, 10), master.end.dateTime.slice(11, 16), master.end.timeZone) - zonedInstant(master.start.dateTime.slice(0, 10), master.start.dateTime.slice(11, 16), master.start.timeZone);
  const [a, z] = [civilOf(from, zone), civilOf(from + lasts, zone)];
  return { ...master, id, start: { dateTime: `${a.date}T${a.time}`, timeZone: zone }, end: { dateTime: `${z.date}T${z.time}`, timeZone: zone } };
}
