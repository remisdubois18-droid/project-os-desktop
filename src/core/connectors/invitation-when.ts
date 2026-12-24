/**
 * Jour, heures, fuseau et lieu d'une invitation, repris de la réunion (connecteurs-13) : les mêmes règles pour la messagerie du
 * projet et pour Outlook. Fonctions pures.
 *
 * - Les heures restent dans **le fuseau où la réunion les garde** : elles partent avec ce fuseau, jamais relues dans celui du poste.
 * - Une saisie de la personne garde le jour, les heures **et le fuseau** qu'elle avait sous les yeux ; un changement de la
 *   réunion ne l'écrase pas, il est dit (`whenGap`).
 */
import type { MeetingHours } from '../contracts/api/meetings';
import type { ObjectTypeDef } from '../contracts/method';
import { formatDateFr } from '../domain/dates';
import { whenKey, whenLabel } from './agenda/moments';
import { isKnownTimeZone, parseIcs } from './ics';
import { invitationDefaults } from './microsoft/invitation';

/** Heures civiles `HH:MM` dans `timeZone` ; vides quand elles sont à saisir. */
export interface InvitationWhen {
  date: string;
  start: string;
  end: string;
  timeZone: string;
}

export interface MeetingWhen {
  when: InvitationWhen;
  /** `none` : la réunion n'a pas d'heure ; `unknown-zone` : elle en a, dans un fuseau que ce poste ne connaît pas. */
  times: 'hours' | 'none' | 'reading' | 'unreadable' | 'unknown-zone';
  /** Fuseau inconnu de ce poste. */
  unknownZone?: string;
}

/** `date` : valeur du champ de date de la réunion ; `hours` : ses heures ; `reading` : elles ne sont pas (encore) lues. */
export function meetingWhen(p: { date: unknown; hours?: MeetingHours | null | undefined; reading?: 'reading' | 'unreadable' | null | undefined; stationZone: string }): MeetingWhen {
  const day = invitationDefaults(p.date);
  const own = { ...day, timeZone: p.stationZone };
  if (p.hours) {
    if (isKnownTimeZone(p.hours.timeZone)) return { when: { date: day.date, start: p.hours.start, end: p.hours.end, timeZone: p.hours.timeZone }, times: 'hours' };
    return { when: { date: day.date, start: '', end: '', timeZone: p.stationZone }, times: 'unknown-zone', unknownZone: p.hours.timeZone };
  }
  return { when: own, times: day.start ? 'hours' : (p.reading ?? 'none') };
}

/** Aide sous les heures : leur fuseau, et ce que la réunion ne dit pas. */
export function whenHint(when: InvitationWhen, meeting: MeetingWhen, stationZone: string): string {
  const zone =
    when.timeZone === stationZone
      ? `Heures de ce poste (${stationZone}).`
      : `Heures dans le fuseau ${when.timeZone === meeting.when.timeZone ? `de la réunion (${when.timeZone})` : when.timeZone}, pas celui de ce poste (${stationZone}).`;
  const missing: Record<MeetingWhen['times'], string> = {
    hours: '',
    none: ' La réunion n’a pas d’heure dans Project OS : saisissez-la.',
    reading: ' Lecture de l’horaire de la réunion…',
    unreadable: ' L’horaire de la réunion n’a pas pu être lu : saisissez les heures.',
    'unknown-zone': ` La réunion est réglée dans un fuseau inconnu de ce poste (${meeting.unknownZone ?? ''}) : saisissez les heures dans celui de ce poste.`,
  };
  return zone + missing[meeting.times];
}

/** Ce que la réunion prévoit, quand la saisie s'en écarte ; `null` : rien à dire. Deux fuseaux se comparent par l'instant. */
export function whenGap(typed: InvitationWhen | null, meeting: MeetingWhen): string | null {
  if (!typed || meeting.times === 'reading' || !meeting.when.date) return null;
  const m = meeting.when;
  if (meeting.times !== 'hours') return typed.date === m.date ? null : `La réunion est prévue le ${formatDateFr(m.date)}.`;
  const whole = typed.date !== '' && typed.start !== '' && typed.end !== '';
  return whole && whenKey(typed) === whenKey(m) ? null : `La réunion est prévue le ${whenLabel(m)} (fuseau ${m.timeZone}).`;
}

/** Champ « Lieu » d'un type de réunion : une clé `lieu` ou `location`, sinon le libellé « Lieu ». Aucun : le lieu n'est pas échangé. */
export function placeField(type: ObjectTypeDef | undefined): string | null {
  const texts = (type?.fields ?? []).filter((f) => f.type === 'text');
  return (texts.find((f) => f.key === 'lieu' || f.key === 'location') ?? texts.find((f) => f.label.trim().toLowerCase() === 'lieu'))?.key ?? null;
}

/** Longueur permise au lieu d'une invitation (contrat des envois). */
const PLACE_MAX = 500;

/** Lieu proposé : la salle, le lien d'accès, ou les deux. Trop long, le lien est laissé de côté. */
export function meetingPlace(p: { type: ObjectTypeDef | undefined; fields: Readonly<Record<string, unknown>> | undefined; accessLink: string | null | undefined }): string {
  const key = placeField(p.type);
  const value = key ? p.fields?.[key] : null;
  const room = typeof value === 'string' ? value.trim() : '';
  const link = p.accessLink?.trim() ?? '';
  const both = [room, room.includes(link) ? '' : link].filter(Boolean).join(' — ');
  return both.length <= PLACE_MAX ? both : room.slice(0, PLACE_MAX);
}

/** Moment et lieu d'une invitation prête à partir, lus dans ce qui sera remis. */
export interface InvitationFacts {
  when: string;
  place: string | null;
}

function facts(start: string, end: string, timeZone: string, place: string | null | undefined): InvitationFacts {
  const at = (v: string) => `${formatDateFr(v.slice(0, 10))}, ${v.slice(11, 16).replace(':', ' h ')}`;
  const span = start.slice(0, 10) === end.slice(0, 10) ? `Le ${at(start)} – ${end.slice(11, 16).replace(':', ' h ')}` : `Du ${at(start)} au ${at(end)}`;
  return { when: `${span} (fuseau ${timeZone})`, place: place?.trim() || null };
}

/** Lus dans l'invitation iCalendar du message exact (`readableCalendar`) ; `null` : elle ne porte pas d'heures. */
export function calendarFacts(calendar: string): InvitationFacts | null {
  const e = parseIcs(calendar).events[0];
  if (!e?.time || !e.endDate || !e.endTime || !e.timeZone) return null;
  return facts(`${e.date}T${e.time}`, `${e.endDate}T${e.endTime}`, e.timeZone, e.location);
}

/** Lus dans la demande exacte remise à Microsoft (`invitationRequest`) ; `null` si elle ne se lit pas. */
export function requestFacts(request: string): InvitationFacts | null {
  try {
    const e = JSON.parse(request) as { start: { dateTime: string; timeZone: string }; end: { dateTime: string }; location?: { displayName?: string } };
    return facts(e.start.dateTime, e.end.dateTime, e.start.timeZone, e.location?.displayName);
  } catch {
    return null;
  }
}
