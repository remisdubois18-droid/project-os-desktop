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
 *   R2 (D-480) : une invitation qui se répète devient une série (`invitation-series.ts`) ; une répétition que l'outil ne sait pas
 *   reprendre est refusée en le disant.
 *   Un lien refusé (`javascript:`, `file:`…) est écarté sans être recopié. Rien n'est jamais écrit chez le tiers (D-289 Q4).
 * - **Message à copier** (`hostRequestMessage`) pour demander à l'hôte son compte rendu ou sa transcription (Q7 : pas d'envoi
 *   direct en V1). Il ne reprend jamais le lien, qui peut porter un code de réunion (D-308).
 */
import { ICS_MAX_LINE, parseIcs, type ParsedEvent } from '../connectors/ics';
import { meetingAccessLink } from '../contracts/api/meetings';
import { formatDateFr } from '../domain/dates';
import { INVITATION_SERIES_TEXTS, invitationRepeat, type InvitationRepeat } from './invitation-series';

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
} as const;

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
  /** Lien d'accès gardé (forme normalisée de la règle unique), `null` sans lien permis. */
  accessLink: string | null;
  platform: MeetingPlatform | null;
  /**
   * R2 (D-480) : invitation qui se répète, reprise comme une série (rythme, fin, séances retirées ou déplacées) ; `null` : une seule
   * réunion. Une répétition que l'outil ne sait pas reprendre fait refuser l'invitation (`InvitationRead` en échec).
   */
  repeat: InvitationRepeat | null;
  /** Remarques non bloquantes (lien écarté, titre raccourci, séance d'une série modifiée seule). */
  problems: string[];
}

export type InvitationRead = { ok: true; invitation: MeetingInvitation } | { ok: false; refusal: string };

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;
const URL_IN_TEXT = /https?:\/\/[^\s<>"]+/i;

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
  const fromLocation = e.location ? URL_IN_TEXT.exec(e.location)?.[0] : undefined;
  const fromDescription = [...e.description.matchAll(new RegExp(URL_IN_TEXT.source, 'gi'))].map((m) => trimPunctuation(m[0])).filter(recognized);
  return [e.teamsMeetingUrl, ...(e.conference ?? []), e.googleConference, e.url, fromLocation && trimPunctuation(fromLocation), ...fromDescription].filter(
    (x): x is string => !!x && x.trim() !== '',
  );
}

/** Jour et heure du poste (ou du fuseau donné, essais) d'une heure écrite en UTC. */
function utcToLocal(date: string, time: string, timeZone: string | undefined): { date: string; time: string } {
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const [h, mi, sec] = time.split(':').map(Number) as [number, number, number?];
  const at = new Date(Date.UTC(y, mo - 1, d, h, mi, sec ?? 0));
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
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
  const fromUtc = e.timeZone === 'UTC' && e.time !== null;
  const when = fromUtc ? utcToLocal(e.date, e.time!, options.timeZone) : { date: e.date, time: e.time ? e.time.slice(0, 5) : null };
  // R2 (D-480) : une invitation qui se répète devient une série, ou elle est refusée en le disant.
  let series: ReturnType<typeof invitationRepeat>;
  try {
    series = e.recurring ? invitationRepeat(e, when, options.timeZone) : { ok: true as const, repeat: null, problems: [] };
  } catch {
    // Valeur que le poste ne sait pas lire (fuseau, date) : refus dit, jamais un geste qui ne fait rien.
    series = { ok: false, refusal: INVITATION_SERIES_TEXTS.refused('date ou fuseau illisible sur ce poste') };
  }
  if (!series.ok) return { ok: false, refusal: series.refusal };
  problems.push(...series.problems);
  return {
    ok: true,
    invitation: { title, date: when.date, time: when.time, timeZone: fromUtc ? null : e.timeZone, fromUtc, accessLink, platform: meetingPlatform(accessLink), repeat: series.repeat, problems },
  };
}

/**
 * Phrase reprise dans la description de la réunion : l'heure d'une invitation reste dans la description, les champs d'heure de la
 * réunion (tranche heures, CH-385) ne sont pas remplis ; `null` pour une journée entière.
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
