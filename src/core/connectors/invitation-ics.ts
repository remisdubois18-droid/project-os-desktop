/**
 * Invitation iCalendar envoyée par la messagerie du projet (SMTP) — audit du 2026-12-11, constat INT-04, US-021, D-353.
 *
 * Jusqu'ici, seule la voie Microsoft 365 envoyait une invitation (Outlook la fabrique lui-même) ; la messagerie du projet
 * ne savait envoyer qu'un texte. Ce module écrit la partie `text/calendar; method=REQUEST` (RFC 5546, iTIP) que le client
 * SMTP joint au message : Outlook, Thunderbird ou Gmail la montrent comme une invitation à accepter ou refuser.
 *
 * Fonction pure : l'aperçu montré avant l'accord et l'envoi emploient le même texte (aucune reconstruction entre les deux).
 * Les règles d'écriture (repli à 75 octets, échappement, `VTIMEZONE` lu dans la base des fuseaux du poste) sont celles du
 * connecteur d'agenda (`ics.ts`), jamais réécrites ici.
 */
import { escapeText, foldLine, icsTimestamp, icsZonedProperty, vtimezoneLines } from './ics';

export interface InvitationIcsInput {
  /** Identifiant stable de l'événement : une invitation renvoyée pour la même réunion met à jour l'événement reçu. */
  uid: string;
  /** Numéro de révision ; plus grand à chaque nouvel envoi, pour que l'agenda du destinataire prenne la nouvelle version. */
  sequence: number;
  /** Horodatage ISO de l'envoi (DTSTAMP). */
  stamp: string;
  /** Adresse de l'expéditeur, organisateur de la réunion. */
  organizer: string;
  attendees: string[];
  subject: string;
  /** Texte de l'invitation (texte brut). */
  body: string;
  /** Heure civile `AAAA-MM-JJTHH:MM` dans `timeZone`. */
  start: string;
  end: string;
  timeZone: string;
  location: string;
}

const isUtc = (zone: string) => zone === 'UTC' || zone === 'Etc/UTC';

/** Texte iCalendar complet (`METHOD:REQUEST`, un seul `VEVENT`), fins de ligne CRLF, lignes repliées. */
export function invitationIcs(p: InvitationIcsInput): string {
  const years = [...new Set([Number(p.start.slice(0, 4)), Number(p.end.slice(0, 4))])];
  const zoned = (name: 'DTSTART' | 'DTEND', v: string) => icsZonedProperty(name, v.slice(0, 10), v.slice(11, 16), p.timeZone);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Project OS//Invitation//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    ...(isUtc(p.timeZone) ? [] : vtimezoneLines(p.timeZone, years)),
    'BEGIN:VEVENT',
    `UID:${p.uid}`,
    `DTSTAMP:${icsTimestamp(p.stamp)}`,
    `SEQUENCE:${p.sequence}`,
    zoned('DTSTART', p.start),
    zoned('DTEND', p.end),
    `SUMMARY:${escapeText(p.subject.trim())}`,
    ...(p.body.trim() ? [`DESCRIPTION:${escapeText(p.body)}`] : []),
    ...(p.location.trim() ? [`LOCATION:${escapeText(p.location.trim())}`] : []),
    `ORGANIZER:mailto:${p.organizer}`,
    ...p.attendees.map((a) => `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${a}`),
    'STATUS:CONFIRMED',
    'TRANSP:OPAQUE',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/**
 * Numéro de révision d'un envoi : minutes écoulées depuis le 2026-01-01 (UTC) à l'heure de l'aperçu. Toujours croissant
 * d'un envoi au suivant sans rien garder, et tiré de la minute de l'aperçu, comme son cachet : l'aperçu et l'envoi
 * portent le même numéro.
 */
export function invitationSequence(minuteIso: string): number {
  return Math.max(0, Math.floor((Date.parse(minuteIso) - Date.UTC(2026, 0, 1)) / 60_000));
}

export interface CancellationIcsInput {
  /** Identifiant de l'événement de l'invitation. */
  uid: string;
  /** Plus grand que celui de la dernière invitation. */
  sequence: number;
  stamp: string;
  organizer: string;
  /** Personnes dont l'invitation est annulée. */
  attendees: string[];
  subject: string;
  /** Vrai : toute la réunion est annulée ; faux : seules ces personnes sont retirées (`STATUS` interdit alors, RFC 5546). */
  whole: boolean;
  /** Heures de la dernière invitation ; `null` : non gardées (invitation d'avant la version 0.9.1), facultatives ici. */
  when: { start: string; end: string; timeZone: string } | null;
}

/** Annulation (D-588 ; RFC 5546, § 3.2.5) : `METHOD:CANCEL`, même `UID`, `SEQUENCE` plus grande. */
export function cancellationIcs(p: CancellationIcsInput): string {
  const w = p.when;
  const zoned = (name: 'DTSTART' | 'DTEND', v: string) => icsZonedProperty(name, v.slice(0, 10), v.slice(11, 16), w!.timeZone);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Project OS//Invitation//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:CANCEL',
    ...(!w || isUtc(w.timeZone) ? [] : vtimezoneLines(w.timeZone, [...new Set([Number(w.start.slice(0, 4)), Number(w.end.slice(0, 4))])])),
    'BEGIN:VEVENT',
    `UID:${p.uid}`,
    `DTSTAMP:${icsTimestamp(p.stamp)}`,
    `SEQUENCE:${p.sequence}`,
    ...(w ? [zoned('DTSTART', w.start), zoned('DTEND', w.end)] : []),
    `SUMMARY:${escapeText(p.subject.trim())}`,
    `ORGANIZER:mailto:${p.organizer}`,
    ...p.attendees.map((a) => `ATTENDEE:mailto:${a}`),
    ...(p.whole ? ['STATUS:CANCELLED'] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
