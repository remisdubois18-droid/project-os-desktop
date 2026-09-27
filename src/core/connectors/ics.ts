/**
 * Écriture d'un agenda iCalendar (RFC 5545) pour le connecteur d'agenda sortant (UC-39), sans dépendance.
 * - fins de ligne CRLF ; lignes repliées à 75 octets (UTF-8) par CRLF + espace, sans couper un caractère ;
 * - texte échappé : `\` → `\\`, `;` → `\;`, `,` → `\,`, retour à la ligne → `\n` ;
 * - événements « journée entière » : `DTSTART;VALUE=DATE` et `DTEND;VALUE=DATE` (lendemain, borne exclusive) ;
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
  for (const e of p.events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${icsTimestamp(p.stamp)}`,
      ...(e.lastModified ? [`LAST-MODIFIED:${icsTimestamp(e.lastModified)}`] : []),
      `SEQUENCE:${e.sequence}`,
      `DTSTART;VALUE=DATE:${icsDate(e.date)}`,
      `DTEND;VALUE=DATE:${icsDate(addDays(e.date, 1))}`,
      `SUMMARY:${escapeText(e.summary)}`,
      ...(e.description ? [`DESCRIPTION:${escapeText(e.description)}`] : []),
      ...(e.categories.length ? [`CATEGORIES:${e.categories.map(escapeText).join(',')}`] : []),
      'TRANSP:TRANSPARENT',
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
