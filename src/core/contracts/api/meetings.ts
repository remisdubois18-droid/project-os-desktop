/**
 * CONTRAT DE MODULE « meetings » — responsable : Chantier C — Réunions et décisions (UC-29, UC-30, UC-32 à UC-35).
 * Les méthodes de ce module sont préfixées par `meetings.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - une réunion EST un objet (`Item`) d'un type portant le trait `meeting` ; le module ne stocke que des
 *   compléments rattachés à son identifiant (ordre du jour, participants, notes, pièces jointes, compte rendu) ;
 * - ce qui sort d'une réunion (actions, décisions) passe par une proposition (`proposals.*`) acceptée ou rejetée
 *   explicitement par un humain ; les alertes de doublon ou de contradiction ne bloquent jamais ;
 * - ce module n'enregistre ni ne transcrit : l'audio et la transcription relèvent du module `recordings` (chantier M,
 *   décisions R-31 et R-34), affiché dans un panneau de la réunion (pré-câblage P3-3) ; aucune IA dans ce module.
 */
import { z } from 'zod';
import type { Item, Proposal, Timestamp } from '../entities';
import type { Issue } from '../errors';
import type { StateCategory } from '../method';
import { fieldValuesSchema, idSchema, noParams, revSchema, type ModuleApi } from './common';

/* ------------------------------------------------------------------ Configuration (bloc `modules.meetings`) */

/**
 * Nature d'une section de compte rendu : détermine son contenu généré.
 * - `participants` : présents, excusés, absents ;
 * - `agenda` : ordre du jour ;
 * - `facts` : faits et échanges (notes par point non incertain, notes générales) ;
 * - `validated` : décisions et actions validées (propositions acceptées) ;
 * - `pending` : propositions en attente d'examen ;
 * - `rejected` : propositions rejetées et motif ;
 * - `uncertain` : points marqués incertains ;
 * - `free` : section libre, vide à la génération.
 */
export const MINUTES_SECTION_KINDS = ['participants', 'agenda', 'facts', 'validated', 'pending', 'rejected', 'uncertain', 'free'] as const;
export type MinutesSectionKind = (typeof MINUTES_SECTION_KINDS)[number];

export interface MinutesSectionConfig {
  key: string;
  kind: MinutesSectionKind;
  title: string;
}

/** Type de réunion (UC-32) : sections de compte rendu et ordre du jour type. Distinct du type d'objet. */
export interface MeetingTypeConfig {
  key: string;
  label: string;
  description?: string | undefined;
  sections: MinutesSectionConfig[];
  /** Points proposés à la création d'une réunion de ce type. */
  agenda?: string[] | undefined;
}

export interface MeetingsConfig {
  /** Au moins un type ; le premier est le type par défaut. */
  meetingTypes: MeetingTypeConfig[];
}

export interface MeetingsConfigState {
  config: MeetingsConfig;
  /** `default` : bloc absent (ou invalide, voir `issues`) → configuration par défaut documentée. */
  source: 'default' | 'method';
  issues: Issue[];
}

/* ------------------------------------------------------------------ Entités du module */

export const ATTENDANCES = ['unknown', 'present', 'excused', 'absent'] as const;
export type Attendance = (typeof ATTENDANCES)[number];

export interface AgendaPoint {
  id: string;
  meetingId: string;
  position: number;
  title: string;
  /** Objet du projet traité par ce point (facultatif). */
  itemId: string | null;
  notes: string;
  /** Point incertain : à confirmer, repris dans la section dédiée du compte rendu. */
  uncertain: boolean;
  updatedAt: Timestamp;
  updatedBy: string;
}

export interface Participant {
  id: string;
  meetingId: string;
  name: string;
  role: string | null;
  attendance: Attendance;
  position: number;
}

export interface Attachment {
  id: string;
  meetingId: string;
  fileName: string;
  /** Chemin relatif au dossier de l'espace (`files/meetings/…`). */
  relativePath: string;
  /** Chemin absolu, pour `shell.openPath`. */
  absolutePath: string;
  size: number;
  sha256: string;
  addedAt: Timestamp;
  addedBy: string;
}

export const ALERT_KINDS = ['duplicate_item', 'duplicate_proposal', 'already_decided'] as const;
export type ProposalAlertKind = (typeof ALERT_KINDS)[number];

/** Alerte non bloquante à arbitrer par un humain (UC-34). */
export interface ProposalAlert {
  kind: ProposalAlertKind;
  message: string;
  /** Objet ou proposition ressemblant. */
  targetId: string;
  targetRef: string | null;
  targetTitle: string;
  /** Similarité entre 0 et 1. */
  score: number;
}

export interface MeetingProposal {
  proposal: Proposal;
  /** Point de l'ordre du jour d'où vient la proposition. */
  agendaId: string | null;
  alerts: ProposalAlert[];
  /** Objet créé à l'acceptation (même référence partout). */
  resultItem: Item | null;
}

export interface MinutesSection {
  key: string;
  kind: MinutesSectionKind;
  title: string;
  body: string;
}

export interface MinutesDraft {
  meetingId: string;
  meetingType: string;
  sections: MinutesSection[];
  generatedAt: Timestamp;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

/** Version publiée du compte rendu : figée (modification refusée par la base). */
export interface MinutesVersion {
  id: string;
  meetingId: string;
  version: number;
  meetingType: string;
  sections: MinutesSection[];
  publishedAt: Timestamp;
  publishedBy: string;
  /** Motif de correction (obligatoire à partir de la version 2). */
  reason: string | null;
  checksum: string;
}

export interface MeetingSummary {
  item: Item;
  meetingType: string;
  meetingTypeLabel: string;
  date: string | null;
  category: StateCategory | null;
  agendaCount: number;
  pendingProposals: number;
  minutesVersion: number | null;
}

export interface MeetingDetail {
  meeting: Item;
  meetingType: MeetingTypeConfig;
  date: string | null;
  category: StateCategory | null;
  generalNotes: string;
  /** Ce qui reste modifiable selon l'état de la réunion. */
  editable: { agenda: boolean; content: boolean };
  agenda: AgendaPoint[];
  participants: Participant[];
  attachments: Attachment[];
  proposals: MeetingProposal[];
  /** Objets produits par la réunion (liens `produced_by`). */
  produced: Item[];
  minutesDraft: MinutesDraft | null;
  minutesVersions: MinutesVersion[];
}

export const PREPARATION_SECTION_KEYS = [
  'overdue',
  'due_soon',
  'open_actions',
  'decisions_pending',
  'proposals_pending',
  'previous_outputs',
  'since_previous',
] as const;
export type PreparationSectionKey = (typeof PREPARATION_SECTION_KEYS)[number];

export interface PreparationEntry {
  itemId: string | null;
  proposalId: string | null;
  ref: string | null;
  title: string;
  detail: string;
  /** Déjà traité par un point de l'ordre du jour. */
  inAgenda: boolean;
}

export interface PreparationSection {
  key: PreparationSectionKey;
  title: string;
  entries: PreparationEntry[];
}

/** Dossier de préparation calculé à partir des données réelles du projet (UC-29). */
export interface Preparation {
  referenceDate: string;
  previousMeeting: { id: string; ref: string; title: string; date: string | null } | null;
  sections: PreparationSection[];
}

/* ------------------------------------------------------------------ Paramètres */

const text = (max: number) => z.string().trim().max(max);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');

export const meetingsParams = {
  /** Configuration effective des réunions pour la méthode du projet. */
  'meetings.config': z.strictObject({ projectId: idSchema }),
  /** Valide un bloc `modules.meetings` (Studio, import). */
  'meetings.validateConfig': z.strictObject({ block: z.unknown() }),
  /** Exemples génériques de types de réunion (pilotage, point d'équipe, atelier), à copier et adapter. N'écrit rien. */
  'meetings.examples': noParams,

  'meetings.list': z.strictObject({ projectId: idSchema }),
  'meetings.get': z.strictObject({ meetingId: idSchema }),
  /** Planifie une réunion : crée l'objet réunion et ses compléments. */
  'meetings.schedule': z.strictObject({
    projectId: idSchema,
    /** Type d'objet (trait `meeting`) ; par défaut le premier de la méthode. */
    typeKey: z.string().min(1).optional(),
    title: text(500).min(1),
    date: isoDate.optional(),
    meetingType: z.string().min(1).max(64).optional(),
    fields: fieldValuesSchema.optional(),
  }),
  'meetings.setMeetingType': z.strictObject({ meetingId: idSchema, meetingType: z.string().min(1).max(64) }),
  'meetings.updateNotes': z.strictObject({ meetingId: idSchema, generalNotes: text(100_000) }),

  'meetings.preparation': z.strictObject({ meetingId: idSchema }),
  'meetings.addAgendaPoint': z.strictObject({
    meetingId: idSchema,
    title: text(500).optional(),
    itemId: idSchema.optional(),
  }),
  'meetings.updateAgendaPoint': z.strictObject({
    id: idSchema,
    title: text(500).min(1).optional(),
    notes: text(100_000).optional(),
    uncertain: z.boolean().optional(),
  }),
  'meetings.moveAgendaPoint': z.strictObject({ id: idSchema, direction: z.enum(['up', 'down']) }),
  'meetings.removeAgendaPoint': z.strictObject({ id: idSchema }),

  'meetings.addParticipant': z.strictObject({
    meetingId: idSchema,
    name: text(200).min(1),
    role: text(200).optional(),
    attendance: z.enum(ATTENDANCES).optional(),
  }),
  'meetings.updateParticipant': z.strictObject({
    id: idSchema,
    name: text(200).min(1).optional(),
    role: text(200).nullable().optional(),
    attendance: z.enum(ATTENDANCES).optional(),
  }),
  'meetings.removeParticipant': z.strictObject({ id: idSchema }),

  /** Copie un fichier du poste dans l'espace (`files/meetings/<réunion>/`). */
  'meetings.addAttachment': z.strictObject({ meetingId: idSchema, sourcePath: z.string().min(1).max(4096) }),
  'meetings.removeAttachment': z.strictObject({ id: idSchema }),

  /** Alertes de doublon / contradiction pour un titre, sans rien écrire (saisie en cours). */
  'meetings.checkProposal': z.strictObject({
    meetingId: idSchema,
    targetTypeKey: z.string().min(1),
    title: text(500).min(1),
  }),
  /** Proposition issue d'une note de réunion : source = la réunion, extrait = la note. */
  'meetings.createProposal': z.strictObject({
    meetingId: idSchema,
    agendaId: idSchema.optional(),
    targetTypeKey: z.string().min(1),
    title: text(500).min(1),
    fields: fieldValuesSchema.optional(),
    excerpt: text(10_000).optional(),
  }),
  /** Acceptation humaine, avec modification facultative (UC-33). */
  'meetings.acceptProposal': z.strictObject({
    id: idSchema,
    overrides: z.strictObject({ title: text(500).min(1).optional(), fields: fieldValuesSchema.optional() }).optional(),
    note: text(2000).optional(),
  }),
  /** Rejet humain : motif obligatoire. */
  'meetings.rejectProposal': z.strictObject({ id: idSchema, reason: text(2000).min(1, 'Le motif du rejet est obligatoire.') }),

  /** (Re)génère le brouillon du compte rendu à partir des données de la réunion. */
  'meetings.generateMinutes': z.strictObject({ meetingId: idSchema }),
  'meetings.saveMinutesDraft': z.strictObject({
    meetingId: idSchema,
    rev: revSchema,
    sections: z.array(z.strictObject({ key: z.string().min(1).max(64), body: z.string().max(200_000) })).max(50),
  }),
  /** Publie le brouillon comme nouvelle version figée ; `reason` obligatoire pour une correction. */
  'meetings.publishMinutes': z.strictObject({ meetingId: idSchema, reason: text(2000).optional() }),
} as const;

export interface MeetingsResults {
  'meetings.config': MeetingsConfigState;
  'meetings.validateConfig': { issues: Issue[] };
  'meetings.examples': MeetingsConfig;
  'meetings.list': MeetingSummary[];
  'meetings.get': MeetingDetail;
  'meetings.schedule': MeetingDetail;
  'meetings.setMeetingType': MeetingDetail;
  'meetings.updateNotes': MeetingDetail;
  'meetings.preparation': Preparation;
  'meetings.addAgendaPoint': AgendaPoint;
  'meetings.updateAgendaPoint': AgendaPoint;
  'meetings.moveAgendaPoint': AgendaPoint[];
  'meetings.removeAgendaPoint': null;
  'meetings.addParticipant': Participant;
  'meetings.updateParticipant': Participant;
  'meetings.removeParticipant': null;
  'meetings.addAttachment': Attachment;
  'meetings.removeAttachment': null;
  'meetings.checkProposal': ProposalAlert[];
  'meetings.createProposal': MeetingProposal;
  'meetings.acceptProposal': { proposal: Proposal; item: Item };
  'meetings.rejectProposal': Proposal;
  'meetings.generateMinutes': MinutesDraft;
  'meetings.saveMinutesDraft': MinutesDraft;
  'meetings.publishMinutes': MinutesVersion;
}

export type MeetingsApi = ModuleApi<typeof meetingsParams, MeetingsResults>;
