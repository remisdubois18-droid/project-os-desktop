/**
 * Réunion chez un tiers (mandat D-288, tranche ti-invitation ; TI-0 partie `.ics`, TI-Autre, TI-5) — règles pures, sans écriture :
 *
 * - **Plateforme d'après le lien** (`meetingPlatform`) : hôte exact ou sous-domaine d'un domaine connu (Teams, Zoom, Meet, Webex),
 *   jamais un hôte qui ne fait que contenir ce nom ; lien refusé par la règle unique (`meetingAccessLink`) → aucune plateforme.
 * - **Capacités** (`platformCapabilities`) : ce qu'on peut espérer obtenir de la plateforme (enregistrement, transcription, compte
 *   rendu de l'hôte). « Prouvé » exige qu'un fichier réel de la plateforme ait été joué avec Project OS : aucun ne l'a été (Q12) ;
 *   tout reste « à qualifier » pour une plateforme reconnue, « sans source » pour une autre.
 * - **Invitation lue** (`readInvitation`) : un fichier `.ics` d'une seule réunion → titre, date, heure, fuseau, les deux heures
 *   au fuseau du poste, lien d'accès jugé, plateforme. Fichier trop gros, illisible, sans réunion, à plusieurs réunions ou
 *   d'annulation : refus nommé, rien n'est repris.
 *   Un lien refusé (`javascript:`, `file:`…) est écarté sans être recopié. Rien n'est jamais écrit chez le tiers (D-289 Q4).
 * - **Message à copier** (`hostRequestMessage`) pour demander à l'hôte son compte rendu ou sa transcription (Q7 : pas d'envoi
 *   direct en V1). Il ne reprend jamais le lien, qui peut porter un code de réunion (D-308).
 */
import { duration, ianaZone } from '../connectors/agenda/ics-resource';
import { civilOf, zonedInstant } from '../connectors/agenda/moments';
import { ICS_MAX_LINE, parseIcs, type ParsedEvent } from '../connectors/ics';
import { meetingAccessLink } from '../contracts/api/meetings';
import { addDays, formatDateFr } from '../domain/dates';
import { TEXT_MAX } from '../domain/fields';
import { normalizeLabel, receivedTitle } from '../domain/text';

/* ------------------------------------------------------------------ Plateforme */

export const MEETING_PLATFORMS = ['teams', 'zoom', 'meet', 'webex', 'other'] as const;
export type MeetingPlatform = (typeof MEETING_PLATFORMS)[number];
export const MEETING_PLATFORM_LABELS: Readonly<Record<MeetingPlatform, string>> = {
  teams: 'Microsoft Teams',
  zoom: 'Zoom',
  meet: 'Google Meet',
  webex: 'Webex',
  other: 'Autre plateforme',
};

/** Domaines reconnus : l'hôte du lien doit être ce domaine ou l'un de ses sous-domaines. */
const PLATFORM_DOMAINS: ReadonlyArray<readonly [Exclude<MeetingPlatform, 'other'>, readonly string[]]> = [
  ['teams', ['teams.microsoft.com', 'teams.live.com', 'teams.cloud.microsoft']],
  ['zoom', ['zoom.us', 'zoomgov.com']],
  ['meet', ['meet.google.com']],
  ['webex', ['webex.com']],
];

/** Plateforme d'un lien d'accès ; `null` sans lien ou pour un lien refusé par la règle unique. */
export function meetingPlatform(link: string | null | undefined): MeetingPlatform | null {
  const judged = link ? meetingAccessLink(link.trim()) : null;
  if (!judged) return null;
  let host: string;
  try {
    host = new URL(judged.href).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const [platform, domains] of PLATFORM_DOMAINS) {
    if (domains.some((d) => host === d || host.endsWith(`.${d}`))) return platform;
  }
  return 'other';
}

/* ------------------------------------------------------------------ Capacités (TI-Autre) */

export type CapabilityState = 'proven' | 'to_qualify' | 'no_source';
export const CAPABILITY_STATE_LABELS: Readonly<Record<CapabilityState, string>> = { proven: 'prouvé', to_qualify: 'à qualifier', no_source: 'sans source' };

export interface PlatformCapability {
  key: 'recording' | 'transcript' | 'minutes';
  label: string;
  state: CapabilityState;
  detail: string;
}

/**
 * Plateformes dont un fichier réel (enregistrement, transcription ou compte rendu) a été joué avec Project OS. Vide : aucune
 * recette réelle (Q12). Une entrée ne s'ajoute qu'avec la preuve écrite de cette recette.
 */
export const PROVEN_PLATFORMS: ReadonlySet<MeetingPlatform> = new Set();

const CAPABILITIES: ReadonlyArray<Pick<PlatformCapability, 'key' | 'label'>> = [
  { key: 'recording', label: 'Enregistrement de la séance par l’hôte' },
  { key: 'transcript', label: 'Transcription de la séance par l’hôte' },
  { key: 'minutes', label: 'Compte rendu ou résumé de l’hôte' },
];

export const CAPABILITY_NOTE = '« À qualifier » : aucun fichier réel de cette plateforme n’a encore été essayé avec Project OS ; ce que l’hôte peut transmettre dépend de ses réglages.';

export function platformCapabilities(platform: MeetingPlatform | null): PlatformCapability[] {
  const known = platform !== null && platform !== 'other';
  const state: CapabilityState = !known ? 'no_source' : PROVEN_PLATFORMS.has(platform) ? 'proven' : 'to_qualify';
  const detail = known ? 'À demander à l’hôte s’il l’active ; format du fichier à vérifier.' : 'Plateforme inconnue de Project OS : demandez à l’hôte ce qu’il peut transmettre.';
  return CAPABILITIES.map((c) => ({ ...c, state, detail }));
}

/* ------------------------------------------------------------------ Invitation lue (TI-0, partie .ics) */

/** Taille maximale d'une invitation (une seule réunion) : au-delà, rien n'est lu. */
export const INVITATION_MAX_BYTES = 512 * 1024;
/** Longueur maximale du titre (même borne que la planification). */
export const INVITATION_TITLE_MAX = 500;

export const INVITATION_REFUSALS = {
  tooLarge: `Fichier trop volumineux pour une invitation (plus de ${INVITATION_MAX_BYTES / 1024} Kio) : rien n’est repris.`,
  notCalendar: 'Ce fichier n’est pas une invitation iCalendar lisible (.ics) : rien n’est repris.',
  noMeeting: 'Aucune réunion lisible dans cette invitation : rien n’est repris.',
  cancelled: 'Cette invitation annule la réunion : rien n’est repris.',
  several: (n: number) => `Ce fichier contient ${n} réunions : importez l’invitation d’une seule réunion. Rien n’est repris.`,
  linkDropped: 'Un lien de l’invitation a été écarté : seules les adresses https:// et http:// sont gardées.',
  codeDropped: 'Un code écrit dans le lieu n’est pas repris : un lieu s’imprime.',
  titleCut: `Titre de l’invitation raccourci à ${INVITATION_TITLE_MAX} caractères.`,
  recurring: 'Réunion récurrente : seule la première date est reprise.',
} as const;

/** Pourquoi les deux heures ne sont pas remplies ; l'écran le dit, rien n'est inventé. */
export const INVITATION_HOURS_NOTES = {
  noEnd: 'L’invitation ne donne pas d’heure de fin : ajoutez-la, ou effacez l’heure de début.',
  otherDay: 'La réunion finit à minuit ou un autre jour : donnez une fin le même jour, ou effacez l’heure de début.',
  notAfter: 'La fin écrite dans l’invitation n’est pas après le début : donnez l’heure de fin, ou effacez l’heure de début.',
  unknownZone: 'Le fuseau horaire de l’invitation est inconnu : saisissez vous-même les deux heures.',
} as const;

/** Horaire à reprendre dans les champs de la réunion, au fuseau du poste. */
export interface InvitationHours {
  date: string;
  start: string;
  /** `null` : l'invitation n'a pas de fin qu'une réunion puisse porter (`hoursNote` dit pourquoi). */
  end: string | null;
}

export interface MeetingInvitation {
  title: string;
  /** Jour de début (AAAA-MM-JJ) : tel qu'écrit, ou jour du poste pour une heure écrite en UTC (`fromUtc`). */
  date: string;
  /** Heure de début (HH:MM) : telle qu'écrite, ou heure du poste pour une heure en UTC ; `null` pour une journée entière. */
  time: string | null;
  /** Fuseau écrit (`TZID`) ; `null` pour une heure flottante ou convertie depuis UTC. */
  timeZone: string | null;
  /** Vrai si l'heure était écrite en UTC (`…Z`) et a été convertie vers l'heure du poste (relance 1). */
  fromUtc: boolean;
  /** `null` pour une journée entière ou un fuseau inconnu. */
  hours: InvitationHours | null;
  /** Une des `INVITATION_HOURS_NOTES` quand une heure manque, sinon `null`. */
  hoursNote: string | null;
  /** Lieu écrit dans l'invitation (D-1502), sans les liens ni le nom d'une plateforme ; `null` : aucun. */
  place: string | null;
  /** Lien d'accès gardé (forme normalisée de la règle unique), `null` sans lien permis. */
  accessLink: string | null;
  platform: MeetingPlatform | null;
  /** Remarques non bloquantes (lien écarté, titre raccourci, récurrence). */
  problems: string[];
}

export type InvitationRead = { ok: true; invitation: MeetingInvitation } | { ok: false; refusal: string };

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;
const URL_IN_TEXT = /https?:\/\/[^\s<>"]+/i;
/** « meet.google.com/abc-defg-hij », copié sans son début. */
const BARE_IN_TEXT = /(?<![\p{L}\p{N}._-])(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"]+/giu;

const trimPunctuation = (u: string) => u.replace(/[.,;:!?)\]}'’»]+$/, '');
const recognized = (link: string) => {
  const p = meetingPlatform(link);
  return p !== null && p !== 'other';
};

/**
 * Liens candidats, dans l'ordre de préférence : Teams d'Outlook, `CONFERENCE`, `X-GOOGLE-CONFERENCE`, `URL`, une adresse écrite dans
 * `LOCATION` ; puis, dans `DESCRIPTION` (Teams hors Outlook, Google Agenda), **seulement** les adresses d'une plateforme reconnue
 * (domaine exact) : un lien d'aide ou de désinscription du texte n'est jamais pris.
 */
function candidates(e: ParsedEvent): string[] {
  // Ponctuation de fin retirée (« https://…/123, Salle B ») : elle appartient à la phrase, pas au lien.
  const bare = (text: string) => [...text.slice(0, PLACE_READ_MAX).matchAll(BARE_IN_TEXT)].map((m) => trimPunctuation(m[0])).find(recognized);
  const fromLocation = e.location ? (URL_IN_TEXT.exec(e.location)?.[0] ?? bare(e.location)) : undefined;
  const fromDescription = [...e.description.matchAll(new RegExp(URL_IN_TEXT.source, 'gi'))].map((m) => trimPunctuation(m[0])).filter(recognized);
  return [e.teamsMeetingUrl, ...(e.conference ?? []), e.googleConference, e.url, fromLocation && trimPunctuation(fromLocation), ...fromDescription].filter(
    (x): x is string => !!x && x.trim() !== '',
  );
}

/** « Réunion Microsoft Teams », « En visio », « Zoom Meeting » : un outil, pas un lieu. */
const TOOL_WORDS = new Set('reunion reunions visioconference visio video videoconference teleconference conference en par via sur a distance distanciel ligne online remote virtual virtuel virtuelle microsoft ms teams zoom google meet webex cisco skype meeting lien link'.split(' '));
const isTool = (part: string): boolean => normalizeLabel(part).split(' ').every((w) => TOOL_WORDS.has(w));
/** Un lien, avec ou sans « https:// » : tout ce qui est collé à lui part avec. Un nom comme « Bât.Nord/Salle 12 » n'en est pas un. */
const LINK_IN_PLACE = /\(?(?<![\p{L}\p{N}._-])(?:[a-z][a-z0-9+.-]*:\/|(?:javascript|data|file|mailto|sip|tel):|\d{1,3}(?:\.\d{1,3}){3}[/:?]|(?:[a-z0-9-]+\.)+(?:com|org|net|fr|eu|us|io|be|ch|lu|ca|de|uk|app|info|biz|me|tv|test|cloud|microsoft)(?=[/:?#])|\S*[?&][\w-]+=)[^\s<>"]*/giu;
/** « meet.exemple.si/Salle » : tout en minuscules, un nom de domaine suivi d'un chemin est un lien. */
const LOWER_LINK_IN_PLACE = /\(?(?<![\p{L}\p{N}._-])(?:[a-z0-9-]+\.)+[a-z]{2,}[/:?#][^\s<>"]*/gu;
/** « Code secret : … », « ID de réunion : … », « PIN 4521 », et un numéro d'appel suivi de son code (« +33 1 …,,123# ») : ils ouvrent la réunion. */
const CODES_IN_PLACE = [
  /(?<!\p{L})(?:id(?:entifiant)? de (?:la )?r[ée]union|meeting id|code (?:secret|de (?:la )?r[ée]union)|code d.acc[èe]s|mot de passe|passcode|password|conference id|id de conf[ée]rence)(?!\p{L})[^;,)\n]*/giu,
  /(?<!\p{L})(?:code|pin|mdp)\s*:?\s*(?=[^\s;,)]*\d)[^\s;,)]+/giu,
  /\+?\d(?:[\s().,;*-]*\d){7,}[\s,;*]*#[\d\s,;*#]*/g,
];
const PLACE_READ_MAX = 4_000;
const withoutLinks = (location: string): string => location.slice(0, PLACE_READ_MAX).replace(LINK_IN_PLACE, ' ').replace(LOWER_LINK_IN_PLACE, ' ');
const withoutCodes = (text: string): string => CODES_IN_PLACE.reduce((left, code) => left.replace(code, ' '), text);
/** Lieu à reprendre : ce que `LOCATION` dit une fois les liens et les codes retirés. Ils ouvrent la réunion, et un lieu s'imprime. */
function placeOf(location: string | undefined): string | null {
  const said = receivedTitle(withoutCodes(withoutLinks(location ?? '')))
    .split(';')
    .map((part) => part.replace(/<\s*>|\(\s*\)|\((?=[^()]*$)/g, ' ').replace(/\s*,(?:\s*,)+/g, ',').replace(/\s+/g, ' ').replace(/^[\s,.:–-]+|[\s,:–-]+$/g, ''))
    .filter((part) => /[\p{L}\p{N}]/u.test(part) && !isTool(part));
  return said.join(' ; ').slice(0, TEXT_MAX).trim() || null;
}

/**
 * Heures de l'invitation au fuseau `station`. Fin lue dans `DTEND`, sinon `DURATION` ; une heure sans fuseau est celle du poste,
 * comme pour la lecture d'un agenda. Une réunion tient sur une journée : une fin à minuit ou un autre jour n'est pas reprise.
 */
function stationHours(e: ParsedEvent, station: string): Pick<MeetingInvitation, 'hours' | 'hoursNote'> {
  if (e.time === null) return { hours: null, hoursNote: null };
  const zoneOf = (tzid: string | null) => (tzid === null ? station : ianaZone(tzid));
  const zone = zoneOf(e.timeZone);
  if (!zone) return { hours: null, hoursNote: INVITATION_HOURS_NOTES.unknownZone };
  const time = e.time.slice(0, 5);
  const from = zonedInstant(e.date, time, zone);
  const start = civilOf(from, station);
  const without = (hoursNote: string) => ({ hours: { date: start.date, start: start.time, end: null }, hoursNote });

  let to: number | null = null;
  if (e.endDate !== null) {
    const endZone = zoneOf(e.endTimeZone);
    if (e.endTime !== null && endZone) to = zonedInstant(e.endDate, e.endTime.slice(0, 5), endZone);
  } else {
    const lasts = e.duration === undefined ? null : duration(e.duration);
    if (lasts) to = zonedInstant(addDays(e.date, lasts.days), time, zone) + lasts.minutes * 60_000;
  }
  if (to === null) return without(INVITATION_HOURS_NOTES.noEnd);
  if (to <= from) return without(INVITATION_HOURS_NOTES.notAfter);
  const end = civilOf(to, station);
  // Au retour à l'heure d'hiver, la même journée peut porter une fin écrite avant le début : elle n'est pas reprise non plus.
  if (end.date !== start.date) return without(INVITATION_HOURS_NOTES.otherDay);
  if (end.time <= start.time) return without(INVITATION_HOURS_NOTES.notAfter);
  return { hours: { date: start.date, start: start.time, end: end.time }, hoursNote: null };
}

/**
 * Invitation `.ics` d'une seule réunion. `byteLength` : taille du fichier quand elle est connue avant lecture (sinon, celle du
 * texte en UTF-8). Aucune adresse n'est suivie.
 */
export function readInvitation(text: string, byteLength?: number, options: { timeZone?: string } = {}): InvitationRead {
  const size = byteLength ?? new TextEncoder().encode(text).length;
  if (size > INVITATION_MAX_BYTES) return { ok: false, refusal: INVITATION_REFUSALS.tooLarge };
  const first = text.replace(/^\uFEFF/, '').slice(0, ICS_MAX_LINE).split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  if (text.includes('\u0000') || first.trim().toUpperCase() !== 'BEGIN:VCALENDAR') {
    return { ok: false, refusal: INVITATION_REFUSALS.notCalendar };
  }
  const parsed = parseIcs(text);
  // Annulation au niveau de l'agenda (`METHOD:CANCEL`), même sans `STATUS:CANCELLED` sur l'événement.
  if (/^METHOD:CANCEL\s*$/im.test(text) && parsed.events.length > 0) return { ok: false, refusal: INVITATION_REFUSALS.cancelled };
  const live = parsed.events.filter((e) => e.status !== 'CANCELLED');
  if (live.length === 0) return { ok: false, refusal: parsed.events.length > 0 ? INVITATION_REFUSALS.cancelled : INVITATION_REFUSALS.noMeeting };
  if (live.length > 1) return { ok: false, refusal: INVITATION_REFUSALS.several(live.length) };
  const e = live[0]!;
  const problems: string[] = [];
  let title = e.summary.replace(/\r?\n/g, ' ').replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  if (title.length > INVITATION_TITLE_MAX) {
    title = title.slice(0, INVITATION_TITLE_MAX).trimEnd();
    problems.push(INVITATION_REFUSALS.titleCut);
  }
  // Liens jugés par la règle unique ; le premier d'une plateforme reconnue l'emporte, sinon le premier gardé.
  const accepted: string[] = [];
  let dropped = false;
  for (const raw of candidates(e)) {
    const judged = meetingAccessLink(raw.trim());
    if (judged) accepted.push(judged.href);
    else dropped = true;
  }
  const accessLink = accepted.find(recognized) ?? accepted[0] ?? null;
  if (dropped && !accessLink) problems.push(INVITATION_REFUSALS.linkDropped);
  const place = withoutLinks(e.location ?? '');
  if (withoutCodes(place) !== place) problems.push(INVITATION_REFUSALS.codeDropped);
  if (e.recurring) problems.push(INVITATION_REFUSALS.recurring);
  const fromUtc = e.timeZone === 'UTC' && e.time !== null;
  const { hours, hoursNote } = stationHours(e, options.timeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'));
  const when = fromUtc && hours ? { date: hours.date, time: hours.start } : { date: e.date, time: e.time ? e.time.slice(0, 5) : null };
  return {
    ok: true,
    invitation: { title, date: when.date, time: when.time, timeZone: fromUtc ? null : e.timeZone, fromUtc, hours, hoursNote, place: placeOf(e.location), accessLink, platform: meetingPlatform(accessLink), problems },
  };
}

/**
 * Heure de l'invitation, gardée dans la description de la réunion quand les deux champs d'heure ne la portent pas ; `null` pour une
 * journée entière.
 */
export function invitationTimeSentence(inv: Pick<MeetingInvitation, 'time' | 'timeZone' | 'fromUtc'>): string | null {
  if (!inv.time) return null;
  return `Heure de l’invitation : ${inv.time}${inv.fromUtc ? ' (heure du poste, convertie depuis UTC)' : inv.timeZone ? ` (fuseau ${inv.timeZone})` : ''}.`;
}

/* ------------------------------------------------------------------ Message à copier pour l'hôte (TI-5) */

/** Message de demande du compte rendu à l'hôte : titre, date et plateforme ; jamais le lien (il peut porter un code). */
export function hostRequestMessage(p: { title: string; date: string | null; platform: MeetingPlatform | null }): string {
  const date = formatDateFr(p.date);
  const where = p.platform && p.platform !== 'other' ? ` sur ${MEETING_PLATFORM_LABELS[p.platform]}` : '';
  return [
    `Objet : compte rendu de la réunion « ${p.title} »${date ? ` du ${date}` : ''}`,
    '',
    'Bonjour,',
    '',
    `Pour la réunion « ${p.title} »${date ? ` du ${date}` : ''} que vous organisez${where}, pourriez-vous nous transmettre après la séance son compte rendu, ou à défaut sa transcription ou son enregistrement si vous en établissez un ?`,
    'Nous le rangerons dans le dossier de notre projet.',
    '',
    'Merci d’avance.',
    'Cordialement,',
  ].join('\n');
}
