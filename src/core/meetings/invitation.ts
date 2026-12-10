/**
 * Réunion chez un tiers (mandat D-288, tranche ti-invitation ; TI-0 partie `.ics`, TI-Autre, TI-5) — règles pures, sans écriture :
 *
 * - **Plateforme d'après le lien** (`meetingPlatform`) : hôte exact ou sous-domaine d'un domaine connu (Teams, Zoom, Meet, Webex),
 *   jamais un hôte qui ne fait que contenir ce nom ; lien refusé par la règle unique (`meetingAccessLink`) → aucune plateforme.
 * - **Capacités** (`platformCapabilities`) : ce qu'on peut espérer obtenir de la plateforme (enregistrement, transcription, compte
 *   rendu de l'hôte). « Prouvé » exige qu'un fichier réel de la plateforme ait été joué avec Project OS : aucun ne l'a été (Q12) ;
 *   tout reste « à qualifier » pour une plateforme reconnue, « sans source » pour une autre.
 * - **Invitation lue** (`readInvitation`) : un fichier `.ics` d'une seule réunion → titre, date, heure, fuseau, lien d'accès jugé,
 *   plateforme. Fichier trop gros, illisible, sans réunion, à plusieurs réunions ou d'annulation : refus nommé, rien n'est repris.
 *   Un lien refusé (`javascript:`, `file:`…) est écarté sans être recopié. Rien n'est jamais écrit chez le tiers (D-289 Q4).
 * - **Message à copier** (`hostRequestMessage`) pour demander à l'hôte son compte rendu ou sa transcription (Q7 : pas d'envoi
 *   direct en V1). Il ne reprend jamais le lien, qui peut porter un code de réunion (D-308).
 */
import { ICS_MAX_LINE, parseIcs, type ParsedEvent } from '../connectors/ics';
import { meetingAccessLink } from '../contracts/api/meetings';
import { formatDateFr } from '../domain/dates';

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
  titleCut: `Titre de l’invitation raccourci à ${INVITATION_TITLE_MAX} caractères.`,
  recurring: 'Réunion récurrente : seule la première date est reprise.',
} as const;

export interface MeetingInvitation {
  title: string;
  /** Jour de début (AAAA-MM-JJ) tel qu'écrit. */
  date: string;
  /** Heure de début (HH:MM) telle qu'écrite ; `null` pour une journée entière. */
  time: string | null;
  /** Fuseau écrit (`TZID`, `UTC`), `null` pour une heure flottante. */
  timeZone: string | null;
  /** Lien d'accès gardé (forme normalisée de la règle unique), `null` sans lien permis. */
  accessLink: string | null;
  platform: MeetingPlatform | null;
  /** Remarques non bloquantes (lien écarté, titre raccourci, récurrence). */
  problems: string[];
}

export type InvitationRead = { ok: true; invitation: MeetingInvitation } | { ok: false; refusal: string };

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;
const URL_IN_TEXT = /https?:\/\/[^\s<>"]+/i;

/** Liens candidats, dans l'ordre de préférence : Teams d'Outlook, CONFERENCE, URL, puis une adresse écrite dans LOCATION. */
function candidates(e: ParsedEvent): string[] {
  // Ponctuation de fin retirée (« https://…/123, Salle B ») : elle appartient à la phrase, pas au lien.
  const fromLocation = e.location ? URL_IN_TEXT.exec(e.location)?.[0]?.replace(/[.,;:!?)\]}'’»]+$/, '') : undefined;
  return [e.teamsMeetingUrl, ...(e.conference ?? []), e.url, fromLocation].filter((x): x is string => !!x && x.trim() !== '');
}

/**
 * Invitation `.ics` d'une seule réunion. `byteLength` : taille du fichier quand elle est connue avant lecture (sinon, celle du
 * texte en UTF-8). Aucune adresse n'est suivie.
 */
export function readInvitation(text: string, byteLength?: number): InvitationRead {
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
  let accessLink: string | null = null;
  let dropped = false;
  for (const raw of candidates(e)) {
    const judged = meetingAccessLink(raw.trim());
    if (judged) {
      accessLink = judged.href;
      break;
    }
    dropped = true;
  }
  if (dropped && !accessLink) problems.push(INVITATION_REFUSALS.linkDropped);
  if (e.recurring) problems.push(INVITATION_REFUSALS.recurring);
  return { ok: true, invitation: { title, date: e.date, time: e.time ? e.time.slice(0, 5) : null, timeZone: e.timeZone, accessLink, platform: meetingPlatform(accessLink), problems } };
}

/** Phrase reprise dans la description de la réunion (aucun champ d'heure dans la fiche) ; `null` pour une journée entière. */
export function invitationTimeSentence(inv: Pick<MeetingInvitation, 'time' | 'timeZone'>): string | null {
  if (!inv.time) return null;
  return `Heure de l’invitation : ${inv.time}${inv.timeZone ? ` (fuseau ${inv.timeZone})` : ''}.`;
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
