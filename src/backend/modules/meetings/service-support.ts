/**
 * Réunions — constantes, lignes de la base et aides sans état partagées par les couches du service (`service.ts`, US-053).
 */
import type { FileRef } from '../../../core/contracts/capture';
import { type AgendaPoint, type Attendance, type MeetingHours, type MeetingModality, type MeetingsConfigState, type MinutesDraft, type MinutesRegeneration, type MinutesSection, type MinutesVersion, type Participant, type PresentedSource, MINUTES_SECTION_BODY_MAX, MINUTES_TRANSPORT_MAX_SECTIONS, MEETING_ACCESS_LINK_REFUSAL, MEETING_HOURS_ORDER_REFUSAL, MEETING_TIME_PATTERN, meetingAccessLink } from '../../../core/contracts/api/meetings';
import { isKnownTimeZone } from '../../../core/connectors/ics';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef, StateCategory } from '../../../core/contracts/method';
import { portableFileName } from '../../../core/domain/archive-paths';
import { SURVEYS_SECTION_KEY } from '../../../core/meetings/minutes';
import type { SpokenSource } from '../../../core/meetings/spoken';
import { parseJson } from '../../util/json';
import type { SpokenTranscript } from './spoken';
import { partialSpokenSentence } from '../../../core/contracts/api/recordings';


/** Taille maximale d'une pièce jointe copiée dans l'espace. */
export const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;
/** Genre de lien propre au module : réunion → objet traité par un point de l'ordre du jour. */
export const AGENDA_LINK_KIND = 'meetings.agenda_item';
export const MEETING_SOURCE_KIND = 'meeting';
/** Source des propositions faites par un assistant (extraction des actions d'une transcription). */
export const ASSISTANT_SOURCE_KIND = 'ai';

export interface DetailsRow {
  meeting_id: string;
  project_id: string;
  meeting_type: string;
  general_notes: string;
  updated_at: string;
  updated_by: string;
  /** Mandat D-288, r3-avant (`meetings.0008`) : modalité et lien d'accès ; NULL : non précisés. */
  modality?: MeetingModality | null;
  access_link?: string | null;
  /** Mandat D-288, heures (`meetings.0010`) : heures et fuseau, posés ensemble ; NULL : journée entière. */
  start_time?: string | null;
  end_time?: string | null;
  time_zone?: string | null;
}
export interface AgendaRow {
  id: string;
  meeting_id: string;
  position: number;
  title: string;
  item_id: string | null;
  notes: string;
  uncertain: number;
  updated_at: string;
  updated_by: string;
}
export interface ParticipantRow {
  id: string;
  meeting_id: string;
  position: number;
  name: string;
  role: string | null;
  attendance: Attendance;
  /** Compte de l'équipe relié (invitation R-48, `meetings.0002`) ; NULL : nom libre. */
  account_id: string | null;
  /** Nom courant du compte relié (jointure `access_accounts`) ; NULL : sans compte ou compte disparu. */
  account_name?: string | null;
  /** Mandat D-288, suites-cr (D-310 Q6, `meetings.0011`) : adresse facultative ; NULL sans adresse. */
  email?: string | null;
}
export interface AttachmentRow {
  id: string;
  meeting_id: string;
  /** Projet du contenu au point — clé (empreinte, projet), `meetings.0003` ; NULL pour une ligne héritée orpheline. */
  project_id: string | null;
  file_name: string;
  relative_path: string;
  size: number;
  sha256: string;
  added_at: string;
  added_by: string;
}
export interface DraftRow {
  meeting_id: string;
  meeting_type: string;
  sections: string;
  generated_at: string;
  updated_at: string;
  updated_by: string;
  rev: number;
  source_fingerprint: string | null;
  /** Mandat D-288, r1-regen (`meetings.0006`) : texte de la dernière génération ; `null` : brouillon ancien. */
  generated_sections?: string | null;
}
export interface MinutesRow {
  id: string;
  meeting_id: string;
  version: number;
  meeting_type: string;
  sections: string;
  published_at: string;
  published_by: string;
  reason: string | null;
  checksum: string;
}

export interface MeetingContext {
  meeting: Item;
  project: Project;
  def: MethodDefinition;
  type: ObjectTypeDef;
  config: MeetingsConfigState;
  category: StateCategory | null;
}

export const toAgenda = (r: AgendaRow): AgendaPoint => ({
  id: r.id,
  meetingId: r.meeting_id,
  position: Number(r.position),
  title: r.title,
  itemId: r.item_id,
  notes: r.notes,
  uncertain: Number(r.uncertain) === 1,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});
export const toParticipant = (r: ParticipantRow): Participant => ({
  id: r.id,
  meetingId: r.meeting_id,
  // Compte relié : le nom affiché est celui du compte, renommage suivi (R-48 L4.2) ; le nom stocké reste
  // le repli si le compte venait à manquer de la table (données reçues avant le compte).
  name: r.account_name ?? r.name,
  role: r.role,
  attendance: r.attendance,
  position: Number(r.position),
  member: r.account_id !== null,
  accountId: r.account_id,
  email: r.email ?? null,
});
export const toDraft = (r: DraftRow): MinutesDraft => ({
  meetingId: r.meeting_id,
  meetingType: r.meeting_type,
  sections: parseJson<MinutesSection[]>(r.sections, []),
  generatedAt: r.generated_at,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: Number(r.rev),
  sourceFingerprint: r.source_fingerprint ?? null,
  sourceChanged: false,
  regenerationBase: r.generated_sections != null,
});

/** Paramètres de `meetings.generateMinutes` (mandat D-288, r1-regen ; `mergedSections`/`generatedSections` écrits par le service seul). */
/**
 * Mandat D-288, suites-cr (relances 2 et 3, D-311) : ce qui n'a pas pu être reconstitué d'un élément au jour de la réunion.
 * `history` : historique absent, ou seul l'état troué ; `parts` : titre, état ou champs affichés troués ; `after` : créé après ce
 * jour ; `deleted` : supprimé, et impossible à relire au jour de la réunion.
 */
export interface DayGap {
  ref: string;
  title: string;
  why: 'history' | 'parts' | 'after' | 'deleted';
  stateLabel: string;
  parts?: string[];
}

export const joinFr = (parts: string[]) => (parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`);

/** Phrase de l'encadré pour un trou ; `kept` : après la version 1 (le texte gardé est celui de sa rédaction). */
export function dayGapSentence(g: DayGap, kept: boolean): string {
  const who = `${g.ref} « ${g.title} »`;
  if (g.why === 'deleted') return `${who} a été supprimé et son historique ne permet pas de retrouver son état au jour de la réunion : il n’est pas repris.`;
  const head = g.why === 'after' ? `${who} a été créé après le jour de la réunion` : g.why === 'history' ? `${who} : son historique ne permet pas de retrouver son état au jour de la réunion` : `${who} : son historique ne permet pas de retrouver ${joinFr(g.parts ?? [])} au jour de la réunion`;
  if (kept) return `${head} ; le compte rendu garde ${g.why === 'parts' ? 'ce qui était connu' : 'l’état connu'} lors de la rédaction de la version 1.`;
  if (g.why === 'parts') return `${head} ; ${(g.parts?.length ?? 0) > 1 ? 'les valeurs actuelles sont reprises' : 'la valeur actuelle est reprise'}.`;
  return `${head} ; son état actuel est repris (${g.stateLabel}).`;
}

export type MinutesGenerateResolution = { key: string; choice: 'mine' | 'theirs' | 'remove' | 'text'; body?: string | undefined };
export interface MinutesGenerateParams {
  meetingId: string;
  expectedRev?: number | undefined;
  resolutions?: MinutesGenerateResolution[] | undefined;
  mergedSections?: MinutesSection[] | undefined;
  generatedSections?: MinutesSection[] | undefined;
  /** Mandat D-288, suites-cr (relance 1) : reprendre l'état d'aujourd'hui des éléments liés. */
  todayState?: true | undefined;
}

/**
 * Mandat D-288, anon-v2 (CH-362) : intervenants gardés avec le compte rendu (`speakers`, liste JSON `[{ speaker }]`), pour que
 * l'export anonymisé les relève même après la suppression de la transcription. Union, dans l'ordre d'apparition, de la liste
 * précédente et des intervenants des passages que le texte parlé reprend (mêmes passages que `classifySpoken` : texte non vide,
 * intervenant porté par le passage — un intervenant vide n'est pas gardé). Un libellé (« Speaker 2 ») est gardé ici : c'est
 * l'export qui décide de ne pas le relever. `null` : aucun intervenant.
 */
export function unionSpeakers(previous: string | null | undefined, spoken: SpokenSource | null | undefined): string | null {
  const list = parseJson<unknown[]>(previous ?? null, []);
  const names = (Array.isArray(list) ? list : []).flatMap((x) => {
    const v = x && typeof x === 'object' ? (x as { speaker?: unknown }).speaker : undefined;
    return typeof v === 'string' && v.trim() !== '' ? [v] : [];
  });
  for (const seg of spoken?.segments ?? []) {
    if (seg.text.trim() !== '' && typeof seg.speaker === 'string' && seg.speaker.trim() !== '') names.push(seg.speaker);
  }
  const distinct = [...new Set(names)];
  return distinct.length > 0 ? JSON.stringify(distinct.map((speaker) => ({ speaker }))) : null;
}

/**
 * Relance 1 r1-regen : le texte retenu et la base voyagent dans les paramètres de l'opération ; leurs bornes (contrat) sont
 * tenues **à l'origine**, sinon une génération réussie donnerait une opération refusée au rejeu.
 */
export function assertTransportable(sections: MinutesSection[], generated: MinutesSection[]): void {
  for (const list of [sections, generated]) {
    if (list.length > MINUTES_TRANSPORT_MAX_SECTIONS) throw new PosError('VALIDATION', `Le compte rendu compte plus de ${MINUTES_TRANSPORT_MAX_SECTIONS} sections : réduisez le type de réunion.`);
    const long = list.find((x) => x.body.length > MINUTES_SECTION_BODY_MAX);
    if (long) throw new PosError('VALIDATION', `La section « ${long.title} » dépasse ${MINUTES_SECTION_BODY_MAX.toLocaleString('fr-FR')} caractères : raccourcissez les notes de la réunion avant de générer le brouillon.`);
  }
}

/** Résultat rendu : le bilan n'accompagne le brouillon que s'il dit quelque chose (régénération à l'identique : brouillon seul, comme avant). */
export function withRegeneration(draft: MinutesDraft, r: MinutesRegeneration | null): MinutesDraft {
  return r && Object.values(r).some((keys) => keys.length > 0) ? { ...draft, regeneration: r } : draft;
}

/**
 * Bilan d'une régénération fusionnée (r1-regen), déduit des seuls textes : brouillon d'avant (« mien »), nouvelle
 * génération (« leur ») et texte écrit. Même règle à l'origine et au rejeu (journal concordant), sans refaire de fusion.
 */
export function regenerationOf(mine: MinutesSection[], theirs: MinutesSection[], written: MinutesSection[]): MinutesRegeneration {
  const out: MinutesRegeneration = { kept: [], merged: [], taken: [], added: [], removed: [] };
  const mineBy = new Map(mine.filter((x) => x.key !== SURVEYS_SECTION_KEY).map((x) => [x.key, x.body]));
  const theirsBy = new Map(theirs.map((x) => [x.key, x.body]));
  const writtenKeys = new Set(written.map((x) => x.key));
  for (const w of written) {
    if (w.key === SURVEYS_SECTION_KEY) continue;
    const m = mineBy.get(w.key);
    const t = theirsBy.get(w.key);
    if (m === undefined) out.added.push(w.key);
    else if (m === t) continue;
    else if (w.body === m) out.kept.push(w.key);
    else if (w.body === t) out.taken.push(w.key);
    else out.merged.push(w.key);
  }
  for (const key of mineBy.keys()) if (!writtenKeys.has(key)) out.removed.push(key);
  return out;
}
export const toVersion = (r: MinutesRow): MinutesVersion => ({
  id: r.id,
  meetingId: r.meeting_id,
  version: Number(r.version),
  meetingType: r.meeting_type,
  sections: parseJson<MinutesSection[]>(r.sections, []),
  publishedAt: r.published_at,
  publishedBy: r.published_by,
  reason: r.reason,
  checksum: r.checksum,
});

/** Nom de fichier sûr sur Windows comme sous Linux : règle unique `portableFileName` (noms réservés évités, NOUVEAU-C-1). */
export function safeFileName(name: string): string {
  return portableFileName(name, 'fichier', 120);
}

/** Phrase d'un identifiant de réunion ou de pièce jointe qui n'a pas la forme d'un identifiant de l'application. */
export const MEETING_PATH_ID_MESSAGE = 'Identifiant de réunion ou de pièce jointe invalide : rien n’a été appliqué.';

/** Paramètres de l'appel capturable qui écrit la ligne de pièce jointe (forme transportée, L4.7). */
export interface AttachmentRefCall {
  meetingId: string;
  fileRef: FileRef;
  projectId: string;
}

/** Refus du contenu absent du magasin de l'espace — le seul message d'un refus par empreinte (présent ou non : même texte). */
export const ATTACHMENT_CONTENT_ABSENT_MESSAGE = 'Contenu de la pièce jointe absent du magasin de l’espace : déposez-le d’abord (files.stage).';

/** Mandat D-288, B-4 (L2bis-E1) : événement du journal de la réunion qui garde la version présentée d'une proposition. */
export const PRESENTED_ACTION = 'meetings.proposal_presented';
export const SHA256_HEX = /^[0-9a-f]{64}$/;

/** Donnée d'un événement `meetings.proposal_presented`, relue strictement ; toute autre forme → `null`. */
export function parsePresentedEvent(data: string | null): { proposalId: string; presented: PresentedSource } | null {
  let v: unknown;
  try {
    v = data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const { proposalId, presented } = v as Record<string, unknown>;
  if (typeof proposalId !== 'string' || proposalId === '' || typeof presented !== 'object' || presented === null || Array.isArray(presented)) return null;
  const { attachmentId, fileName, sha256: hash, slide } = presented as Record<string, unknown>;
  if (typeof attachmentId !== 'string' || attachmentId === '' || typeof fileName !== 'string' || typeof hash !== 'string' || !SHA256_HEX.test(hash)) return null;
  if (slide !== null && !(typeof slide === 'number' && Number.isInteger(slide) && slide >= 1)) return null;
  return { proposalId, presented: { attachmentId, fileName, sha256: hash, slide } };
}

/** Notes privées en espace d'équipe (hors V1, D-289 Q4). */
export const PRIVATE_NOTES_TEAM = 'Les notes privées ne sont disponibles que dans un espace individuel : en espace d’équipe, d’autres comptes pourraient les lire sur ce poste.';

/**
 * Heures demandées → heures gardées (mandat D-288, heures) : fin après le début (le contrat la refuse déjà : seconde garde) ; fuseau
 * envoyé par l'écran du poste d'origine, jugé connu de ce poste à l'origine seulement. Au rejeu (opération reçue d'un autre poste), le
 * fuseau est repris tel quel : jamais remplacé par celui du poste qui rejoue, jamais refusé parce qu'il ne le connaîtrait pas.
 */
export function judgedHours(h: MeetingHours | null, replayed: boolean): MeetingHours | null {
  if (!h) return null;
  if (!MEETING_TIME_PATTERN.test(h.start) || !MEETING_TIME_PATTERN.test(h.end)) throw new PosError('VALIDATION', 'Heure attendue au format HH:MM.', { field: 'hours' });
  if (h.end <= h.start) throw new PosError('VALIDATION', MEETING_HOURS_ORDER_REFUSAL, { field: 'hours' });
  const timeZone = h.timeZone.trim();
  if (!replayed && !isKnownTimeZone(timeZone)) throw new PosError('VALIDATION', `Fuseau horaire inconnu de ce poste (« ${timeZone} ») : les heures de la réunion ne peuvent pas être enregistrées.`, { field: 'hours' });
  return { start: h.start, end: h.end, timeZone };
}

/** Lien d'accès gardé : forme normalisée de la règle unique, `null` si vide ; refusé → `VALIDATION`, rien d'écrit. */
export function judgedAccessLink(raw: string | null): string | null {
  if (raw === null || raw.trim() === '') return null;
  const link = meetingAccessLink(raw.trim());
  if (!link) throw new PosError('VALIDATION', MEETING_ACCESS_LINK_REFUSAL, { field: 'accessLink' });
  return link.href;
}


/**
 * Mandat D-288, rd-4g : passages d'une transcription partielle suivis de la phrase qui le dit (`partialSpokenSentence`), placée à
 * la fin du texte reçu ; une transcription complète est rendue telle quelle.
 */
export function partialSource(t: SpokenTranscript): SpokenTranscript['segments'] {
  if (t.partialUntilMs === null || t.partialUntilMs === undefined) return t.segments;
  const at = Math.max(t.partialUntilMs, t.segments.reduce((m, x) => Math.max(m, x.endMs), 0));
  return [...t.segments, { startMs: at, endMs: at, text: partialSpokenSentence(t.partialUntilMs) }];
}
