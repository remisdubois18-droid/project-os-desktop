/**
 * CONTRAT DE MODULE « connectors » — responsable : Chantier J — Connecteurs vers des outils externes (UC-39).
 * Les méthodes de ce module sont préfixées par `connectors.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes (V1, local d'abord) :
 * - un connecteur échange par un **fichier** choisi par l'utilisateur : aucun réseau, aucun compte, aucun service ;
 * - une connexion appartient à un projet et décrit explicitement le fichier, le type d'objet, les correspondances
 *   (colonne ↔ champ) et le **système maître de chaque champ** (Project OS ou le fichier) ;
 * - synchronisation en deux temps : `connectors.analyse` (aucune écriture : changements de chaque côté depuis la
 *   dernière synchronisation, conflits, erreurs par ligne) puis `connectors.apply`, confirmé par un humain, qui
 *   n'écrit que si l'empreinte de l'analyse montrée est inchangée (fichier, objets, choix) ; sinon refus (CONFLICT) ;
 * - échec sans effet partiel : transaction, fichier écrit en dernier (fichier temporaire puis renommage, version
 *   précédente conservée dans l'espace) ; la cause est rendue ; reprendre = relancer l'analyse ;
 * - aucune suppression automatique : un objet absent du fichier ou une ligne disparue est signalé et ne disparaît
 *   que sur un choix explicite ;
 * - la confirmation de l'application vaut acceptation humaine (règle 5 de `docs/CONTRACTS.md`) : changements et
 *   états visés montrés ligne par ligne, conflits tranchés un à un, décision arrivant dans un état terminé
 *   confirmée à part, provenance `connector` et auteur enregistrés, aucune condition de transition contournée.
 */
import { z } from 'zod';
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, type ImportTargetOption } from './imports';
import { idSchema, revSchema, type ModuleApi } from './common';

/** Genres de connecteur : tableur d'échange bidirectionnel (CSV ou classeur XLSX, écart EC-30) et agenda sortant (fichier ICS, RFC 5545). */
export const CONNECTOR_KINDS = ['spreadsheet', 'calendar'] as const;
export type ConnectorKind = (typeof CONNECTOR_KINDS)[number];

/** Système maître d'un champ : Project OS ou le fichier externe. */
export const CONNECTOR_MASTERS = ['project', 'file'] as const;
export type ConnectorMaster = (typeof CONNECTOR_MASTERS)[number];

/** Cible d'une colonne du tableur d'échange : titre, statut, phase ou champ de la méthode. */
export const CONNECTOR_TARGET_PATTERN = /^(title|state|phase|field:[a-z][a-z0-9_]*)$/;

/** Limites d'un fichier d'échange (taille et nombre de lignes de données) : celles de l'import, à la lecture comme à l'écriture. */
export const CONNECTOR_MAX_BYTES = IMPORT_MAX_BYTES;
export const CONNECTOR_MAX_ROWS = IMPORT_MAX_ROWS;

/** Nom de la feuille d'un nouveau classeur d'échange XLSX, sans nom choisi (écart EC-30). */
export const CONNECTOR_DEFAULT_SHEET = 'Feuille1';

const pathParam = z.string().min(1).max(4096);
const labelParam = z.string().trim().min(1).max(200);
/** Nom d'une feuille de classeur : 31 caractères au plus, sans `: \ / ? * [ ]` (règle des tableurs). */
// Nom lu tel quel dans le classeur (une espace initiale fait partie du nom, revue NOUVEAU-D-6), jamais vide.
const sheetParam = z.string().min(1).max(31).refine((s) => s.trim() !== '', 'Nom de feuille vide.').regex(/^[^:\\/?*[\]]+$/, 'Nom de feuille invalide : 31 caractères au plus, sans : \\ / ? * [ ].');

export const spreadsheetConfigSchema = z.strictObject({
  /** Type d'objet synchronisé (un type par connexion). */
  typeKey: z.string().min(1).max(80),
  /**
   * Colonne des identifiants stables : la référence Project OS de chaque objet (ex. « A-12 »), écrite par Project OS.
   * Après la première synchronisation, une ligne est reconnue par cette référence, jamais par son titre.
   */
  idColumn: labelParam,
  /** Correspondances colonne ↔ champ et système maître de chaque champ (une colonne et une cible au plus une fois). */
  fields: z
    .array(
      z.strictObject({
        target: z.string().regex(CONNECTOR_TARGET_PATTERN).max(80),
        column: labelParam,
        master: z.enum(CONNECTOR_MASTERS),
      }),
    )
    .min(1)
    .max(200),
  /**
   * Correspondances de valeurs lues dans le fichier : cible (`state`, `phase`, `field:<clé>`) → libellé lu → clé
   * retenue (`''` = laisser vide). Sans correspondance, seuls le libellé ou la clé exacts sont reconnus.
   */
  valueMappings: z.record(z.string().max(80), z.record(z.string().max(500), z.string().max(80))).optional(),
  /**
   * Classeur XLSX (écart EC-30) : feuille synchronisée (par défaut la première ; nom de la feuille d'un nouveau
   * classeur, par défaut « Feuille1 »). Seules les cellules synchronisées de cette feuille changent.
   */
  sheet: sheetParam.optional(),
});
export type SpreadsheetConfig = z.infer<typeof spreadsheetConfigSchema>;

export const calendarConfigSchema = z.strictObject({
  /** Nom de l'agenda affiché par les applications d'agenda. */
  calendarName: labelParam,
  /** Événements exportés (Project OS est maître de tout l'agenda). */
  include: z.strictObject({
    /** Échéances des objets de trait `action` (rôle `due`). */
    actions: z.boolean(),
    /** Dates prévues des jalons de sortie de phase (`phases.plan`). */
    milestones: z.boolean(),
    /** Dates des objets de trait `meeting` (rôle `date`, sinon `start`). */
    meetings: z.boolean(),
  }),
});
export type CalendarConfig = z.infer<typeof calendarConfigSchema>;

/** Décisions possibles sur une ligne (voir `ConnectorSyncRow.allowed`). */
export const CONNECTOR_ROW_DECISIONS = ['create', 'skip', 'add', 'keep', 'restore_row', 'delete_item', 'unlink', 'remove_row'] as const;
export type ConnectorRowDecision = (typeof CONNECTOR_ROW_DECISIONS)[number];

/** Choix sur un conflit : garder la valeur de Project OS, prendre celle du fichier, ou ignorer (rien n'est écrit). */
export const CONNECTOR_RESOLUTIONS = ['project', 'file', 'ignore'] as const;
export type ConnectorResolution = (typeof CONNECTOR_RESOLUTIONS)[number];

export const syncChoicesSchema = z.strictObject({
  /** Conflit (`ConnectorFieldChange.conflictId`) → choix. Un conflit sans choix bloque sa ligne seulement. */
  conflicts: z.record(z.string().max(200), z.enum(CONNECTOR_RESOLUTIONS)).optional(),
  /** Ligne (`ConnectorSyncRow.id`) → décision parmi celles permises. Absent : décision proposée. */
  rows: z.record(z.string().max(200), z.enum(CONNECTOR_ROW_DECISIONS)).optional(),
});
export type SyncChoices = z.infer<typeof syncChoicesSchema>;

export const connectorsParams = {
  /** Connexions de l'espace, ou d'un projet ; retirées comprises sur demande. */
  'connectors.list': z.strictObject({ projectId: idSchema.optional(), includeArchived: z.boolean().optional() }).optional(),
  /** Détail d'une connexion : configuration, état (dernière synchronisation, erreurs, conflits en attente). */
  'connectors.get': z.strictObject({ id: idSchema }),
  /**
   * Préparation d'un tableur d'échange, sans écriture : champs du type (cibles), et, si le fichier existe, ses
   * colonnes et les correspondances proposées (modifiables).
   */
  'connectors.inspect': z.strictObject({ projectId: idSchema, typeKey: z.string().min(1).max(80), filePath: pathParam.optional(), sheet: sheetParam.optional() }),
  'connectors.create': z.strictObject({
    projectId: idSchema,
    kind: z.enum(CONNECTOR_KINDS),
    label: labelParam,
    filePath: pathParam,
    spreadsheet: spreadsheetConfigSchema.optional(),
    calendar: calendarConfigSchema.optional(),
  }),
  /** Modification de la connexion (révision optimiste). Le dernier état synchronisé des champs conservés est gardé. */
  'connectors.update': z.strictObject({
    id: idSchema,
    rev: revSchema,
    label: labelParam.optional(),
    filePath: pathParam.optional(),
    spreadsheet: spreadsheetConfigSchema.optional(),
    calendar: calendarConfigSchema.optional(),
  }),
  /** Retrait d'une connexion (motif obligatoire) : plus de synchronisation ; objets, fichier et historique conservés. */
  'connectors.archive': z.strictObject({ id: idSchema, rev: revSchema, reason: z.string().trim().min(1).max(2000) }),
  /** Analyse d'une synchronisation, sans aucune écriture, avec les choix déjà faits (conflits, décisions). */
  'connectors.analyse': z.strictObject({ id: idSchema, choices: syncChoicesSchema.optional() }),
  /** Application confirmée : même analyse, même empreinte, sinon refus ; tout ou rien. */
  'connectors.apply': z.strictObject({
    id: idSchema,
    fingerprint: z.string().min(1).max(128),
    choices: syncChoicesSchema.optional(),
    /** Confirmation distincte : obligatoire si l'analyse compte des décisions arrivant dans un état terminé. */
    confirmDecisionsTaken: z.boolean().optional(),
  }),
  /** Synchronisations d'une connexion (réussies et échouées), de la plus récente à la plus ancienne. */
  'connectors.syncs': z.strictObject({ connectionId: idSchema }),
  /** Détail d'une synchronisation : lignes, changements, conflits et choix, erreurs. */
  'connectors.getSync': z.strictObject({ id: idSchema }),
} as const;

/* ------------------------------------------------------------------ Résultats */

export interface ConnectorSyncCounts {
  /** Lignes qui modifient Project OS (mise à jour ou création). */
  toProject: number;
  /** Lignes qui modifient le fichier (valeur réécrite, ligne ajoutée ou retirée). */
  toFile: number;
  unchanged: number;
  /** Conflits (tous) et conflits encore sans choix. */
  conflicts: number;
  unresolved: number;
  errors: number;
  /** Lignes signalées : objet absent du fichier, objet supprimé dans Project OS, ligne ignorée. */
  signals: number;
}

/** Ce qu'une synchronisation a fait du fichier : laissé intact, réécrit ou créé (même en cas d'échec, NOUVEAU-J3-1). */
export type ConnectorFileOutcome = 'intact' | 'rewritten' | 'created';

export interface ConnectorLastSync {
  id: string;
  at: string;
  by: string;
  outcome: 'applied' | 'failed';
  fileOutcome: ConnectorFileOutcome;
  error: string | null;
  counts: ConnectorSyncCounts;
}

export interface ConnectorSummary {
  id: string;
  projectId: string;
  projectName: string;
  kind: ConnectorKind;
  label: string;
  filePath: string;
  fileName: string;
  /** Type d'objet synchronisé (tableur) ; `null` pour un agenda. */
  typeKey: string | null;
  typeLabel: string | null;
  spreadsheet: SpreadsheetConfig | null;
  calendar: CalendarConfig | null;
  rev: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  archivedAt: string | null;
  archivedBy: string | null;
  archiveReason: string | null;
  /** Dernière synchronisation (réussie ou échouée) et dernière réussite. */
  lastSync: ConnectorLastSync | null;
  lastAppliedAt: string | null;
  /** Objets reliés à une ligne du fichier (ou événements exportés). */
  linked: number;
  /** Conflits laissés « ignorés » à la dernière synchronisation réussie : ils réapparaîtront à la prochaine analyse. */
  pendingConflicts: number;
}

/** Changement d'une valeur entre le dernier état synchronisé, Project OS et le fichier. */
export interface ConnectorFieldChange {
  target: string;
  label: string;
  master: ConnectorMaster;
  /** Valeurs affichées : dernier état synchronisé (`null` = aucun), Project OS, fichier, résultat. */
  base: string | null;
  project: string;
  file: string;
  result: string;
  /**
   * `to_project` : Project OS reçoit la valeur ; `to_file` : le fichier est réécrit ; `conflict` : les deux côtés ont
   * changé différemment ; `none` : aucun écart ; `error` : la valeur du fichier est illisible.
   */
  direction: 'to_project' | 'to_file' | 'conflict' | 'none' | 'error';
  /** Identifiant du conflit, à trancher dans `SyncChoices.conflicts`. */
  conflictId: string | null;
  resolution: ConnectorResolution | null;
  /** Explication (ex. « modification du fichier remplacée : Project OS est maître »). */
  note: string | null;
}

export type ConnectorRowKind =
  | 'linked'
  | 'matched'
  | 'new_in_file'
  | 'new_in_project'
  | 'missing_in_file'
  | 'deleted_in_project'
  | 'event';

export type ConnectorRowStatus = 'update' | 'create' | 'remove' | 'unchanged' | 'conflict' | 'error' | 'signal' | 'skip';

export interface ConnectorSyncRow {
  /** Identifiant stable dans l'analyse : `item:<id>`, `line:<n>` (ligne nouvelle du fichier) ou `event:<uid>`. */
  id: string;
  kind: ConnectorRowKind;
  /** Ligne du fichier (1 = première ligne physique), `null` si l'objet n'y figure pas. */
  line: number | null;
  itemId: string | null;
  ref: string | null;
  title: string;
  status: ConnectorRowStatus;
  changes: ConnectorFieldChange[];
  /** Statut visé dans Project OS et étapes du workflow parcourues. */
  state: { from: string; to: string; steps: string[] } | null;
  /** Décision retenue et décisions permises (lignes nouvelles, disparues ou supprimées). */
  decision: ConnectorRowDecision | null;
  allowed: ConnectorRowDecision[];
  errors: string[];
  warnings: string[];
  /** Décision (type de trait `decision`) qui arrive dans un état terminé : confirmation distincte demandée. */
  decisionTaken: boolean;
}

/** Valeur lue dans une colonne de statut, de phase ou d'option, et sa correspondance (éditeur, C-J-7). */
export interface ConnectorValueChoice {
  /** Cible (`state`, `phase`, `field:<clé>`), clé de `SpreadsheetConfig.valueMappings`. */
  target: string;
  targetLabel: string;
  /** Libellé lu dans le fichier (espaces de bord retirés). */
  raw: string;
  /** Nombre de cellules (ou de valeurs d'options multiples) concernées. */
  count: number;
  /** Correspondance automatique (libellé ou clé identiques), sinon `null`. */
  automatic: string | null;
  /** Correspondance choisie par l'humain (`''` = laisser vide), sinon `null`. */
  mappedTo: string | null;
  /** Vrai si la valeur est reconnue (automatiquement ou par un choix) ; sinon les lignes concernées sont en erreur. */
  resolved: boolean;
  candidates: { key: string; label: string }[];
}

export interface ConnectorAnalysis {
  connection: ConnectorSummary;
  /** Première synchronisation : export des objets, ou rapprochement avec un fichier existant (référence puis titre). */
  first: boolean;
  file: {
    path: string;
    fileName: string;
    exists: boolean;
    format: 'csv' | 'xlsx' | 'ics';
    /** Classeur XLSX : feuille synchronisée ; `null` pour un CSV ou un agenda. */
    sheet: string | null;
    size: number | null;
    sha256: string | null;
    headers: string[];
    dataRows: number;
    /** Le fichier a changé depuis la dernière écriture par Project OS (agenda : il sera remplacé). */
    changedOutside: boolean;
  };
  rows: ConnectorSyncRow[];
  /** Tableur : valeurs lues et correspondances (statuts, phases, options) ; vide pour un agenda. */
  valueChoices: ConnectorValueChoice[];
  counts: ConnectorSyncCounts;
  decisionsTaken: number;
  /** Problèmes qui empêchent toute application (projet clôturé, colonne absente…). */
  problems: string[];
  warnings: string[];
  /** Rien à écrire d'aucun côté. */
  nothingToDo: boolean;
  /** Empreinte de l'analyse montrée (fichier, objets, connexion, choix) : à renvoyer à `connectors.apply`. */
  fingerprint: string;
}

export interface ConnectorSync {
  id: string;
  connectionId: string;
  projectId: string;
  at: string;
  by: string;
  outcome: 'applied' | 'failed';
  fileOutcome: ConnectorFileOutcome;
  /** Cause lisible d'un échec ; le projet n'est jamais modifié par un échec, le fichier selon `fileOutcome`. */
  error: string | null;
  fileName: string;
  /** Empreintes du fichier lu et du fichier écrit (`null` : absent ou inchangé). */
  fileBefore: string | null;
  fileAfter: string | null;
  /** Copie de la version précédente du fichier, dans le dossier de l'espace (chemin relatif). */
  previousCopy: string | null;
  counts: ConnectorSyncCounts;
  /** Confirmation distincte des décisions arrivant dans un état terminé. */
  decisionConfirmation: { count: number; confirmedBy: string; confirmedAt: string } | null;
}

export interface ConnectorSyncDetail extends ConnectorSync {
  /** Lignes telles qu'analysées et appliquées (changements, conflits et choix, erreurs). */
  rows: ConnectorSyncRow[];
  warnings: string[];
}

export interface ConnectorInspection {
  type: { key: string; label: string };
  /** Cibles possibles (titre, statut, phase, champs saisissables). */
  targets: ImportTargetOption[];
  /** `sheets` : feuilles d'un classeur XLSX existant (vide sinon) ; `sheet` : feuille lue. */
  file: { path: string; exists: boolean; format: 'csv' | 'xlsx'; headers: string[]; dataRows: number; sheets: string[]; sheet: string | null } | null;
  /** Correspondances proposées (modifiables) : colonne du fichier existant ou libellé du champ. */
  suggestion: SpreadsheetConfig;
  problems: string[];
}

export interface ConnectorsResults {
  'connectors.list': ConnectorSummary[];
  'connectors.get': ConnectorSummary;
  'connectors.inspect': ConnectorInspection;
  'connectors.create': ConnectorSummary;
  'connectors.update': ConnectorSummary;
  'connectors.archive': ConnectorSummary;
  'connectors.analyse': ConnectorAnalysis;
  'connectors.apply': ConnectorSyncDetail;
  'connectors.syncs': ConnectorSync[];
  'connectors.getSync': ConnectorSyncDetail;
}

export type ConnectorsApi = ModuleApi<typeof connectorsParams, ConnectorsResults>;
