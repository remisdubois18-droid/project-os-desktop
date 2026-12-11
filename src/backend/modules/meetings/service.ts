/**
 * Service du module Réunions (UC-29, UC-30, UC-32 à UC-35).
 * Une réunion est un objet du noyau (trait `meeting`) ; ce service gère ses compléments dans les
 * tables `meeting_*` et passe par les services du noyau pour tout objet officiel : les actions et
 * décisions issues d'une réunion sont des propositions acceptées ou rejetées par un humain.
 * Toute écriture est transactionnelle et tracée dans l'historique (entité `meeting`).
 */
import { existsSync, statSync, unlinkSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import type { FileRef } from '../../../core/contracts/capture';
import type { ApiResponse } from '../../../core/contracts/api';
import {
  guestMeetingDocumentSchema,
  type AgendaPoint,
  type Attachment,
  type AttachmentFile,
  type Attendance,
  type GuestMeetingDocument,
  type GuestMeetingSummary,
  type MeetingAccess,
  type MeetingDetail,
  type MeetingHours,
  type MeetingModality,
  type MeetingPrivateNotes,
  type MeetingProposal,
  type MeetingsConfigState,
  type MeetingSummary,
  type MeetingTypeConfig,
  type MinutesDayState,
  type MinutesDraft,
  type MinutesMode,
  type MinutesRegeneration,
  type MinutesSection,
  type MinutesSourceInfo,
  type MinutesVersion,
  type Participant,
  type Preparation,
  type PresentedSource,
  type ProposalAlert,
  MINUTES_SECTION_BODY_MAX,
  MINUTES_TRANSPORT_MAX_SECTIONS,
  MEETING_ACCESS_LINK_REFUSAL,
  MEETING_MODALITY_LABELS,
  MEETING_HOURS_ORDER_REFUSAL,
  MEETING_TIME_PATTERN,
  meetingAccessLink,
  meetingHoursLabel,
  meetingHoursOfRow,
} from '../../../core/contracts/api/meetings';
import { isKnownTimeZone } from '../../../core/connectors/ics';
import type { FieldValues, Item, Project, Proposal } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import type { MethodDefinition, ObjectTypeDef, StateCategory } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { portableFileName } from '../../../core/domain/archive-paths';
import { findType, findWorkflow, roleField, stateCategory, typesWithTrait } from '../../../core/domain/method-model';
import { jsonEqual } from '../../../core/domain/canonical';
import { isDerogableTransition, unqualifiedAttendanceReason, unqualifiedAttendees } from '../../../core/meetings/closure';
import { buildGuestDocument } from '../../../core/meetings/guest';
import { mergeMinutesSections, mergeRegeneratedSections } from '../../../core/meetings/merge';
import { plural } from '../../../core/domain/text';
import { fingerprintMinutesSource } from '../../../core/meetings/fingerprint';
import { buildMinutes, dayStateChanges, spokenClassification, SURVEYS_SECTION_KEY, SURVEYS_SECTION_TITLE, type AgendaLift, type MinutesInput } from '../../../core/meetings/minutes';
import { AI_SUMMARY_SECTION_KEY, classifySpoken, effectiveMinutesMode, SPOKEN_SECTION_KEY, spokenTooLong, TEAM_NOTES_ONLY, type EffectiveMode, type SpokenSource } from '../../../core/meetings/spoken';
import { buildPreparation, meetingDate } from '../../../core/meetings/preparation';
import { meetingTypeOf, resolveMeetingsConfig } from '../../../core/meetings/config';
import { acceptedAlertsSuffix, proposalAlerts } from '../../../core/meetings/similarity';
import { proposalNatures } from '../../../core/meetings/proposable';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { assertAcceptance } from '../core/proposals';
import type { FilesPort } from '../types';
import type { WorkspaceSession } from '../../workspace/session';
import { isTeamSpace, readCaptureTiming, readSpokenTranscripts, type SpokenTranscript } from './spoken';
import { partialSpokenSentence } from '../../../core/contracts/api/recordings';
import { entriesForCapture, SESSION_LOG_MAX_ENTRIES, sameAsLast, sessionMarks, type SessionCaptureTiming, type SessionLogEntry, type SessionLogKind } from '../../../core/meetings/session-log';
import { assertPathId, copyFailureReason, fileStateOf, ioCode } from '../../util/managed-file';
import { removeQuietly } from '../../util/files';

/** Taille maximale d'une pièce jointe copiée dans l'espace. */
export const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;
/** Genre de lien propre au module : réunion → objet traité par un point de l'ordre du jour. */
export const AGENDA_LINK_KIND = 'meetings.agenda_item';
export const MEETING_SOURCE_KIND = 'meeting';
/** Source des propositions faites par un assistant (extraction des actions d'une transcription). */
const ASSISTANT_SOURCE_KIND = 'ai';

interface DetailsRow {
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
interface AgendaRow {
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
interface ParticipantRow {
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
interface AttachmentRow {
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
interface DraftRow {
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
interface MinutesRow {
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

interface MeetingContext {
  meeting: Item;
  project: Project;
  def: MethodDefinition;
  type: ObjectTypeDef;
  config: MeetingsConfigState;
  category: StateCategory | null;
}

const toAgenda = (r: AgendaRow): AgendaPoint => ({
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
const toParticipant = (r: ParticipantRow): Participant => ({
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
const toDraft = (r: DraftRow): MinutesDraft => ({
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
interface DayGap {
  ref: string;
  title: string;
  why: 'history' | 'parts' | 'after' | 'deleted';
  stateLabel: string;
  parts?: string[];
}

const joinFr = (parts: string[]) => (parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`);

/** Phrase de l'encadré pour un trou ; `kept` : après la version 1 (le texte gardé est celui de sa rédaction). */
function dayGapSentence(g: DayGap, kept: boolean): string {
  const who = `${g.ref} « ${g.title} »`;
  if (g.why === 'deleted') return `${who} a été supprimé et son historique ne permet pas de retrouver son état au jour de la réunion : il n’est pas repris.`;
  const head = g.why === 'after' ? `${who} a été créé après le jour de la réunion` : g.why === 'history' ? `${who} : son historique ne permet pas de retrouver son état au jour de la réunion` : `${who} : son historique ne permet pas de retrouver ${joinFr(g.parts ?? [])} au jour de la réunion`;
  if (kept) return `${head} ; le compte rendu garde ${g.why === 'parts' ? 'ce qui était connu' : 'l’état connu'} lors de la rédaction de la version 1.`;
  if (g.why === 'parts') return `${head} ; ${(g.parts?.length ?? 0) > 1 ? 'les valeurs actuelles sont reprises' : 'la valeur actuelle est reprise'}.`;
  return `${head} ; son état actuel est repris (${g.stateLabel}).`;
}

type MinutesGenerateResolution = { key: string; choice: 'mine' | 'theirs' | 'remove' | 'text'; body?: string | undefined };
interface MinutesGenerateParams {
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
function unionSpeakers(previous: string | null | undefined, spoken: SpokenSource | null | undefined): string | null {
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
function assertTransportable(sections: MinutesSection[], generated: MinutesSection[]): void {
  for (const list of [sections, generated]) {
    if (list.length > MINUTES_TRANSPORT_MAX_SECTIONS) throw new PosError('VALIDATION', `Le compte rendu compte plus de ${MINUTES_TRANSPORT_MAX_SECTIONS} sections : réduisez le type de réunion.`);
    const long = list.find((x) => x.body.length > MINUTES_SECTION_BODY_MAX);
    if (long) throw new PosError('VALIDATION', `La section « ${long.title} » dépasse ${MINUTES_SECTION_BODY_MAX.toLocaleString('fr-FR')} caractères : raccourcissez les notes de la réunion avant de générer le brouillon.`);
  }
}

/** Résultat rendu : le bilan n'accompagne le brouillon que s'il dit quelque chose (régénération à l'identique : brouillon seul, comme avant). */
function withRegeneration(draft: MinutesDraft, r: MinutesRegeneration | null): MinutesDraft {
  return r && Object.values(r).some((keys) => keys.length > 0) ? { ...draft, regeneration: r } : draft;
}

/**
 * Bilan d'une régénération fusionnée (r1-regen), déduit des seuls textes : brouillon d'avant (« mien »), nouvelle
 * génération (« leur ») et texte écrit. Même règle à l'origine et au rejeu (journal concordant), sans refaire de fusion.
 */
function regenerationOf(mine: MinutesSection[], theirs: MinutesSection[], written: MinutesSection[]): MinutesRegeneration {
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
const toVersion = (r: MinutesRow): MinutesVersion => ({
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
const MEETING_PATH_ID_MESSAGE = 'Identifiant de réunion ou de pièce jointe invalide : rien n’a été appliqué.';

/** Paramètres de l'appel capturable qui écrit la ligne de pièce jointe (forme transportée, L4.7). */
export interface AttachmentRefCall {
  meetingId: string;
  fileRef: FileRef;
  projectId: string;
}

/** Refus du contenu absent du magasin de l'espace — le seul message d'un refus par empreinte (présent ou non : même texte). */
const ATTACHMENT_CONTENT_ABSENT_MESSAGE = 'Contenu de la pièce jointe absent du magasin de l’espace : déposez-le d’abord (files.stage).';

/** Mandat D-288, B-4 (L2bis-E1) : événement du journal de la réunion qui garde la version présentée d'une proposition. */
const PRESENTED_ACTION = 'meetings.proposal_presented';
const SHA256_HEX = /^[0-9a-f]{64}$/;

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
const PRIVATE_NOTES_TEAM = 'Les notes privées ne sont disponibles que dans un espace individuel : en espace d’équipe, d’autres comptes pourraient les lire sur ce poste.';

/**
 * Heures demandées → heures gardées (mandat D-288, heures) : fin après le début (le contrat la refuse déjà : seconde garde) ; fuseau
 * envoyé par l'écran du poste d'origine, jugé connu de ce poste à l'origine seulement. Au rejeu (opération reçue d'un autre poste), le
 * fuseau est repris tel quel : jamais remplacé par celui du poste qui rejoue, jamais refusé parce qu'il ne le connaîtrait pas.
 */
function judgedHours(h: MeetingHours | null, replayed: boolean): MeetingHours | null {
  if (!h) return null;
  if (!MEETING_TIME_PATTERN.test(h.start) || !MEETING_TIME_PATTERN.test(h.end)) throw new PosError('VALIDATION', 'Heure attendue au format HH:MM.', { field: 'hours' });
  if (h.end <= h.start) throw new PosError('VALIDATION', MEETING_HOURS_ORDER_REFUSAL, { field: 'hours' });
  const timeZone = h.timeZone.trim();
  if (!replayed && !isKnownTimeZone(timeZone)) throw new PosError('VALIDATION', `Fuseau horaire inconnu de ce poste (« ${timeZone} ») : les heures de la réunion ne peuvent pas être enregistrées.`, { field: 'hours' });
  return { start: h.start, end: h.end, timeZone };
}

/** Lien d'accès gardé : forme normalisée de la règle unique, `null` si vide ; refusé → `VALIDATION`, rien d'écrit. */
function judgedAccessLink(raw: string | null): string | null {
  if (raw === null || raw.trim() === '') return null;
  const link = meetingAccessLink(raw.trim());
  if (!link) throw new PosError('VALIDATION', MEETING_ACCESS_LINK_REFUSAL, { field: 'accessLink' });
  return link.href;
}

export class MeetingService {
  constructor(private readonly s: WorkspaceSession) {}

  /**
   * Dépendances du canal « contenus » (C5), posées par le module à chaque gestionnaire. Le service est gardé en cache
   * par session (`session.service`) et peut y avoir été créé par le port des invités sans contexte de module :
   * `attachDeps` complète alors l'instance en place, idempotent.
   */
  private deps: {
    files: FilesPort;
    call: (params: AttachmentRefCall) => Promise<Attachment>;
    /**
     * Appel d'une méthode facultative du poste (`sync.fetchContent`, lot transport de K) : rendue par
     * `ctx.app.invoke`, qui répond `UNSUPPORTED` tant que la méthode n'est pas branchée — jamais d'erreur
     * attendue levée, la méthode est consommée défensivement (REP-20261009-2230, point 3).
     */
    invoke?: (method: string, params: unknown) => Promise<ApiResponse>;
  } | null = null;
  attachDeps(deps: NonNullable<MeetingService['deps']>): void {
    this.deps = deps;
  }

  /**
   * Marques de dépôt (SD-CONTENUS-EMPREINTE, CH-299). La forme `fileRef` lit le magasin de ce poste **par empreinte**, sans
   * décision d'accès sur le contenu : à l'origine, en espace d'équipe, elle n'est donc acceptée que pour un contenu que
   * l'appel `sourcePath` **en cours** de ce service vient d'y déposer. Clé : réunion, empreinte, taille. Marque posée juste
   * avant le rappel hors opération, **consommée** par la forme `fileRef`, et bornée dans le `finally` de l'appel `sourcePath`
   * (aucune marque ne survit aux appels en cours). Mémoire seule (une instance par session, la même pour l'appel et son
   * rappel) : jamais un paramètre, jamais en base ni sur disque, jamais lue au rejeu. Deux compteurs plutôt qu'un ensemble :
   * deux ajouts simultanés du même fichier sur la même réunion ont chacun leur marque, et la fin de l'un ne retire pas celle de l'autre.
   */
  private readonly staged = new Map<string, { calls: number; marks: number }>();
  private static stagedKey(targetId: string, ref: { sha256: string; size: number }): string {
    return `${targetId}\n${ref.sha256}\n${ref.size}`;
  }
  private markStaged(key: string): void {
    const e = this.staged.get(key) ?? { calls: 0, marks: 0 };
    this.staged.set(key, { calls: e.calls + 1, marks: e.marks + 1 });
  }
  private takeStaged(key: string): boolean {
    const e = this.staged.get(key);
    if (!e || e.marks <= 0) return false;
    e.marks -= 1;
    return true;
  }
  private endStaged(key: string): void {
    const e = this.staged.get(key);
    if (!e) return;
    e.calls -= 1;
    e.marks = Math.min(e.marks, e.calls);
    if (e.calls <= 0) this.staged.delete(key);
  }

  /**
   * Espace d'équipe (`access_settings.team`, lecture seule) : en espace individuel, la marque de dépôt n'est pas exigée.
   * **Fermé en cas d'erreur** : un réglage illisible vaut espace d'équipe — la marque est exigée, la garde ne s'ouvre
   * jamais sur une lecture en échec (la forme `sourcePath`, qui pose sa marque, reste servie).
   */
  private teamSpace(): boolean {
    try {
      return this.s.db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
    } catch {
      return true;
    }
  }

  /* ------------------------------------------------------------ Contexte et règles */

  private context(meetingId: string): MeetingContext {
    const meeting = this.s.items.get(meetingId);
    const project = this.s.projects.get(meeting.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, meeting.typeKey);
    if (!type?.traits.includes('meeting')) throw new PosError('VALIDATION', 'Cet élément n’est pas une réunion.');
    if (meeting.deletedAt) throw new PosError('IMMUTABLE', 'Cette réunion a été supprimée : restaurez-la avant de la modifier.');
    return { meeting, project, def, type, config: resolveMeetingsConfig(def), category: stateCategory(def, meeting.typeKey, meeting.state) };
  }

  /** Notes, participants, pièces jointes, propositions, compte rendu : modifiables sauf réunion annulée. */
  private assertContentWritable(c: MeetingContext): void {
    this.s.projects.assertWritable(c.project);
    if (c.category === 'cancelled') throw new PosError('IMMUTABLE', 'Cette réunion est annulée : son contenu n’est plus modifiable.');
  }

  /** Ordre du jour : modifiable jusqu'à la tenue (UC-29). */
  private assertAgendaWritable(c: MeetingContext): void {
    this.assertContentWritable(c);
    if (c.category === 'done') throw new PosError('IMMUTABLE', 'La réunion est tenue : l’ordre du jour ne peut plus être modifié.');
  }

  private details(meetingId: string): DetailsRow | undefined {
    return this.s.db.get<DetailsRow>('SELECT * FROM meeting_details WHERE meeting_id = ?', meetingId);
  }

  /** Compléments de la réunion, créés à la première écriture (réunion créée hors module). */
  private ensureDetails(c: MeetingContext): DetailsRow {
    const existing = this.details(c.meeting.id);
    if (existing) return existing;
    this.s.db.run(
      'INSERT INTO meeting_details (meeting_id, project_id, meeting_type, general_notes, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)',
      c.meeting.id,
      c.project.id,
      meetingTypeOf(c.config.config, null).key,
      '',
      this.s.now(),
      this.s.actor.name,
    );
    return this.details(c.meeting.id)!;
  }

  private touch(meetingId: string): void {
    this.s.db.run('UPDATE meeting_details SET updated_at = ?, updated_by = ? WHERE meeting_id = ?', this.s.now(), this.s.actor.name, meetingId);
  }

  /** `changes` : écritures par clé que la détection de conflits de l'équipe compare (COLLAB-S2-REUNIONS) ; absent : résumé seul. */
  private record(c: MeetingContext, action: string, summary: string, data: Record<string, unknown> = {}, changes?: Parameters<WorkspaceSession['record']>[0]['changes']): void {
    this.s.record({
      projectId: c.project.id,
      entityKind: 'meeting',
      entityId: c.meeting.id,
      action: `meetings.${action}`,
      data: { ref: c.meeting.ref, title: c.meeting.title, summary, ...data },
      ...(changes ? { changes } : {}),
    });
  }

  private meetingTypeFor(c: MeetingContext): MeetingTypeConfig {
    return meetingTypeOf(c.config.config, this.details(c.meeting.id)?.meeting_type);
  }

  /* ------------------------------------------------------------ Lecture */

  config(projectId: string): MeetingsConfigState {
    return resolveMeetingsConfig(this.s.projects.methodOf(this.s.projects.get(projectId)));
  }

  list(projectId: string): MeetingSummary[] {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const config = resolveMeetingsConfig(def).config;
    const typeKeys = typesWithTrait(def, 'meeting').map((t) => t.key);
    if (typeKeys.length === 0) return [];
    const meetings = this.s.items.list({ projectId, typeKeys });
    const count = (sql: string, id: string) => Number(this.s.db.get<{ n: number }>(sql, id)?.n ?? 0);
    return meetings
      .map((item) => {
        const details = this.details(item.id);
        const type = meetingTypeOf(config, details?.meeting_type);
        const lastVersion = this.s.db.get<{ v: number | null }>('SELECT MAX(version) AS v FROM meeting_minutes WHERE meeting_id = ?', item.id)?.v;
        return {
          item,
          meetingType: type.key,
          meetingTypeLabel: type.label,
          date: meetingDate(def, item),
          category: stateCategory(def, item.typeKey, item.state),
          agendaCount: count('SELECT COUNT(*) AS n FROM meeting_agenda WHERE meeting_id = ?', item.id),
          pendingProposals: this.s.proposals.list({ projectId, sourceKind: MEETING_SOURCE_KIND, sourceId: item.id, status: ['pending'] }).length,
          minutesVersion: lastVersion === null || lastVersion === undefined ? null : Number(lastVersion),
          hours: meetingHoursOfRow(details),
        };
      })
      // Même jour : une réunion à heures après les journées entières, puis par heure de début.
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.hours?.start ?? '').localeCompare(b.hours?.start ?? '') || a.item.createdAt.localeCompare(b.item.createdAt));
  }

  agenda(meetingId: string): AgendaPoint[] {
    return this.s.db.all<AgendaRow>('SELECT * FROM meeting_agenda WHERE meeting_id = ? ORDER BY position', meetingId).map(toAgenda);
  }

  /**
   * Participants avec nom courant du compte relié : jointure sur `access_accounts` (table du module `access`,
   * lue en SQL comme le fait `recordings` — aucun import inter-modules, frontière respectée). Un compte
   * renommé est suivi ; un compte disparu laisse le nom stocké en repli.
   */
  private participants(meetingId: string): Participant[] {
    return this.s.db
      .all<ParticipantRow>(
        `SELECT p.*, a.name AS account_name FROM meeting_participants p
         LEFT JOIN access_accounts a ON a.id = p.account_id
         WHERE p.meeting_id = ? ORDER BY p.position`,
        meetingId,
      )
      .map(toParticipant);
  }

  /** Référence du contenu de la ligne, reconstruite des colonnes de la ligne (C5) — aucun identifiant inventé. */
  private attachmentRef(r: AttachmentRow): FileRef {
    return { sha256: r.sha256, size: Number(r.size), fileName: r.file_name };
  }

  /**
   * Contenu au magasin de l'espace de ce poste (`files/.contents`) : le fichier peut être reposé sans réseau.
   * `files.has` peut refuser (magasin refusé, espace en cours de fermeture) : toute erreur vaut « absent » —
   * un faux « rétablissable » promettrait une action impossible (revue de la décision REP-20261009-2130).
   */
  private restorable(r: AttachmentRow): boolean {
    const files = this.deps?.files;
    if (!files) return false;
    try {
      return files.has(this.attachmentRef(r));
    } catch {
      return false;
    }
  }

  /** État du fichier au chemin déclaré (relevé par `util/managed-file.ts`) ; la réunion y ajoute « rétablissable ». */
  private fileStateOf(r: AttachmentRow, absolutePath: string): AttachmentFile {
    return { ...fileStateOf(Number(r.size), absolutePath), restorable: this.restorable(r) };
  }

  private toAttachment(r: AttachmentRow): Attachment {
    const absolutePath = join(this.s.info.directory, ...r.relative_path.split('/'));
    return {
      id: r.id,
      meetingId: r.meeting_id,
      fileName: r.file_name,
      relativePath: r.relative_path,
      absolutePath,
      size: Number(r.size),
      sha256: r.sha256,
      addedAt: r.added_at,
      addedBy: r.added_by,
      file: this.fileStateOf(r, absolutePath),
    };
  }

  private attachments(meetingId: string): Attachment[] {
    return this.s.db.all<AttachmentRow>('SELECT * FROM meeting_attachments WHERE meeting_id = ? ORDER BY added_at', meetingId).map((r) => this.toAttachment(r));
  }

  private meetingProposals(c: MeetingContext): MeetingProposal[] {
    const all = this.s.proposals.list({ projectId: c.project.id, sourceKind: MEETING_SOURCE_KIND, sourceId: c.meeting.id });
    if (all.length === 0) return [];
    const presentedOf = this.presentedByProposal(c.meeting.id);
    const agendaOf = new Map(
      this.s.db.all<{ proposal_id: string; agenda_id: string | null }>('SELECT proposal_id, agenda_id FROM meeting_proposals WHERE meeting_id = ?', c.meeting.id).map((r) => [r.proposal_id, r.agenda_id]),
    );
    const items = this.s.items.list({ projectId: c.project.id });
    const pending = this.s.proposals.list({ projectId: c.project.id, status: ['pending'] });
    return all.map((proposal) => ({
      proposal,
      agendaId: agendaOf.get(proposal.id) ?? null,
      alerts:
        proposal.status === 'pending'
          ? proposalAlerts({ method: c.def, targetTypeKey: proposal.targetTypeKey, title: proposal.payload.title, items, pendingProposals: pending, selfProposalId: proposal.id })
          : [],
      resultItem: proposal.resultItemId ? this.safeItem(proposal.resultItemId) : null,
      presented: presentedOf.get(proposal.id) ?? null,
    }));
  }

  /**
   * Mandat D-288, B-4 (L2bis-E1) : version présentée de chaque proposition, relue dans le journal de la réunion (événement
   * `meetings.proposal_presented`, en ajout seul ; index `events_entity`) ; le premier événement d'une proposition fait foi.
   * Lecture tolérante : une donnée de forme inattendue est ignorée (aucune provenance plutôt qu'une provenance fausse).
   */
  private presentedByProposal(meetingId: string): Map<string, PresentedSource> {
    const out = new Map<string, PresentedSource>();
    const rows = this.s.db.all<{ data: string | null }>("SELECT data FROM events WHERE entity_id = ? AND entity_kind = 'meeting' AND action = ? ORDER BY seq", meetingId, PRESENTED_ACTION);
    for (const r of rows) {
      const parsed = parsePresentedEvent(r.data);
      if (parsed && !out.has(parsed.proposalId)) out.set(parsed.proposalId, parsed.presented);
    }
    return out;
  }

  /**
   * Pièce projetée donnée à la proposition (L2bis-E1) : une pièce **de cette réunion** ; nom et empreinte relevés sur sa
   * ligne (répliquée : même résultat au rejeu). Au rejeu, une pièce introuvable n'empêche pas la proposition déjà acceptée
   * au point : la provenance est seulement omise (jamais devinée).
   */
  private presentedSource(c: MeetingContext, p: { attachmentId: string; slide?: number | undefined }): PresentedSource | null {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', p.attachmentId);
    if (!row || row.meeting_id !== c.meeting.id) {
      if (this.s.callInfo().replayed) return null;
      throw new PosError('VALIDATION', 'La pièce projetée n’est pas une pièce jointe de cette réunion : rien n’a été enregistré.', { attachmentId: p.attachmentId });
    }
    return { attachmentId: row.id, fileName: row.file_name, sha256: row.sha256, slide: p.slide ?? null };
  }

  private safeItem(id: string): Item | null {
    try {
      return this.s.items.get(id);
    } catch {
      return null;
    }
  }

  private produced(c: MeetingContext): Item[] {
    const ids = new Set(this.s.links.list({ projectId: c.project.id, itemId: c.meeting.id, kind: 'produced_by' }).filter((l) => l.toId === c.meeting.id).map((l) => l.fromId));
    return ids.size ? this.s.items.list({ projectId: c.project.id, ids: [...ids] }) : [];
  }

  private draft(meetingId: string): MinutesDraft | null {
    const r = this.s.db.get<DraftRow>('SELECT * FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId);
    return r ? toDraft(r) : null;
  }

  private versions(meetingId: string): MinutesVersion[] {
    return this.s.db.all<MinutesRow>('SELECT * FROM meeting_minutes WHERE meeting_id = ? ORDER BY version', meetingId).map(toVersion);
  }

  get(meetingId: string): MeetingDetail {
    const c = this.context(meetingId);
    const details = this.details(meetingId);
    return {
      meeting: c.meeting,
      meetingType: meetingTypeOf(c.config.config, details?.meeting_type),
      date: meetingDate(c.def, c.meeting),
      category: c.category,
      generalNotes: details?.general_notes ?? '',
      editable: {
        agenda: c.project.status === 'active' && !this.s.handedBack(c.project.id) && c.category !== 'done' && c.category !== 'cancelled',
        content: c.project.status === 'active' && !this.s.handedBack(c.project.id) && c.category !== 'cancelled',
      },
      agenda: this.agenda(meetingId),
      participants: this.participants(meetingId),
      attachments: this.attachments(meetingId),
      proposals: this.meetingProposals(c),
      produced: this.produced(c),
      minutesDraft: this.draftWithFreshness(c, meetingId),
      minutesVersions: this.versions(meetingId),
      modality: details?.modality ?? null,
      accessLink: details?.access_link ?? null,
      hours: meetingHoursOfRow(details),
    };
  }

  preparation(meetingId: string): Preparation {
    const c = this.context(meetingId);
    return buildPreparation({
      method: c.def,
      meeting: c.meeting,
      items: this.s.items.list({ projectId: c.project.id }),
      pendingProposals: this.s.proposals.list({ projectId: c.project.id, status: ['pending'] }),
      links: this.s.links.list({ projectId: c.project.id, kind: 'produced_by' }),
      agendaItemIds: this.agenda(meetingId)
        .map((p) => p.itemId)
        .filter((x): x is string => !!x),
      today: toIsoDate(new Date(this.s.now())),
    });
  }

  /* ------------------------------------------------------------ Planification et compléments */

  /**
   * `phase` (mandat D-288, L1-B) : étape de rattachement passée à `items.create` — même contrôle (`resolvePhase` du noyau :
   * étape connue de la méthode, méthode à étapes) et même défaut (absente : étape courante) ; la réunion naît dans son étape,
   * dans la transaction de la planification : un échec n'en laisse aucune, un nouvel essai n'en crée qu'une.
   */
  schedule(params: {
    projectId: string;
    typeKey?: string | undefined;
    title: string;
    date?: string | undefined;
    meetingType?: string | undefined;
    fields?: FieldValues | undefined;
    phase?: string | null | undefined;
    modality?: MeetingModality | undefined;
    accessLink?: string | undefined;
    hours?: MeetingHours | undefined;
  }): MeetingDetail {
    // Lien et heures jugés avant toute écriture (règle unique) : refusés, aucune réunion n'est créée.
    const accessLink = judgedAccessLink(params.accessLink ?? null);
    const hours = judgedHours(params.hours ?? null, this.s.callInfo().replayed);
    const id = this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      const def = this.s.projects.methodOf(project);
      const types = typesWithTrait(def, 'meeting');
      if (types.length === 0) throw new PosError('VALIDATION', 'La méthode de ce projet ne comporte aucun type de réunion.');
      const type = params.typeKey ? types.find((t) => t.key === params.typeKey) : types[0];
      if (!type) throw new PosError('VALIDATION', `Le type « ${params.typeKey} » n’est pas un type de réunion de la méthode.`);
      const config = resolveMeetingsConfig(def).config;
      if (params.meetingType && !config.meetingTypes.some((t) => t.key === params.meetingType)) {
        throw new PosError('VALIDATION', `Type de réunion inconnu : ${params.meetingType}.`);
      }
      const meetingType = meetingTypeOf(config, params.meetingType);
      const fields: FieldValues = { ...(params.fields ?? {}) };
      const dateKey = type.roles?.date;
      if (params.date) {
        if (!dateKey) throw new PosError('VALIDATION', `Le type « ${type.label} » n’a pas de champ date.`);
        fields[dateKey] = params.date;
      }
      const item = this.s.items.create({ projectId: project.id, typeKey: type.key, title: params.title, fields, ...(params.phase !== undefined ? { phase: params.phase } : {}) });
      assertPathId(item.id, MEETING_PATH_ID_MESSAGE);
      const now = this.s.now();
      this.s.db.run(
        'INSERT INTO meeting_details (meeting_id, project_id, meeting_type, general_notes, updated_at, updated_by, modality, access_link, start_time, end_time, time_zone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        item.id,
        project.id,
        meetingType.key,
        '',
        now,
        this.s.actor.name,
        params.modality ?? null,
        accessLink,
        hours?.start ?? null,
        hours?.end ?? null,
        hours?.timeZone ?? null,
      );
      (meetingType.agenda ?? []).forEach((title, i) => {
        this.s.db.run(
          `INSERT INTO meeting_agenda (id, meeting_id, position, title, item_id, notes, uncertain, created_at, created_by, updated_at, updated_by)
           VALUES (?, ?, ?, ?, NULL, '', 0, ?, ?, ?, ?)`,
          this.s.newEntityId(),
          item.id,
          i + 1,
          title,
          now,
          this.s.actor.name,
          now,
          this.s.actor.name,
        );
      });
      this.s.record({
        projectId: project.id,
        entityKind: 'meeting',
        entityId: item.id,
        action: 'meetings.scheduled',
        // Modalité seulement : le lien d'accès (qui peut porter un code de réunion) n'entre jamais au Journal (r3-avant).
        data: {
          ref: item.ref,
          title: item.title,
          summary: `Réunion planifiée (${meetingType.label}${hours ? `, ${meetingHoursLabel(hours)}` : ''})`,
          meetingType: meetingType.key,
          ...(params.modality ? { modality: params.modality } : {}),
          ...(hours ? { hours } : {}),
        },
      });
      return item.id;
    });
    return this.get(id);
  }

  setMeetingType(meetingId: string, meetingType: string): MeetingDetail {
    this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertContentWritable(c);
      const type = c.config.config.meetingTypes.find((t) => t.key === meetingType);
      if (!type) throw new PosError('VALIDATION', `Type de réunion inconnu : ${meetingType}.`);
      const before = this.ensureDetails(c).meeting_type;
      if (before === meetingType) return;
      this.s.db.run('UPDATE meeting_details SET meeting_type = ?, updated_at = ?, updated_by = ? WHERE meeting_id = ?', meetingType, this.s.now(), this.s.actor.name, meetingId);
      this.record(c, 'type_changed', `Type de réunion : ${type.label}`, { before, after: meetingType });
    });
    return this.get(meetingId);
  }

  updateNotes(meetingId: string, generalNotes: string): MeetingDetail {
    this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertContentWritable(c);
      const before = this.ensureDetails(c).general_notes;
      if (before === generalNotes) return;
      this.s.db.run('UPDATE meeting_details SET general_notes = ?, updated_at = ?, updated_by = ? WHERE meeting_id = ?', generalNotes, this.s.now(), this.s.actor.name, meetingId);
      this.record(c, 'notes_updated', 'Notes générales modifiées', {}, [{ field: 'generalNotes', before, after: generalNotes }]);
    });
    return this.get(meetingId);
  }

  /**
   * Mandat D-288, r3-avant (RD-1a) : modalité et lien d'accès. Lien jugé par la règle unique (`meetingAccessLink`) avant toute
   * écriture. Au Journal : la modalité, et « lien d'accès posé / changé / retiré » sans son texte. Rien d'écrit si rien ne change.
   */
  setAccess(p: { meetingId: string; modality?: MeetingModality | null | undefined; accessLink?: string | null | undefined; hours?: MeetingHours | null | undefined }): MeetingAccess {
    // Mandat D-288, heures : chaque valeur absente reste inchangée ; `null` la retire ; sinon elle est jugée avant toute écriture.
    const wantedLink = p.accessLink === undefined ? undefined : judgedAccessLink(p.accessLink);
    const wantedHours = p.hours === undefined ? undefined : judgedHours(p.hours, this.s.callInfo().replayed);
    this.s.tx(() => {
      const c = this.context(p.meetingId);
      this.assertContentWritable(c);
      const before = this.ensureDetails(c);
      const modalityBefore = before.modality ?? null;
      const linkBefore = before.access_link ?? null;
      const hoursBefore = meetingHoursOfRow(before);
      const modality = p.modality === undefined ? modalityBefore : p.modality;
      const accessLink = wantedLink === undefined ? linkBefore : wantedLink;
      const hours = wantedHours === undefined ? hoursBefore : wantedHours;
      const hoursSame = (hoursBefore?.start ?? null) === (hours?.start ?? null) && (hoursBefore?.end ?? null) === (hours?.end ?? null) && (hoursBefore?.timeZone ?? null) === (hours?.timeZone ?? null);
      if (modalityBefore === modality && linkBefore === accessLink && hoursSame) return;
      this.s.db.run(
        'UPDATE meeting_details SET modality = ?, access_link = ?, start_time = ?, end_time = ?, time_zone = ?, updated_at = ?, updated_by = ? WHERE meeting_id = ?',
        modality,
        accessLink,
        hours?.start ?? null,
        hours?.end ?? null,
        hours?.timeZone ?? null,
        this.s.now(),
        this.s.actor.name,
        p.meetingId,
      );
      const parts: string[] = [];
      // La modalité est dite quand elle est envoyée (comme avant cette tranche) ou quand elle change.
      if (p.modality !== undefined || modalityBefore !== modality) parts.push(`Modalité : ${modality ? MEETING_MODALITY_LABELS[modality] : 'non précisée'}`);
      if (linkBefore !== accessLink) parts.push(accessLink === null ? 'lien d’accès retiré' : linkBefore === null ? 'lien d’accès posé' : 'lien d’accès changé');
      if (!hoursSame) parts.push(`Horaire : ${meetingHoursLabel(hours)}`);
      this.record(c, 'access_changed', parts.join(' ; '), { before: modalityBefore, after: modality, ...(!hoursSame ? { hoursBefore, hoursAfter: hours } : {}) });
    });
    // Relance 1 (R1) : la modalité et le lien gardés seulement, jamais le détail complet (réduit, en équipe, par le contrôle d'accès).
    const after = this.details(p.meetingId);
    // Heures rendues seulement si elles existent (absentes : journée entière) : la réponse d'une réunion sans heures est inchangée.
    const hours = meetingHoursOfRow(after);
    return { modality: after?.modality ?? null, accessLink: after?.access_link ?? null, ...(hours ? { hours } : {}) };
  }

  /**
   * Mandat D-288, r3-avant (RD-2g, D-299) : note privée de l'animateur, **propre à ce poste** (`meeting_private_notes`,
   * `stationTables`). Méthode non captée ; aucun événement du Journal ; jamais lue par `get`, le brouillon, l'empreinte, la
   * recherche ni la copie d'un invité. Refus : projet clôturé, archivé ou supprimé (`FORBIDDEN`, sans la confirmation d'un projet
   * prêté : rien n'est transporté) ; réunion annulée ; point d'une autre réunion ; espace d'équipe (hors V1 : indisponible, une
   * note gardée sur le poste ne doit pas se lire par un autre compte). Texte vide : la note est retirée.
   */
  savePrivateNotes(p: { meetingId: string; agendaId: string | null; text: string }): MeetingPrivateNotes {
    this.s.tx(() => {
      const c = this.context(p.meetingId);
      const refusal = projectWriteRefusal(c.project);
      if (refusal) throw new PosError('FORBIDDEN', refusal);
      if (c.category === 'cancelled') throw new PosError('IMMUTABLE', 'Cette réunion est annulée : son contenu n’est plus modifiable.');
      // Lecture « fermée » de l'espace d'équipe (relance 1, R3) : un réglage illisible vaut espace d'équipe, notes indisponibles.
      if (this.teamSpace()) throw new PosError('VALIDATION', PRIVATE_NOTES_TEAM);
      if (p.agendaId !== null && !this.agenda(p.meetingId).some((x) => x.id === p.agendaId)) throw new PosError('VALIDATION', 'Ce point n’appartient pas à cette réunion : rien n’a été écrit.');
      const key = p.agendaId ?? '';
      if (p.text.trim() === '') {
        this.s.db.run('DELETE FROM meeting_private_notes WHERE meeting_id = ? AND agenda_id = ?', p.meetingId, key);
        return;
      }
      this.s.db.run(
        `INSERT INTO meeting_private_notes (meeting_id, agenda_id, text, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (meeting_id, agenda_id) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`,
        p.meetingId,
        key,
        p.text,
        this.s.now(),
      );
    });
    return this.privateNotes(p.meetingId);
  }

  /** Lecture à part des notes privées de ce poste (D-299) ; vide en espace d'équipe. Notes d'un point retiré : non rendues. */
  privateNotes(meetingId: string): MeetingPrivateNotes {
    this.context(meetingId);
    if (this.teamSpace()) return { available: false, general: '', points: [] };
    const rows = this.s.db.all<{ agenda_id: string; text: string }>('SELECT agenda_id, text FROM meeting_private_notes WHERE meeting_id = ?', meetingId);
    const byPoint = new Map(rows.map((r) => [r.agenda_id, r.text]));
    return {
      available: true,
      general: byPoint.get('') ?? '',
      points: this.agenda(meetingId)
        .filter((x) => byPoint.has(x.id))
        .map((x) => ({ agendaId: x.id, text: byPoint.get(x.id)! })),
    };
  }

  /* ------------------------------------------------------------ Ordre du jour */

  private agendaRow(id: string): AgendaRow {
    const row = this.s.db.get<AgendaRow>('SELECT * FROM meeting_agenda WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Point de l’ordre du jour introuvable.', { id });
    return row;
  }

  addAgendaPoint(params: { meetingId: string; title?: string | undefined; itemId?: string | undefined }): AgendaPoint {
    return this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertAgendaWritable(c);
      this.ensureDetails(c);
      let title = params.title?.trim() ?? '';
      if (params.itemId) {
        // Lecture exigée (chantier `fuites-preparation-divergences`, troisième tour) : l'appel n'est contrôlé que sur la
        // réunion, et l'intitulé repris (« réf. — titre »), puis rendu à tout lecteur de la réunion, ou les refus qui
        // suivent (autre projet, supprimé, déjà inscrit) diraient à un rédacteur de la réunion ce que porte un élément
        // qu'il ne lit pas. Décision « à blanc » de `items.get` sur cet élément, pour le compte de l'appel (celle d'un
        // appel direct, permissions dérivées comprises : décision du module `access`, toujours accordée en mode
        // individuel), **avant** toute autre réponse ; même refus pour un élément illisible et pour un identifiant
        // introuvable (seule une lecture de tout l'espace, ou une copie détenue par le poste, couvre ce dernier ; ce compte
        // reçoit alors « introuvable » comme avant).
        // Nature « meeting » : absente de `ServiceOperationKind` (contrat de la coordination, même point ouvert que la
        // nature « document » des écarts) ; la décision ne s'en sert que pour le libellé de son message, non rendu ici.
        let found: Item | null = null;
        try {
          found = this.s.items.get(params.itemId);
        } catch (e) {
          if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
        }
        const actor = this.s.actor;
        const operation = {
          kind: 'meeting' as string as Parameters<WorkspaceSession['checkServiceWrite']>[0]['operation']['kind'],
          operationId: this.s.callInfo().operationId ?? c.meeting.id,
          accountId: actor.id,
          accountName: actor.name,
          label: `Point de l’ordre du jour de ${c.meeting.ref}`,
        };
        const designated = found
          ? { projectId: found.projectId, typeKey: found.typeKey, objectId: found.id, subject: { title: found.title, state: found.state, fields: found.fields } }
          : { projectId: null, objectId: params.itemId };
        const read = this.s.checkServiceWrite({ operation, action: 'link', method: 'items.get', target: designated });
        if (!read.allowed) {
          throw new PosError(
            'FORBIDDEN',
            `Point refusé : l’élément demandé n’existe pas ou le compte « ${actor.name} » ne peut pas le lire (« Lire un objet ») — un point de l’ordre du jour ne reprend qu’un élément que le compte lit. Demandez cette permission à une personne qui gère les droits de l’espace, ou inscrivez un point par son seul intitulé.`,
            { capability: 'items.get', reason: 'agenda_item', itemId: params.itemId },
          );
        }
        // Introuvable et lecture accordée (lecture de tout l'espace, copie détenue) : « introuvable », comme avant.
        const target = found ?? this.s.items.get(params.itemId);
        if (target.projectId !== c.project.id) throw new PosError('VALIDATION', 'Le point doit porter sur un élément du même projet.');
        if (target.deletedAt) throw new PosError('VALIDATION', 'Impossible d’inscrire un élément supprimé à l’ordre du jour.');
        if (target.id === c.meeting.id) throw new PosError('VALIDATION', 'Une réunion ne peut pas figurer à son propre ordre du jour.');
        if (this.s.db.get('SELECT 1 FROM meeting_agenda WHERE meeting_id = ? AND item_id = ?', c.meeting.id, target.id)) {
          throw new PosError('CONFLICT', `${target.ref} figure déjà à l’ordre du jour.`);
        }
        if (!title) title = `${target.ref} — ${target.title}`;
        this.s.links.create({ projectId: c.project.id, fromId: c.meeting.id, toId: target.id, kind: AGENDA_LINK_KIND });
      }
      if (!title) throw new PosError('VALIDATION', 'L’intitulé du point est obligatoire.', [{ path: 'title', message: 'L’intitulé du point est obligatoire.' }]);
      const position = Number(this.s.db.get<{ p: number | null }>('SELECT MAX(position) AS p FROM meeting_agenda WHERE meeting_id = ?', c.meeting.id)?.p ?? 0) + 1;
      const id = this.s.newEntityId();
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO meeting_agenda (id, meeting_id, position, title, item_id, notes, uncertain, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, '', 0, ?, ?, ?, ?)`,
        id,
        c.meeting.id,
        position,
        title,
        params.itemId ?? null,
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      this.touch(c.meeting.id);
      this.record(c, 'agenda_added', `Point ajouté à l’ordre du jour : ${title}`, { agendaId: id, itemId: params.itemId ?? null });
      return toAgenda(this.agendaRow(id));
    });
  }

  updateAgendaPoint(params: { id: string; title?: string | undefined; notes?: string | undefined; uncertain?: boolean | undefined }): AgendaPoint {
    return this.s.tx(() => {
      const row = this.agendaRow(params.id);
      const c = this.context(row.meeting_id);
      if (params.title !== undefined && params.title.trim() !== row.title) this.assertAgendaWritable(c);
      else this.assertContentWritable(c);
      const next = {
        title: params.title?.trim() || row.title,
        notes: params.notes ?? row.notes,
        uncertain: params.uncertain === undefined ? Number(row.uncertain) === 1 : params.uncertain,
      };
      const changes: string[] = [];
      // Une clé par champ réellement changé, préfixée par le point : `title` seul heurterait le titre de la réunion.
      const keyed: { field: string; before: unknown; after: unknown }[] = [];
      if (next.title !== row.title) {
        changes.push('intitulé');
        keyed.push({ field: `agenda.${row.id}.title`, before: row.title, after: next.title });
      }
      if (next.notes !== row.notes) {
        changes.push('notes');
        keyed.push({ field: `agenda.${row.id}.notes`, before: row.notes, after: next.notes });
      }
      if (next.uncertain !== (Number(row.uncertain) === 1)) {
        changes.push(next.uncertain ? 'marqué incertain' : 'incertitude levée');
        keyed.push({ field: `agenda.${row.id}.uncertain`, before: Number(row.uncertain) === 1, after: next.uncertain });
      }
      if (changes.length === 0) return toAgenda(row);
      this.s.db.run(
        'UPDATE meeting_agenda SET title = ?, notes = ?, uncertain = ?, updated_at = ?, updated_by = ? WHERE id = ?',
        next.title,
        next.notes,
        next.uncertain ? 1 : 0,
        this.s.now(),
        this.s.actor.name,
        row.id,
      );
      this.touch(c.meeting.id);
      this.record(c, 'agenda_updated', `Point « ${next.title} » : ${changes.join(', ')}`, { agendaId: row.id }, keyed);
      return toAgenda(this.agendaRow(row.id));
    });
  }

  moveAgendaPoint(id: string, direction: 'up' | 'down'): AgendaPoint[] {
    return this.s.tx(() => {
      const row = this.agendaRow(id);
      const c = this.context(row.meeting_id);
      this.assertAgendaWritable(c);
      const points = this.agenda(c.meeting.id);
      const i = points.findIndex((p) => p.id === id);
      const j = direction === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= points.length) return points;
      const a = points[i]!;
      const b = points[j]!;
      this.s.db.run('UPDATE meeting_agenda SET position = ? WHERE id = ?', b.position, a.id);
      this.s.db.run('UPDATE meeting_agenda SET position = ? WHERE id = ?', a.position, b.id);
      this.touch(c.meeting.id);
      this.record(c, 'agenda_moved', `Point « ${a.title} » déplacé vers le ${direction === 'up' ? 'haut' : 'bas'}`, { agendaId: a.id });
      return this.agenda(c.meeting.id);
    });
  }

  removeAgendaPoint(id: string): null {
    return this.s.tx(() => {
      const row = this.agendaRow(id);
      const c = this.context(row.meeting_id);
      this.assertAgendaWritable(c);
      this.s.db.run('UPDATE meeting_proposals SET agenda_id = NULL WHERE agenda_id = ?', id);
      this.s.db.run('DELETE FROM meeting_agenda WHERE id = ?', id);
      if (row.item_id && !this.s.db.get('SELECT 1 FROM meeting_agenda WHERE meeting_id = ? AND item_id = ?', c.meeting.id, row.item_id)) {
        const link = this.s.links.list({ projectId: c.project.id, itemId: c.meeting.id, kind: AGENDA_LINK_KIND }).find((l) => l.fromId === c.meeting.id && l.toId === row.item_id);
        if (link) this.s.links.delete(link.id);
      }
      this.touch(c.meeting.id);
      this.record(c, 'agenda_removed', `Point retiré de l’ordre du jour : ${row.title}`, { agendaId: id, notes: row.notes });
      return null;
    });
  }

  /* ------------------------------------------------------------ Participants */

  private participantRow(id: string): ParticipantRow {
    const row = this.s.db.get<ParticipantRow>(
      `SELECT p.*, a.name AS account_name FROM meeting_participants p
       LEFT JOIN access_accounts a ON a.id = p.account_id
       WHERE p.id = ?`,
      id,
    );
    if (!row) throw new PosError('NOT_FOUND', 'Participant introuvable.', { id });
    return row;
  }

  /**
   * Compte à relier à un participant (invitation R-48, lot L4.2) : le compte doit exister et être **actif** —
   * un compte inactif ne reçoit jamais d'accès dérivé, donc inviter un compte désactivé serait sans effet.
   */
  private accountForInvitation(accountId: string): { id: string; name: string } {
    const account = this.s.db.get<{ id: string; name: string; active: number }>('SELECT id, name, active FROM access_accounts WHERE id = ?', accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.', [{ path: 'accountId', message: 'Compte introuvable.' }]);
    if (!account.active) {
      throw new PosError('VALIDATION', `Le compte « ${account.name} » est désactivé : réactivez-le avant de l’inviter à une réunion.`, [
        { path: 'accountId', message: 'Compte désactivé.' },
      ]);
    }
    return { id: account.id, name: account.name };
  }

  private assertUniqueName(meetingId: string, name: string, selfId?: string): void {
    const clash = this.participants(meetingId).find((p) => p.id !== selfId && p.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'));
    if (clash) throw new PosError('CONFLICT', `« ${name} » figure déjà parmi les participants.`);
  }

  /**
   * Participant ajouté : nom libre (`name`, Q-8) ou compte de l'équipe invité (`accountId`, R-48 L4.2). Un
   * compte relié donne à ce compte la lecture dérivée de la réunion (port `meetingGuests`) ; l'événement porte
   * `accountId` pour la remise de la copie (L4.4+).
   */
  addParticipant(params: {
    meetingId: string;
    name?: string | undefined;
    role?: string | undefined;
    attendance?: Attendance | undefined;
    accountId?: string | undefined;
    email?: string | null | undefined;
  }): Participant {
    return this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertContentWritable(c);
      this.ensureDetails(c);
      const account = params.accountId === undefined ? null : this.accountForInvitation(params.accountId);
      const free = params.name?.trim() ?? '';
      if (account && free && free !== account.name) {
        throw new PosError('VALIDATION', `Le nom affiché d’un participant relié à un compte est celui du compte (« ${account.name} »).`, [
          { path: 'name', message: `Le nom attendu est « ${account.name} ».` },
        ]);
      }
      const name = account?.name ?? free;
      if (!name) {
        throw new PosError('VALIDATION', 'Indiquez un nom ou un compte de l’équipe à inviter.', [{ path: 'name', message: 'Nom obligatoire sans compte relié.' }]);
      }
      this.assertUniqueName(c.meeting.id, name);
      const position = Number(this.s.db.get<{ p: number | null }>('SELECT MAX(position) AS p FROM meeting_participants WHERE meeting_id = ?', c.meeting.id)?.p ?? 0) + 1;
      const id = this.s.newEntityId();
      this.s.db.run(
        'INSERT INTO meeting_participants (id, meeting_id, position, name, role, attendance, account_id, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        c.meeting.id,
        position,
        name,
        params.role?.trim() || null,
        params.attendance ?? 'unknown',
        account?.id ?? null,
        params.email?.trim() || null,
      );
      this.touch(c.meeting.id);
      // Mandat D-288, suites-cr (D-310 Q6) : jamais l'adresse au journal, seulement le fait qu'il y en a une.
      this.record(c, 'participant_added', `Participant ajouté : ${name}`, { participantId: id, accountId: account?.id ?? null, ...(params.email?.trim() ? { withEmail: true } : {}) });
      return toParticipant(this.participantRow(id));
    });
  }

  /**
   * Modification d'un participant, dont la liaison à un compte (R-48 L4.2) : `accountId` = inviter un compte
   * actif ou changer de compte ; `null` = délier (retrait de l'invitation). Le nom affiché d'un participant
   * relié est celui du compte : refuser un `name` différent plutôt que le garder en silence. Le retrait
   * d'invitation est signalé à l'historique par `withdrawnAccountId` (L4.5 y lira les retraits de copie).
   */
  updateParticipant(params: {
    id: string;
    name?: string | undefined;
    role?: string | null | undefined;
    attendance?: Attendance | undefined;
    accountId?: string | null | undefined;
    email?: string | null | undefined;
  }): Participant {
    return this.s.tx(() => {
      const row = this.participantRow(params.id);
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      const previousAccountId = row.account_id;
      let nextAccountId = previousAccountId;
      let nextAccountName: string | null = row.account_name ?? null;
      if (params.accountId !== undefined) {
        if (params.accountId === null) {
          nextAccountId = null;
          nextAccountName = null;
        } else if (params.accountId !== previousAccountId) {
          const account = this.accountForInvitation(params.accountId);
          nextAccountId = account.id;
          nextAccountName = account.name;
        }
      }
      // Nom stocké : celui du compte tant qu'un compte est relié ; à la déliaison, repli sur le dernier nom
      // connu du compte (jointure), puis le nom stocké ; un `name` fourni prime alors.
      const name = nextAccountId ? (nextAccountName ?? row.name) : params.name?.trim() || (params.accountId === null ? (row.account_name ?? row.name) : row.name);
      if (params.name !== undefined && nextAccountId && params.name.trim() !== name) {
        throw new PosError('VALIDATION', 'Le nom affiché d’un participant relié à un compte est celui du compte.', [
          { path: 'name', message: `Le nom attendu est « ${name} ».` },
        ]);
      }
      if (name !== (row.account_name ?? row.name)) this.assertUniqueName(c.meeting.id, name, row.id);
      const role = params.role === undefined ? row.role : params.role?.trim() || null;
      const attendance = params.attendance ?? row.attendance;
      const previousEmail = row.email ?? null;
      const email = params.email === undefined ? previousEmail : params.email?.trim() || null;
      if (name === row.name && role === row.role && attendance === row.attendance && nextAccountId === previousAccountId && email === previousEmail) return toParticipant(row);
      this.s.db.run('UPDATE meeting_participants SET name = ?, role = ?, attendance = ?, account_id = ?, email = ? WHERE id = ?', name, role, attendance, nextAccountId, email, row.id);
      this.touch(c.meeting.id);
      const linkNote = nextAccountId === previousAccountId ? '' : previousAccountId === null ? ' (compte invité)' : nextAccountId === null ? ' (compte délié)' : ' (compte changé)';
      // Mandat D-288, suites-cr (D-310 Q6) : l'adresse n'est jamais écrite au journal ; seul son changement est dit.
      const emailNote = email === previousEmail ? '' : email === null ? ' (adresse retirée)' : previousEmail === null ? ' (adresse ajoutée)' : ' (adresse modifiée)';
      this.record(c, 'participant_updated', `Participant modifié : ${name}${linkNote}${emailNote}`, {
        participantId: row.id,
        attendance,
        accountId: nextAccountId,
        ...(previousAccountId !== null && previousAccountId !== nextAccountId ? { withdrawnAccountId: previousAccountId } : {}),
        ...(email !== previousEmail ? { emailChanged: true } : {}),
      });
      return toParticipant(this.participantRow(row.id));
    });
  }

  /**
   * Participant retiré. Compte relié : la ligne disparait, l'invitation prend fin — `withdrawnAccountId` dans
   * l'événement est le signal déterministe que la remise (L4.4+) lira pour retirer la copie de ce compte.
   */
  removeParticipant(id: string): null {
    return this.s.tx(() => {
      const row = this.participantRow(id);
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      this.s.db.run('DELETE FROM meeting_participants WHERE id = ?', id);
      this.touch(c.meeting.id);
      this.record(c, 'participant_removed', `Participant retiré : ${row.account_name ?? row.name}`, { participantId: id, withdrawnAccountId: row.account_id });
      return null;
    });
  }

  /* ------------------------------------------------------------ Pièces jointes (C5, L4.7) */

  /**
   * Pièce jointe — modèle « fichier par empreinte » (C5, arbitrage REP-20261009-0920 point 1) :
   * - forme `sourcePath` (premier niveau seulement, jamais transportée — motif « chemin local ») : le contenu est
   *   déposé dans le magasin de l'espace (`files.stage`, jamais une opération), puis l'écriture est demandée par un
   *   appel capturable de la même méthode en forme `fileRef` (`outsideOperation`, parcours écrit de `FilesPort`) ;
   * - forme `fileRef` + `projectId` : écriture capturée, rejouée au point et aux postes ; la ligne porte l'empreinte,
   *   la taille et le projet (clé (empreinte, projet) du magasin), le nom affiché et le chemin de matérialisation
   *   déterministes — jamais le chemin de la source ni les octets.
   * Le fichier n'est posé au chemin déclaré que si le contenu est au magasin de ce poste ; la passe de réception de
   * `sync` le posera sinon (rejeu avant l'arrivée du contenu).
   */
  async addAttachment(p: { meetingId: string; sourcePath?: string; fileRef?: FileRef; projectId?: string }): Promise<Attachment> {
    if ((p.sourcePath === undefined) === (p.fileRef === undefined)) {
      throw new PosError('VALIDATION', 'Donnez soit le fichier de ce poste (« sourcePath »), soit sa référence déjà déposée (« fileRef » et « projectId »).');
    }
    const c = this.context(p.meetingId);
    assertPathId(c.meeting.id, MEETING_PATH_ID_MESSAGE);
    this.assertContentWritable(c);
    if (p.sourcePath !== undefined) {
      const deps = this.deps;
      if (!deps) {
        throw new PosError('UNSUPPORTED', 'Le magasin des contenus de l’espace n’est pas branché : pièce jointe impossible.');
      }
      let size: number;
      try {
        const st = statSync(p.sourcePath);
        if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.');
        size = st.size;
      } catch (e) {
        if (PosError.is(e)) throw e;
        throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: p.sourcePath });
      }
      if (size > MAX_ATTACHMENT_BYTES) {
        throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${MAX_ATTACHMENT_BYTES / 1024 / 1024} Mo.`);
      }
      // Dépôt dans le magasin : jamais une opération (empreinte calculée pendant la copie, borne confirmée).
      const ref = await deps.files.stage(p.sourcePath, { maxBytes: MAX_ATTACHMENT_BYTES });
      // Marque de dépôt : seul ce rappel, pour cette réunion et ce contenu, est accepté en forme `fileRef` à l'origine.
      const key = MeetingService.stagedKey(c.meeting.id, ref);
      this.markStaged(key);
      try {
        return await this.s.outsideOperation(() => deps.call({ meetingId: p.meetingId, fileRef: ref, projectId: c.project.id }));
      } finally {
        this.endStaged(key);
      }
    }
    const ref = p.fileRef!;
    if (p.projectId !== c.project.id) {
      throw new PosError('VALIDATION', 'Le projet de la référence n’est pas celui de la réunion : pièce refusée.');
    }
    // À l'origine, en espace d'équipe : sans marque de dépôt, le refus exact du contenu absent — avant toute lecture du
    // magasin, que le contenu y soit ou non (jamais un signe d'existence). Un rejeu applique une opération déjà décidée.
    const replayed = this.s.callInfo().replayed;
    if (!replayed && this.teamSpace() && !this.takeStaged(MeetingService.stagedKey(c.meeting.id, ref))) {
      throw new PosError('NOT_FOUND', ATTACHMENT_CONTENT_ABSENT_MESSAGE);
    }
    const fileName = safeFileName(ref.fileName);
    // Identifiant de la ligne créé dans l'opération (imposé au rejeu) ; le chemin déclaré en découle, déterministe.
    const id = this.s.newEntityId();
    assertPathId(id, MEETING_PATH_ID_MESSAGE);
    const relativePath = `files/meetings/${c.meeting.id}/${id}-${fileName}`;
    const files = this.deps?.files ?? null;
    let placed = false;
    if (files) {
      if (files.has(ref)) {
        try {
          await files.materialize(ref, relativePath);
          placed = true;
        } catch (e) {
          // À l'origine (et tout appel direct) : rien n'est posé, rien n'est enregistré — la garantie « copie »
          // d'avant C5. Au rejeu seulement, la ligne est écrite quand même : la passe de réception de `sync` posera
          // le fichier — un dossier bloqué sur un poste ne doit pas faire échouer l'opération acceptée au point.
          if (!replayed) {
            throw new PosError('INTERNAL', `La copie du fichier dans l’espace a échoué (${copyFailureReason(e)}) ; rien n’a été joint à la réunion.`, { cause: ioCode(e) });
          }
        }
      } else if (!replayed) {
        throw new PosError('NOT_FOUND', ATTACHMENT_CONTENT_ABSENT_MESSAGE);
      }
    }
    try {
      return this.s.tx(() => {
        this.ensureDetails(c);
        this.s.db.run(
          'INSERT INTO meeting_attachments (id, meeting_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          id, c.meeting.id, c.project.id, fileName, relativePath, ref.size, ref.sha256, this.s.now(), this.s.actor.name,
        );
        this.touch(c.meeting.id);
        this.record(c, 'attachment_added', `Pièce jointe ajoutée : ${fileName}`, { attachmentId: id, fileName });
        return this.toAttachment(this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id)!);
      });
    } catch (e) {
      if (placed) removeQuietly(join(this.s.info.directory, ...relativePath.split('/')));
      throw e;
    }
  }

  removeAttachment(id: string): null {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
    const path = this.toAttachment(row).absolutePath;
    // Une ligne reçue d'un autre poste peut porter un chemin hostile : jamais de suppression hors du dossier de la réunion.
    assertPathId(row.meeting_id, MEETING_PATH_ID_MESSAGE);
    const inside = relative(join(this.s.info.directory, 'files', 'meetings', row.meeting_id), path);
    if (!inside || inside.startsWith('..') || isAbsolute(inside)) {
      throw new PosError('VALIDATION', 'Pièce jointe invalide : son fichier n’est pas dans le dossier de la réunion. Rien n’a été appliqué.');
    }
    this.s.tx(() => {
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      this.s.db.run('DELETE FROM meeting_attachments WHERE id = ?', id);
      this.touch(c.meeting.id);
      this.record(c, 'attachment_removed', `Pièce jointe retirée : ${row.file_name}`, { attachmentId: id, fileName: row.file_name, sha256: row.sha256 });
    });
    try {
      if (existsSync(path)) unlinkSync(path);
    } catch {
      /* fichier verrouillé par une autre application : la référence est retirée, le fichier reste sur le disque */
    }
    return null;
  }

  /**
   * Rétablit le fichier d'une pièce jointe dont la ligne est connue mais le fichier absent
   * (REP-20261009-2130) : repose le contenu du magasin de ce poste au chemin déclaré, jamais par-dessus un
   * élément présent ni en modifiant la ligne. Réparation propre au poste : **aucune écriture en base**, aucun
   * événement, opération jamais captée ; ouverte quel que soit le statut du projet (réparation locale, pas
   * une modification du contenu synchronisé — `assertContentWritable` n'est volontairement pas exigé).
   *
   * Contenu absent du magasin : `sync.fetchContent` (méthode facultative de K, REP-20261009-2230 point 3) est
   * tentée une fois — son absence (`UNSUPPORTED`) ou son refus laissent le refus « contenu absent » exact.
   */
  async restoreAttachmentFile(id: string): Promise<Attachment> {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
    const current = this.toAttachment(row);
    if (current.file.state === 'available' || current.file.state === 'modified') {
      throw new PosError('CONFLICT', 'Le fichier de cette pièce jointe est présent : rien à rétablir.');
    }
    if (current.file.state === 'inaccessible') {
      throw new PosError('CONFLICT', 'Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans l’écraser.');
    }
    const files = this.deps?.files ?? null;
    let present = files ? this.restorable(row) : false;
    if (!present && this.deps?.invoke) {
      // Une seule tentative, seulement quand le contenu manque : la méthode de K dépose le contenu au
      // magasin de l'espace ; un échec lisible est confirmé par la présence réelle au magasin, pas au
      // simple succès de l'appel (la forme de la réponse peut précéder la livraison de la méthode).
      const r = await this.deps.invoke('sync.fetchContent', { sha256: row.sha256, size: Number(row.size) });
      if (r.ok && files) present = this.restorable(row);
    }
    if (!present || !files) {
      throw new PosError('CONFLICT', 'Le contenu de cette pièce jointe n’est pas sur ce poste : il ne peut pas être rétabli ici.');
    }
    try {
      await files.materialize(this.attachmentRef(row), row.relative_path);
    } catch (e) {
      // Le chemin s'est occupé entre le relevé et la pose : jamais d'écrasement (même refus qu'un chemin
      // déjà occupé), sinon cause lisible — la ligne n'est en aucun cas modifiée ni retirée.
      if (this.fileStateOf(row, current.absolutePath).state !== 'missing') {
        throw new PosError('CONFLICT', 'Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans l’écraser.');
      }
      throw new PosError('INTERNAL', `Le rétablissement du fichier a échoué (${copyFailureReason(e)}) ; la pièce jointe n’a pas été modifiée.`, { cause: ioCode(e) });
    }
    return this.toAttachment(row);
  }

  /* ------------------------------------------------------------ Propositions (UC-33, UC-34, UC-35) */

  private proposableType(c: MeetingContext, typeKey: string): ObjectTypeDef {
    const type = findType(c.def, typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${typeKey} » n’existe pas dans la méthode du projet.`);
    // Mandat D-288, atelier-exigence : l'exigence est le type du rôle « Exigences » déclaré par la méthode (`proposable.ts`).
    if (proposalNatures(c.def, type).length === 0) {
      throw new PosError('VALIDATION', `Une réunion ne peut proposer que des actions, des décisions ou des exigences (type « ${type.label} » refusé).`);
    }
    return type;
  }

  checkProposal(params: { meetingId: string; targetTypeKey: string; title: string }): ProposalAlert[] {
    const c = this.context(params.meetingId);
    this.proposableType(c, params.targetTypeKey);
    return proposalAlerts({
      method: c.def,
      targetTypeKey: params.targetTypeKey,
      title: params.title,
      items: this.s.items.list({ projectId: c.project.id }),
      pendingProposals: this.s.proposals.list({ projectId: c.project.id, status: ['pending'] }),
    });
  }

  createProposal(params: {
    meetingId: string;
    agendaId?: string | undefined;
    targetTypeKey: string;
    title: string;
    fields?: FieldValues | undefined;
    excerpt?: string | undefined;
    presented?: { attachmentId: string; slide?: number | undefined } | undefined;
  }): MeetingProposal {
    const proposalId = this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertContentWritable(c);
      this.proposableType(c, params.targetTypeKey);
      if (params.agendaId) {
        const row = this.agendaRow(params.agendaId);
        if (row.meeting_id !== c.meeting.id) throw new PosError('VALIDATION', 'Le point indiqué n’appartient pas à cette réunion.');
      }
      const presented = params.presented ? this.presentedSource(c, params.presented) : null;
      this.ensureDetails(c);
      const p = this.s.proposals.create({
        projectId: c.project.id,
        sourceKind: MEETING_SOURCE_KIND,
        sourceId: c.meeting.id,
        sourceExcerpt: params.excerpt?.trim() || null,
        targetTypeKey: params.targetTypeKey,
        payload: { title: params.title, ...(params.fields ? { fields: params.fields } : {}) },
      });
      this.s.db.run('INSERT INTO meeting_proposals (proposal_id, meeting_id, agenda_id) VALUES (?, ?, ?)', p.id, c.meeting.id, params.agendaId ?? null);
      if (presented) {
        this.record(c, 'proposal_presented', `Proposition « ${params.title} » faite pendant la projection de « ${presented.fileName} »${presented.slide ? `, diapositive ${presented.slide}` : ''}`, { proposalId: p.id, presented });
      }
      this.touch(c.meeting.id);
      return p.id;
    });
    const detail = this.get(params.meetingId);
    return detail.proposals.find((x) => x.proposal.id === proposalId)!;
  }

  private meetingOfProposal(id: string): { proposal: Proposal; c: MeetingContext } {
    const proposal = this.s.proposals.get(id);
    const row = this.s.db.get<{ meeting_id: string }>('SELECT meeting_id FROM meeting_proposals WHERE proposal_id = ?', id);
    if (proposal.sourceKind !== MEETING_SOURCE_KIND || !row) throw new PosError('VALIDATION', 'Cette proposition ne provient pas d’une réunion.');
    return { proposal, c: this.context(row.meeting_id) };
  }

  /** Alertes calculées au moment de la décision humaine : conservées dans l'historique (arbitrage tracé). */
  private alertsAtDecision(c: MeetingContext, proposal: Proposal): ProposalAlert[] {
    return proposalAlerts({
      method: c.def,
      targetTypeKey: proposal.targetTypeKey,
      title: proposal.payload.title,
      items: this.s.items.list({ projectId: c.project.id }),
      pendingProposals: this.s.proposals.list({ projectId: c.project.id, status: ['pending'] }),
      selfProposalId: proposal.id,
    });
  }

  /**
   * Validation humaine explicite (UC-33) : seul un appel de l'utilisateur crée l'objet officiel.
   * Les alertes éventuelles n'empêchent pas l'acceptation mais sont enregistrées avec la décision.
   *
   * Tranche `uc08-ACCEPT` (UC-08 ; REV-RE-1, REV-DR-8 ; plan de reprise du 2026-10-20, §a) : la méthode est décidée sur
   * la proposition (`entity()`, résolue au projet), donc ouverte à tout rédacteur des réunions du projet, et l'écriture
   * qu'elle porte passe par les services du noyau hors opération de service, sans décision. L'acceptation est donc
   * décidée ici, avant toute écriture, par `assertAcceptance` (voie `meeting` : « Valider » **ou** l'écriture portée,
   * et la lecture de l'élément), puis la voie du noyau n'est pas redécidée (`acceptanceDecided`).
   */
  acceptProposal(params: { id: string; overrides?: { title?: string | undefined; fields?: FieldValues | undefined } | undefined; note?: string | undefined }): { proposal: Proposal; item: Item } {
    return this.s.tx(() => {
      const { proposal, c } = this.meetingOfProposal(params.id);
      this.s.projects.assertWritable(c.project);
      assertAcceptance(this.s, proposal, params.overrides, 'meeting');
      const alerts = proposal.status === 'pending' ? this.alertsAtDecision(c, proposal) : [];
      const result = this.s.proposals.accept(params, { acceptanceDecided: true });
      if (findType(c.def, proposal.targetTypeKey)?.traits.includes('decision')) {
        this.s.links.create({ projectId: c.project.id, fromId: result.item.id, toId: c.meeting.id, kind: 'decided_in' });
      }
      this.touch(c.meeting.id);
      const modified = result.item.origin.kind === 'proposal' && result.item.origin.modified;
      this.record(
        c,
        'proposal_accepted',
        `Proposition acceptée : ${result.item.ref} « ${result.item.title} »${modified ? ' (modifiée avant validation)' : ''}${acceptedAlertsSuffix(alerts.length)}`,
        { proposalId: proposal.id, itemId: result.item.id, itemRef: result.item.ref, modified, alertsAtDecision: alerts.map((a) => ({ kind: a.kind, targetId: a.targetId, targetRef: a.targetRef, score: a.score })) },
      );
      return result;
    });
  }

  rejectProposal(id: string, reason: string): Proposal {
    return this.s.tx(() => {
      const { proposal, c } = this.meetingOfProposal(id);
      this.s.projects.assertWritable(c.project);
      const motive = reason.trim();
      if (!motive) throw new PosError('VALIDATION', 'Le motif du rejet est obligatoire.', [{ path: 'reason', message: 'Le motif du rejet est obligatoire.' }]);
      const result = this.s.proposals.reject({ id, note: motive });
      this.touch(c.meeting.id);
      this.record(c, 'proposal_rejected', `Proposition rejetée : « ${proposal.payload.title} » — motif : ${motive}`, { proposalId: id, reason: motive });
      return result;
    });
  }

  /* ------------------------------------------------------------ Compte rendu (UC-32) */

  /**
   * Mémoire bornée des textes du brouillon par révision (R-48, lot L4.6, MA48-9) : base de la fusion à
   * trois points faite **ici**, au poste qui enregistre. Propre à la session (le service est rattaché à
   * elle par `session.service`) — réouverture ou réalignement de l'espace : la base est oubliée, la
   * fusion demandée est refusée `CONFLICT` et le brouillon rechargé, jamais écrasé en silence.
   * `MINUTES_BASE_KEEP` dernières révisions par réunion ; écrite à chaque texte posé (enregistrement,
   * régénération, rejeu — chaque poste mémorise ce qu'il a appliqué).
   */
  private readonly minutesBase = new Map<string, Map<number, MinutesSection[]>>();
  private static readonly MINUTES_BASE_KEEP = 8;

  /** Texte du brouillon mémorisé à `rev` ; `null` : base introuvable (éviction, session neuve). */
  private minutesBaseAt(meetingId: string, rev: number): MinutesSection[] | null {
    const found = this.minutesBase.get(meetingId)?.get(rev);
    return found ? found.map((s) => ({ ...s })) : null;
  }

  /** Mémorise le texte du brouillon à `rev` (borne : les `MINUTES_BASE_KEEP` dernières révisions). */
  private rememberMinutesBase(meetingId: string, rev: number, sections: MinutesSection[]): void {
    let mem = this.minutesBase.get(meetingId);
    if (!mem) {
      mem = new Map();
      this.minutesBase.set(meetingId, mem);
    }
    mem.set(rev, sections.map((s) => ({ ...s })));
    const revs = [...mem.keys()].sort((a, b) => b - a);
    for (const r of revs.slice(MeetingService.MINUTES_BASE_KEEP)) mem.delete(r);
  }

  /**
   * Objets reliés à la réunion pour chaque section `items` (lien réunion → objet, genre configuré ou
   * `AGENDA_LINK_KIND`), lus par les opérations publiques avec les droits du compte.
   */
  private linkedItemsBySection(c: { project: Project; meeting: Item }, meetingType: MeetingTypeConfig, includeDeleted = false): Map<string, Item[]> {
    const out = new Map<string, Item[]>();
    const links = new Map<string, Set<string>>();
    for (const sec of meetingType.sections) {
      if (sec.kind !== 'items' || !sec.items) continue;
      const kind = sec.items.linkKind ?? AGENDA_LINK_KIND;
      if (!links.has(kind)) {
        const ids = this.s.links.list({ projectId: c.project.id, itemId: c.meeting.id, kind }).filter((l) => l.fromId === c.meeting.id).map((l) => l.toId);
        links.set(kind, new Set(ids));
      }
      const ids = [...links.get(kind)!];
      out.set(sec.key, ids.length ? this.s.items.list({ projectId: c.project.id, ids, typeKeys: [sec.items.typeKey], includeDeleted }) : []);
    }
    return out;
  }

  /**
   * Mandat D-288, suites-cr (D-310 Q7) : éléments de l'ordre du jour passés à un état de catégorie « terminé » **pendant la
   * réunion**, lus de l'historique : changement d'état le jour de la réunion (date locale du poste ; toute date si la réunion
   * n'en a pas), postérieur à l'inscription du point, la réunion n'étant pas close à ce moment-là ; s'il tombe aussi dans la
   * fenêtre d'une autre réunion où l'élément est inscrit, rattaché par le journal de séance, sinon écarté. L'ordre est celui des heures
   * d'origine des événements (`at`, identiques sur chaque poste après rejeu), jamais le rang local. Le dernier changement
   * d'état de cette fenêtre compte ; un élément illisible pour ce compte est ignoré.
   */
  private agendaLifts(c: MeetingContext): AgendaLift[] {
    const points = this.s.db.all<{ id: string; item_id: string | null; created_at: string }>(
      'SELECT id, item_id, created_at FROM meeting_agenda WHERE meeting_id = ? AND item_id IS NOT NULL ORDER BY position',
      c.meeting.id,
    );
    if (!points.length) return [];
    const transitions = (entityId: string) =>
      this.s.db.all<{ seq: number; at: string; changes: string }>("SELECT seq, at, changes FROM events WHERE entity_id = ? AND action = 'transitioned' ORDER BY seq", entityId).map((e) => {
        const to = parseJson<{ field: string; after?: unknown }[]>(e.changes, []).find((ch) => ch.field === 'state')?.after;
        return { seq: Number(e.seq), at: e.at, to: typeof to === 'string' ? to : null };
      });
    type Move = ReturnType<typeof transitions>[number];
    const before = (a: Move, b: Move) => a.at < b.at || (a.at === b.at && a.seq < b.seq);
    // Fenêtre « pendant la réunion » d'une réunion : son jour, après l'inscription du point, la réunion n'étant pas close.
    const windowOf = (meeting: Item, inscribedAt: string): ((move: Move) => boolean) => {
      const moves = transitions(meeting.id);
      const initial = findWorkflow(c.def, meeting.typeKey)?.initial ?? null;
      const day = meetingDate(c.def, meeting);
      return (move) => {
        if (move.at <= inscribedAt || (day !== null && toIsoDate(new Date(move.at)) !== day)) return false;
        const state = moves.filter((m) => before(m, move) && m.to !== null).at(-1)?.to ?? initial;
        const category = state === null ? null : stateCategory(c.def, meeting.typeKey, state);
        return category !== 'done' && category !== 'cancelled';
      };
    };
    const inThisMeeting = (move: Move, itemId: string): boolean => {
      // Relance 1 : l'élément est aussi inscrit à une autre réunion dont la fenêtre contient ce changement (deux comités le même
      // jour) : la levée n'est rattachée à cette réunion que si sa séance était la dernière tenue sur ce poste à ce moment-là
      // (journal de séance, même jour). Dans le doute, aucune ligne.
      const others = this.s.db.all<{ meeting_id: string; created_at: string }>('SELECT meeting_id, created_at FROM meeting_agenda WHERE item_id = ? AND meeting_id <> ?', itemId, c.meeting.id);
      const rival = others.some((o) => {
        const m = this.safeItem(o.meeting_id);
        return !!m && !m.deletedAt && windowOf(m, o.created_at)(move);
      });
      if (!rival) return true;
      const session = this.s.db.get<{ meeting_id: string; at: string }>('SELECT meeting_id, at FROM meeting_session_log WHERE at <= ? ORDER BY at DESC, seq DESC LIMIT 1', move.at);
      return session?.meeting_id === c.meeting.id && toIsoDate(new Date(session.at)) === toIsoDate(new Date(move.at));
    };
    const out: AgendaLift[] = [];
    for (const point of points) {
      const item = this.safeItem(point.item_id!);
      if (!item || item.deletedAt) continue;
      const during = windowOf(c.meeting, point.created_at);
      const last = transitions(item.id).filter(during).at(-1);
      if (!last?.to || stateCategory(c.def, item.typeKey, last.to) !== 'done' || !inThisMeeting(last, item.id)) continue;
      const wf = findWorkflow(c.def, item.typeKey);
      out.push({
        agendaId: point.id,
        itemId: item.id,
        ref: item.ref,
        typeLabel: findType(c.def, item.typeKey)?.label ?? item.typeKey,
        title: item.title,
        state: last.to,
        stateLabel: wf?.states.find((st) => st.key === last.to)?.label ?? last.to,
        on: toIsoDate(new Date(last.at)),
      });
    }
    return out;
  }

  /**
   * Mandat D-288, suites-cr (relance 2, D-311) : fin du jour de la réunion (minuit suivant, fuseau du poste), si ce jour est
   * passé ; `null` sans date ou tant que le jour n'est pas fini (l'état actuel est alors celui du jour).
   */
  private meetingDayEnd(c: MeetingContext): string | null {
    const day = meetingDate(c.def, c.meeting)?.slice(0, 10);
    const m = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
    if (!m) return null;
    const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1).toISOString();
    return end <= this.s.now() ? end : null;
  }

  /**
   * Mandat D-288, suites-cr (relances 2 et 3, D-311) : un élément tel qu'il était à la fin du jour de la réunion (`end`),
   * reconstitué depuis son historique : titre, état, chaque champ et suppression, en partant de l'événement de création puis en
   * appliquant chaque changement dans l'ordre des heures d'origine (`at`, puis le rang à heure égale). Rien n'est deviné : une
   * donnée dont un changement ne part pas de la valeur connue, ou dont la chaîne n'aboutit pas à la valeur actuelle, garde sa
   * valeur actuelle ; sans événement de création, ou créé après ce jour, tout l'élément garde son état actuel. `item: null` :
   * l'élément n'existait pas (ou plus) à la fin du jour. `gap` : ce qui n'a pas pu être reconstitué, parmi ce que le compte
   * rendu affiche (`shown` : clés de champs affichées).
   */
  private itemAtDayEnd(c: MeetingContext, item: Item, end: string, shown: ReadonlySet<string>): { item: Item | null; gap: DayGap | null } {
    const label = findWorkflow(c.def, item.typeKey)?.states.find((st) => st.key === item.state)?.label ?? item.state ?? 'sans état';
    const gap = (why: DayGap['why'], parts?: string[]): DayGap => ({ ref: item.ref, title: item.title, why, stateLabel: label, ...(parts ? { parts } : {}) });
    const events = this.s.db.all<{ at: string; action: string; changes: string; data: string | null }>('SELECT at, action, changes, data FROM events WHERE entity_id = ? ORDER BY at, seq', item.id);
    const created = events.find((e) => e.action === 'created');
    if (!created) return item.deletedAt ? { item: null, gap: gap('deleted') } : { item, gap: gap('history') };
    if (created.at >= end) return item.deletedAt ? { item: null, gap: null } : { item, gap: gap('after') };
    const data = parseJson<{ title?: unknown; state?: unknown; fields?: Record<string, unknown> }>(created.data ?? '{}', {});
    const running = new Map<string, unknown>([
      ['title', data.title ?? null],
      ['state', data.state ?? null],
      ['deleted', false],
    ]);
    for (const [k, v] of Object.entries(data.fields ?? {})) running.set(`fields.${k}`, v ?? null);
    const atEnd = new Map(running);
    const broken = new Set<string>();
    const tracked = (f: string) => f === 'title' || f === 'state' || f.startsWith('fields.');
    for (const e of events) {
      if (e === created) continue;
      const set = (k: string, v: unknown) => {
        running.set(k, v);
        if (e.at < end) atEnd.set(k, v);
      };
      if (e.action === 'deleted' || e.action === 'restored') {
        if ((running.get('deleted') === true) === (e.action === 'deleted')) broken.add('deleted');
        set('deleted', e.action === 'deleted');
        continue;
      }
      for (const ch of parseJson<{ field: string; before?: unknown; after?: unknown }[]>(e.changes, [])) {
        if (!tracked(ch.field)) continue;
        if (!jsonEqual(ch.before ?? null, running.get(ch.field) ?? null)) broken.add(ch.field);
        set(ch.field, ch.after ?? null);
      }
    }
    const current = new Map<string, unknown>([
      ['title', item.title],
      ['state', item.state],
      ['deleted', !!item.deletedAt],
    ]);
    for (const [k, v] of Object.entries(item.fields)) current.set(`fields.${k}`, v ?? null);
    const keys = new Set([...running.keys(), ...current.keys()]);
    for (const k of keys) if (!jsonEqual(running.get(k) ?? null, current.get(k) ?? null)) broken.add(k);
    const value = (k: string) => (broken.has(k) ? (current.get(k) ?? null) : (atEnd.get(k) ?? null));
    if (value('deleted') === true) return { item: null, gap: broken.has('deleted') ? gap('deleted') : null };
    const type = findType(c.def, item.typeKey);
    const parts = [
      ...(broken.has('title') ? ['son titre'] : []),
      ...(broken.has('state') ? ['son état'] : []),
      ...[...broken].filter((k) => k.startsWith('fields.') && shown.has(k.slice(7))).map((k) => `le champ « ${type?.fields.find((f) => f.key === k.slice(7))?.label ?? k.slice(7)} »`),
    ];
    const out: Item = { ...item, fields: { ...item.fields }, deletedAt: null };
    let same = !item.deletedAt;
    for (const k of keys) {
      if (k === 'deleted') continue;
      const v = value(k);
      if (jsonEqual(v, current.get(k) ?? null)) continue;
      same = false;
      if (k === 'title') out.title = typeof v === 'string' ? v : item.title;
      else if (k === 'state') out.state = typeof v === 'string' ? v : null;
      else out.fields[k.slice(7)] = v as Item['fields'][string];
    }
    return { item: same ? item : out, gap: parts.length ? gap(parts.length === 1 && parts[0] === 'son état' ? 'history' : 'parts', parts) : null };
  }

  /** Clés des champs qu'une ligne du compte rendu affiche pour un type (champs à rôle et champs choisis par la section). */
  private shownFields(c: MeetingContext, typeKey: string, chosen: string[] | undefined): Set<string> {
    const type = findType(c.def, typeKey);
    const roles = (['assignee', 'due', 'date'] as const).flatMap((r) => (roleField(type, r) ? [roleField(type, r)!.key] : []));
    return new Set([...roles, ...(chosen ?? [])]);
  }

  /**
   * Mandat D-288, suites-cr (relances 2 et 3, D-311) : objets des sections « éléments » (supprimés compris) et éléments créés par
   * une proposition de la réunion, tels qu'au jour de la réunion une fois ce jour passé, et ce qui n'a pas pu être reconstitué ;
   * `null` sans reconstitution (pas de date, jour en cours ou à venir).
   */
  private itemsAtMeetingDay(
    c: MeetingContext,
    meetingType: MeetingTypeConfig,
    live: Map<string, Item[]>,
    resultItems: Map<string, Item>,
  ): { sectionItems: Map<string, Item[]>; resultItems: Map<string, Item>; gaps: DayGap[]; resultGaps: DayGap[] } | null {
    const end = this.meetingDayEnd(c);
    if (!end) return null;
    const gaps = new Map<string, DayGap>();
    const sectionItems = new Map<string, Item[]>();
    for (const [key, items] of live) {
      const chosen = meetingType.sections.find((x) => x.key === key)?.items?.fields;
      const kept: Item[] = [];
      for (const item of items) {
        const r = this.itemAtDayEnd(c, item, end, this.shownFields(c, item.typeKey, chosen));
        if (r.gap) gaps.set(item.id, r.gap);
        if (r.item) kept.push(r.item);
      }
      sectionItems.set(key, kept);
    }
    const rebuiltResults = new Map<string, Item>();
    const resultGaps: DayGap[] = [];
    for (const [id, item] of resultItems) {
      const r = this.itemAtDayEnd(c, item, end, this.shownFields(c, item.typeKey, undefined));
      // Un élément créé par la validation d'une proposition après la réunion est attendu : rien à dire.
      if (r.gap && r.gap.why !== 'after' && !gaps.has(id)) resultGaps.push(r.gap);
      rebuiltResults.set(id, r.item ?? item);
    }
    const byRef = (a: DayGap, b: DayGap) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });
    return { sectionItems, resultItems: rebuiltResults, gaps: [...gaps.values()].sort(byRef), resultGaps: resultGaps.sort(byRef) };
  }

  /**
   * Mandat D-288, suites-cr (D-310 Q8) : texte des sections « éléments » gardé par le compte rendu, par clé (relevé à la
   * version 1, ou repris à la demande en régénérant) ; `null` avant la première publication.
   */
  private dayItems(meetingId: string): { sections: Map<string, string>; gaps: DayGap[] } | null {
    const raw = this.s.db.get<{ day_items: string | null }>('SELECT day_items FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId)?.day_items;
    if (!raw) return null;
    // Relance 3 : `{ sections: [{ key, body }], gaps }` — les trous relevés à la version 1 sont gardés avec le texte.
    const kept = parseJson<{ sections?: { key: string; body: string }[]; gaps?: DayGap[] }>(raw, {});
    return { sections: new Map((kept.sections ?? []).map((x) => [x.key, x.body])), gaps: kept.gaps ?? [] };
  }

  /** Éléments créés par les propositions de la réunion (tels qu'aujourd'hui). */
  private resultItemsOf(proposals: { resultItemId?: string | null }[]): Map<string, Item> {
    const out = new Map<string, Item>();
    for (const p of proposals) {
      const item = p.resultItemId ? this.safeItem(p.resultItemId) : null;
      if (item) out.set(item.id, item);
    }
    return out;
  }

  /** Propositions de la réunion, et celles qu'un assistant a rattachées à elle. */
  private minutesProposals(c: MeetingContext) {
    return [
      ...this.s.proposals.list({ projectId: c.project.id, sourceKind: MEETING_SOURCE_KIND, sourceId: c.meeting.id }),
      ...this.s.proposals.list({ projectId: c.project.id, sourceKind: ASSISTANT_SOURCE_KIND, sourceId: c.meeting.id }),
    ];
  }

  /** Reconstitution au jour de la réunion des éléments liés et des éléments créés par ses propositions (voir `itemsAtMeetingDay`). */
  private rebuiltAtMeetingDay(c: MeetingContext) {
    const meetingType = this.meetingTypeFor(c);
    return this.itemsAtMeetingDay(c, meetingType, this.linkedItemsBySection(c, meetingType, true), this.resultItemsOf(this.minutesProposals(c)));
  }

  /** Données de la réunion dont le brouillon est tiré : source unique de la génération et de l'empreinte. */
  private minutesInput(c: MeetingContext, meetingType: MeetingTypeConfig, generalNotes: string): MinutesInput {
    const meetingId = c.meeting.id;
    // Propositions de la réunion, et celles qu'un assistant a rattachées à elle (source `ai`, espace individuel).
    const proposals = this.minutesProposals(c);
    // Les passages ne sont lus que si le texte parlé est repris (mode effectif « transcription »).
    let state = this.spokenState(meetingId);
    if (state.effective.mode === 'transcription') state = this.spokenState(meetingId, true);
    const resultItems = this.resultItemsOf(proposals);
    const lifts = this.agendaLifts(c);
    const dayItems = this.dayItems(meetingId)?.sections ?? null;
    // Mandat D-288, suites-cr (relances 2 et 3, D-311) : avant la version 1, les sections « éléments » lisent les éléments tels
    // qu'au jour de la réunion (titre, état, champs ; supprimés depuis compris), jamais tels qu'au moment de la publication ;
    // après, le texte gardé (`dayItems`) les remplace. Les éléments créés par une proposition de la réunion sont toujours lus au
    // jour de la réunion (une levée le lendemain ne périme pas le brouillon).
    const rebuilt = this.itemsAtMeetingDay(c, meetingType, dayItems ? new Map() : this.linkedItemsBySection(c, meetingType, true), resultItems);
    const sectionItems = dayItems || !rebuilt ? this.linkedItemsBySection(c, meetingType) : rebuilt.sectionItems;
    return {
      method: c.def,
      meetingType,
      meeting: c.meeting,
      agenda: this.agenda(meetingId),
      participants: this.participants(meetingId),
      generalNotes,
      proposals,
      resultItems: rebuilt?.resultItems ?? resultItems,
      sectionItems,
      mode: state.effective.mode,
      spoken: state.effective.mode === 'transcription' ? (state.source ?? undefined) : undefined,
      // Mandat D-288, rd-4g (relance 2) : résumé par une IA d'une transcription partielle : le compte rendu le dit dans ses notes,
      // hors du texte transmis à l'IA (l'IA ne reçoit que la transcription).
      ...(state.effective.mode === 'ia' && state.selected?.partialUntilMs !== null && state.selected?.partialUntilMs !== undefined
        ? { generalNotes: [generalNotes.trim(), partialSpokenSentence(state.selected.partialUntilMs)].filter(Boolean).join('\n\n') }
        : {}),
      // Mandat D-288, ti-invitation (TI-5) : séance tenue dans l'outil d'un tiers → mention « sans source orale » sans texte parlé.
      ...(this.details(meetingId)?.modality === 'remote' ? { withoutSpokenSource: true } : {}),
      // Mandat D-288, suites-cr : levées pendant la réunion (Q7), état du jour gardé après la version 1 (Q8).
      ...(lifts.length ? { lifts } : {}),
      ...(dayItems?.size ? { dayItems } : {}),
    };
  }

  /* ------------------------------------------------------------ Choix du compte rendu (C1) */

  private choiceRow(meetingId: string) {
    return this.s.db.get<{ mode: MinutesMode | null; recording_id: string | null; is_default: number; drafted_mode: MinutesMode | null; drafted_spoken: number | null }>(
      'SELECT mode, recording_id, is_default, drafted_mode, drafted_spoken FROM meeting_minutes_choice WHERE meeting_id = ?',
      meetingId,
    );
  }

  /** Choix par défaut de la personne : celui de la réunion cochée « pour mes prochaines réunions » (jamais `ia`). */
  private defaultMode(): MinutesMode | null {
    const r = this.s.db.get<{ mode: MinutesMode | null }>('SELECT mode FROM meeting_minutes_choice WHERE is_default = 1 AND mode IS NOT NULL ORDER BY updated_at DESC, rowid DESC LIMIT 1');
    return r?.mode && r.mode !== 'ia' ? r.mode : null;
  }

  /**
   * Mode effectif, enregistrement retenu et texte parlé de la réunion. En équipe : aucune table d'enregistrement lue.
   * L'enregistrement retenu est celui du choix s'il porte une transcription, sinon le plus récent.
   */
  private spokenState(meetingId: string, withSegments = false): {
    team: boolean;
    chosen: MinutesMode | null;
    defaultMode: MinutesMode | null;
    effective: EffectiveMode;
    transcripts: SpokenTranscript[];
    selected: SpokenTranscript | null;
    marks: { agendaId: string; startMs: number; origin?: 'session' }[];
    source: SpokenSource | null;
    session: NonNullable<MinutesSourceInfo['session']> | null;
  } {
    const team = isTeamSpace(this.s.db);
    const choice = this.choiceRow(meetingId);
    const chosen = team ? null : (choice?.mode ?? null);
    const defaultMode = team ? null : this.defaultMode();
    const transcripts = team ? [] : readSpokenTranscripts(this.s.db, meetingId, withSegments);
    const selected = transcripts.find((t) => t.recordingId === choice?.recording_id) ?? transcripts[transcripts.length - 1] ?? null;
    const manual = selected
      ? this.s.db
          .all<{ agenda_id: string; start_ms: number }>('SELECT agenda_id, start_ms FROM meeting_spoken_marks WHERE meeting_id = ? AND recording_id = ?', meetingId, selected.recordingId)
          .map((m) => ({ agendaId: m.agenda_id, startMs: Number(m.start_ms) }))
      : [];
    // Mandat D-288, r2-seance (RD-2c) : repères posés par la séance, calculés à la lecture (jamais écrits), pour les points
    // sans repère manuel ni repère retiré ; seulement quand les passages sont lus (borne de la fin du texte).
    const session = team || !withSegments ? null : this.sessionOf(meetingId, selected?.recordingId ?? null);
    const order = new Map(this.agenda(meetingId).map((p, i) => [p.id, i]));
    const fromSession =
      selected && session?.capture
        ? sessionMarks(session.entries, session.capture, {
            agendaIds: [...order.keys()],
            endMs: selected.segments.reduce((m, x) => Math.max(m, x.endMs), 0),
            manual: new Set(manual.map((m) => m.agendaId)),
            manualMs: new Set(manual.map((m) => m.startMs)),
            refused: new Set(session.refused),
          }).map((m) => ({ agendaId: m.agendaId, startMs: m.startMs, origin: 'session' as const }))
        : [];
    const marks = [...manual, ...fromSession].sort((a, b) => a.startMs - b.startMs || (order.get(a.agendaId) ?? 0) - (order.get(b.agendaId) ?? 0));
    const wanted = effectiveMinutesMode({ team, chosen, defaultMode, hasTranscript: selected !== null });
    const effective = team && (choice?.mode ?? this.defaultMode() ?? 'notes') !== 'notes' ? { mode: 'notes' as const, fallback: TEAM_NOTES_ONLY } : wanted;
    const source: SpokenSource | null = selected
      ? {
          recordingId: selected.recordingId,
          transcriptId: selected.transcriptId,
          version: selected.version,
          textSha256: selected.textSha256,
          // Mandat D-288, rd-4g : un compte rendu préparé depuis une transcription partielle le dit, à la fin du texte reçu.
          segments: partialSource(selected),
          marks: marks.map((m) => ({ agendaId: m.agendaId, startMs: m.startMs })),
          // Mandat D-288, r2-seance (RD-4f) : intervalles de la capture, seulement s'il y en a.
          ...(session?.capture?.gaps?.length ? { gaps: session.capture.gaps } : {}),
        }
      : null;
    return { team, chosen, defaultMode, effective, transcripts, selected, marks, source, session };
  }

  /* ------------------------------------------------------------ Journal de séance (mandat D-288, r2-seance) */

  private sessionEntries(meetingId: string): SessionLogEntry[] {
    return this.s.db
      .all<{ at: string; kind: SessionLogKind; agenda_id: string | null; attachment_id: string | null; file_name: string | null; sha256: string | null; slide: number | null }>(
        'SELECT at, kind, agenda_id, attachment_id, file_name, sha256, slide FROM meeting_session_log WHERE meeting_id = ? ORDER BY seq DESC LIMIT ?',
        meetingId,
        SESSION_LOG_MAX_ENTRIES,
      )
      .reverse()
      .map((r) => ({ at: r.at, kind: r.kind, agendaId: r.agenda_id, attachmentId: r.attachment_id, fileName: r.file_name, sha256: r.sha256, slide: r.slide === null ? null : Number(r.slide) }));
  }

  /** Journal de la réunion, capture de l'enregistrement retenu (`null` : aucun, ou importé) et points au repère retiré. */
  private sessionOf(meetingId: string, recordingId: string | null): NonNullable<MinutesSourceInfo['session']> {
    const capture: SessionCaptureTiming | null = recordingId ? readCaptureTiming(this.s.db, recordingId) : null;
    const refused = recordingId
      ? this.s.db.all<{ agenda_id: string }>('SELECT agenda_id FROM meeting_session_mark_refusals WHERE meeting_id = ? AND recording_id = ? ORDER BY refused_at, rowid', meetingId, recordingId).map((r) => r.agenda_id)
      : [];
    // Relance 1 (D5) : seules les entrées utiles à la capture retenue sont rendues ; sans capture (aucun enregistrement, son ou
    // transcription importés), aucune.
    return { entries: capture ? entriesForCapture(this.sessionEntries(meetingId), capture) : [], capture, refused };
  }

  /**
   * Écrit une entrée du journal de séance (console de la Tenue) : heure du service ; point et pièce **de cette réunion**
   * seulement, nom et empreinte de la pièce relus ici. Propre au poste, non captée, sans événement au Journal. Entrée
   * identique à la précédente, ou borne atteinte : rien n'est écrit (`written` faux), la séance continue.
   */
  logSession(p: { meetingId: string; kind: SessionLogKind; agendaId?: string | undefined; attachmentId?: string | undefined; slide?: number | undefined }): { written: boolean } {
    return this.s.tx(() => {
      const c = this.context(p.meetingId);
      // Relance 1 (D2) : projet clôturé, archivé ou supprimé refusé, réunion annulée refusée ; **sans** la confirmation d'un projet
      // prêté ou donné (garde F3B) : le journal est propre au poste, jamais répliqué ni transporté.
      const refusal = projectWriteRefusal(c.project);
      if (refusal) throw new PosError('FORBIDDEN', refusal);
      if (c.category === 'cancelled') throw new PosError('IMMUTABLE', 'Cette réunion est annulée : son contenu n’est plus modifiable.');
      let agendaId: string | null = null;
      let attachment: { id: string; file_name: string; sha256: string } | null = null;
      let slide: number | null = null;
      if (p.kind === 'point') {
        if (!p.agendaId || p.attachmentId !== undefined || p.slide !== undefined) throw new PosError('VALIDATION', 'Un passage à un point donne ce point, et rien d’autre : rien n’a été écrit.');
        if (!this.agenda(p.meetingId).some((x) => x.id === p.agendaId)) throw new PosError('VALIDATION', 'Ce point n’appartient pas à cette réunion : rien n’a été écrit.');
        agendaId = p.agendaId;
      } else if (p.kind === 'slide') {
        if (p.slide === undefined || p.agendaId !== undefined) throw new PosError('VALIDATION', 'Une diapositive donne son numéro (et sa pièce si elle est jointe à la réunion) : rien n’a été écrit.');
        slide = p.slide;
        if (p.attachmentId !== undefined) {
          attachment = this.s.db.get<{ id: string; file_name: string; sha256: string }>('SELECT id, file_name, sha256 FROM meeting_attachments WHERE id = ? AND meeting_id = ?', p.attachmentId, p.meetingId) ?? null;
          if (!attachment) throw new PosError('VALIDATION', 'Cette pièce n’est pas jointe à cette réunion : rien n’a été écrit.');
        }
      } else if (p.agendaId !== undefined || p.attachmentId !== undefined || p.slide !== undefined) {
        throw new PosError('VALIDATION', 'La fermeture des diapositives ne donne rien d’autre : rien n’a été écrit.');
      }
      // Espace d'équipe : le texte parlé n'y est jamais lu, le journal non plus (D-289 Q4) ; rien n'est écrit, sans refus.
      if (isTeamSpace(this.s.db)) return { written: false };
      const last = this.s.db.get<{ at: string; kind: SessionLogKind; agenda_id: string | null; attachment_id: string | null; slide: number | null }>(
        'SELECT at, kind, agenda_id, attachment_id, slide FROM meeting_session_log WHERE meeting_id = ? ORDER BY seq DESC LIMIT 1',
        p.meetingId,
      );
      const previous: SessionLogEntry[] = last ? [{ at: last.at, kind: last.kind, agendaId: last.agenda_id, attachmentId: last.attachment_id, fileName: null, sha256: null, slide: last.slide === null ? null : Number(last.slide) }] : [];
      const now = this.s.now();
      if (sameAsLast(previous, { kind: p.kind, agendaId, attachmentId: attachment?.id ?? null, slide }, now)) return { written: false };
      // Borne (relance 1, D5) : les entrées les plus récentes restent ; au-delà de la borne, les plus anciennes sont retirées.
      this.s.db.run(
        'DELETE FROM meeting_session_log WHERE meeting_id = ? AND seq NOT IN (SELECT seq FROM meeting_session_log WHERE meeting_id = ? ORDER BY seq DESC LIMIT ?)',
        p.meetingId,
        p.meetingId,
        SESSION_LOG_MAX_ENTRIES - 1,
      );
      this.s.db.run(
        'INSERT INTO meeting_session_log (meeting_id, at, kind, agenda_id, attachment_id, file_name, sha256, slide) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        p.meetingId,
        now,
        p.kind,
        agendaId,
        attachment?.id ?? null,
        attachment?.file_name ?? null,
        attachment?.sha256 ?? null,
        slide,
      );
      return { written: true };
    });
  }

  /** Ce qui sert à préparer le compte rendu (lecture seule). */
  minutesSource(meetingId: string): MinutesSourceInfo {
    this.context(meetingId);
    const st = this.spokenState(meetingId, true);
    const choice = this.choiceRow(meetingId);
    const agenda = this.agenda(meetingId);
    let effect: MinutesSourceInfo['effect'] = null;
    if (st.selected && st.source) {
      const cl = classifySpoken(st.source.segments, agenda, st.marks, st.source.gaps);
      effect = {
        perPoint: agenda.filter((p) => cl.byPoint.has(p.id)).map((p) => ({ agendaId: p.id, characters: cl.byPoint.get(p.id)!.length })),
        unclassified: cl.unclassified.length,
        tooLong: spokenTooLong(cl.characters),
      };
    }
    return {
      meetingId,
      team: st.team,
      chosenMode: st.chosen,
      defaultMode: st.defaultMode,
      effectiveMode: st.effective.mode,
      fallbackReason: st.effective.fallback,
      isDefault: !st.team && choice?.is_default === 1,
      recordings: st.transcripts.map((t) => ({
        recordingId: t.recordingId,
        fileName: t.fileName,
        transcriptId: t.transcriptId,
        version: t.version,
        correctedFrom: t.correctedFrom,
        characters: t.characters,
        segmentCount: t.segments.length,
        hasTimings: t.segments.some((x) => x.endMs > x.startMs),
      })),
      selectedRecordingId: st.selected?.recordingId ?? null,
      marks: st.marks,
      effect,
      draftBase: choice?.drafted_mode ? { mode: choice.drafted_mode, spokenIncluded: choice.drafted_spoken === 1 } : null,
      ...(st.session ? { session: st.session } : {}),
    };
  }

  private assertNotTeam(): void {
    if (isTeamSpace(this.s.db)) throw new PosError('VALIDATION', TEAM_NOTES_ONLY);
  }

  /** Choisit comment préparer le compte rendu de cette réunion (propre au poste, espace individuel seulement). */
  setMinutesMode(p: { meetingId: string; mode: MinutesMode; recordingId?: string | undefined; asDefault?: boolean | undefined }): MinutesSourceInfo {
    this.s.tx(() => {
      const c = this.context(p.meetingId);
      this.assertContentWritable(c);
      this.ensureDetails(c);
      this.assertNotTeam();
      if (p.asDefault && p.mode === 'ia') throw new PosError('VALIDATION', 'Le résumé par une IA ne peut pas devenir votre choix habituel : il reste une demande de votre part, réunion par réunion.');
      if (p.recordingId && !readSpokenTranscripts(this.s.db, p.meetingId).some((t) => t.recordingId === p.recordingId)) {
        throw new PosError('VALIDATION', 'Cet enregistrement n’a pas de transcription pour cette réunion : rien n’a été changé.');
      }
      const now = this.s.now();
      if (p.asDefault) this.s.db.run('UPDATE meeting_minutes_choice SET is_default = 0 WHERE meeting_id <> ?', p.meetingId);
      this.s.db.run(
        `INSERT INTO meeting_minutes_choice (meeting_id, mode, recording_id, is_default, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (meeting_id) DO UPDATE SET mode = excluded.mode, recording_id = COALESCE(excluded.recording_id, meeting_minutes_choice.recording_id), is_default = excluded.is_default, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        p.meetingId,
        p.mode,
        p.recordingId ?? null,
        p.asDefault ? 1 : 0,
        now,
        this.s.actor.name,
      );
    });
    return this.minutesSource(p.meetingId);
  }

  /** Pose (ou retire, `startMs` nul) le repère du début d'un point dans un enregistrement de la réunion. */
  setSpokenMark(p: { meetingId: string; agendaId: string; recordingId: string; startMs: number | null }): MinutesSourceInfo {
    this.s.tx(() => {
      const c = this.context(p.meetingId);
      this.assertContentWritable(c);
      this.ensureDetails(c);
      this.assertNotTeam();
      if (!this.agenda(p.meetingId).some((x) => x.id === p.agendaId)) throw new PosError('VALIDATION', 'Ce point n’appartient pas à cette réunion : aucun repère posé.');
      const t = readSpokenTranscripts(this.s.db, p.meetingId).find((x) => x.recordingId === p.recordingId);
      if (!t) throw new PosError('VALIDATION', 'Cet enregistrement n’a pas de transcription pour cette réunion : aucun repère posé.');
      if (p.startMs === null) {
        this.s.db.run('DELETE FROM meeting_spoken_marks WHERE agenda_id = ? AND recording_id = ?', p.agendaId, p.recordingId);
        // Mandat D-288, r2-seance : un repère retiré (manuel ou posé par la séance) n'est jamais reproposé par la séance.
        this.s.db.run('INSERT OR IGNORE INTO meeting_session_mark_refusals (meeting_id, agenda_id, recording_id, refused_at) VALUES (?, ?, ?, ?)', p.meetingId, p.agendaId, p.recordingId, this.s.now());
        return;
      }
      const end = t.segments.reduce((m, x) => Math.max(m, x.endMs), 0);
      if (p.startMs > end) throw new PosError('VALIDATION', `Ce repère tombe après la fin de l’enregistrement transcrit (${Math.ceil(end / 1000)} s) : aucun repère posé.`);
      this.s.db.run(
        `INSERT INTO meeting_spoken_marks (meeting_id, agenda_id, recording_id, start_ms, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (agenda_id, recording_id) DO UPDATE SET start_ms = excluded.start_ms, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        p.meetingId,
        p.agendaId,
        p.recordingId,
        p.startMs,
        this.s.now(),
        this.s.actor.name,
      );
    });
    return this.minutesSource(p.meetingId);
  }

  /** Brouillon avec l'indicateur « données modifiées depuis la génération » pour l'écran. */
  private draftWithFreshness(c: MeetingContext, meetingId: string): MinutesDraft | null {
    const draft = this.draft(meetingId);
    if (!draft) return null;
    const dayState = this.dayState(c, meetingId);
    const dayGaps = this.dayGaps(c, meetingId, dayState);
    return { ...draft, sourceChanged: this.draftSourceChanged(c, draft), ...(dayState ? { dayState } : {}), ...(dayGaps.length ? { dayGaps } : {}) };
  }

  /**
   * Mandat D-288, suites-cr (relance 2, D-311) : éléments dont l'état au jour de la réunion n'a pas pu être reconstitué, en
   * phrases (rien n'est deviné : l'état actuel est repris, ou celui gardé à la version 1).
   */
  private dayGaps(c: MeetingContext, meetingId: string, dayState: MinutesDayState | null): string[] {
    if (dayState?.retaken) return [];
    const rebuilt = this.rebuiltAtMeetingDay(c);
    // Après la version 1 : les trous relevés ce jour-là (texte gardé), jamais recalculés sur les liens d'aujourd'hui.
    const kept = dayState ? (this.dayItems(meetingId)?.gaps ?? []) : null;
    return [...(kept ? kept.map((g) => dayGapSentence(g, true)) : (rebuilt?.gaps ?? []).map((g) => dayGapSentence(g, false))), ...(rebuilt?.resultGaps ?? []).map((g) => dayGapSentence(g, false))];
  }


  /**
   * Mandat D-288, suites-cr (D-310 Q8) : état des éléments liés gardé depuis la version 1, et ce qui a changé depuis, en mots.
   * `null` avant la première publication.
   */
  private dayState(c: MeetingContext, meetingId: string): MinutesDayState | null {
    const kept = this.s.db.get<{ day_items: string | null; day_items_at: string | null }>('SELECT day_items, day_items_at FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId);
    if (!kept?.day_items || !kept.day_items_at) return null;
    const v1 = this.s.db.get<{ published_at: string }>('SELECT published_at FROM meeting_minutes WHERE meeting_id = ? AND version = 1', meetingId);
    const input = this.minutesInput(c, this.meetingTypeFor(c), this.details(meetingId)?.general_notes ?? '');
    const known = new Map<string, Item>();
    for (const items of input.sectionItems?.values() ?? []) for (const i of items) known.set(i.ref, i);
    const changes = dayStateChanges(input, (ref) => {
      const item = known.get(ref);
      if (!item) return null;
      return { title: item.title, state: findWorkflow(c.def, item.typeKey)?.states.find((st) => st.key === item.state)?.label ?? item.state };
    });
    return { since: kept.day_items_at, retaken: v1?.published_at !== kept.day_items_at, changes };
  }

  /** Brouillon périmé : les données de la réunion ont changé depuis sa génération (`false` sans empreinte : brouillon ancien). */
  private draftSourceChanged(c: MeetingContext, draft: MinutesDraft): boolean {
    if (!draft.sourceFingerprint) return false;
    const meetingType = this.meetingTypeFor(c);
    const input = this.minutesInput(c, meetingType, this.details(c.meeting.id)?.general_notes ?? '');
    return fingerprintMinutesSource(input, sha256) !== draft.sourceFingerprint;
  }

  /**
   * Contrôle de clôture propre aux réunions (UC-30) : passage d'une réunion à un état « terminé » refusé tant que des
   * participants ont une présence non qualifiée, sauf dérogation motivée si la transition est dérogeable. Lecture seule,
   * appelée avant `items.transition` (crochet `guardApi`) ; ne concerne ni les autres objets ni les autres états.
   */
  assertClosureAllowed(itemId: string, to: string, derogationReason?: string): void {
    let c: MeetingContext;
    try {
      c = this.context(itemId);
    } catch {
      return; // pas une réunion, ou introuvable : le noyau répond lui-même
    }
    if (stateCategory(c.def, c.meeting.typeKey, to) !== 'done') return;
    // Option de la méthode (SM-20, ARB-R-30) : désactivée, la fin d'une réunion ne qualifie plus les présences ; absente, le contrôle reste actif.
    if (c.config.config.attendanceCheck === false) return;
    const reason = unqualifiedAttendanceReason(unqualifiedAttendees(this.participants(itemId)));
    if (!reason) return;
    const derogable = isDerogableTransition(findWorkflow(c.def, c.meeting.typeKey), c.meeting.state ?? '', to);
    if (derogable && derogationReason?.trim()) return;
    // Le message porte déjà la phrase complète : `reasons` vide, sinon la bannière l'affiche deux fois (E3-1).
    throw new PosError('TRANSITION_BLOCKED', reason, { reasons: [], derogable });
  }

  /**
   * Brouillon automatique à la clôture (D3, SCR-A2b) : appelé dans la transaction de `items.transition`, donc rejoué
   * avec elle. Rien si l'objet n'est pas une réunion, si `to` n'est pas « tenue » (catégorie `done`), ou s'il existe
   * déjà un brouillon ou une version (pas de doublon, clé `meeting_id`). Un échec n'annule que ce sous-`tx` : la
   * clôture reste valide, l'événement `minutes_generation_failed` le dit, le bouton « Générer » relance.
   */
  generateMinutesOnClosure(meetingId: string, to: string): void {
    let c: MeetingContext;
    try {
      c = this.context(meetingId);
    } catch {
      return; // pas une réunion
    }
    if (stateCategory(c.def, c.meeting.typeKey, to) !== 'done') return;
    if (this.draft(meetingId) || this.versions(meetingId).length > 0) return;
    try {
      this.generateMinutes(meetingId);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      this.record(c, 'minutes_generation_failed', `Le brouillon du compte rendu n’a pas pu être généré à la clôture (${reason}). Utilisez « Générer le brouillon ».`, { reason });
    }
  }

  /**
   * (Re)génère le brouillon du compte rendu. Mandat D-288, r1-regen (RD-3g) : le texte de chaque génération est gardé en
   * base (`generated_sections`, même transaction). À la régénération d'un brouillon qui a cette base, les corrections
   * enregistrées sont fusionnées avec le nouveau texte (`mergeRegeneratedSections`) ; un conflit non résolu refuse
   * `CONFLICT` sans rien écrire ; la personne tranche section par section (`resolutions`). Brouillon ancien sans base :
   * comportement d'avant (tout est remplacé). Section « Sondages » : règle d'avant, hors fusion.
   * Transport (comme `saveMinutesDraft`) : avant la capture, le service écrit dans les paramètres le texte retenu
   * (`mergedSections`), la nouvelle base (`generatedSections`) et la révision de départ (`expectedRev`) ; le rejeu les pose
   * tels quels si la révision concorde, sinon `CONFLICT` — jamais une nouvelle fusion ni une nouvelle génération. Opération
   * ancienne, sans ces paramètres : régénération comme avant.
   */
  generateMinutes(meetingId: string, params: MinutesGenerateParams = { meetingId }): MinutesDraft {
    return this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertContentWritable(c);
      const replayed = this.s.callInfo().replayed;
      if (!replayed && (params.mergedSections !== undefined || params.generatedSections !== undefined)) {
        throw new PosError('VALIDATION', 'Le texte retenu et la base de la génération sont écrits par Project OS, jamais par l’appelant.');
      }
      const details = this.ensureDetails(c);
      const meetingType = this.meetingTypeFor(c);
      // Mandat D-288, suites-cr (relance 1) : « Reprendre l'état d'aujourd'hui » : la génération lit l'état actuel des éléments
      // liés, qui devient l'état gardé (sans effet avant la première publication).
      const today = params.todayState === true && this.dayItems(meetingId) !== null;
      const kept = this.minutesInput(c, meetingType, details.general_notes);
      const input: MinutesInput = today ? { ...kept, dayItems: undefined } : kept;
      const spoken = spokenClassification(input);
      const fingerprint = fingerprintMinutesSource(input, sha256);
      const existing = this.draft(meetingId);
      const how =
        (input.mode === 'transcription' && spoken ? ' — texte parlé repris par point' : input.mode === 'ia' ? ' — section de résumé par une IA, vide' : '') +
        (today ? ' — état des éléments liés repris à aujourd’hui' : '');
      // Mandat D-288, anon-v2 : intervenants gardés avec le brouillon (union), écrits après le brouillon, dans la même transaction.
      // Rejeu reçu (`replaySource === 'received'`) : jamais recalculés — le poste qui reçoit garde sa valeur (limite écrite).
      const previousSpeakers = this.s.db.get<{ speakers: string | null }>('SELECT speakers FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId)?.speakers ?? null;
      // Gardés seulement tant que le brouillon est protégé comme texte parlé (`drafted_spoken`, posé juste avant par
      // `writeDraftedChoice`, règle Q-1 : un tel brouillon ne voyage pas dans le fichier du projet) ; sinon vidés, pour qu'aucun
      // nom tiré de la voix ne voyage avec un brouillon qui n'en garde plus le texte.
      const keepSpeakers = (): void => {
        if (replayed && this.s.callInfo().replaySource === 'received') return;
        const protectedDraft = this.choiceRow(meetingId)?.drafted_spoken === 1;
        const speakers = protectedDraft ? unionSpeakers(previousSpeakers, spoken ? input.spoken : null) : null;
        if (speakers !== previousSpeakers) this.s.db.run('UPDATE meeting_minutes_drafts SET speakers = ? WHERE meeting_id = ?', speakers, meetingId);
      };
      if (replayed && params.mergedSections !== undefined) {
        const replayedDraft = this.replayGeneratedMinutes(c, params, meetingType, fingerprint, existing, how, input.mode ?? 'notes', spoken !== null);
        keepSpeakers();
        if (!today) return replayedDraft;
        this.retakeDayItems(c, meetingId);
        return this.draft(meetingId)!;
      }
      const tooLong = spoken ? spokenTooLong(spoken.characters) : null;
      if (tooLong) throw new PosError('VALIDATION', tooLong);
      if (params.expectedRev !== undefined && existing?.rev !== params.expectedRev) {
        throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { rev: existing?.rev ?? null, expectedRev: params.expectedRev });
      }
      const generated = buildMinutes(input);
      // Rejeu d'une opération ancienne (sans texte transporté) : régénération comme avant, jamais une fusion au rejeu.
      const base = existing && !replayed ? this.generatedBase(meetingId) : null;
      let sections: MinutesSection[];
      let regeneration: MinutesRegeneration | null = null;
      if (existing && base) {
        sections = this.mergeRegeneration(existing, base, generated, params.resolutions ?? []);
        regeneration = regenerationOf(existing.sections, generated, sections);
      } else {
        sections = generated.map((x) => ({ ...x }));
      }
      // Section réservée des sondages (SONDAGES-REUNIONS, accord SR-D1) : posée par un geste, elle est remise telle quelle en fin,
      // sauf si son texte a été vidé (relance 1, SR-D9 : vider la section la retire).
      const surveysSection = existing?.sections.find((x) => x.key === SURVEYS_SECTION_KEY);
      if (surveysSection && surveysSection.body.trim() !== '') sections.push(surveysSection);
      assertTransportable(sections, generated);
      this.writeDraftedChoice(meetingId, input.mode ?? 'notes', spoken !== null, sections, generated);
      const draft = this.writeGeneratedMinutes(c, existing, meetingType, sections, generated, fingerprint);
      keepSpeakers();
      if (today) this.retakeDayItems(c, meetingId);
      // Transport : texte retenu, nouvelle base et révision de départ, posés tels quels au rejeu.
      params.mergedSections = sections.map((x) => ({ ...x }));
      params.generatedSections = generated.map((x) => ({ ...x }));
      if (existing) params.expectedRev = existing.rev;
      else delete params.expectedRev;
      this.recordGeneration(c, meetingType, how, regeneration);
      return withRegeneration(today ? this.draft(meetingId)! : draft, regeneration);
    });
  }

  /** « Reprendre l'état d'aujourd'hui » : l'état gardé devient celui de la génération qui vient d'être écrite (base transportée). */
  private retakeDayItems(c: MeetingContext, meetingId: string): void {
    const sections = this.dayItemsOfDraft(meetingId, this.draft(meetingId)!);
    if (sections) this.keepDayItems(c, meetingId, JSON.stringify({ sections, gaps: [] }), this.s.now());
  }

  /**
   * Base du brouillon, propre au poste : l'écran dit à partir de quel mode il a été préparé ; `drafted_spoken` protège le texte
   * parlé (fichier du projet, copie d'un invité). Relance 1 r1-regen (B2) : écrite **après** la fusion. Si la marque était posée
   * et que le texte écrit garde du texte de l'ancien brouillon (une section qui n'est pas celle de la nouvelle génération :
   * gardée, fusionnée, résolue par « mine » ou « text »), elle reste posée — en cas de doute, le texte parlé est protégé.
   */
  private writeDraftedChoice(meetingId: string, mode: MinutesMode, spoken: boolean, sections: MinutesSection[], generated: MinutesSection[]): void {
    const before = this.choiceRow(meetingId)?.drafted_spoken === 1;
    const generatedBody = new Map(generated.map((x) => [x.key, x.body]));
    const keepsOldText = sections.some((x) => x.key !== SURVEYS_SECTION_KEY && generatedBody.get(x.key) !== x.body);
    this.s.db.run(
      `INSERT INTO meeting_minutes_choice (meeting_id, drafted_mode, drafted_spoken, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (meeting_id) DO UPDATE SET drafted_mode = excluded.drafted_mode, drafted_spoken = excluded.drafted_spoken`,
      meetingId,
      mode,
      spoken || (before && keepsOldText) ? 1 : 0,
      this.s.now(),
      this.s.actor.name,
    );
  }

  /** Texte de la dernière génération gardé avec le brouillon (r1-regen) ; `null` : brouillon ancien, sans base. */
  private generatedBase(meetingId: string): MinutesSection[] | null {
    const r = this.s.db.get<{ generated_sections: string | null }>('SELECT generated_sections FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId);
    return r?.generated_sections ? parseJson<MinutesSection[]>(r.generated_sections, []) : null;
  }

  /**
   * Fusion de régénération puis choix de la personne (r1-regen). Refus `CONFLICT` sans rien écrire tant qu'un conflit n'a pas
   * de résolution, ou qu'une résolution vise une section qui n'est pas (ou plus) en conflit : la personne revoit la liste.
   */
  private mergeRegeneration(existing: MinutesDraft, base: MinutesSection[], generated: MinutesSection[], resolutions: MinutesGenerateResolution[]): MinutesSection[] {
    const result = mergeRegeneratedSections(base, existing.sections, generated);
    const byKey = new Map(resolutions.map((r) => [r.key, r]));
    const conflictKeys = new Set(result.conflicts.map((x) => x.key));
    const unresolved = result.conflicts.filter((x) => !byKey.has(x.key));
    const stray = resolutions.filter((r) => !conflictKeys.has(r.key));
    if (unresolved.length > 0 || stray.length > 0) {
      const titleOf = (key: string) => result.sections.find((x) => x.key === key)?.title ?? key;
      const n = result.conflicts.length;
      throw new PosError(
        'CONFLICT',
        n === 0
          ? 'Le texte de la réunion a changé depuis vos choix : régénérez de nouveau.'
          : `${plural(n, 'section demande', 'sections demandent')} votre choix avant la régénération : ${result.conflicts.map((x) => `« ${titleOf(x.key)} »`).join(', ')}.`,
        { rev: existing.rev, sections: result.conflicts.map((x) => ({ key: x.key, title: titleOf(x.key), mine: x.mine, theirs: x.theirs, base: x.base })) },
      );
    }
    const out: MinutesSection[] = [];
    for (const sec of result.sections) {
      const conflict = result.conflicts.find((x) => x.key === sec.key);
      if (!conflict) {
        out.push(sec);
        continue;
      }
      const r = byKey.get(sec.key)!;
      if (r.choice === 'remove') {
        if (conflict.theirs !== null) throw new PosError('VALIDATION', `« Retirer » ne vaut que pour une section que la réunion ne produit plus (« ${sec.title} »).`);
        continue;
      }
      if (r.choice === 'theirs' && conflict.theirs === null) throw new PosError('VALIDATION', `La réunion ne produit plus la section « ${sec.title} » : gardez-la ou retirez-la.`);
      if (r.choice === 'text' && r.body === undefined) throw new PosError('VALIDATION', `Écrivez le texte de la section « ${sec.title} ».`);
      const text = r.choice === 'mine' ? conflict.mine : r.choice === 'theirs' ? conflict.theirs! : r.body!;
      out.push({ ...sec, body: r.choice === 'text' ? text.replace(/\s+$/u, '') : text });
    }
    return out;
  }

  /** Écrit le brouillon (création ou nouvelle révision) avec sa base de génération, dans la transaction appelante. */
  private writeGeneratedMinutes(c: MeetingContext, existing: MinutesDraft | null, meetingType: MeetingTypeConfig, sections: MinutesSection[], generated: MinutesSection[], fingerprint: string): MinutesDraft {
    const meetingId = c.meeting.id;
    const now = this.s.now();
    if (existing) {
      this.rememberMinutesBase(meetingId, existing.rev, existing.sections);
      this.s.db.run(
        'UPDATE meeting_minutes_drafts SET meeting_type = ?, sections = ?, generated_sections = ?, generated_at = ?, updated_at = ?, updated_by = ?, source_fingerprint = ?, rev = rev + 1 WHERE meeting_id = ?',
        meetingType.key,
        JSON.stringify(sections),
        JSON.stringify(generated),
        now,
        now,
        this.s.actor.name,
        fingerprint,
        meetingId,
      );
    } else {
      this.s.db.run(
        'INSERT INTO meeting_minutes_drafts (meeting_id, meeting_type, sections, generated_sections, generated_at, updated_at, updated_by, source_fingerprint, rev) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
        meetingId,
        meetingType.key,
        JSON.stringify(sections),
        JSON.stringify(generated),
        now,
        now,
        this.s.actor.name,
        fingerprint,
      );
    }
    const draft = this.draft(meetingId)!;
    this.rememberMinutesBase(meetingId, draft.rev, draft.sections);
    return draft;
  }

  /** Journal de la génération : libellé d'avant, ou bilan chiffré de la régénération fusionnée (mêmes mots à l'origine et au rejeu). */
  private recordGeneration(c: MeetingContext, meetingType: MeetingTypeConfig, how: string, regeneration: MinutesRegeneration | null): void {
    if (!regeneration) {
      this.record(c, 'minutes_generated', `Brouillon du compte rendu généré (${meetingType.label})${how}`);
      return;
    }
    const kept = regeneration.kept.length + regeneration.merged.length;
    const taken = regeneration.taken.length + regeneration.added.length;
    const removed = regeneration.removed.length;
    const parts: string[] = [];
    if (kept > 0) parts.push(plural(kept, 'correction gardée', 'corrections gardées'));
    if (taken > 0) parts.push(plural(taken, 'section reprise', 'sections reprises'));
    if (removed > 0) parts.push(plural(removed, 'section retirée', 'sections retirées'));
    if (parts.length === 0) parts.push('aucun changement');
    this.record(c, 'minutes_generated', `Brouillon régénéré (${meetingType.label}) : ${parts.join(', ')}${how}`, { kept, taken, added: regeneration.added.length, removed });
  }

  /**
   * Rejeu d'une génération transportée (r1-regen) : texte retenu et base posés **tels quels** quand la révision concorde
   * (`expectedRev`, absente : aucun brouillon à l'origine) ; brouillon portant déjà ce texte : effet tenu ; sinon `CONFLICT`.
   * Jamais une nouvelle fusion ni une nouvelle génération. Le journal reproduit celui de l'origine (bilan recalculé des
   * textes transportés, par la même règle de classement).
   */
  private replayGeneratedMinutes(
    c: MeetingContext,
    params: MinutesGenerateParams,
    meetingType: MeetingTypeConfig,
    fingerprint: string,
    existing: MinutesDraft | null,
    how: string,
    mode: MinutesMode,
    spoken: boolean,
  ): MinutesDraft {
    const sections = params.mergedSections!.map((x) => ({ ...x }));
    const generated = (params.generatedSections ?? params.mergedSections!).map((x) => ({ ...x }));
    const concordant = existing ? existing.rev === params.expectedRev : params.expectedRev === undefined;
    if (!concordant) {
      if (existing && JSON.stringify(existing.sections) === JSON.stringify(sections)) {
        // Effet déjà tenu : l'événement écrit à l'origine est reproduit ici (comme `saveMinutesDraft`).
        this.recordGeneration(c, meetingType, how, null);
        return existing;
      }
      throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { rev: existing?.rev ?? null, expectedRev: params.expectedRev ?? null });
    }
    const base = existing ? this.generatedBase(c.meeting.id) : null;
    const regeneration = existing && base ? regenerationOf(existing.sections, generated, sections) : null;
    this.writeDraftedChoice(c.meeting.id, mode, spoken, sections, generated);
    const draft = this.writeGeneratedMinutes(c, existing, meetingType, sections, generated, fingerprint);
    this.recordGeneration(c, meetingType, how, regeneration);
    return withRegeneration(draft, regeneration);
  }

  /**
   * Enregistre le brouillon partagé (R-48, lot L4.6, décision MA48-9) :
   * - `rev` concordante : pose directe, comportement historique (`rev` reste le contrôle optimiste) ;
   * - `rev` dépassée : fusion à trois points **par section** (`mergeMinutesSections`, `node-diff3`) entre le
   *   texte mémorisé à `baseRev` — la révision lue au début de l'édition, `rev` à défaut —, les sections
   *   proposées et le brouillon courant. Base introuvable ou recouvrement dans une même section :
   *   `CONFLICT` + rechargement, jamais d'écrasement silencieux ;
   * - l'opération transporte le texte retenu : `mergedSections` est écrit dans les paramètres validés
   *   avant la capture de la transaction (avec `rev`/`baseRev` ré-ancrés sur la révision fusionnée), et le
   *   rejeu le pose tel quel — `CONFLICT` si la révision a divergé entre-temps — **jamais une nouvelle
   *   fusion**. `mergedSections` présent : corps posés tels quels (forme du rejeu), sans refusionner.
   */
  saveMinutesDraft(params: {
    meetingId: string;
    rev: number;
    baseRev?: number | undefined;
    sections: { key: string; body: string }[];
    mergedSections?: { key: string; body: string }[] | undefined;
  }): MinutesDraft {
    return this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertContentWritable(c);
      const draft = this.draft(params.meetingId);
      if (!draft) throw new PosError('NOT_FOUND', 'Aucun brouillon de compte rendu : générez-le d’abord.');
      // Corps proposés : le texte fusionné transporté par l'opération (`mergedSections`) sinon l'édition.
      const bodies = new Map((params.mergedSections ?? params.sections).map((s) => [s.key, s.body]));
      const absent = [...bodies.keys()].filter((k) => !draft.sections.some((s) => s.key === k));
      // Section réservée des sondages (chantier SONDAGES-REUNIONS, accord SR-D1) : absente du brouillon, elle n'est admise
      // qu'à révision concordante, et ajoutée alors en fin de brouillon ; sinon refus `CONFLICT` — ni la fusion ni un rejeu
      // à révision divergente ne l'ajoutent jamais.
      const addSurveys = absent.includes(SURVEYS_SECTION_KEY);
      const unknown = absent.filter((k) => k !== SURVEYS_SECTION_KEY);
      if (unknown.length) throw new PosError('VALIDATION', `Section inconnue : ${unknown.join(', ')}.`);
      // Relance 1 (SR-D9) : proposée vide alors qu'elle est absente, il n'y a rien à ajouter — effet déjà tenu, pas un `CONFLICT`.
      if (addSurveys && draft.rev !== params.rev && bodies.get(SURVEYS_SECTION_KEY)!.trim() !== '') {
        throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: draft.rev, expectedRev: params.rev });
      }
      // Relance 1 (SR-D9) : vider la section « Sondages » la retire. Au rejeu, le texte retenu par l'origine ne la porte plus :
      // elle n'est retirée ici que si l'édition d'origine la proposait vide (geste explicite, jamais déduit d'une simple absence).
      const surveysEmptiedAtOrigin =
        this.s.callInfo().replayed && params.mergedSections !== undefined && !bodies.has(SURVEYS_SECTION_KEY) && params.sections.some((s) => s.key === SURVEYS_SECTION_KEY && s.body.trim() === '');
      const keepsSurveys = (s: MinutesSection): boolean => s.key !== SURVEYS_SECTION_KEY || (s.body.trim() !== '' && !surveysEmptiedAtOrigin);
      let sections: MinutesSection[];
      let merged: { baseRev: number; ontoRev: number } | null = null;
      if (draft.rev === params.rev) {
        sections = draft.sections.map((s) => (bodies.has(s.key) ? { ...s, body: bodies.get(s.key)!.replace(/\s+$/u, '') } : s));
        if (addSurveys) sections.push({ key: SURVEYS_SECTION_KEY, kind: 'free', title: SURVEYS_SECTION_TITLE, body: bodies.get(SURVEYS_SECTION_KEY)!.replace(/\s+$/u, '') });
      } else if (this.s.callInfo().replayed) {
        // Rejeu : jamais une nouvelle fusion — le texte transporté se pose tel quel quand la révision
        // concorde ; divergée, il ne s'applique que si le brouillon porte déjà ce contenu (même effet
        // obtenu autrement), sinon `CONFLICT` — présenté au poste, jamais d'écrasement silencieux.
        const replayed = draft.sections.map((s) => (bodies.has(s.key) ? { ...s, body: bodies.get(s.key)!.replace(/\s+$/u, '') } : s)).filter(keepsSurveys);
        if (JSON.stringify(replayed) !== JSON.stringify(draft.sections)) {
          throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: draft.rev, expectedRev: params.rev });
        }
        // Contenu déjà présent : l'effet de l'opération est tenu ; l'événement d'historique écrit à
        // l'origine est reproduit ici (données de la fusion portées par les paramètres ré-ancrés).
        this.record(
          c,
          'minutes_edited',
          params.baseRev === undefined ? 'Brouillon du compte rendu corrigé' : `Brouillon du compte rendu corrigé (éditions simultanées fusionnées depuis la révision ${params.baseRev})`,
          params.baseRev === undefined ? {} : { baseRev: params.baseRev, mergedOntoRev: params.rev },
        );
        return draft;
      } else {
        const baseRev = params.baseRev ?? params.rev;
        const base = this.minutesBaseAt(params.meetingId, baseRev);
        if (!base) {
          throw new PosError('CONFLICT', 'Le brouillon a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: draft.rev, expectedRev: params.rev, baseRev });
        }
        const baseBody = new Map(base.map((s) => [s.key, s.body]));
        const result = mergeMinutesSections(
          draft.sections.map((s) => ({ key: s.key, body: baseBody.get(s.key) ?? s.body })),
          draft.sections.map((s) => ({ key: s.key, body: (bodies.get(s.key) ?? baseBody.get(s.key) ?? s.body).replace(/\s+$/u, '') })),
          draft.sections.map((s) => ({ key: s.key, body: s.body })),
        );
        if ('conflict' in result) {
          throw new PosError('CONFLICT', `Le brouillon a été modifié entre-temps sur la même partie (section « ${result.conflict.section} »). Rechargez-le puis recommencez.`, {
            currentRev: draft.rev,
            expectedRev: params.rev,
            baseRev,
            section: result.conflict.section,
          });
        }
        const mergedBody = new Map(result.text.map((s) => [s.key, s.body]));
        sections = draft.sections.map((s) => ({ ...s, body: mergedBody.get(s.key) ?? s.body }));
        merged = { baseRev, ontoRev: draft.rev };
      }
      sections = sections.filter(keepsSurveys);
      if (JSON.stringify(sections) === JSON.stringify(draft.sections)) return draft;
      this.rememberMinutesBase(params.meetingId, draft.rev, draft.sections);
      this.s.db.run(
        'UPDATE meeting_minutes_drafts SET sections = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE meeting_id = ?',
        JSON.stringify(sections),
        this.s.now(),
        this.s.actor.name,
        params.meetingId,
      );
      const saved = this.draft(params.meetingId)!;
      this.rememberMinutesBase(params.meetingId, saved.rev, saved.sections);
      // Texte retenu transporté par l'opération (posé tel quel au rejeu, jamais refusionné) ; `rev` et
      // `baseRev` ré-ancrés sur la révision fusionnée pour que les postes à cette révision posent aussi.
      params.mergedSections = saved.sections.map((s) => ({ key: s.key, body: s.body }));
      if (merged) {
        params.baseRev = merged.baseRev;
        params.rev = merged.ontoRev;
      }
      // Libellé et données de l'événement déterministes (revue CTRL nº9, M110-1) : à l'origine ils viennent de la
      // fusion faite ici ; au rejeu nominal (première branche), des paramètres ré-ancrés transportés par
      // l'opération — le journal de chaque poste écrit le même événement que celui de l'origine.
      const mergeInfo = merged ?? (this.s.callInfo().replayed && params.baseRev !== undefined ? { baseRev: params.baseRev, ontoRev: params.rev } : null);
      this.record(
        c,
        'minutes_edited',
        mergeInfo ? `Brouillon du compte rendu corrigé (éditions simultanées fusionnées depuis la révision ${mergeInfo.baseRev})` : 'Brouillon du compte rendu corrigé',
        mergeInfo ? { baseRev: mergeInfo.baseRev, mergedOntoRev: mergeInfo.ontoRev } : {},
      );
      return saved;
    });
  }

  /**
   * Point de contrôle unique de la publication d'un compte rendu. Aujourd'hui (mode local individuel,
   * UC-36 non réalisé), tout utilisateur de l'espace peut publier. Proposition à la coordination :
   * une permission `minutes.publish` vérifiée ici par le contrôle des droits du noyau.
   */
  private assertCanPublish(c: MeetingContext): void {
    this.assertContentWritable(c);
  }

  publishMinutes(meetingId: string, reason?: string | undefined): MinutesVersion {
    return this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertCanPublish(c);
      const draft = this.draft(meetingId);
      if (!draft) throw new PosError('NOT_FOUND', 'Aucun brouillon de compte rendu : générez-le d’abord.');
      if (this.draftSourceChanged(c, draft)) {
        throw new PosError('CONFLICT', 'Les données de la réunion ont changé depuis la génération du brouillon : régénérez le compte rendu avant de le publier.', {
          reason: 'minutes_source_changed',
        });
      }
      const versions = this.versions(meetingId);
      const last = versions.at(-1);
      const motive = reason?.trim() || null;
      if (last && !motive) {
        throw new PosError('VALIDATION', 'Indiquez le motif de la correction : une nouvelle version sera publiée.', [{ path: 'reason', message: 'Motif de correction obligatoire.' }]);
      }
      if (last && JSON.stringify(last.sections) === JSON.stringify(draft.sections)) {
        throw new PosError('VALIDATION', `Le brouillon est identique à la version ${last.version} déjà publiée.`);
      }
      const id = this.s.newEntityId();
      const version = (last?.version ?? 0) + 1;
      // Mandat D-288, anon-v2 : la version publiée recopie les intervenants gardés avec le brouillon (export anonymisé).
      const speakers = this.s.db.get<{ speakers: string | null }>('SELECT speakers FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId)?.speakers ?? null;
      // Mandat D-288, suites-cr (D-310 Q8) : à la version 1, l'état du jour des sections « éléments » est relevé du texte de la
      // dernière génération (brouillon répliqué, jamais recalculé au rejeu ; le brouillon est à jour : contrôle ci-dessus).
      const daySections = version === 1 ? this.dayItemsOfDraft(meetingId, draft) : null;
      // Relance 3 : les trous de la reconstitution sont relevés avec le texte (l'encadré ne les recalcule plus après la V1).
      const dayItems = daySections ? JSON.stringify({ sections: daySections, gaps: this.rebuiltAtMeetingDay(c)?.gaps ?? [] }) : null;
      const publishedAt = this.s.now();
      this.s.db.run(
        'INSERT INTO meeting_minutes (id, meeting_id, version, meeting_type, sections, published_at, published_by, reason, checksum, speakers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        meetingId,
        version,
        draft.meetingType,
        JSON.stringify(draft.sections),
        publishedAt,
        this.s.actor.name,
        motive,
        checksumOf(draft.sections),
        speakers,
      );
      if (dayItems) this.keepDayItems(c, meetingId, dayItems, publishedAt);
      this.record(c, 'minutes_published', `Compte rendu publié (version ${version})${motive ? ` — ${motive}` : ''}`, { version, minutesId: id });
      return toVersion(this.s.db.get<MinutesRow>('SELECT * FROM meeting_minutes WHERE id = ?', id)!);
    });
  }

  /**
   * Mandat D-288, suites-cr (D-310 Q8) : pose l'état gardé par le compte rendu, puis relève à nouveau l'empreinte du brouillon
   * (à jour) : l'état gardé remplace l'état actuel dans la source, sans quoi le brouillon serait aussitôt dit « modifié ».
   */
  private keepDayItems(c: MeetingContext, meetingId: string, dayItems: string, at: string): void {
    this.s.db.run('UPDATE meeting_minutes_drafts SET day_items = ?, day_items_at = ? WHERE meeting_id = ?', dayItems, at, meetingId);
    if (!this.draft(meetingId)?.sourceFingerprint) return;
    const input = this.minutesInput(c, this.meetingTypeFor(c), this.details(meetingId)?.general_notes ?? '');
    this.s.db.run('UPDATE meeting_minutes_drafts SET source_fingerprint = ? WHERE meeting_id = ?', fingerprintMinutesSource(input, sha256), meetingId);
  }

  /**
   * Sections « éléments » du brouillon telles que générées (texte de la dernière génération, sinon texte du brouillon pour un
   * brouillon ancien), en JSON `[{ key, body }]` ; `null` si le type de réunion n'en a pas.
   */
  private dayItemsOfDraft(meetingId: string, draft: MinutesDraft): { key: string; body: string }[] | null {
    const generated = this.generatedBase(meetingId) ?? draft.sections;
    const items = generated.filter((x) => x.kind === 'items').map((x) => ({ key: x.key, body: x.body }));
    return items.length ? items : null;
  }

  /* ------------------------------------------------------------ Invités et copies (R-48, lot L4) */

  /**
   * Document de la réunion pour un invité (`MeetingGuestPorts.guestDocument`, L4.3) : construit par
   * `buildGuestDocument` (noyau, déterministe) — intitulés neutres des points repris d'un élément, compte
   * rendu et brouillon tels quels, métadonnées seules des pièces jointes. `null` si l'identifiant n'est pas
   * une réunion (inconnue, objet d'un autre trait, supprimée) — jamais d'erreur au port.
   */
  guestDocument(meetingId: string): GuestMeetingDocument | null {
    let c: MeetingContext;
    try {
      c = this.context(meetingId);
    } catch (e) {
      if (PosError.is(e)) return null;
      throw e;
    }
    const details = this.details(meetingId);
    const draft = this.draft(meetingId);
    return buildGuestDocument({
      method: c.def,
      meeting: c.meeting,
      projectName: c.project.name,
      meetingTypeLabel: meetingTypeOf(c.config.config, details?.meeting_type).label,
      category: c.category,
      date: meetingDate(c.def, c.meeting),
      generalNotes: details?.general_notes ?? '',
      agenda: this.agenda(meetingId),
      participants: this.participants(meetingId),
      attachments: this.attachments(meetingId),
      produced: this.produced(c),
      // Q-1 : la copie d'un invité ne porte jamais de transcription — un brouillon qui reprend du texte parlé ou un résumé
      // n'est pas remis (les versions publiées le sont, inchangées). Même règle pour la section « Sondages » (réponse du
      // propriétaire, D-272 : « Rien avant la publication ») : tant qu'elle porte un texte, le brouillon n'est pas remis.
      minutesDraft: draft && this.draftWithheldFromGuest(meetingId, draft) ? null : draft,
      minutesVersions: this.versions(meetingId),
      computedAt: this.s.now(),
    });
  }

  private draftWithheldFromGuest(meetingId: string, draft: MinutesDraft): boolean {
    if (this.choiceRow(meetingId)?.drafted_spoken === 1) return true;
    return draft.sections.some((x) => (x.key === SPOKEN_SECTION_KEY || x.key === AI_SUMMARY_SECTION_KEY || x.key === SURVEYS_SECTION_KEY) && x.body.trim() !== '');
  }

  /**
   * Copies de réunion reçues par ce poste (R-48, lot L4.5) : lignes `sync_copy_documents` de genre `meeting`,
   * table propre au poste écrite par la synchronisation seule (L2-f). Chaque document stocké est relu et
   * validé par le contrat (`guestMeetingDocumentSchema`) ; une ligne illisible ou qui ne s'accorde pas à sa
   * clé rend `doc: null` — signalée dans la liste, refusée à l'ouverture (`INTERNAL` : donnée corrompue, jamais
   * une absence silencieuse ; revue du 2026-10-14 zone 2 m4 : les copies saines restent lisibles). Sans la table
   * (espace sans module `sync`) : aucune copie.
   */
  private guestCopies(): { id: string; doc: GuestMeetingDocument | null }[] {
    if (!this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'sync_copy_documents'`)) return [];
    // Attribution des copies (revue CTRL nº9, M109-1) : le point les remet au compte titulaire du jeton du nœud
    // (`token_account`). Si un autre compte de l'espace est choisi sur ce poste, ces copies ne sont pas les siennes ;
    // tant qu'aucun compte n'y est choisi (auteur = profil du poste), elles restent listées.
    const holder = this.s.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'token_account'`);
    const holderId = holder ? ((JSON.parse(holder.value) as { id?: string } | null)?.id ?? null) : null;
    if (holderId !== null && holderId !== this.s.actor.id && this.s.db.get<{ x: number }>('SELECT 1 AS x FROM access_accounts WHERE id = ?', this.s.actor.id)) return [];
    return this.s.db.all<{ id: string; document: string }>(`SELECT id, document FROM sync_copy_documents WHERE kind = 'meeting' ORDER BY id`).map((row) => {
      try {
        const doc = guestMeetingDocumentSchema.parse(JSON.parse(row.document));
        return { id: row.id, doc: doc.meetingId === row.id ? doc : null };
      } catch {
        return { id: row.id, doc: null };
      }
    });
  }

  /**
   * « Réunions où je suis invité » (R-48, L4.5) : les copies de réunion remises à ce poste, résumées.
   * `from`/`to` bornent la date de la réunion (une réunion sans date ne répond à aucune borne) ; ordre
   * déterministe : date puis identifiant (les réunions sans date d'abord, comme `list`) ; `limit` borne.
   */
  listInvited(params: { from?: string | undefined; to?: string | undefined; limit?: number | undefined }): GuestMeetingSummary[] {
    const summaries = this.guestCopies().map(({ id, doc }): GuestMeetingSummary => {
      // Copie illisible : signalée (titre explicite), jamais masquée ni masquant les autres (revue zone 2 m4).
      if (doc === null) {
        return { meetingId: id, projectId: '', projectName: '', title: 'Copie de réunion illisible sur ce poste', date: null, meetingTypeLabel: '', category: null, minutesVersion: null, computedAt: this.s.now(), unreadable: true };
      }
      return {
        meetingId: doc.meetingId,
        projectId: doc.projectId,
        projectName: doc.projectName,
        title: doc.title,
        date: doc.date,
        meetingTypeLabel: doc.meetingTypeLabel,
        category: doc.category,
        minutesVersion: doc.minutesVersions.at(-1)?.version ?? null,
        computedAt: doc.computedAt,
      };
    });
    const filtered = summaries.filter((s) => (!params.from || (s.date !== null && s.date >= params.from)) && (!params.to || (s.date !== null && s.date <= params.to)));
    filtered.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.meetingId.localeCompare(b.meetingId));
    return params.limit === undefined ? filtered : filtered.slice(0, params.limit);
  }

  /**
   * Copie de lecture d'une réunion invitée (L4.5) : le document reçu tel que stocké, validé à la lecture ;
   * `NOT_FOUND` quand aucune copie de cette réunion n'est remise à ce poste.
   */
  getGuestCopy(meetingId: string): GuestMeetingDocument {
    const found = this.guestCopies().find((c) => c.id === meetingId);
    if (!found) throw new PosError('NOT_FOUND', 'Aucune copie de cette réunion n’est remise à ce poste.', { meetingId });
    if (found.doc === null) throw new PosError('INTERNAL', `Une copie de réunion reçue est illisible sur ce poste (${meetingId}).`, { meetingId });
    return found.doc;
  }
}

/**
 * Mandat D-288, rd-4g : passages d'une transcription partielle suivis de la phrase qui le dit (`partialSpokenSentence`), placée à
 * la fin du texte reçu ; une transcription complète est rendue telle quelle.
 */
function partialSource(t: SpokenTranscript): SpokenTranscript['segments'] {
  if (t.partialUntilMs === null || t.partialUntilMs === undefined) return t.segments;
  const at = Math.max(t.partialUntilMs, t.segments.reduce((m, x) => Math.max(m, x.endMs), 0));
  return [...t.segments, { startMs: at, endMs: at, text: partialSpokenSentence(t.partialUntilMs) }];
}
