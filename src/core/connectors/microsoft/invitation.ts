/**
 * Invitation Outlook (chantier CONN-M365 ; UC-29, UC-32) : corps exact de la création d'un événement avec invités par
 * Microsoft Graph (`POST /me/events`) — Outlook envoie lui-même les invitations aux invités. Fonctions pures : le même
 * corps sert à l'aperçu montré avant l'accord et à l'envoi (aucune reconstruction entre les deux).
 *
 * `invitationFields` : ce que l'invitation reprend de la réunion, règle unique d'Outlook et de la messagerie du projet.
 */
import type { MeetingDetail, MeetingHours } from '../../contracts/api/meetings';
import type { FieldValues } from '../../contracts/entities';
import type { ObjectTypeDef } from '../../contracts/method';
import { meetingPlace } from '../../meetings/place';
import { civilOf, zonedInstant } from '../agenda/moments';
import { isKnownTimeZone } from '../ics';

export interface InvitationInput {
  subject: string;
  /** Texte de l'invitation (texte brut). */
  body: string;
  /** Heure civile `AAAA-MM-JJTHH:MM` dans `timeZone`. */
  start: string;
  end: string;
  timeZone: string;
  location: string;
  attendees: string[];
  /**
   * D-358 (US-039) : réunion Teams. Outlook crée la réunion en ligne avec l'événement et ajoute le lien pour rejoindre à
   * l'invitation de chaque invité (`isOnlineMeeting`, fournisseur `teamsForBusiness`) ; aucune permission de plus.
   */
  teams?: boolean | undefined;
}

const LOCAL_MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const TZ = /^[A-Za-z0-9_+\-/]{1,64}$/;
/** Adresse simple, sans espace ni caractère de contrôle (même exigence que la messagerie : une seule arobase). */
const ADDRESS = /^[^\s@<>"',;:\\\u0000-\u001F]+@[^\s@<>"',;:\\\u0000-\u001F]+\.[^\s@<>"',;:\\\u0000-\u001F]+$/;

export const validInvitee = (a: string): boolean => a.length <= 320 && ADDRESS.test(a);

function validLocal(v: string): boolean {
  if (!LOCAL_MINUTE.test(v)) return false;
  const d = new Date(`${v}:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 16) === v;
}

export function invitationProblems(p: InvitationInput): string[] {
  const problems: string[] = [];
  if (!p.subject.trim()) problems.push('Objet manquant.');
  if (/[\r\n]/.test(p.subject)) problems.push('Objet invalide (retour à la ligne).');
  if (!validLocal(p.start) || !validLocal(p.end)) problems.push('Date ou heure invalide : AAAA-MM-JJTHH:MM attendu.');
  else if (p.end <= p.start) problems.push('La fin doit être après le début.');
  if (!TZ.test(p.timeZone)) problems.push('Fuseau horaire invalide.');
  const bad = p.attendees.filter((a) => !validInvitee(a));
  if (!p.attendees.length) problems.push('Aucun invité.');
  if (bad.length) problems.push(`${bad.length > 1 ? 'Adresses invalides' : 'Adresse invalide'} : ${bad.join(', ')}.`);
  if (new Set(p.attendees.map((a) => a.toLowerCase())).size !== p.attendees.length) problems.push('Un invité figure deux fois.');
  return problems;
}

/**
 * Corps exact de la requête. `transactionId` : identifiant d'idempotence de Graph — un même envoi répété ne crée pas un
 * second événement.
 */
export function invitationRequest(p: InvitationInput, transactionId: string): string {
  const event = {
    subject: p.subject.trim(),
    body: { contentType: 'text', content: p.body },
    start: { dateTime: `${p.start}:00`, timeZone: p.timeZone },
    end: { dateTime: `${p.end}:00`, timeZone: p.timeZone },
    ...(p.location.trim() ? { location: { displayName: p.location.trim() } } : {}),
    attendees: p.attendees.map((address) => ({ emailAddress: { address }, type: 'required' })),
    ...(p.teams ? { isOnlineMeeting: true, onlineMeetingProvider: 'teamsForBusiness' } : {}),
    transactionId,
  };
  return JSON.stringify(event, null, 2);
}

/** Identifiant d'idempotence dérivé de l'empreinte de l'accord (caractères sûrs). */
export const invitationTransactionId = (fingerprint: string): string => `pos-${fingerprint.replace(/[^A-Za-z0-9]/g, '').slice(0, 60)}`;

/**
 * Jour et heures proposés pour l'invitation d'une réunion, repris de la **valeur du champ de date de la réunion** :
 * son jour ; ses heures seulement si la valeur en porte une (`AAAA-MM-JJTHH:MM`), la fin étant alors une heure plus
 * tard (bornée à 23:59). Une réunion sans heure laisse les heures **vides** : aucune heure n'est inventée, la personne
 * la saisit avant tout aperçu.
 */
export function invitationDefaults(value: unknown): { date: string; start: string; end: string } {
  const m = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value) : null;
  if (!m) return { date: '', start: '', end: '' };
  if (m[2] === undefined || m[3] === undefined || Number(m[2]) > 23 || Number(m[3]) > 59) return { date: m[1]!, start: '', end: '' };
  const minutes = Math.min(Number(m[2]) * 60 + Number(m[3]) + 60, 23 * 60 + 59);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: m[1]!, start: `${m[2]}:${m[3]}`, end: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}` };
}

/** Longueur du champ « Lieu » acceptée par les deux envois. */
const LOCATION_MAX = 500;

/** Ce que l'invitation reprend de la réunion. Les heures et le lien se lisent à part : ils peuvent arriver après le reste. */
export interface InvitationMeeting {
  /** Valeur du champ de date de la réunion. */
  date: unknown;
  hours: MeetingHours | null | 'reading' | 'unreadable';
  place: string;
  accessLink: string | null;
}

/** La réunion telle que l'écran la connaît : sa fiche tout de suite, puis `meetings.get` (heures et lien) une fois lu. */
export function invitationMeeting(
  type: ObjectTypeDef | undefined,
  item: { fields: FieldValues } | undefined,
  read: { data: Pick<MeetingDetail, 'meeting' | 'hours' | 'accessLink'> | undefined; failed: boolean },
): InvitationMeeting {
  const fields = (read.data?.meeting ?? item)?.fields;
  const hours = read.data ? (read.data.hours ?? null) : read.failed ? 'unreadable' : 'reading';
  return {
    date: type?.roles?.date ? fields?.[type.roles.date] : undefined,
    hours: hours !== null && typeof hours === 'object' && !isKnownTimeZone(hours.timeZone) ? 'unreadable' : hours,
    place: meetingPlace(type, fields),
    accessLink: read.data?.accessLink ?? null,
  };
}

export interface InvitationFields {
  date: string;
  start: string;
  end: string;
  /** Fuseau des deux heures : il part avec l'invitation. */
  timeZone: string;
  location: string;
  body: string;
}

/** Saisie de la personne. Un champ absent n'a pas été touché : il suit la réunion. */
export type InvitationTyped = { [K in keyof InvitationFields]?: string };

export type InvitationField = Exclude<keyof InvitationFields, 'timeZone'>;

/** Une heure saisie garde le fuseau montré à ce moment-là (`timeZone`), même si celui de la réunion est lu ou change ensuite. */
export function typeInvitation(typed: InvitationTyped, field: InvitationField, value: string, timeZone: string): InvitationTyped {
  return { ...typed, [field]: value, ...(field === 'start' || field === 'end' ? { timeZone } : {}) };
}

const knownHours = (m: InvitationMeeting): MeetingHours | null => (typeof m.hours === 'object' ? m.hours : null);

/** Jour et heures de la réunion, lus dans `zone`. */
function meetingTimes(m: InvitationMeeting, zone: string): { date: string; start: string; end: string } {
  const day = invitationDefaults(m.date);
  const h = knownHours(m);
  if (!h) return day;
  if (h.timeZone === zone) return { date: day.date, start: h.start, end: h.end };
  if (!day.date) return day;
  const start = civilOf(zonedInstant(day.date, h.start, h.timeZone), zone);
  return { date: start.date, start: start.time, end: civilOf(zonedInstant(day.date, h.end, h.timeZone), zone).time };
}

/**
 * Champs de l'invitation : la saisie de la personne, sinon la réunion. Pour arriver chez l'invité, le lien d'accès tient lieu de lieu
 * quand la réunion n'en a pas, sinon il est écrit dans le texte, que la personne reste libre de changer.
 */
export function invitationFields(m: InvitationMeeting, typed: InvitationTyped, stationZone: string): InvitationFields {
  const timeZone = typed.timeZone ?? knownHours(m)?.timeZone ?? stationZone;
  const link = m.accessLink ?? '';
  const location = typed.location ?? (m.place || (link.length <= LOCATION_MAX ? link : ''));
  const body = typed.body ?? (link && !location.includes(link) ? `Lien pour rejoindre la réunion : ${link}` : '');
  return { ...meetingTimes(m, timeZone), ...typed, timeZone, location, body };
}

/** Aide sous l'heure de début : de quel fuseau sont les heures, et pourquoi elles seraient à saisir. */
export function invitationHoursHint(m: InvitationMeeting, timeZone: string, stationZone: string): string {
  const zone = timeZone === stationZone ? `Heures de ce poste (${timeZone}).` : `Heures du fuseau ${timeZone}, différent de celui de ce poste.`;
  if (m.hours === 'reading') return `${zone} Lecture des heures de la réunion…`;
  if (m.hours === 'unreadable') return `${zone} L’horaire et le lien de la réunion n’ont pas pu être lus : saisissez-les.`;
  return m.hours || invitationDefaults(m.date).start ? zone : `${zone} La réunion n’a pas d’heure dans Project OS : saisissez-la.`;
}

/**
 * Lien pour rejoindre la réunion Teams, lu dans la réponse de Graph (`onlineMeeting.joinUrl`) : une adresse https
 * seulement, sans identifiant, bornée ; `null` sinon (jamais deviné).
 */
export function teamsJoinUrl(event: Record<string, unknown>): string | null {
  const online = event.onlineMeeting;
  const raw = online && typeof online === 'object' ? (online as Record<string, unknown>).joinUrl : undefined;
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Début et fin d'une réunion saisis avec un seul jour (D-588) : une fin plus tôt que le début est celle du lendemain (réunion
 * qui passe minuit), et l'écran le dit. Deux heures égales restent telles quelles : `invitationProblems` les refuse.
 */
export function invitationSpan(date: string, start: string, end: string): { start: string; end: string; nextDay: boolean } {
  const nextDay = date !== '' && start !== '' && end !== '' && end < start;
  let day = date;
  if (nextDay) {
    const d = new Date(`${date}T00:00:00Z`);
    if (!Number.isNaN(d.getTime())) day = new Date(d.getTime() + 86_400_000).toISOString().slice(0, 10);
  }
  return { start: `${date}T${start}`, end: `${day}T${end}`, nextDay };
}
