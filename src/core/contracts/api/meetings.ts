/**
 * CONTRAT DE MODULE « meetings » — responsable : Chantier C — Réunions et décisions (UC-29, UC-30, UC-32 à UC-35) ; chantier
 * clos : pendant la mission 4 de K (R-48), responsable **K** (registre CH-49 ; partie R-48 en fin de fichier).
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
import type { AwaitedState } from './documents-versions';
import { z } from 'zod';
import type { Item, Proposal, Timestamp } from '../entities';
import type { Issue } from '../errors';
import type { StateCategory } from '../method';
import { fileRefSchema } from '../capture';
import { fieldValuesSchema, idSchema, jsonDocumentSchema, METHOD_DEFINITION_MAX_BYTES, noParams, revSchema, type ModuleApi } from './common';
import type { CollectionGap } from './recordings';
import type { AttachmentRefusal } from '../../domain/team-files';
import { RICH_LINK_MAX, safeRichLink, type SafeRichLink } from '../../domain/rich-text-links';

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
 * - `free` : section libre, vide à la génération ;
 * - `items` : objets du projet d'un type donné reliés à la réunion (options `items` de la section).
 */
/** Mandat D-288, r1-regen (ajout) : bornes du texte transporté par `meetings.generateMinutes` (tenues aussi à l'origine). */
export const MINUTES_SECTION_BODY_MAX = 200_000;
export const MINUTES_MAX_SECTIONS = 60;
export const MINUTES_SECTION_KINDS = ['participants', 'agenda', 'facts', 'validated', 'pending', 'rejected', 'uncertain', 'free', 'items'] as const;
export type MinutesSectionKind = (typeof MINUTES_SECTION_KINDS)[number];

/** Options d'une section `items` : type d'objet visé, états retenus (tous si absent), genre de lien lu. */
export interface MinutesItemsOptions {
  typeKey: string;
  states?: string[] | undefined;
  /** Genre de lien réunion → objet ; `meetings.agenda_item` (objets de l'ordre du jour) si absent. */
  linkKind?: string | undefined;
  /** Champs du type affichés, avec leur libellé, dans la ligne de l'objet (ordre donné) ; absent : seuls les rôles responsable, échéance et date. */
  fields?: string[] | undefined;
}

export interface MinutesSectionConfig {
  key: string;
  kind: MinutesSectionKind;
  title: string;
  /** Obligatoire pour la nature `items`, interdit pour les autres. */
  items?: MinutesItemsOptions | undefined;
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
  /** Contrôle des présences à la fin d'une réunion (SM-20, ARB-R-30) : actif quand l'option est absente ou vaut `true`. */
  attendanceCheck?: boolean | undefined;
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

/** D-565 : but d'un point (informer, discuter, décider) et ce qu'il est devenu en séance (traité, reporté). */
export const AGENDA_PURPOSES = ['inform', 'discuss', 'decide'] as const;
export type AgendaPurpose = (typeof AGENDA_PURPOSES)[number];
export const AGENDA_OUTCOMES = ['done', 'postponed'] as const;
export type AgendaOutcome = (typeof AGENDA_OUTCOMES)[number];
export const AGENDA_DURATION_MAX = 600;

/**
 * D-566 : répétition d'une réunion. `day` : jour de travail du projet (ni fin de semaine, ni jour fermé ou férié, selon ses réglages) ;
 * `month` : le même quantième ; `month_weekday` : le même jour au même rang (« le 2e mardi »).
 * `count` compte la première réunion ; `until` : dernière date possible.
 */
export const REPEAT_UNITS = ['day', 'week', 'month', 'month_weekday'] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];
/**
 * D-680 : réunion suivante qui tombe un jour non travaillé du projet : gardée à sa date, tenue le jour de travail suivant, ou non créée.
 * Sans effet sur « chaque jour de travail », qui les évite déjà. La première réunion reste à la date choisie.
 */
export const REPEAT_OFF_DAYS = ['keep', 'next', 'skip'] as const;
export type RepeatOffDays = (typeof REPEAT_OFF_DAYS)[number];
export interface MeetingRepeat {
  unit: RepeatUnit;
  interval: number;
  count?: number | undefined;
  until?: string | undefined;
  /** Absent : `keep`. */
  offDays?: RepeatOffDays | undefined;
  /** D-1407 : le numéro écrit dans le titre avance d'une réunion à l'autre (« n°1 », « n°2 »). Absent : même titre partout. */
  numbered?: true | undefined;
}

/** D-566 : une réunion d'une série, telle que les autres la citent. */
export interface MeetingSeriesEntry {
  id: string;
  ref: string;
  date: string | null;
  category: StateCategory | null;
}
export interface MeetingSeries {
  id: string;
  unit: RepeatUnit;
  interval: number;
  /** Première date de la série : elle porte la règle d'un rythme mensuel (« le 31 », « le dernier vendredi »). */
  origin: string | null;
  /** Réunions de la série dans l'ordre des dates, celle-ci comprise ; sans celles de la corbeille. */
  meetings: MeetingSeriesEntry[];
}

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
  /** D-565 : temps prévu, en minutes ; `null` ou absent : non prévu. */
  durationMin?: number | null | undefined;
  /** D-565 : personne qui présente le point (nom libre, comme un participant). */
  presenter?: string | null | undefined;
  /** D-565 : ce qu'on attend du point. */
  purpose?: AgendaPurpose | null | undefined;
  /** D-565 : ce que le point est devenu en séance ; `null` : pas encore traité. */
  outcome?: AgendaOutcome | null | undefined;
  /** D-566 : point d'une réunion précédente dont celui-ci est la reprise. */
  carriedFrom?: string | null | undefined;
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
  /**
   * Mandat D-288, suites-cr (D-310 Q6), ajout : adresse électronique **facultative** du participant, reprise par le geste
   * « Ajouter les participants » de l'envoi du compte rendu. `null` ou absent : aucune adresse (le participant reste valable partout).
   * Donnée personnelle : jamais au journal, retirée de l'export anonymisé, jamais remise à un invité.
   */
  email?: string | null | undefined;
}

/**
 * État du fichier d'une pièce jointe au chemin déclaré sur ce poste (REP-20261009-2130-C-PJ-INDISPONIBLE) :
 * relevé sur le disque à chaque lecture, **jamais stocké** — la ligne seule ne dit pas que le
 * fichier est là (retrait manuel, dossier déplacé, projet reçu sans ses contenus).
 */
export type AttachmentFileState = 'available' | 'modified' | 'missing' | 'inaccessible';

export interface AttachmentFile {
  /** `available` : fichier ordinaire de la taille de la ligne ; `modified` : taille différente ; `missing` : rien au chemin ; `inaccessible` : chemin occupé, lien ou illisible. */
  state: AttachmentFileState;
  /** Contenu présent au magasin de ce poste (`files/.contents`) : le fichier peut être rétabli sans réseau. */
  restorable: boolean;
  /** D-538 : pièce reçue de l'équipe avant son fichier, ou dont le fichier ne se pose pas ici. Jamais rétablissable alors. */
  awaited?: AwaitedState;
  refused?: AttachmentRefusal;
  /** Motif lisible pour `inaccessible`, sinon `null`. */
  detail: string | null;
}

export interface Attachment {
  id: string;
  meetingId: string;
  fileName: string;
  /** Chemin relatif au dossier de l'espace (`files/meetings/…`). */
  relativePath: string;
  /** Chemin absolu, pour `shell.openPath` (uniquement quand `file.state` permet l'ouverture). */
  absolutePath: string;
  size: number;
  sha256: string;
  addedAt: Timestamp;
  addedBy: string;
  /** État du fichier sur ce poste, relevé à chaque lecture. */
  file: AttachmentFile;
  /** D-1430 : photo ajoutée à l'instant, dont le lieu de la prise de vue a été retiré. Absent sinon. */
  placeRemoved?: true;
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

/**
 * Mandat D-288, tranche B-4 (L2bis-E1) — ce qui était projeté en séance quand la proposition a été faite : la **pièce de la
 * réunion** projetée (son identifiant, son nom et son empreinte, soit la version exacte) et la diapositive ; jamais une
 * copie du contenu. Gardé dans le journal de la réunion (événement `meetings.proposal_presented`). Un document du projet
 * projeté sans être joint n'y entre pas : la réunion ne cite que son propre contenu (lisible par tout lecteur de la réunion).
 */
export interface PresentedSource {
  attachmentId: string;
  /** Nom et empreinte de la pièce au moment de la proposition (la version exacte, même si la pièce est retirée ensuite). */
  fileName: string;
  sha256: string;
  /** Diapositive (page) affichée, à partir de 1 ; `null` si elle n'a pas été donnée. */
  slide: number | null;
}

export interface MeetingProposal {
  proposal: Proposal;
  /** Point de l'ordre du jour d'où vient la proposition. */
  agendaId: string | null;
  alerts: ProposalAlert[];
  /** Objet créé à l'acceptation (même référence partout). */
  resultItem: Item | null;
  /** Mandat D-288, B-4 (L2bis-E1), ajout : version présentée au moment de la proposition ; `null` ou absent : aucune. */
  presented?: PresentedSource | null;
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
  /** Empreinte des données de la réunion à la génération ; `null` : brouillon antérieur, publiable sans contrôle. */
  sourceFingerprint?: string | null | undefined;
  /** Vrai si les données de la réunion ont changé depuis la génération : régénérer avant de publier. */
  sourceChanged?: boolean | undefined;
  /**
   * Mandat D-288, r1-regen (RD-3g), ajout : vrai si le brouillon garde le texte de sa dernière génération (base de la fusion
   * de régénération) ; faux ou absent : brouillon ancien, régénéré comme avant (tout est remplacé).
   */
  regenerationBase?: boolean | undefined;
  /**
   * Mandat D-288, r1-regen, ajout : résultat de la dernière régénération fusionnée, rendu par `meetings.generateMinutes`
   * seulement (clés de section). `kept` : correction gardée ; `merged` : correction et nouveau texte fusionnés ; `taken` :
   * section reprise de la réunion ; `added` : section nouvelle ; `removed` : section retirée.
   */
  regeneration?: MinutesRegeneration | undefined;
  /**
   * Mandat D-288, suites-cr (D-310 Q8), ajout : présent dès qu'une version est publiée. Le compte rendu garde l'état des
   * éléments liés (sections « éléments ») **du jour de la réunion**, relevé à la publication de la version 1 ; une
   * correction ne le change pas. `changes` dit en mots ce qui a changé depuis (vide : rien).
   */
  dayState?: MinutesDayState | undefined;
  /**
   * Mandat D-288, suites-cr (relance 2, D-311) : éléments liés dont l'état au jour de la réunion n'a pas pu être reconstitué
   * depuis leur historique (historique absent ou incomplet, élément créé après ce jour), ou qui ne se lisent pas (D-532), en phrases ;
   * absent s'il n'y en a pas.
   */
  dayGaps?: string[] | undefined;
}

/** Mandat D-288, suites-cr (D-310 Q8) : état des éléments liés gardé par le compte rendu, et ce qui a changé depuis. */
export interface MinutesDayState {
  /** Moment où l'état a été fixé : publication de la version 1 (état reconstitué au jour de la réunion), ou reprise à la demande (`retaken`). */
  since: Timestamp;
  /** Vrai si la personne a repris l'état d'aujourd'hui en régénérant, après la version 1. */
  retaken: boolean;
  /** Phrases, une par élément dont la ligne aurait changé aujourd'hui (section, référence, état actuel). */
  changes: string[];
}

/** Mandat D-288, r1-regen : bilan d'une régénération fusionnée (clés de section). */
export interface MinutesRegeneration {
  kept: string[];
  merged: string[];
  taken: string[];
  added: string[];
  removed: string[];
}

/** Mandat D-288, r1-regen : une section en conflit à la régénération (`details.sections` du refus `CONFLICT`). */
export interface MinutesRegenerationConflictDetail {
  key: string;
  title: string;
  mine: string;
  /** `null` : la nouvelle génération ne produit plus cette section (« Garder » ou « Retirer »). */
  theirs: string | null;
  base: string;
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

/**
 * Formats de `meetings.exportMinutes` (contrat v3, CR-MODELE) : `html` et `docx` sans modèle (inchangés) ; `docx`, `odt` et
 * `pdf` avec un modèle de compte rendu. Ordre stable : les anciens d'abord.
 */
export const MINUTES_EXPORT_FORMATS = ['html', 'docx', 'odt', 'pdf'] as const;
export type MinutesExportFormat = (typeof MINUTES_EXPORT_FORMATS)[number];
/** Signes au plus du nom du modèle dans le nom de la pièce (`CR-<référence>-v<n>-<nom>-m<k>-<empreinte>.<ext>`). */
export const MINUTES_TEMPLATE_NAME_MAX = 40;

/** Résultat de l'export : pièce jointe rangée **ou** fichier écrit au chemin choisi. */
export interface MinutesExport {
  fileName: string;
  attachment: Attachment | null;
  written: { path: string; size: number; sha256: string; replaced: boolean } | null;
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
  /** Mandat D-288, heures (ajout) : heures de la réunion ; `null` ou absent : journée entière. */
  hours?: MeetingHours | null;
  /** D-566 : série dont la réunion fait partie. */
  seriesId?: string | null;
}

export interface MeetingDetail {
  meeting: Item;
  meetingType: MeetingTypeConfig;
  date: string | null;
  category: StateCategory | null;
  generalNotes: string;
  /** D-1072 : texte de la page à lire avant la réunion ; vide ou absent : aucun. */
  briefing?: string;
  /** Ce qui reste modifiable selon l'état de la réunion. */
  editable: { agenda: boolean; content: boolean };
  agenda: AgendaPoint[];
  participants: Participant[];
  attachments: Attachment[];
  proposals: MeetingProposal[];
  /** Objets produits par la réunion (liens `produced_by`), puis décisions qui y ont été prises (liens `decided_in`). */
  produced: Item[];
  minutesDraft: MinutesDraft | null;
  minutesVersions: MinutesVersion[];
  /**
   * Mandat D-288, r3-avant (RD-1a), ajout : modalité et lien d'accès (forme normalisée) ; `null` : non précisés (« Non précisé »).
   * Jamais au compte rendu ni à l'écran public. Les notes privées n'y sont **jamais** (lecture à part, `meetings.privateNotes`).
   */
  modality?: MeetingModality | null;
  accessLink?: string | null;
  /** Mandat D-288, heures (ajout) : heures de la réunion ; `null` ou absent : journée entière. */
  hours?: MeetingHours | null;
  /** D-566 : série dont la réunion fait partie ; `null` ou absent : réunion seule. */
  series?: MeetingSeries | null;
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
  /**
   * D-566 : points reportés ou non traités de la réunion précédente (celle de la même série d'abord), pas encore repris ici.
   * Vide si la séance n'a coché aucun point : on ne sait alors pas ce qui a été traité.
   */
  carry?: { meeting: { id: string; ref: string; date: string | null }; points: { id: string; title: string; outcome: AgendaOutcome | null }[] } | null;
}

/** D-566 : une suite (action, décision…) sortie d'une réunion du projet. */
export interface MeetingFollowUp {
  itemId: string;
  ref: string;
  title: string;
  typeLabel: string;
  /** `null` : type sans suivi de statut. */
  stateLabel: string | null;
  category: StateCategory | null;
  assignee: string | null;
  due: string | null;
  meeting: { id: string; ref: string; title: string; date: string | null };
}

/* ------------------------------------------------------------------ Choix du compte rendu (C1) */

/* ------------------------------------------------------------------ Modalité et lien d'accès (mandat D-288, r3-avant, RD-1a) */

/** Raison d'un refus `CONFLICT` : le texte a été changé ailleurs ; `details.current` porte le texte actuel (D-1071). */
export const CHANGED_ELSEWHERE = 'changed-elsewhere';
/** Longueur du texte de la page à lire avant la réunion (D-1072). */
export const BRIEFING_MAX = 20_000;

/** Modalité d'une réunion : en salle, à distance (dans l'outil du lien), hybride. `null` : non précisée (réunions existantes). */
export const MEETING_MODALITIES = ['room', 'remote', 'hybrid'] as const;
export type MeetingModality = (typeof MEETING_MODALITIES)[number];
export const MEETING_MODALITY_LABELS: Readonly<Record<MeetingModality, string>> = { room: 'En salle', remote: 'À distance', hybrid: 'Hybride' };
/** Ce que l'écran dit d'une réunion sans modalité (toute réunion planifiée avant r3-avant). */
export const MEETING_MODALITY_UNSET = 'Non précisé';
export const meetingModalityLabel = (m: MeetingModality | null | undefined): string => (m ? MEETING_MODALITY_LABELS[m] : MEETING_MODALITY_UNSET);
/** Refus d'un lien d'accès, dit en clair. */
export const MEETING_ACCESS_LINK_REFUSAL = 'Ce lien d’accès ne peut pas être gardé : seules les adresses https:// et http:// sont permises (lien Teams, Zoom ou Meet collé).';

/**
 * Lien d'accès d'une réunion (lien Teams, Zoom ou Meet collé), jugé par la **règle unique** des liens (`safeRichLink`, D-258) :
 * adresses web seulement (un courriel n'est pas un lien de réunion). Forme gardée : la forme normalisée (`href`). `null` : refusé.
 * Le lien peut porter un code de réunion : jamais au compte rendu, à l'écran public, au Journal, ni dans l'export anonymisé.
 * Une adresse copiée sans son début (« teams.microsoft.com/… ») se lit en `https://` (D-1261) ; la règle unique la juge ensuite, comme les autres.
 */
const BARE_WEB = /^(?:[\p{L}\d-]+\.)+\p{L}{2,}(?::\d{1,5})?(?:[/?#]\S*)?$/u;
export function meetingAccessLink(raw: string): SafeRichLink | null {
  const link = safeRichLink(BARE_WEB.test(raw) ? `https://${raw}` : raw);
  return link && link.kind === 'web' ? link : null;
}

/**
 * Modalité et lien d'accès gardés, rendus par `meetings.setAccess` (relance 1, R1 : jamais le détail complet ; l'écran relit la réunion).
 */
export interface MeetingAccess {
  modality: MeetingModality | null;
  accessLink: string | null;
  /** Mandat D-288, heures (ajout) : heures gardées ; absentes : journée entière. */
  hours?: MeetingHours;
}

/* ------------------------------------------------------------------ Heures de la réunion (mandat D-288, heures, L2bis-A4) */

/** Heure d'une réunion, `HH:MM` sur 24 heures (00:00 à 23:59). */
export const MEETING_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
/** Refus d'une fin qui n'est pas après le début, dit en clair (écran et partie locale : même texte). */
export const MEETING_HOURS_ORDER_REFUSAL = 'L’heure de fin doit être après l’heure de début.';

/**
 * Heures de début et de fin d'une réunion, dans le fuseau du poste qui les a posées (`timeZone`, nom IANA lu sur le poste au
 * moment de l'enregistrement, jamais supposé). Fin le même jour, après le début. Absentes (`null`) : réunion « journée entière »,
 * comme avant cette tranche. L'agenda exporté (ICS, CalDAV) les reprend en `DTSTART`/`DTEND` avec ce fuseau.
 */
export interface MeetingHours {
  start: string;
  end: string;
  timeZone: string;
}

/**
 * Heures envoyées par l'écran, avec le fuseau du poste, lu par l'écran dans les réglages du système (`Intl`).
 */
export const meetingHoursSchema = z
  .strictObject({
    start: z.string().regex(MEETING_TIME_PATTERN, 'Heure de début attendue au format HH:MM.'),
    end: z.string().regex(MEETING_TIME_PATTERN, 'Heure de fin attendue au format HH:MM.'),
    timeZone: z.string().trim().min(1).max(64),
  })
  .refine((h) => h.end > h.start, { message: MEETING_HOURS_ORDER_REFUSAL, path: ['end'] });

/** Colonnes des heures dans `meeting_details` (migration `meetings.0010_hours`), lues aussi par l'agenda exporté. */
export interface MeetingHoursColumns {
  start_time?: string | null;
  end_time?: string | null;
  time_zone?: string | null;
}

/** Heures gardées d'une réunion ; `null` si l'une des trois valeurs manque (journée entière). */
export function meetingHoursOfRow(row: MeetingHoursColumns | undefined): MeetingHours | null {
  return row?.start_time && row.end_time && row.time_zone ? { start: row.start_time, end: row.end_time, timeZone: row.time_zone } : null;
}

/** Mise en forme lisible, sans conversion : « 14 h 00 – 15 h 30 ». Le fuseau est nommé seulement s'il diffère de `stationZone`. */
export function meetingHoursLabel(h: MeetingHours | null | undefined, stationZone?: string): string {
  return h ? `${clockLabel(h.start)} – ${clockLabel(h.end)}${zoneLabel(h, stationZone)}` : 'Journée entière';
}

/** Heure de début seule, écrite devant un titre : « 14 h 00 ». Même règle de fuseau que `meetingHoursLabel`. */
export function meetingStartLabel(h: MeetingHours, stationZone?: string): string {
  return `${clockLabel(h.start)}${zoneLabel(h, stationZone)}`;
}

/** « 09:20 » → « 09 h 20 ». */
export const clockLabel = (t: string) => t.replace(':', ' h ');
const zoneLabel = (h: MeetingHours, stationZone?: string) => (stationZone !== undefined && stationZone !== h.timeZone ? ` (fuseau ${h.timeZone})` : '');

/* ------------------------------------------------------------------ Notes privées (mandat D-288, r3-avant, RD-2g, D-299) */

/** Longueur maximale d'une note privée (même borne que les notes générales). */
export const PRIVATE_NOTE_MAX = 100_000;

/**
 * Notes privées de l'animateur pour une réunion, **propres à ce poste** (table `meeting_private_notes`) : lues à part
 * (`meetings.privateNotes`), jamais dans `meetings.get`, le brouillon, les versions publiées et leurs exports, l'empreinte,
 * le Journal, le fichier ou le dossier du projet, les exports de données, la recherche ni une demande à l'IA.
 */
export interface MeetingPrivateNotes {
  /** Note privée générale ; `''` sans note. */
  general: string;
  /** Notes privées par point de l'ordre du jour (points sans note absents), dans l'ordre du jour. */
  points: { agendaId: string; text: string }[];
}

/* ------------------------------------------------------------------ Copie de secours d'une saisie (constat SAP-01, audit du 21/12/2026) */

/**
 * Clé d'une copie de secours : notes générales (`general:<réunion>`), notes d'un point (`notes:<point>`), corrections du
 * brouillon du compte rendu (`minutes:<réunion>`, valeur JSON `{ clé de section: texte }`), note privée d'un point (`private:<point>`)
 * ou de la réunion (`private-general:<réunion>`), page à lire avant (`briefing:<réunion>`, D-1072).
 */
export const RECOVERY_KEY_PATTERN = /^(general|minutes|notes|private|private-general|briefing):([^\s:]{1,64})$/u;
/** Longueur maximale d'une copie de secours : toutes les sections d'un brouillon de compte rendu, avec la marge du JSON. */
export const RECOVERY_COPY_MAX = 12_000_000;

/**
 * Copie de secours d'une saisie pas encore enregistrée, gardée dans la base chiffrée de l'espace, **propre à ce poste** (table
 * `meeting_unsaved_copies`) : jamais dans `meetings.get`, le Journal, le fichier ou le dossier du projet, les
 * exports, la recherche ni une demande à l'IA. Remplace la copie que l'écran gardait en clair dans le stockage du navigateur.
 */
export interface MeetingRecoveryCopy {
  value: string;
  /** Moment de la dernière écriture de la copie (ISO). */
  at: string;
}

/** Comment préparer le compte rendu : `notes` (gabarit actuel), `transcription` (texte parlé classé par point), `ia` (gabarit et résumé d'une IA, vide jusqu'à un geste). */
export const MINUTES_MODES = ['notes', 'transcription', 'ia'] as const;
export type MinutesMode = (typeof MINUTES_MODES)[number];

/** Dernière transcription non supprimée d'un enregistrement de la réunion. */
export interface MinutesSourceRecording {
  recordingId: string;
  fileName: string;
  transcriptId: string;
  version: number;
  correctedFrom: number | null;
  characters: number;
  segmentCount: number;
  /** Vrai si les passages portent des instants (sinon un seul bloc sans repère de temps). */
  hasTimings: boolean;
}

/** Nombre d'enregistrements réunis au plus dans un compte rendu (D-1409). */
export const JOINED_RECORDINGS_MAX = 20;

/**
 * Ce qui sert à préparer le compte rendu d'une réunion (lecture).
 * `effect` : caractères repris par point (ordre du jour) et non classés, pour l'enregistrement retenu et le mode « texte parlé ».
 */
export interface MinutesSourceInfo {
  meetingId: string;
  chosenMode: MinutesMode | null;
  defaultMode: MinutesMode | null;
  effectiveMode: MinutesMode;
  /** Raison, dite à l'écran, quand le mode effectif n'est pas celui demandé. */
  fallbackReason: string | null;
  /** Vrai si le choix de cette réunion est le choix par défaut de la personne. */
  isDefault: boolean;
  recordings: MinutesSourceRecording[];
  selectedRecordingId: string | null;
  /** Enregistrements réunis dans le compte rendu, dans leur ordre (D-1409) ; absent : un seul, le retenu. */
  joinedRecordingIds?: string[];
  /**
   * Repères de point de l'enregistrement retenu. Mandat D-288, r2-seance (RD-2c), ajout : `origin` vaut `session` pour un
   * repère posé par la séance (journal de la console) ; absent ou `manual` : repère posé à la main (jamais remplacé).
   */
  marks: { agendaId: string; startMs: number; origin?: 'manual' | 'session' }[];
  effect: { perPoint: { agendaId: string; characters: number }[]; unclassified: number; tooLong: string | null } | null;
  /** Base du dernier brouillon généré : mode et reprise du texte parlé ; `null` sans brouillon généré depuis ce choix. */
  draftBase: { mode: MinutesMode; spokenIncluded: boolean } | null;
  /**
   * Mandat D-288, r2-seance (RD-2c), ajout. Journal de séance de la réunion (propre au poste),
   * heure de début et intervalles de la capture qui a produit l'enregistrement retenu (`null` : aucun enregistrement retenu,
   * ou son, ou transcription importés : aucun repère de séance), et points dont le repère a été retiré (jamais reproposés).
   */
  session?: { entries: SessionLogEntry[]; capture: SessionCaptureTiming | null; refused: string[] };
}

/* ------------------------------------------------------------------ Journal de séance (mandat D-288, r2-seance) */

/** Nature d'une entrée du journal de séance : passage à un point, diapositive affichée, projection des diapositives fermée. */
export const SESSION_LOG_KINDS = ['point', 'slide', 'slides_closed'] as const;
export type SessionLogKind = (typeof SESSION_LOG_KINDS)[number];

/**
 * Entrée du journal de séance (RD-2c), propre au poste : heure posée par le service, point courant, pièce **de la réunion**
 * projetée (nom et empreinte relus par le service, jamais envoyés par l'écran) et diapositive. Ni note, ni titre, ni image,
 * aucune donnée vocale. Diapositive d'un document du projet : `slide` seul, sans pièce (sans version, choix B-4).
 */
export interface SessionLogEntry {
  at: Timestamp;
  kind: SessionLogKind;
  agendaId: string | null;
  attachmentId: string | null;
  fileName: string | null;
  sha256: string | null;
  slide: number | null;
}

/** Heure de début et intervalles non recueillis (`null` : capture ancienne sans relevé) de la capture d'un enregistrement. */
export interface SessionCaptureTiming {
  startedAt: Timestamp;
  gaps: CollectionGap[] | null;
}

/* ------------------------------------------------------------------ Paramètres */

const text = (max: number) => z.string().trim().max(max);
/** Notes enregistrées pendant la frappe (D-1071) : l'espace ou la puce qu'on vient de taper reste ; seul un texte sans rien d'écrit devient vide. */
const typed = (max: number) => z.string().max(max).transform((t) => (t.trim() ? t : ''));

/**
 * Mandat D-288, suites-cr (D-310 Q6) : adresse électronique d'un participant, même forme que celle exigée par l'envoi
 * (`mail-wire.ts`, `validAddress`). `null` retire l'adresse ; absent : inchangée.
 */
export const PARTICIPANT_EMAIL_MAX = 254;
export const participantEmailSchema = z
  .string()
  .trim()
  .max(PARTICIPANT_EMAIL_MAX)
  .regex(/^[^\s<>@"(),;:\\]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$|^[^\s<>@"(),;:\\]+@(localhost|127\.0\.0\.1)$/, 'Adresse électronique invalide (exemple : prenom.nom@exemple.fr).');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');

/** D-565 : temps prévu d'un point, en minutes. */
const agendaDuration = z.number().int().min(1).max(AGENDA_DURATION_MAX);
/** D-566 : répétition ; un nombre de réunions ou une dernière date (au moins l'un des deux). */
const repeatSchema = z
  .strictObject({ unit: z.enum(REPEAT_UNITS), interval: z.number().int().min(1).max(12), count: z.number().int().min(2).max(60).optional(), until: isoDate.optional(), offDays: z.enum(REPEAT_OFF_DAYS).optional(), numbered: z.literal(true).optional() })
  .refine((r) => r.count !== undefined || r.until !== undefined, 'Donnez un nombre de réunions ou une dernière date.');

/** Copies de réunion déjà reçues par ce poste au temps de la synchronisation : liste, filtrable par dates, et lecture d'une copie. */
export const meetingsR48Params = {
  'meetings.listInvited': z.strictObject({ from: isoDate.optional(), to: isoDate.optional(), limit: z.number().int().min(1).max(500).optional() }),
  'meetings.getGuestCopy': z.strictObject({ meetingId: idSchema }),
} as const;

export const meetingsParams = {
  /** Configuration effective des réunions pour la méthode du projet. */
  'meetings.config': z.strictObject({ projectId: idSchema }),
  /** Valide un bloc `modules.meetings` (Studio, import) : document JSON borné (SEC-D-7), forme jugée par le module. */
  'meetings.validateConfig': z.strictObject({ block: jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES) }),
  /** Exemples génériques de types de réunion (pilotage, point d'équipe, atelier), à copier et adapter. N'écrit rien. */
  'meetings.examples': noParams,

  'meetings.list': z.strictObject({ projectId: idSchema }),
  /** Heures des réunions du projet, par identifiant, lues en une fois ; une réunion d'une journée entière n'y est pas. */
  'meetings.hours': z.strictObject({ projectId: idSchema }),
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
    /**
     * Ajout du mandat D-288 (tranche L1-B), facultatif : étape de rattachement de la réunion, donnée **à la création**, dans
     * la même transaction (plus de rattachement après coup par `items.update`). Même règle que `items.create` : absente →
     * étape courante du projet ; `null` → hors étape ; étape inconnue de la méthode, ou méthode sans étapes → `VALIDATION`
     * sur `phase`, rien d'écrit.
     */
    phase: z.string().min(1).max(200).nullable().optional(),
    /**
     * Mandat D-288, r3-avant (RD-1a), ajout facultatif : modalité et lien d'accès, gardés dans la même transaction. Le lien est
     * jugé par `meetingAccessLink` (règle unique `safeRichLink`, adresses web) : refusé → `VALIDATION`, rien d'écrit.
     */
    modality: z.enum(MEETING_MODALITIES).optional(),
    accessLink: z.string().trim().max(RICH_LINK_MAX).optional(),
    /** Mandat D-288, heures (ajout facultatif) : heures de début et de fin, fuseau du poste d'origine ; absentes : journée entière. */
    hours: meetingHoursSchema.optional(),
    /** D-566 : crée toute la série dans la même transaction ; demande une date. La réponse est la première réunion. */
    repeat: repeatSchema.optional(),
  }),
  'meetings.setMeetingType': z.strictObject({ meetingId: idSchema, meetingType: z.string().min(1).max(64) }),
  /** `before` (D-1071) : texte que l'écran croyait enregistré ; s'il a changé, refus `CONFLICT` (`CHANGED_ELSEWHERE`) avec le texte actuel. */
  'meetings.updateNotes': z.strictObject({ meetingId: idSchema, generalNotes: typed(100_000), before: typed(100_000).optional() }),
  /** D-1072 : texte de la page à lire avant la réunion. Suit l'ordre du jour : figé une fois la réunion tenue. */
  'meetings.updateBriefing': z.strictObject({ meetingId: idSchema, briefing: typed(BRIEFING_MAX), before: typed(BRIEFING_MAX).optional() }),
  /** D-1072 : page à lire avant la réunion, écrite en PDF à l'emplacement choisi. */
  'meetings.exportBriefing': z.strictObject({ meetingId: idSchema, targetPath: z.string().min(1).max(4096), overwrite: z.boolean().optional() }),
  /**
   * Mandat D-288, r3-avant (RD-1a), ajout : modalité et lien d'accès de la réunion (`null` : non précisé, ou retiré). Lien jugé
   * par `meetingAccessLink` ; refusé → `VALIDATION`, rien d'écrit. Au Journal : la modalité seulement, jamais le lien (il peut
   * porter un code de réunion). Rien d'écrit si rien ne change. Rend `MeetingAccess` (jamais le détail complet).
   *
   * Mandat D-288, heures (ajouts facultatifs) : `hours` — absent : inchangées ; `null` : retirées (journée entière) ; sinon début et
   * fin `HH:MM`, fin après le début, fuseau du poste d'origine (`VALIDATION` sinon, rien d'écrit). `modality` et `accessLink`
   * deviennent facultatifs : absents, inchangés (l'écran de l'horaire n'envoie que `hours`). Au Journal : l'horaire. L'agenda
   * exporté monte la `SEQUENCE` de l'événement au prochain export (même `UID`).
   */
  'meetings.setAccess': z.strictObject({
    meetingId: idSchema,
    modality: z.enum(MEETING_MODALITIES).nullable().optional(),
    accessLink: z.string().trim().max(RICH_LINK_MAX).nullable().optional(),
    hours: meetingHoursSchema.nullable().optional(),
  }),
  /**
   * Mandat D-288, r3-avant (RD-2g, D-299), ajout : note privée de l'animateur (`agendaId` nul : note générale ; texte vide : note
   * retirée). Propre au poste, aucun événement du Journal. Refusée dans un projet clôturé, pour une réunion annulée et pour un
   * point d'une autre réunion.
   */
  'meetings.savePrivateNotes': z.strictObject({ meetingId: idSchema, agendaId: idSchema.nullable(), text: z.string().max(PRIVATE_NOTE_MAX) }),
  /** Mandat D-288, r3-avant (RD-2g), ajout : lecture à part des notes privées de ce poste. */
  'meetings.privateNotes': z.strictObject({ meetingId: idSchema }),
  /**
   * Constat SAP-01 (audit du 21/12/2026), ajout : copie de secours d'une saisie pas encore enregistrée (`value` nul : copie
   * retirée). Propre au poste, aucun événement du Journal. Écriture refusée dans un projet clôturé, archivé ou
   * supprimé et pour une réunion annulée ; le retrait est toujours permis. Point inconnu de l'espace : `NOT_FOUND`. `at` (ajout, V-01) :
   * date de la saisie d'une copie laissée par une version précédente, reprise plus tard ; absente ou à venir : maintenant.
   */
  'meetings.saveRecovery': z.strictObject({ key: z.string().regex(RECOVERY_KEY_PATTERN), value: z.string().max(RECOVERY_COPY_MAX).nullable(), at: z.string().datetime().optional() }),
  /** Constat SAP-01, ajout : lecture de la copie de secours d'une saisie (nulle sans copie, ou si le point n'existe plus). */
  'meetings.recovery': z.strictObject({ key: z.string().regex(RECOVERY_KEY_PATTERN) }),

  'meetings.preparation': z.strictObject({ meetingId: idSchema }),
  'meetings.addAgendaPoint': z.strictObject({
    meetingId: idSchema,
    title: text(500).optional(),
    itemId: idSchema.optional(),
    durationMin: agendaDuration.nullable().optional(),
    presenter: text(200).nullable().optional(),
    purpose: z.enum(AGENDA_PURPOSES).nullable().optional(),
  }),
  'meetings.updateAgendaPoint': z.strictObject({
    id: idSchema,
    title: text(500).min(1).optional(),
    notes: typed(100_000).optional(),
    /** D-1071 : notes que l'écran croyait enregistrées, comme `before` de `meetings.updateNotes`. */
    notesBefore: typed(100_000).optional(),
    uncertain: z.boolean().optional(),
    /** D-565 : `null` retire la valeur. `outcome` se pose en séance, comme les notes ; les trois autres suivent l'ordre du jour. */
    durationMin: agendaDuration.nullable().optional(),
    presenter: text(200).nullable().optional(),
    purpose: z.enum(AGENDA_PURPOSES).nullable().optional(),
    outcome: z.enum(AGENDA_OUTCOMES).nullable().optional(),
  }),
  /** D-565 : ordre complet des points (glisser-déposer) ; refusé si la liste n'est pas exactement celle de la réunion. */
  'meetings.reorderAgenda': z.strictObject({ meetingId: idSchema, ids: z.array(idSchema).max(500) }),
  /** D-566 : reprend ici des points d'une réunion précédente du même projet ; ils y sont marqués « reportés ». */
  'meetings.carryOver': z.strictObject({ meetingId: idSchema, pointIds: z.array(idSchema).min(1).max(200) }),
  /** D-566 : crée les réunions suivantes à partir de celle-ci (participants, heures, lien et points libres repris). */
  'meetings.repeat': z.strictObject({ meetingId: idSchema, repeat: repeatSchema }),
  /** D-566 : reporte sur les réunions suivantes de la série, pas encore tenues, ce que porte celle-ci. */
  'meetings.updateFollowing': z.strictObject({
    meetingId: idSchema,
    /** Une suivante qui a son propre numéro dans le titre le garde. */
    title: z.literal(true).optional(),
    /** D-1407 : avec `title`, le numéro écrit dans le titre reprend à la suite de celui de cette réunion. */
    numbered: z.literal(true).optional(),
    hours: z.literal(true).optional(),
    access: z.literal(true).optional(),
    participants: z.literal(true).optional(),
    agenda: z.literal(true).optional(),
    /** Décale les suivantes d'autant de jours ; de jours de travail pour une série « chaque jour de travail ». */
    shiftDays: z.number().int().min(-60).max(60).optional(),
  }),
  /** D-566 : met à la corbeille les réunions suivantes de la série où rien n'a encore été écrit. */
  'meetings.removeFollowing': z.strictObject({ meetingId: idSchema }),
  /** D-566 : suites de toutes les réunions du projet. */
  'meetings.followUps': z.strictObject({ projectId: idSchema }),
  /** Noms écrits dans les réunions du projet, tels que saisis : participants et intervenants, réunions à la corbeille comprises. */
  'meetings.names': z.strictObject({ projectId: idSchema }),
  'meetings.moveAgendaPoint': z.strictObject({ id: idSchema, direction: z.enum(['up', 'down']) }),
  'meetings.removeAgendaPoint': z.strictObject({ id: idSchema }),

  'meetings.addParticipant': z.strictObject({
    meetingId: idSchema,
    name: text(200).min(1),
    role: text(200).optional(),
    attendance: z.enum(ATTENDANCES).optional(),
    /** Mandat D-288, suites-cr (D-310 Q6), ajout : adresse facultative. */
    email: participantEmailSchema.nullable().optional(),
  }),
  'meetings.updateParticipant': z.strictObject({
    id: idSchema,
    name: text(200).min(1).optional(),
    role: text(200).nullable().optional(),
    attendance: z.enum(ATTENDANCES).optional(),
    /** Mandat D-288, suites-cr (D-310 Q6), ajout : adresse facultative ; `null` = la retirer ; absent = inchangée. */
    email: participantEmailSchema.nullable().optional(),
  }),
  'meetings.removeParticipant': z.strictObject({ id: idSchema }),

  /**
   * Pièce jointe d'une réunion. Deux formes, exactement une (départage fait par le gestionnaire) :
   * - `sourcePath` : fichier de ce poste ; son contenu est déposé dans le magasin de l'espace (`files.stage`) ;
   * - `fileRef` + `projectId` : référence stricte du contenu déjà déposé, appelée par le gestionnaire lui-même ;
   *   `projectId` est, avec l'empreinte, la clé du contenu au magasin et la colonne `project_id` de la ligne.
   */
  'meetings.addAttachment': z.strictObject({
    meetingId: idSchema,
    sourcePath: z.string().min(1).max(4096).optional(),
    fileRef: fileRefSchema.optional(),
    projectId: idSchema.optional(),
    /** D-1430 : jointe octet pour octet, photo comprise (version d'un document, dont l'empreinte est comparée ensuite). */
    asIs: z.literal(true).optional(),
  }),
  /** `unwanted` : pièce jointe à l'instant par l'application et refusée ; elle ne passe pas par la corbeille (D-1031). */
  'meetings.removeAttachment': z.strictObject({ id: idSchema, unwanted: z.literal(true).optional() }),
  /**
   * Répare le fichier d'une pièce jointe dont la ligne est connue mais le fichier absent (REP-20261009-2130) :
   * repose le contenu du magasin de ce poste au chemin déclaré. Réparation propre au poste : aucune ligne
   * modifiée, aucun événement ; ouverte quel que soit le statut du projet.
   */
  'meetings.restoreAttachmentFile': z.strictObject({ id: idSchema }),
  /**
   * PDF dérivé d'une pièce jointe de présentation (`.pptx`, `.ppt`, `.odp`…, D-42, SCR-E5b) par le convertisseur
   * facultatif : fichier jetable du dossier temporaire privé du poste, jamais l'espace, jamais une pièce jointe, jamais
   * synchronisé. Sans convertisseur : `UNSUPPORTED`.
   */
  'meetings.slideDeck': z.strictObject({ id: idSchema }),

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
    /**
     * Mandat D-288, B-4 (L2bis-E1), ajout facultatif : la pièce **de cette réunion** projetée à ce moment (volet
     * « Diapositives ») et la diapositive affichée. Le service y ajoute le nom et l'empreinte de la pièce (`PresentedSource`)
     * et le garde dans le journal de la réunion. Pièce d'une autre réunion ou inconnue : `VALIDATION`, rien d'écrit.
     */
    presented: z.strictObject({ attachmentId: idSchema, slide: z.number().int().min(1).max(100_000).optional() }).optional(),
  }),
  /** Acceptation humaine, avec modification facultative (UC-33). */
  'meetings.acceptProposal': z.strictObject({
    id: idSchema,
    overrides: z.strictObject({ title: text(500).min(1).optional(), fields: fieldValuesSchema.optional() }).optional(),
    note: text(2000).optional(),
  }),
  /** Rejet humain : motif obligatoire. */
  'meetings.rejectProposal': z.strictObject({ id: idSchema, reason: text(2000).min(1, 'Le motif du rejet est obligatoire.') }),

  /**
   * Choix du compte rendu (C1, propre au poste, espace individuel seulement). `recordingId` : enregistrement retenu (texte
   * parlé) ; `asDefault` : « pour mes prochaines réunions » (refusé pour `ia`). Ne régénère rien.
   */
  'meetings.setMinutesMode': z.strictObject({ meetingId: idSchema, mode: z.enum(MINUTES_MODES), recordingId: idSchema.optional(), joined: z.array(idSchema).max(JOINED_RECORDINGS_MAX).optional(), asDefault: z.boolean().optional() }),
  /** Début d'un point de l'ordre du jour dans un enregistrement (ms) ; `null` retire le repère. */
  'meetings.setSpokenMark': z.strictObject({ meetingId: idSchema, agendaId: idSchema, recordingId: idSchema, startMs: z.number().int().min(0).max(360_000_000).nullable() }),
  /** Ce qui sert à préparer le compte rendu : mode, enregistrements, repères, effet du classement. */
  'meetings.minutesSource': z.strictObject({ meetingId: idSchema }),
  /**
   * Mandat D-288, r2-seance (RD-2c), ajout : une entrée du journal de séance, écrite par la console pendant la Tenue (passage
   * à un point, diapositive, fermeture des diapositives). Heure posée par le service ; nom et empreinte de la pièce relus par
   * le service. Propre au poste ; une entrée identique à la précédente, ou au-delà de la borne, n'est pas écrite.
   */
  'meetings.logSession': z.strictObject({
    meetingId: idSchema,
    kind: z.enum(SESSION_LOG_KINDS),
    agendaId: idSchema.optional(),
    attachmentId: idSchema.optional(),
    slide: z.number().int().min(1).max(100_000).optional(),
  }),

  /**
   * (Re)génère le brouillon du compte rendu à partir des données de la réunion. Mandat D-288, r1-regen (RD-3g), ajout :
   * un brouillon qui garde le texte de sa dernière génération est **fusionné** (corrections gardées quand c'est possible) ;
   * conflit sans résolution → `CONFLICT`, rien n'est écrit (`details.sections` : `{ key, title, mine, theirs, base }`,
   * `details.rev`). `expectedRev` : révision du brouillon lue par l'écran (différente → `CONFLICT`). `resolutions` : choix
   * de la personne, section par section (`remove` : section que la nouvelle génération ne produit plus ; `text` : `body`).
   */
  'meetings.generateMinutes': z.strictObject({
    meetingId: idSchema,
    expectedRev: revSchema.optional(),
    resolutions: z
      .array(z.strictObject({ key: z.string().min(1).max(64), choice: z.enum(['mine', 'theirs', 'remove', 'text']), body: z.string().max(200_000).optional() }))
      .max(50)
      .optional(),
    /**
     * Mandat D-288, suites-cr (relance 1), ajout : après la première publication, `true` reprend l'état **d'aujourd'hui** des
     * éléments liés (sections « éléments »), qui devient l'état gardé par le compte rendu ; absent : l'état gardé est conservé.
     */
    todayState: z.literal(true).optional(),
  }),
  /**
   * Enregistre le brouillon (R-48, lot L4.6, MA48-9) : `rev` = révision attendue ; `baseRev` = révision lue au début
   * de l'édition quand elle diffère de `rev` (base de la fusion).
   * Section réservée `_sondages` (SONDAGES-REUNIONS) : seule clé admise absente du brouillon, à révision concordante seulement (ajoutée en fin) ; sinon `CONFLICT`.
   */
  'meetings.saveMinutesDraft': z.strictObject({
    meetingId: idSchema,
    rev: revSchema,
    baseRev: revSchema.optional(),
    sections: z.array(z.strictObject({ key: z.string().min(1).max(64), body: z.string().max(200_000) })).max(50),
  }),
  /** Publie le brouillon comme nouvelle version figée ; `reason` obligatoire pour une correction. */
  'meetings.publishMinutes': z.strictObject({ meetingId: idSchema, reason: text(2000).optional() }),
  /**
   * Exporte une version **publiée** du compte rendu en HTML autonome (SCR-A5). Sans `targetPath` : copie rangée comme
   * pièce jointe de la réunion (`CR-<référence>-v<n>.html`, une seule par version). Avec `targetPath` : fichier écrit à
   * ce chemin, jamais dans l'espace ; un fichier existant n'est remplacé que si `overwrite` (fenêtre d'enregistrement).
   *
   * **Contrat v3 (CR-MODELE, D-282, CH-312)** — modèle de l'organisation, à côté des exports « sans modèle » (C-a) :
   * - sans `templateId` : `html` (défaut) ou `docx`, à l'identique d'avant (SCR-A5, SCR-A6, courriels BAO-9 et CONN-M365-2) ;
   *   `pdf` est imprimé par l'application (D-1405) ; `odt` est refusé sans modèle ;
   * - avec `templateId` : `format` obligatoire, jamais `html` ; il doit être l'un de ceux que donne le format du modèle
   *   (`MINUTES_TEMPLATE_OUTPUTS` de `documents.ts` : modèle `docx` → `docx` ou `pdf`, modèle `odt` → `odt` ou `pdf`), sinon
   *   `VALIDATION` au module. Le modèle doit être un modèle de compte rendu (marque déduite de ses correspondances, C-d) avec
   *   une version publiée ; la **dernière version publiée** sert. Le rendu lit seulement la liste de sources fermée (voir
   *   `SourcePath`) ; `pdf` = rendu dans le format du modèle puis conversion par le
   *   convertisseur facultatif du poste (LibreOffice installé) ; absent → `UNSUPPORTED` avec un message (C-c) ;
   * - nom du fichier avec modèle : `CR-<référence>-v<n>-<modèle>.<ext>`, où `<modèle>` = `<nom>-m<k>-<empreinte>` : `<nom>` est
   *   le nom du modèle au moment de l'export, borné à `MINUTES_TEMPLATE_NAME_MAX` signes, `<k>` le numéro de sa version publiée
   *   utilisée, `<empreinte>` les 8 premiers signes hexadécimaux du SHA-256 du fichier rendu dans le format du modèle (DOCX ou
   *   ODT, avant toute conversion PDF) ; le tout passé par `safeFileName`, l'empreinte et l'extension jamais tronquées. Le rendu
   *   est reproductible à l'octet (dates d'entrées fixes comme CH-154 ; aucune lecture de l'horloge : `generation.*` vient de
   *   la version publiée). Une pièce par version de compte rendu, format, modèle et contenu : une pièce de même nom est rendue
   *   telle quelle (unicité par le nom, comme SCR-A5b) ; si le modèle change de version, est renommé, ou si une donnée lue
   *   (titre ou date de la réunion, nom du projet…) a changé, le nom change et une **nouvelle** pièce est rangée, l'ancienne
   *   restant intacte : jamais une pièce périmée rendue pour la bonne, même pour deux modèles de même nom ;
   */
  'meetings.exportMinutes': z
    .strictObject({
      meetingId: idSchema,
      version: z.number().int().min(1),
      /** Le compte rendu que la personne a choisi : refus si ce numéro en désigne maintenant un autre (D-538). */
      minutesId: idSchema.optional(),
      /** Format du fichier : `html` par défaut, `docx` (Word, SCR-A6 ; nom `CR-<référence>-v<n>.docx`), `pdf` (D-1405) ; `odt` avec un modèle seulement. */
      format: z.enum(MINUTES_EXPORT_FORMATS).optional(),
      /** Modèle de compte rendu de l'organisation (contrat v3) ; absent : export simple, inchangé. */
      templateId: idSchema.optional(),
      targetPath: z.string().min(1).max(4096).optional(),
      overwrite: z.boolean().optional(),
    })
    .refine((p) => p.templateId !== undefined || p.format !== 'odt', {
      message: 'Le format ODT passe par un modèle de compte rendu : choisissez un modèle, ou exportez en Word, en PDF ou en page web.',
      path: ['format'],
    })
    .refine((p) => p.templateId === undefined || (p.format !== undefined && p.format !== 'html'), {
      message: 'Avec un modèle, choisissez le format Word, ODT ou PDF (la page web se fait sans modèle).',
      path: ['format'],
    }),

  /* ---- R-48 : invitations et copies de réunion (branché au lot L4 ; copies remises en L4.4+, lues en L4.8) */
  ...meetingsR48Params,
} as const;

export interface MeetingsResults extends MeetingsR48Results {
  'meetings.config': MeetingsConfigState;
  'meetings.validateConfig': { issues: Issue[] };
  'meetings.examples': MeetingsConfig;
  'meetings.list': MeetingSummary[];
  'meetings.hours': Record<string, MeetingHours>;
  'meetings.get': MeetingDetail;
  'meetings.schedule': MeetingDetail;
  'meetings.setMeetingType': MeetingDetail;
  'meetings.updateNotes': MeetingDetail;
  'meetings.updateBriefing': MeetingDetail;
  'meetings.setAccess': MeetingAccess;
  'meetings.savePrivateNotes': MeetingPrivateNotes;
  'meetings.privateNotes': MeetingPrivateNotes;
  'meetings.saveRecovery': MeetingRecoveryCopy | null;
  'meetings.recovery': MeetingRecoveryCopy | null;
  'meetings.preparation': Preparation;
  'meetings.addAgendaPoint': AgendaPoint;
  'meetings.updateAgendaPoint': AgendaPoint;
  'meetings.reorderAgenda': AgendaPoint[];
  'meetings.carryOver': AgendaPoint[];
  'meetings.repeat': { created: number; detail: MeetingDetail };
  'meetings.updateFollowing': { updated: number };
  'meetings.removeFollowing': { removed: number; kept: number };
  'meetings.followUps': MeetingFollowUp[];
  'meetings.names': string[];
  'meetings.moveAgendaPoint': AgendaPoint[];
  'meetings.removeAgendaPoint': null;
  'meetings.addParticipant': Participant;
  'meetings.updateParticipant': Participant;
  'meetings.removeParticipant': null;
  'meetings.addAttachment': Attachment;
  'meetings.removeAttachment': null;
  'meetings.restoreAttachmentFile': Attachment;
  'meetings.slideDeck': {
    attachmentId: string;
    path: string;
    converter: string;
    /** Octets du PDF dérivé (base64) : la fenêtre n'a pas accès aux fichiers (SCR-E5c). */
    pdfBase64: string;
    /** Notes de l'orateur par numéro de diapositive (index 0 = diapositive 1), `null` sans notes ; absent si non lisibles (SCR-E5c). */
    notes?: Array<string | null>;
    /**
     * Mandat D-288, B-4 (L2bis-D4), ajout : `pdf` (pièce PDF rendue telle quelle, ou présentation convertie) ou `image`
     * (pièce PNG, JPEG, GIF ou WebP : `pdfBase64` porte alors les octets de l'image, de type `imageType`). Absent : `pdf`.
     * Une pièce PDF ou image est lue sans convertisseur (`converter` vide), contrôlée sur ses octets et son empreinte.
     */
    kind?: 'pdf' | 'image';
    imageType?: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
    /**
     * Mandat D-288, B-4 (L2bis-D10), ajout : diapositives (rang = page du PDF) qui portent une transition, une animation, une
     * vidéo ou un son, que la séance ne restitue pas (image fixe, D-42 D6 (a)). `.pptx` seulement ; absent sinon.
     */
    effects?: Array<{ slide: number; kinds: Array<'transition' | 'animation' | 'video' | 'audio'> }>;
  };
  'meetings.checkProposal': ProposalAlert[];
  'meetings.createProposal': MeetingProposal;
  'meetings.acceptProposal': { proposal: Proposal; item: Item };
  'meetings.rejectProposal': Proposal;
  'meetings.setMinutesMode': MinutesSourceInfo;
  'meetings.setSpokenMark': MinutesSourceInfo;
  'meetings.minutesSource': MinutesSourceInfo;
  /** `written` faux : entrée identique à la précédente, ou borne du journal atteinte (rien n'est écrit). */
  'meetings.logSession': { written: boolean };
  'meetings.generateMinutes': MinutesDraft;
  'meetings.saveMinutesDraft': MinutesDraft;
  'meetings.publishMinutes': MinutesVersion;
  'meetings.exportMinutes': MinutesExport;
  'meetings.exportBriefing': { path: string; sha256: string; replaced: boolean };
}

export type MeetingsApi = ModuleApi<typeof meetingsParams, MeetingsResults>;

/* ------------------------------------------------------------------ Copies de réunion déjà reçues */

/*
 * Un ancien espace partagé peut garder des copies de réunion reçues d'un autre poste (table `sync_copy_documents`). Plus rien
 * n'en écrit ; ces formes, figées, servent seulement à les relire.
 */

const shortText = (max: number) => z.string().max(max);
const timestamp = z.string().min(1).max(40);

const minutesSectionSchema = z.strictObject({
  key: z.string().min(1).max(64),
  kind: z.enum(MINUTES_SECTION_KINDS),
  title: shortText(500),
  body: z.string().max(200_000),
});

/** Point de l'ordre du jour chez l'invité : un point repris d'un élément porte l'intitulé neutre ; l'élément n'est jamais remis. */
export const guestAgendaPointSchema = z.strictObject({
  position: z.number().int().min(1),
  title: shortText(500),
  /** Vrai si le point vise un élément du projet (intitulé neutre). */
  fromItem: z.boolean(),
  notes: z.string().max(100_000),
  uncertain: z.boolean(),
});

export const guestParticipantSchema = z.strictObject({
  position: z.number().int().min(1),
  name: shortText(500),
  role: shortText(500).nullable(),
  attendance: z.enum(ATTENDANCES),
  /** Champ des copies déjà écrites ; sans usage. */
  member: z.boolean(),
});

/** Décision ou action créée par la réunion (lien `produced_by`), recalculée après chaque opération sur elle (Q-14). */
export const guestProducedItemSchema = z.strictObject({
  id: idSchema,
  ref: shortText(64),
  typeLabel: shortText(200),
  title: shortText(500),
  /** Libellé de l'état dans la méthode du projet, s'il en a un. */
  state: shortText(200).nullable(),
  /** Faits clés déjà affichés au compte rendu (responsable, échéance, date), en texte. */
  keyFacts: shortText(2000),
});

export const guestAttachmentSchema = z.strictObject({
  id: idSchema,
  fileName: shortText(500),
  size: z.number().int().min(0),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});

/** Copie de réunion reçue, en lecture seule : ni identifiant d'élément du projet hors des objets produits, ni enregistrement. */
export const guestMeetingDocumentSchema = z.strictObject({
  meetingId: idSchema,
  projectId: idSchema,
  projectName: shortText(500),
  title: shortText(500),
  date: z.string().max(10).nullable(),
  meetingTypeLabel: shortText(200),
  category: z.string().max(40).nullable(),
  generalNotes: z.string().max(100_000),
  agenda: z.array(guestAgendaPointSchema).max(500),
  participants: z.array(guestParticipantSchema).max(500),
  attachments: z.array(guestAttachmentSchema).max(500),
  produced: z.array(guestProducedItemSchema).max(1000),
  /** Brouillon partagé (Q-7), tel quel (Q-21 (b)) ; `null` s'il n'y en a pas. */
  minutesDraft: z
    .strictObject({ sections: z.array(minutesSectionSchema).max(50), rev: z.number().int().min(1), updatedAt: timestamp, updatedBy: shortText(500) })
    .nullable(),
  /** Versions publiées, entières et telles quelles (Q-14, Q-21 (b)), de la plus ancienne à la plus récente. */
  minutesVersions: z
    .array(z.strictObject({ version: z.number().int().min(1), sections: z.array(minutesSectionSchema).max(50), publishedAt: timestamp, publishedBy: shortText(500), reason: shortText(2000).nullable() }))
    .max(200),
  /** Heure du point au calcul du document. */
  computedAt: timestamp,
});
export type GuestMeetingDocument = z.infer<typeof guestMeetingDocumentSchema>;

/** Copie de réunion reçue, résumée (« Réunions où je suis invité »). */
export interface GuestMeetingSummary {
  meetingId: string;
  projectId: string;
  projectName: string;
  title: string;
  date: string | null;
  meetingTypeLabel: string;
  category: string | null;
  minutesVersion: number | null;
  computedAt: Timestamp;
  /**
   * Copie reçue illisible sur ce poste (document non conforme au contrat, ou clé discordante) : la ligne est
   * **signalée** (titre explicite, autres champs vides) et les copies saines restent listées ; l'ouvrir rend
   * `INTERNAL` avec le motif (revue du 2026-10-14 zone 2 m4 — jamais une absence silencieuse, jamais une liste
   * entière masquée par une seule ligne). Absent pour une copie lisible.
   */
  unreadable?: true;
}

export interface MeetingsR48Results {
  'meetings.listInvited': GuestMeetingSummary[];
  'meetings.getGuestCopy': GuestMeetingDocument;
}
