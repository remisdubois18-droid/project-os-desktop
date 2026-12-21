/**
 * Écriture d'un agenda iCalendar (RFC 5545) pour le connecteur d'agenda sortant (UC-39), sans dépendance.
 * - fins de ligne CRLF ; lignes repliées à 75 octets (UTF-8) par CRLF + espace, sans couper un caractère ;
 * - texte échappé : `\` → `\\`, `;` → `\;`, `,` → `\,`, retour à la ligne → `\n` ;
 * - événements « journée entière » : `DTSTART;VALUE=DATE` et `DTEND;VALUE=DATE` (lendemain, borne exclusive) ;
 * - événements à heures (mandat D-288, heures) : `DTSTART;TZID=<fuseau>` et `DTEND;TZID=<fuseau>` en heure locale du fuseau,
 *   avec un `VTIMEZONE` par fuseau employé, dont les changements d'heure sont lus dans la base des fuseaux du poste (`Intl`),
 *   jamais calculés à la main ; fuseau `UTC` : valeurs en `Z`, sans `VTIMEZONE` ;
 * - identifiant stable (`UID`) et numéro de révision (`SEQUENCE`) : une mise à jour du fichier remplace l'événement
 *   dans l'agenda qui l'a importé ou qui s'y abonne, au lieu de le dupliquer.
 */
import { addDays } from '../domain/dates';

export interface CalendarEvent {
  uid: string;
  /** Date de l'événement (AAAA-MM-JJ). */
  date: string;
  summary: string;
  description: string;
  categories: string[];
  sequence: number;
  /** Horodatage ISO de la dernière modification de l'objet source, s'il est connu. */
  lastModified: string | null;
  /** Mandat D-288, heures : heures locales (`HH:MM`) et fuseau IANA ; absent : « journée entière ». */
  hours?: { start: string; end: string; timeZone: string };
  /**
   * R2 (D-480) : événement principal d'une série. `rule` : règle de répétition (RRULE, sans le préfixe) ; `exceptDates` : dates
   * prévues retirées (EXDATE), écrites au format du début de l'événement ; `lastYear` : année de la dernière séance connue (fuseaux).
   */
  repeat?: { rule: string; exceptDates: string[]; lastYear: number };
  /**
   * R2 (D-480) : séance d'une série modifiée seule (même `uid` que l'événement principal) : date prévue par la règle et format du
   * début de l'événement principal (`RECURRENCE-ID`).
   */
  recurrenceOf?: { date: string; start: { time: string; timeZone: string } | null };
}

/** R2 (D-480) : valeur d'une date de série au format du début de l'événement principal (EXDATE, RECURRENCE-ID). */
export function icsSeriesDate(name: 'EXDATE' | 'RECURRENCE-ID', dates: readonly string[], start: { time: string; timeZone: string } | null): string {
  if (!start) return `${name};VALUE=DATE:${dates.map(icsDate).join(',')}`;
  const values = dates.map((d) => `${icsDate(d)}T${start.time.replace(':', '')}00`);
  return start.timeZone === 'UTC' || start.timeZone === 'Etc/UTC' ? `${name}:${values.map((v) => `${v}Z`).join(',')}` : `${name};TZID=${start.timeZone}:${values.join(',')}`;
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Fuseaux horaires (mandat D-288, heures) : décalages lus dans la base des fuseaux du poste (`Intl`), jamais supposés.   */
/* ------------------------------------------------------------------------------------------------------------------ */

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

function zoneFormat(zone: string): Intl.DateTimeFormat {
  let f = zoneFormats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    zoneFormats.set(zone, f);
  }
  return f;
}

/** Vrai si le fuseau IANA est connu de ce poste. */
export function isKnownTimeZone(zone: string): boolean {
  try {
    zoneFormat(zone);
    return true;
  } catch {
    return false;
  }
}

/** Décalage (minutes, positif à l'est) du fuseau à un instant donné. */
export function zoneOffsetMinutes(zone: string, epochMs: number): number {
  const at = Math.floor(epochMs / 1000) * 1000;
  const parts: Record<string, number> = {};
  for (const p of zoneFormat(zone).formatToParts(new Date(at))) if (p.type !== 'literal') parts[p.type] = Number(p.value);
  const wall = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour! % 24, parts.minute!, parts.second!);
  return Math.round((wall - at) / 60_000);
}

/** Changements d'heure du fuseau dans `[from, to[` (instant du changement, décalages avant et après). */
export function zoneTransitions(zone: string, from: number, to: number): { at: number; from: number; to: number }[] {
  const step = 6 * 3_600_000;
  const out: { at: number; from: number; to: number }[] = [];
  let t = from;
  let off = zoneOffsetMinutes(zone, t);
  while (t < to) {
    const next = Math.min(t + step, to);
    const offNext = zoneOffsetMinutes(zone, next);
    if (offNext !== off) {
      let lo = t;
      let hi = next;
      while (hi - lo > 60_000) {
        const mid = lo + Math.floor((hi - lo) / 120_000) * 60_000;
        if (zoneOffsetMinutes(zone, mid) === off) lo = mid;
        else hi = mid;
      }
      if (hi < to) out.push({ at: hi, from: off, to: offNext });
    }
    t = next;
    off = offNext;
  }
  return out;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

function offsetText(minutes: number): string {
  const a = Math.abs(minutes);
  return `${minutes < 0 ? '-' : '+'}${pad2(Math.floor(a / 60))}${pad2(a % 60)}`;
}

/** Heure locale (`AAAAMMJJTHHMMSS`) d'un instant vu avec un décalage donné. */
function localStamp(epochMs: number, offsetMinutes: number): string {
  const d = new Date(epochMs + offsetMinutes * 60_000);
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}`;
}

/**
 * Composant `VTIMEZONE` d'un fuseau pour les années données : une observance au 1er janvier de la première année, puis une
 * par changement d'heure jusqu'à la fin de la dernière (`DAYLIGHT` quand le décalage dépasse le plus petit de la période).
 * Lu dans la base des fuseaux du poste ; aucune règle d'heure d'été écrite à la main.
 */
export function vtimezoneLines(zone: string, years: number[], openEnded = false): string[] {
  const first = Math.min(...years);
  const last = Math.max(...years);
  const startGuess = Date.UTC(first, 0, 1);
  const startOff = zoneOffsetMinutes(zone, startGuess);
  const start = startGuess - startOff * 60_000; // 1er janvier, 00:00 locale
  const end = Date.UTC(last + 1, 0, 1);
  const changes = zoneTransitions(zone, start, end);
  const lowest = Math.min(zoneOffsetMinutes(zone, start), ...changes.map((c) => c.to));
  const observance = (at: number, from: number, to: number) => {
    const kind = to > lowest ? 'DAYLIGHT' : 'STANDARD';
    return [`BEGIN:${kind}`, `DTSTART:${localStamp(at, from)}`, `TZOFFSETFROM:${offsetText(from)}`, `TZOFFSETTO:${offsetText(to)}`, `END:${kind}`];
  };
  const initial = zoneOffsetMinutes(zone, start);
  // R2 (D-480) : série sans fin : les deux changements d'heure de la dernière année se répètent chaque année (`RRULE`), pour que le
  // fuseau décrive toutes les séances à venir (RFC 5545 §3.6.5), quand ils tombent un « n-ième » ou « dernier » jour de la semaine.
  const lastYear = changes.filter((c) => new Date(c.at + c.from * 60_000).getUTCFullYear() === last);
  const yearly = openEnded && lastYear.length === 2 ? new Map(lastYear.map((c) => [c, yearlyRule(c.at, c.from)])) : null;
  return [
    'BEGIN:VTIMEZONE',
    `TZID:${zone}`,
    ...observance(start, initial, initial),
    ...changes.flatMap((c) => {
      const lines = observance(c.at, c.from, c.to);
      const rule = yearly?.get(c);
      return rule ? [...lines.slice(0, -1), `RRULE:${rule}`, lines.at(-1)!] : lines;
    }),
    'END:VTIMEZONE',
  ];
}

/** Règle annuelle d'un changement d'heure (« le dernier dimanche d'octobre », « le 2e dimanche de mars »), d'après son jour local. */
function yearlyRule(at: number, offset: number): string {
  const d = new Date(at + offset * 60_000);
  const day = d.getUTCDate();
  const days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  const rank = day + 7 > days ? -1 : Math.ceil(day / 7);
  return `FREQ=YEARLY;BYMONTH=${d.getUTCMonth() + 1};BYDAY=${rank}${['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d.getUTCDay()]}`;
}

/**
 * Mise en forme d'un début ou d'une fin d'événement à heures (règle unique, mandat D-288, heures) : heure locale du fuseau,
 * sans conversion (`DTSTART;TZID=Europe/Paris:20261215T140000`), ou en `Z` pour le fuseau `UTC`.
 */
export function icsZonedProperty(name: 'DTSTART' | 'DTEND', date: string, time: string, zone: string): string {
  const value = `${icsDate(date)}T${time.replace(':', '')}00`;
  return zone === 'UTC' || zone === 'Etc/UTC' ? `${name}:${value}Z` : `${name};TZID=${zone}:${value}`;
}

/**
 * Échappement d'une valeur TEXT (RFC 5545 §3.3.11). Les caractères de contrôle, interdits dans une valeur TEXT (hors
 * tabulation et retour à la ligne, échappé), sont retirés.
 */
export function escapeText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n?|\n/g, '\\n');
}

function utf8Length(cp: number): number {
  return cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
}

/** Repli d'une ligne de contenu à 75 octets au plus par ligne physique (RFC 5545 §3.1). */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = utf8Length(ch.codePointAt(0)!);
    if (bytes + n > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
      limit = 74; // la ligne de continuation commence par une espace
    }
    current += ch;
    bytes += n;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** `AAAA-MM-JJ` → `AAAAMMJJ`. */
export function icsDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, '');
}

/** Horodatage ISO → `AAAAMMJJTHHMMSSZ` (UTC). */
export function icsTimestamp(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/** Fichier ICS complet. `stamp` : horodatage de l'export (DTSTAMP), identique pour tous les événements. */
export function buildIcs(p: { calendarName: string; events: CalendarEvent[]; stamp: string }): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Project OS//Connecteur agenda//FR',
    'CALSCALE:GREGORIAN',
    `NAME:${escapeText(p.calendarName)}`,
    `X-WR-CALNAME:${escapeText(p.calendarName)}`,
  ];
  const zoneYears = new Map<string, Set<number>>();
  for (const e of p.events) {
    if (!e.hours || e.hours.timeZone === 'UTC' || e.hours.timeZone === 'Etc/UTC') continue;
    const years = zoneYears.get(e.hours.timeZone) ?? new Set<number>();
    const first = Number(e.date.slice(0, 4));
    years.add(first);
    // Série (R2) : fuseau décrit jusqu'à l'année de sa dernière séance connue (au plus vingt ans).
    if (e.repeat) for (let y = first + 1; y <= Math.min(e.repeat.lastYear, first + 20); y++) years.add(y);
    if (e.recurrenceOf) years.add(Number(e.recurrenceOf.date.slice(0, 4)));
    zoneYears.set(e.hours.timeZone, years);
  }
  // Série sans fin (règle sans UNTIL ni COUNT) : le fuseau se répète chaque année après la dernière année décrite.
  const openZones = new Set(p.events.filter((e) => e.repeat && e.hours && !/;(UNTIL|COUNT)=/.test(`;${e.repeat.rule}`)).map((e) => e.hours!.timeZone));
  for (const [zone, years] of [...zoneYears].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) lines.push(...vtimezoneLines(zone, [...years], openZones.has(zone)));
  for (const e of p.events) {
    const h = e.hours;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${icsTimestamp(p.stamp)}`,
      ...(e.lastModified ? [`LAST-MODIFIED:${icsTimestamp(e.lastModified)}`] : []),
      `SEQUENCE:${e.sequence}`,
      ...(e.recurrenceOf ? [icsSeriesDate('RECURRENCE-ID', [e.recurrenceOf.date], e.recurrenceOf.start)] : []),
      ...(h
        ? [icsZonedProperty('DTSTART', e.date, h.start, h.timeZone), icsZonedProperty('DTEND', e.date, h.end, h.timeZone)]
        : [`DTSTART;VALUE=DATE:${icsDate(e.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(e.date, 1))}`]),
      ...(e.repeat ? [`RRULE:${e.repeat.rule}`, ...(e.repeat.exceptDates.length ? [icsSeriesDate('EXDATE', e.repeat.exceptDates, h ? { time: h.start, timeZone: h.timeZone } : null)] : [])] : []),
      `SUMMARY:${escapeText(e.summary)}`,
      ...(e.description ? [`DESCRIPTION:${escapeText(e.description)}`] : []),
      ...(e.categories.length ? [`CATEGORIES:${e.categories.map(escapeText).join(',')}`] : []),
      // Une réunion à heures occupe le créneau ; une échéance ou une journée entière le laisse libre.
      h ? 'TRANSP:OPAQUE' : 'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** Relecture minimale (tests, contrôle) : lignes dépliées d'un fichier ICS. */
export function unfoldIcs(text: string): string[] {
  return text
    .replace(/\r\n[ \t]/g, '')
    .split('\r\n')
    .filter((l) => l !== '');
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Lecture d'un agenda iCalendar (mission 4, CalDAV et import `.ics`) : sans dépendance, bornée, jamais exécutée.      */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Événement lu (VEVENT). Les dates sont gardées telles qu'écrites (jour civil de la valeur ; heure si elle existe). */
export interface ParsedEvent {
  uid: string;
  summary: string;
  description: string;
  /** Jour de début (AAAA-MM-JJ) tel qu'écrit dans la valeur (fuseau `TZID` ou UTC non converti, limite écrite). */
  date: string;
  /** Heure de début (HH:MM, ou HH:MM:SS si les secondes sont non nulles), `null` pour un événement « journée entière ». */
  time: string | null;
  /** `TZID` de la date de début, `UTC` pour une valeur en `Z`, `null` pour une date ou une heure flottante. */
  timeZone: string | null;
  /** Jour de fin exclusif pour une date, ou jour de fin pour une date-heure ; `null` si absent. */
  endDate: string | null;
  /** Heure et fuseau de fin conservés séparément, sans conversion du jour civil. */
  endTime: string | null;
  endTimeZone: string | null;
  sequence: number;
  status: string | null;
  categories: string[];
  lastModified: string | null;
  /** Règle de récurrence présente : seule la première occurrence est lue (limite écrite). */
  recurring: boolean;
  /**
   * Champs de lien d'une invitation (mandat D-288, ti-invitation, TI-0 : ajout seul), présents seulement s'ils sont écrits :
   * `URL` (adresse brute, non jugée), `LOCATION` (texte déséchappé), `CONFERENCE` (adresses, RFC 7986, dans l'ordre),
   * `X-MICROSOFT-SKYPETEAMSMEETINGURL` (lien Teams d'Outlook). Aucun n'est jamais suivi ni ouvert par le lecteur : le jugement
   * du lien revient à la règle unique des liens (`meetingAccessLink`).
   */
  url?: string;
  location?: string;
  conference?: string[];
  teamsMeetingUrl?: string;
  /** `X-GOOGLE-CONFERENCE` (lien Meet de Google Agenda), relance 1 de ti-invitation : présent seulement s'il est écrit. */
  googleConference?: string;
  /** `RECURRENCE-ID` (exception d'une série), relance 1 de ti-invitation : présent seulement s'il est écrit. */
  recurrenceId?: string;
  /** R2 (D-480) : `RECURRENCE-ID` lu comme une date (jour, heure, fuseau), s'il est lisible. */
  recurrenceAt?: IcsDateValue;
  /** R2 (D-480) : paramètre `RANGE` du `RECURRENCE-ID` (`THISANDFUTURE` : la modification vaut aussi pour les séances suivantes). */
  recurrenceRange?: string;
  /** R2 (D-480) : règles `RRULE` écrites (valeurs brutes, dans l'ordre). */
  rrules?: string[];
  /** R2 (D-480) : dates retirées (`EXDATE`), lues ; une valeur illisible est dite dans `problems`. */
  exdates?: IcsDateValue[];
  /** R2 (D-480) : présence de `RDATE` (dates ajoutées) ou d'`EXRULE` (règle d'exclusion), que l'outil ne reprend pas. */
  rdate?: boolean;
  exrule?: boolean;
  /**
   * R2 (D-480) : séances de la série modifiées seules (même `UID`, avec `RECURRENCE-ID`), rattachées à l'événement principal au lieu
   * d'être comptées comme des doublons.
   */
  overrides?: ParsedEvent[];
}

/** Date lue d'une valeur DATE ou DATE-TIME (jour, heure, fuseau `TZID`, `UTC` ou `null` si flottante). */
export interface IcsDateValue {
  date: string;
  time: string | null;
  timeZone: string | null;
}

/** Remarque de lecture d'un agenda qui contient des événements récurrents (lecteurs qui ne lisent que la première date). */
export const ICS_RECURRING_PROBLEM = 'Événements récurrents : seule la première occurrence est lue.';

export interface IcsParseResult {
  calendarName: string | null;
  events: ParsedEvent[];
  /** Problèmes lisibles (ligne, cause) ; un événement illisible est ignoré, jamais deviné. */
  problems: string[];
}

/** Bornes de lecture (fichier d'échange) : au-delà, la lecture s'arrête avec un message. */
export const ICS_MAX_EVENTS = 5000;
export const ICS_MAX_LINE = 10_000;

/** Échappement inverse d'une valeur TEXT (RFC 5545 §3.3.11). */
export function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

/** Découpe d'une valeur TEXT à plusieurs éléments (`CATEGORIES`) sur les virgules non échappées. */
function splitList(value: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < value.length; i++) {
    const c = value[i]!;
    if (c === '\\' && i + 1 < value.length) {
      cur += c + value[i + 1];
      i++;
    } else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map(unescapeText).map((s) => s.trim()).filter((s) => s !== '');
}

interface ContentLine {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** Ligne de contenu `NOM;PARAM=valeur;…:valeur` (paramètres entre guillemets permis). `null` si illisible. */
function parseLine(line: string): ContentLine | null {
  let i = 0;
  let inQuote = false;
  let colon = -1;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuote = !inQuote;
    else if (c === ':' && !inQuote) {
      colon = i;
      break;
    }
  }
  if (colon < 1) return null;
  const head = line.slice(0, colon);
  const parts: string[] = [];
  let cur = '';
  inQuote = false;
  for (const c of head) {
    if (c === '"') inQuote = !inQuote;
    if (c === ';' && !inQuote) {
      parts.push(cur);
      cur = '';
    } else cur += c;
  }
  parts.push(cur);
  const name = parts[0]!.toUpperCase();
  if (!/^[A-Z0-9-]+$/.test(name)) return null;
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name, params, value: line.slice(colon + 1) };
}

/** Valeur DATE ou DATE-TIME → jour, heure et fuseau. `null` si illisible. */
function parseDateValue(l: ContentLine): { date: string; time: string | null; timeZone: string | null } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(l.value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, sec, z] = m;
  const date = `${y}-${mo}-${d}`;
  const ref = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(ref.getTime()) || ref.toISOString().slice(0, 10) !== date) return null;
  const valueType = l.params.VALUE?.toUpperCase();
  if (valueType && valueType !== 'DATE' && valueType !== 'DATE-TIME') return null;
  if (valueType === 'DATE' && h !== undefined || valueType === 'DATE-TIME' && h === undefined) return null;
  if (h === undefined) return l.params.TZID ? null : { date, time: null, timeZone: null };
  if (Number(h) > 23 || Number(mi) > 59 || Number(sec) > 60 || z && l.params.TZID) return null;
  return { date, time: `${h}:${mi}${sec === '00' ? '' : `:${sec}`}`, timeZone: z ? 'UTC' : (l.params.TZID ?? null) };
}

/** Horodatage `AAAAMMJJTHHMMSSZ` → ISO ; `null` sinon. */
function parseStamp(value: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Lecture d'un fichier ICS : lignes dépliées (CRLF ou LF, suivi d'une espace ou d'une tabulation), composants VEVENT
 * (les VTIMEZONE, VALARM et autres sont ignorés), valeurs TEXT déséchappées. Un événement sans `UID` ou sans `DTSTART`
 * lisible est ignoré avec un problème nommé ; rien n'est deviné. Récurrences : première occurrence seulement.
 */
export function parseIcs(text: string): IcsParseResult {
  const problems: string[] = [];
  const events: ParsedEvent[] = [];
  let calendarName: string | null = null;
  const lines = text.replace(/^\uFEFF/, '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const stack: string[] = [];
  let cur: Partial<ParsedEvent> & { line?: number; badStart?: boolean } | null = null;
  let sawCalendar = false;
  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n]!;
    if (raw.trim() === '') continue;
    if (raw.length > ICS_MAX_LINE) {
      problems.push(`Ligne ${n + 1} : trop longue (plus de ${ICS_MAX_LINE} caractères), ignorée.`);
      continue;
    }
    const l = parseLine(raw);
    if (!l) {
      problems.push(`Ligne ${n + 1} : illisible, ignorée.`);
      continue;
    }
    if (l.name === 'BEGIN') {
      const comp = l.value.trim().toUpperCase();
      stack.push(comp);
      if (comp === 'VCALENDAR') sawCalendar = true;
      if (comp === 'VEVENT' && stack.length === 2 && stack[0] === 'VCALENDAR') {
        if (events.length >= ICS_MAX_EVENTS) {
          problems.push(`Plus de ${ICS_MAX_EVENTS} événements : lecture arrêtée.`);
          break;
        }
        cur = { line: n + 1, summary: '', description: '', categories: [], sequence: 0, status: null, lastModified: null, recurring: false, endDate: null, endTime: null, endTimeZone: null };
      }
      continue;
    }
    if (l.name === 'END') {
      const comp = l.value.trim().toUpperCase();
      if (stack[stack.length - 1] !== comp) {
        problems.push(`Ligne ${n + 1} : fin de « ${comp} » inattendue.`);
        continue;
      }
      stack.pop();
      if (comp === 'VEVENT' && cur && stack.length === 1) {
        if (!cur.uid) problems.push(`Événement de la ligne ${cur.line} : sans identifiant (UID), ignoré.`);
        else if (!cur.date) problems.push(`Événement « ${cur.uid} » : date de début absente ou illisible, ignoré.`);
        else events.push(cur as ParsedEvent);
        cur = null;
      }
      continue;
    }
    if (stack.length === 1 && stack[0] === 'VCALENDAR' && (l.name === 'X-WR-CALNAME' || l.name === 'NAME')) {
      calendarName ??= unescapeText(l.value);
      continue;
    }
    if (!cur || stack.length !== 2) continue; // propriétés des autres composants (VTIMEZONE, VALARM…) : ignorées
    switch (l.name) {
      case 'UID':
        cur.uid = l.value.trim();
        break;
      case 'SUMMARY':
        cur.summary = unescapeText(l.value);
        break;
      case 'DESCRIPTION':
        cur.description = unescapeText(l.value);
        break;
      case 'DTSTART': {
        const d = parseDateValue(l);
        if (d) Object.assign(cur, d);
        else problems.push(`Ligne ${n + 1} : date de début illisible (« ${l.value.slice(0, 40)} »).`);
        break;
      }
      case 'DTEND': {
        const d = parseDateValue(l);
        if (!d) problems.push(`Ligne ${n + 1} : date de fin illisible (« ${l.value.slice(0, 40)} »).`);
        cur.endDate = d ? d.date : null;
        cur.endTime = d ? d.time : null;
        cur.endTimeZone = d ? d.timeZone : null;
        break;
      }
      case 'DURATION':
        problems.push(`Ligne ${n + 1} : durée DURATION non prise en charge ; indiquez une fin DTEND explicite pour importer cet agenda sans perte.`);
        break;
      case 'SEQUENCE':
        cur.sequence = /^\d{1,9}$/.test(l.value.trim()) ? Number(l.value.trim()) : 0;
        break;
      case 'STATUS':
        cur.status = l.value.trim().toUpperCase();
        break;
      case 'CATEGORIES':
        cur.categories = [...(cur.categories ?? []), ...splitList(l.value)];
        break;
      case 'LAST-MODIFIED':
        cur.lastModified = parseStamp(l.value);
        break;
      case 'URL':
        cur.url = l.value.trim();
        break;
      case 'LOCATION':
        cur.location = unescapeText(l.value).trim();
        break;
      case 'CONFERENCE':
        cur.conference = [...(cur.conference ?? []), l.value.trim()];
        break;
      case 'X-MICROSOFT-SKYPETEAMSMEETINGURL':
        cur.teamsMeetingUrl = l.value.trim();
        break;
      case 'X-GOOGLE-CONFERENCE':
        cur.googleConference = l.value.trim();
        break;
      case 'RECURRENCE-ID': {
        cur.recurrenceId = l.value.trim();
        if (l.params.RANGE) cur.recurrenceRange = l.params.RANGE.toUpperCase();
        cur.recurring = true;
        const at = parseDateValue(l);
        if (at) cur.recurrenceAt = at;
        break;
      }
      case 'RRULE':
        cur.rrules = [...(cur.rrules ?? []), l.value.trim()];
        cur.recurring = true;
        break;
      case 'RDATE':
        cur.rdate = true;
        cur.recurring = true;
        break;
      case 'EXRULE':
        cur.exrule = true;
        cur.recurring = true;
        break;
      case 'EXDATE':
        cur.recurring = true;
        for (const value of l.value.split(',')) {
          const at = parseDateValue({ ...l, value });
          if (at) (cur.exdates ??= []).push(at);
          else problems.push(`Ligne ${n + 1} : date retirée de la série illisible (« ${value.slice(0, 40)} »).`);
        }
        break;
      default:
        break;
    }
  }
  if (!sawCalendar) problems.unshift('Le fichier ne contient pas d’agenda iCalendar (BEGIN:VCALENDAR absent).');
  else if (stack.length) problems.push('Fichier incomplet : un composant n’est pas fermé (END manquant).');
  if (events.some((e) => e.recurring)) problems.push(ICS_RECURRING_PROBLEM);
  // Un même UID : la première occurrence est gardée, sauf si c'est une exception (`RECURRENCE-ID`) et qu'un événement principal
  // de la série suit (relance 1 de ti-invitation) : l'événement principal prend sa place, à la même position. R2 (D-480) : les
  // exceptions d'une série qui a son événement principal lui sont rattachées (`overrides`), sans être des doublons.
  const kept = new Map<string, number>();
  const unique: ParsedEvent[] = [];
  const masters = new Set(events.filter((e) => e.recurrenceId === undefined).map((e) => e.uid));
  const pending = new Map<string, ParsedEvent[]>();
  for (const e of events) {
    const at = kept.get(e.uid);
    if (e.recurrenceId !== undefined && masters.has(e.uid)) {
      const main = at === undefined ? undefined : unique[at];
      if (main && main.recurrenceId === undefined) main.overrides = [...(main.overrides ?? []), e];
      else pending.set(e.uid, [...(pending.get(e.uid) ?? []), e]);
      if (at === undefined) {
        kept.set(e.uid, unique.length);
        unique.push(e);
      }
      continue;
    }
    if (at === undefined) {
      kept.set(e.uid, unique.length);
      unique.push(e);
      continue;
    }
    if (unique[at]!.recurrenceId !== undefined && e.recurrenceId === undefined) {
      unique[at] = e;
      const early = pending.get(e.uid) ?? [];
      if (early.length) e.overrides = [...early, ...(e.overrides ?? [])];
      pending.delete(e.uid);
    } else problems.push(`Identifiant « ${e.uid} » en double : seule la première occurrence est gardée.`);
  }
  return { calendarName, events: unique, problems };
}

/**
 * État d'un agenda réduit à ce qui compte pour Project OS (CalDAV, mission 4) : événements dont l'UID se termine par
 * `suffix`, champs publiés (date, heures et fuseau, titre, description, catégories, révision), triés par UID. Deux agendas qui ne diffèrent
 * que par l'horodatage d'export, le repli des lignes, l'ordre ou des événements d'autres sources ont le même état.
 */
export function calendarStateKey(text: string, suffix = '@project-os'): string {
  const events = parseIcs(text)
    .events.filter((e) => e.uid.endsWith(suffix))
    .map((e) => [e.uid, e.date, e.time, e.timeZone, e.endDate, e.endTime, e.endTimeZone, e.summary, e.description, e.categories, e.sequence, ...seriesStateOf(e)] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return JSON.stringify(events);
}

/**
 * R2 (D-480) : ce qui distingue une série dans l'état d'un agenda (règle, dates retirées, séances modifiées seules) ; vide pour un
 * événement sans répétition, pour que l'état d'un agenda sans série ne change pas.
 */
export function seriesStateOf(e: Pick<ParsedEvent, 'rrules' | 'exdates' | 'overrides'>): unknown[] {
  if (!e.rrules && !e.exdates && !e.overrides) return [];
  return [
    e.rrules ?? [],
    (e.exdates ?? []).map((x) => [x.date, x.time, x.timeZone]),
    (e.overrides ?? []).map((o) => [o.recurrenceId ?? '', o.date, o.time, o.timeZone, o.endDate, o.endTime, o.endTimeZone, o.summary, o.description, o.sequence]),
  ];
}
