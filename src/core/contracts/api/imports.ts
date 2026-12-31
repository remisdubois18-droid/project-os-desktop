/**
 * CONTRAT DE MODULE « imports » — responsable : Chantier H — Import d'un projet déjà commencé (UC-06).
 * Les méthodes de ce module sont préfixées par `imports.`. Seul le responsable du module modifie ce fichier.
 *
 * Principe : rien n'est écrit avant une confirmation humaine. `imports.preview` lit le fichier, propose les
 * correspondances (modifiables), convertit les valeurs, signale les erreurs ligne par ligne et propose les
 * rapprochements, sans rien écrire. `imports.execute` rejoue exactement la même analyse et n'écrit que si son
 * empreinte (`fingerprint`) est identique à celle de l'aperçu confirmé ; sinon, refus explicite (CONFLICT).
 */
import { z } from 'zod';
import { CONSTRAINT_TYPES } from '../../domain/task-constraint';
import { PAUSES_MAX } from '../../domain/task-pauses';
import { IMPORT_MAX_ROWS } from '../../imports/limits';
import { ASSIGNMENT_PARTS_MAX } from '../../resources';
import type { FieldType } from '../method';
import { idSchema, type ModuleApi } from './common';
import { importsBoardParams, type BoardImportPreview, type ImportedBoard } from './imports-board';

/** Encodages reconnus ; `auto` = BOM, sinon UTF-8 s'il est valide, sinon Windows-1252. */
export const IMPORT_ENCODINGS = ['auto', 'utf-8', 'windows-1252'] as const;
export type ImportEncodingChoice = (typeof IMPORT_ENCODINGS)[number];
/**
 * Encodage effectivement utilisé. UTF-16 LE ou BE : BOM, ou motif d'octets nuls sans ambiguïté (QA-01, QA-02 ;
 * `utf-16be` ajouté par le chantier R, LIV-20260930-1845-R).
 */
export type ImportEncoding = 'utf-8' | 'windows-1252' | 'utf-16le' | 'utf-16be';

/** Séparateurs reconnus ; `auto` = détection sur les premières lignes. `\t` = tabulation. */
export const IMPORT_DELIMITERS = ['auto', ';', ',', '\t'] as const;
export type ImportDelimiterChoice = (typeof IMPORT_DELIMITERS)[number];
export type ImportDelimiter = Exclude<ImportDelimiterChoice, 'auto'>;

/** Décision humaine sur une ligne : créer un objet, mettre à jour l'objet rapproché, ou ignorer la ligne. */
export const IMPORT_DECISIONS = ['create', 'update', 'skip'] as const;
export type ImportDecision = (typeof IMPORT_DECISIONS)[number];

/**
 * Cible d'une colonne : `''` (colonne ignorée), `title`, `ref` (référence, pour le rapprochement), `state`
 * (statut du workflow), `phase`, ou `field:<clé du champ>`.
 */
export const IMPORT_TARGET_PATTERN = /^(|title|ref|externalKey|state|phase|field:[a-z][a-z0-9_]*)$/;

/** Taille maximale d'un fichier importé et nombre maximal de lignes de données. */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
/** Taille maximale d'une partie XML décompressée d'un classeur (protection contre les archives piégées). */
export const IMPORT_MAX_XLSX_PART_BYTES = 64 * 1024 * 1024;
export { IMPORT_MAX_ROWS };
/** D-424 : liens entre tâches créés au plus par un import (au-delà : écartés et comptés). */
export const IMPORT_MAX_LINKS = 20_000;
/** D-424 : phrases de détail gardées au plus dans un bilan de liens. */
export const IMPORT_LINK_DETAILS_MAX = 200;

/**
 * D-424 (DATA-N08) : bilan des liens entre tâches d'un planning importé, dans l'aperçu (« seront créés ») et dans le lot (« créés »).
 * `ignored` : tâche absente ou non importée, type non géré, lien vers soi-même ou en double, dépendance circulaire, lien déjà
 * présent avec un autre type ou décalage. `adjusted` : parmi les créés, décalage arrondi au jour ou non repris. `details` : une
 * phrase par lien écarté ou ajusté (au plus `IMPORT_LINK_DETAILS_MAX`).
 */
export interface ImportLinksSummary {
  created: number;
  existing: number;
  ignored: number;
  adjusted: number;
  details: string[];
}

const pathParam = z.string().min(1).max(4096);

export const importSettingsSchema = z.strictObject({
  /** CSV : encodage et séparateur (`auto` par défaut). */
  encoding: z.enum(IMPORT_ENCODINGS).optional(),
  delimiter: z.enum(IMPORT_DELIMITERS).optional(),
  /** XLSX : feuille ; Access/ODB : table locale à lire (par défaut la première). */
  sheet: z.string().min(1).max(200).optional(),
  /**
   * Cible de chaque colonne, dans l'ordre des colonnes du fichier. Absent : correspondances proposées
   * automatiquement. Doit avoir autant d'entrées que le fichier a de colonnes.
   */
  mapping: z.array(z.string().regex(IMPORT_TARGET_PATTERN).max(80)).max(500).optional(),
  /**
   * Correspondances de valeurs choisies par l'humain : cible (`state`, `phase`, `field:<clé>`) → valeur lue
   * (telle qu'écrite dans le fichier, espaces de bord retirés) → clé retenue (état, phase ou option). `''` = laisser
   * vide (choix explicite, affiché dans l'aperçu).
   */
  /**
   * SEC-D-7 : au plus une cible par colonne du fichier (borne de `mapping`), et au plus une correspondance par
   * valeur lue — `IMPORT_MAX_ROWS` lignes au plus par import.
   */
  valueMappings: z
    .record(
      z.string().max(80),
      z.record(z.string().max(500), z.string().max(80)).refine((m) => Object.keys(m).length <= IMPORT_MAX_ROWS, 'Trop de correspondances pour une cible.'),
    )
    .refine((m) => Object.keys(m).length <= 500, 'Trop de cibles en correspondance de valeurs.')
    .optional(),
  /** Décision par ligne (clé : index de la ligne de données, à partir de 0). Absent : décision proposée. */
  /** Outil d'origine du fichier (clé d'un profil, ex. `jira`) : borne la clé externe, qui n'a de sens que dans son outil. */
  externalSource: z.string().min(1).max(80).optional(),
  decisions: z.record(z.string().regex(/^\d+$/), z.enum(IMPORT_DECISIONS)).refine((m) => Object.keys(m).length <= IMPORT_MAX_ROWS, 'Trop de décisions de lignes.').optional(),
  /** BAO-2 : garder la hiérarchie d'un planning (colonne « Niveau hiérarchique ») ; absent ou faux : import à plat, comme avant. */
  keepHierarchy: z.boolean().optional(),
  /**
   * D-337 : reprendre l'avancement réel (colonnes « % achevé », « Début réel », « Fin réelle ») et la référence (« Début de référence », « Fin de
   * référence ») d'un planning ; absent ou faux : rien de cela n'est repris, comme avant.
   */
  keepProgress: z.boolean().optional(),
  /**
   * D-424 (DATA-N08) : recréer les liens entre tâches d'un planning (prédécesseurs du XML de projet, du MPX ou du `.mpp`) dans le même lot que
   * les tâches ; absent ou faux : aucun lien créé, comme avant.
   */
  keepLinks: z.boolean().optional(),
  /**
   * D-1236 : type donné aux jalons d'un planning ; `''` ou absent : repris comme les autres tâches. L'aperçu propose un type (`ImportPreview.milestones`).
   */
  milestoneTypeKey: z.string().max(80).optional(),
});
export type ImportSettings = z.infer<typeof importSettingsSchema>;

/** Projet cible : existant, ou nouveau projet créé avec sa méthode au moment de l'exécution (jamais avant). */
export const importTargetSchema = z.union([
  z.strictObject({ projectId: idSchema }),
  z.strictObject({
    newProject: z.strictObject({
      name: z.string().trim().min(1).max(200),
      methodKey: z.string().min(1).max(120),
      methodVersion: z.string().min(1).max(32).optional(),
    }),
  }),
]);
export type ImportTarget = z.infer<typeof importTargetSchema>;

const previewParams = z.strictObject({
  target: importTargetSchema,
  sourcePath: pathParam,
  typeKey: z.string().min(1).max(80),
  settings: importSettingsSchema.optional(),
});

/** Noms d'en-têtes normalisés (sans accents ni casse) → cible ; un nom de colonne n'apparaît qu'une fois. */
export const savedMappingEntrySchema = z.strictObject({
  header: z.string().min(1).max(200),
  target: z.string().regex(IMPORT_TARGET_PATTERN).max(80),
});
const savedMappingParams = z.strictObject({
  projectId: idSchema,
  typeKey: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  entries: z.array(savedMappingEntrySchema).min(1).max(500),
  valueMappings: importSettingsSchema.shape.valueMappings,
  sheet: z.string().min(1).max(200).optional(),
  encoding: z.enum(IMPORT_ENCODINGS).optional(),
  delimiter: z.enum(IMPORT_DELIMITERS).optional(),
});

/**
 * Bornes d'une ligne de lot (REP-IMP-3, E) : l'aperçu refuse la ligne qui les dépasserait (clé externe, libellé de provenance,
 * message), au lieu de la tronquer.
 */
export const IMPORT_APPLY_LIMITS = { externalKey: 500, sourceLabel: 2000, message: 20_000 } as const;

/** Ligne d'un lot à appliquer : résultat à consigner et, pour une ligne écrite, ce que l'écriture doit contenir. */
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** D-337 : avancement réel repris d'un planning (mêmes valeurs que `items.setProgress`). */
const importProgressSchema = z.strictObject({ percentComplete: z.number().int().min(0).max(100), actualStart: isoDay.nullable(), actualEnd: isoDay.nullable() });
export type ImportProgress = z.infer<typeof importProgressSchema>;
/** D-559 : contrainte, date limite et demi-journées (D-1368) reprises d'un planning (mêmes valeurs que `items.setScheduling`). */
const importSchedulingSchema = z.strictObject({
  constraint: z.strictObject({ type: z.enum(CONSTRAINT_TYPES), date: isoDay.nullable() }).nullable(),
  deadline: isoDay.nullable(),
  halves: z.strictObject({ start: z.boolean(), end: z.boolean() }).optional(),
  /** Arrêts (D-1555). */
  pauses: z.array(z.strictObject({ from: isoDay, to: isoDay })).max(PAUSES_MAX).optional(),
});
export type ImportScheduling = z.infer<typeof importSchedulingSchema>;

const applyRowSchema = z.strictObject({
  index: z.number().int().min(0).max(IMPORT_MAX_ROWS),
  line: z.number().int().min(1).max(10_000_000),
  outcome: z.enum(['created', 'updated', 'unchanged', 'skipped', 'error']),
  title: z.string().max(2000),
  message: z.string().max(IMPORT_APPLY_LIMITS.message).nullable(),
  /** Objet rapproché ou mis à jour (lignes `updated`, `unchanged`) ; absent pour une création (créé par l'application). */
  itemId: idSchema.nullable(),
  itemRef: z.string().max(64).nullable(),
  write: z
    .strictObject({
      decision: z.enum(['create', 'update']),
      title: z.string().max(2000).nullable(),
      fields: z.record(z.string().max(80), z.unknown()),
      /** États successifs à parcourir par le workflow après l'écriture (vide : aucun changement de statut). */
      steps: z.array(z.string().max(120)).max(100),
      phase: z.string().max(120).nullable().optional(),
      sourceLabel: z.string().max(IMPORT_APPLY_LIMITS.sourceLabel),
      externalKey: z.string().max(IMPORT_APPLY_LIMITS.externalKey).nullable(),
      externalSource: z.string().max(80).nullable(),
      /** Mise à jour : révision de l'objet attendue (celle de l'aperçu confirmé) ; `null` pour une création. */
      rev: z.number().int().min(0).nullable(),
      /** BAO-2 : création sous l'élément de la ligne d'index donné du même lot (créé ou rapproché) ; absent : à la racine. */
      parentIndex: z.number().int().min(0).max(IMPORT_MAX_ROWS).optional(),
      /** D-337 (`keepProgress`) : avancement réel écrit après la ligne (`items.setProgress`) ; absent : inchangé. */
      progress: importProgressSchema.optional(),
      /** D-559 (`keepProgress`) : contrainte et date limite écrites après la ligne (`items.setScheduling`) ; absent : inchangées. */
      scheduling: importSchedulingSchema.optional(),
      /** D-1236 : type de l'élément créé, s'il n'est pas celui de l'import (jalon d'un planning). */
      typeKey: z.string().min(1).max(80).optional(),
      /** D-1525 : parts des autres personnes de la tâche, écrites après les lignes ; absent : inchangées. */
      shares: z.array(z.strictObject({ name: z.string().min(1).max(2000), percent: z.number().gt(0).max(100) })).max(ASSIGNMENT_PARTS_MAX).optional(),
    })
    .optional(),
});

const applyParams = z.strictObject({
  /** Identifiant du lot, choisi par le poste importateur (pas une entité imposée : il voyage dans les paramètres). */
  batchId: idSchema,
  target: importTargetSchema,
  typeKey: z.string().min(1).max(80),
  source: z.strictObject({
    name: z.string().min(1).max(255),
    sha256: z.string().max(128).nullable(),
    size: z.number().int().min(0).nullable(),
    encoding: z.enum(['utf-8', 'windows-1252', 'utf-16le', 'utf-16be']).nullable(),
    delimiter: z.enum([';', ',', '\t']).nullable(),
    sheet: z.string().max(200).optional(),
  }),
  settings: importSettingsSchema,
  decisionConfirmation: z.strictObject({ count: z.number().int().min(1), confirmedBy: z.string().max(200), confirmedAt: z.string().max(40) }).nullable(),
  rows: z.array(applyRowSchema).min(1).max(IMPORT_MAX_ROWS),
  /**
   * D-337 (`keepProgress`) : dates de référence du fichier, par index de ligne (créée, mise à jour ou inchangée) ; enregistrées comme nouvelle référence
   * du projet (`label`) après les lignes, sauf si la plus récente a déjà ces dates pour ces éléments. Absent : aucune référence.
   */
  reference: z
    .strictObject({ label: z.string().min(1).max(200), rows: z.array(z.strictObject({ index: z.number().int().min(0).max(IMPORT_MAX_ROWS), start: isoDay, end: isoDay })).max(IMPORT_MAX_ROWS) })
    .optional(),
  /**
   * D-424 (`keepLinks`) : liens à créer après les lignes, « la ligne `from` dépend de la ligne `to` » (type, décalage entier en jours de
   * travail) ; `ignored` et `details` : liens écartés dès l'aperçu, repris dans le bilan du lot. Absent : aucun lien.
   */
  links: z
    .strictObject({
      create: z
        .array(
          z.strictObject({
            from: z.number().int().min(0).max(IMPORT_MAX_ROWS),
            to: z.number().int().min(0).max(IMPORT_MAX_ROWS),
            type: z.enum(['fs', 'ss', 'ff', 'sf']),
            lagDays: z.number().int().min(-365).max(365),
            line: z.number().int().min(0),
            adjusted: z.string().max(500).optional(),
          }),
        )
        .max(IMPORT_MAX_LINKS),
      ignored: z.number().int().min(0),
      details: z.array(z.string().max(500)).max(IMPORT_LINK_DETAILS_MAX),
    })
    .optional(),
});
export type ImportApplyParams = z.infer<typeof applyParams>;

export const importsParams = {
  /** Capacité du lecteur Access facultatif sur ce poste, sans lecture d’un document utilisateur. */
  'imports.accessStatus': z.strictObject({ refresh: z.boolean().optional() }).optional(),
  'imports.odbStatus': z.strictObject({ refresh: z.boolean().optional() }).optional(),
  /** Aperçu complet de l'import, sans aucune écriture. */
  'imports.preview': previewParams,
  /** Exécution de l'aperçu confirmé (empreinte identique), dans une seule transaction. */
  'imports.execute': previewParams.extend({
    fingerprint: z.string().min(1).max(128),
    /**
     * Confirmation distincte (réponse H-5) : obligatoire si l'aperçu contient des décisions importées comme prises
     * (ligne d'un type de trait `decision` qui arrive dans un état terminé).
     */
    confirmDecisionsTaken: z.boolean().optional(),
  }),
  /** Lots d'import d'un projet (du plus récent au plus ancien). */
  'imports.list': z.strictObject({ projectId: idSchema }),
  /** Détail d'un lot : paramètres, fichier conservé, résultat de chaque ligne. */
  'imports.get': z.strictObject({ id: idSchema }),
  /**
   * Annulation d'un lot (proposition du chantier) : possible tant que les objets créés ou mis à jour n'ont pas été
   * modifiés depuis l'import et qu'aucun statut n'a été changé par une mise à jour ; refus expliqué sinon.
   * `added` : ce que la personne a vu partir avec les éléments créés (`revertible.added`, D-1442) ; `CONFLICT` si ce n'est plus cela.
   */
  'imports.revert': z.strictObject({ id: idSchema, reason: z.string().trim().min(1).max(2000), added: z.array(z.string().max(200)).max(50).optional(), detached: z.number().int().min(0).optional() }),
  /**
   * Écrit le compte rendu d'un lot en CSV (UTF-8 avec BOM, séparateur `;`) à l'emplacement choisi, hors de l'espace ;
   * un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`,
   * venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), de façon atomique ; dossier de
   * destination absent : refus.
   */
  'imports.exportReport': z.strictObject({ id: idSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  /**
   * Documents existants : liste les fichiers d'un dossier (sans sous-dossiers) comme documents à importer dans un
   * projet dont la méthode a un type de trait `document`, avec rapprochement par titre. Aucune écriture.
   */
  'imports.scanDocuments': z.strictObject({ projectId: idSchema, directory: pathParam, typeKey: z.string().min(1).max(80).optional() }),
  /**
   * Enregistre le lot d'un import de documents réalisé par `documents.importFile` (appelé fichier par fichier par
   * l'interface) : trace qui, quand, quel dossier, quels fichiers et quels résultats.
   */
  'imports.recordDocuments': z.strictObject({
    projectId: idSchema,
    /**
     * Identifiant du lot réservé par `imports.scanDocuments` et déjà porté par la provenance des documents créés
     * (`documents.importFile`, `origin.importId`) ; absent : nouvel identifiant (documents sans provenance d'import).
     */
    batchId: idSchema.optional(),
    directory: pathParam,
    typeKey: z.string().min(1).max(80),
    results: z
      .array(
        z.strictObject({
          fileName: z.string().min(1).max(500),
          /**
           * `updated` (S06, ajout) : fichier importé comme nouvelle version du document créé plus haut dans le même lot (même
           * `itemId`, provenance de ce lot) ; jamais un document qui existait avant le lot.
           */
          outcome: z.enum(['created', 'updated', 'skipped', 'error']),
          itemId: idSchema.optional(),
          message: z.string().max(2000).optional(),
        }),
      )
      .min(1)
      .max(IMPORT_MAX_ROWS),
  }),
  /* Correspondances enregistrées par nom de colonne (P4a, UC-06) : par projet et type d'objet. */
  'imports.mappings.list': z.strictObject({ projectId: idSchema, typeKey: z.string().min(1).max(80).optional() }),
  /** Enregistre sous un nom (remplace la correspondance du même nom pour ce projet et ce type). */
  'imports.mappings.save': savedMappingParams,
  'imports.mappings.delete': z.strictObject({ projectId: idSchema, id: idSchema }),
  ...importsBoardParams,
} as const;

/* ------------------------------------------------------------------ Résultats */

export interface ImportTargetOption {
  /**
   * Valeur de correspondance (voir `IMPORT_TARGET_PATTERN`). `externalKey` (numéro de ticket de l'outil d'origine, D-41) est de
   * genre `ref` : une colonne d'identification en texte libre, lue sans conversion.
   */
  key: string;
  label: string;
  kind: 'title' | 'ref' | 'state' | 'phase' | 'field';
  fieldType: FieldType | null;
  required: boolean;
  /** Valeurs admises (états, phases, options), pour les correspondances de valeurs. */
  values: { key: string; label: string }[];
}

export interface ImportColumn {
  index: number;
  header: string;
  /** Cible retenue (`''` = ignorée). */
  target: string;
  /** Cible proposée automatiquement. */
  suggested: string;
  /** Premières valeurs non vides de la colonne. */
  samples: string[];
  /** Type et diagnostics du lecteur de base de données ; absents pour les sources textuelles. */
  sourceType?: string;
  sourceDiagnostics?: TypedImportDiagnostic[];
}

/** Valeur lue qui ne correspond à aucun état, phase ou option : une correspondance humaine est nécessaire. */
export interface ImportValueChoice {
  target: string;
  targetLabel: string;
  raw: string;
  /** Nombre de lignes concernées. */
  count: number;
  /** Clé choisie (`''` = laisser vide), `null` = pas encore choisie (les lignes sont en erreur). */
  mappedTo: string | null;
  /** Correspondance automatique (libellé ou clé identique), s'il y en a une. */
  automatic: string | null;
  candidates: { key: string; label: string }[];
}

export type ImportRowStatus = 'create' | 'update' | 'unchanged' | 'skip' | 'error';

/**
 * Codes stables des avertissements d'une ligne (revue de la relance 1 de J, NOUVEAU-J-3) : un appelant écarte ou
 * reformule ceux qu'il couvre déjà sans filtrer sur le texte. `method_rule` : alerte d'une règle de la méthode,
 * relevée par le contrôle du noyau.
 */
export const IMPORT_WARNING_CODES = [
  'other_type_ref',
  'ambiguous_title',
  'unknown_ref',
  'duplicate_ref',
  'duplicate_external_key',
  'same_title_other_ref',
  'other_planning',
  'duplicate_title',
  'already_matched',
  'decision_taken',
  'method_rule',
] as const;
export type ImportWarningCode = (typeof IMPORT_WARNING_CODES)[number];
export interface ImportRowWarning {
  code: ImportWarningCode;
  message: string;
}

export interface ImportRowPreview {
  /** Index de la ligne de données (0 = première ligne après l'en-tête). */
  index: number;
  /** Numéro de ligne dans le fichier (1 = première ligne physique). */
  line: number;
  title: string;
  status: ImportRowStatus;
  /** Décision proposée et décision retenue ; `null` pour une ligne en erreur. */
  proposed: ImportDecision | null;
  decision: ImportDecision | null;
  allowed: ImportDecision[];
  /** Objet existant rapproché. */
  match: { itemId: string; ref: string; title: string; by: 'ref' | 'title' | 'external' } | null;
  /** Plusieurs objets possibles : aucun rapprochement automatique. */
  ambiguous: { itemId: string; ref: string; title: string }[];
  /** Ligne du fichier dont celle-ci est le doublon (même référence ou même titre). */
  duplicateOf: number | null;
  /** Valeurs converties, telles qu'elles seront enregistrées. */
  cells: { target: string; label: string; raw: string; display: string; sourceKind?: TypedImportSourceKind }[];
  /** Statut visé et étapes du workflow parcourues pour l'atteindre. */
  state: { key: string; label: string; steps: string[] } | null;
  /** Mise à jour : valeurs modifiées. */
  changes: { label: string; before: string; after: string }[];
  errors: { column: string | null; message: string }[];
  warnings: string[];
  /** Les mêmes avertissements avec un code stable, dans le même ordre. */
  warningDetails: ImportRowWarning[];
  /**
   * Décision importée comme prise : type de trait `decision` qui arrive dans un état terminé. Exige une confirmation
   * distincte à l'exécution (réponse H-5).
   */
  decisionTaken: boolean;
  /** BAO-2 (`keepHierarchy`) : ligne du fichier sous laquelle l'élément créé sera rangé ; absent : à la racine. */
  parentLine?: number;
  /** D-337 (`keepProgress`) : avancement réel qui sera écrit (création, ou mise à jour qui le change) ; absent : aucun. */
  progress?: ImportProgress;
  /** D-559 (`keepProgress`) : contrainte et date limite qui seront écrites ; absent : aucun changement. */
  scheduling?: ImportScheduling;
  /** D-337 (`keepProgress`) : dates de la référence du fichier pour cette ligne ; absent : aucune. */
  reference?: { start: string; end: string };
  /** D-1236 : nom du type de l'élément, s'il n'est pas celui de l'import (jalon d'un planning). */
  typeLabel?: string;
  /** D-1525 : partage de la charge qui sera écrit, le responsable en premier avec ce qui lui revient ; absent : aucun, ou inchangé. */
  shares?: { name: string; percent: number }[];
}

export type TypedImportSourceKind = 'null' | 'text' | 'integer' | 'decimal' | 'float' | 'boolean' | 'local-datetime' | 'unsupported' | 'excluded';

export interface TypedImportColumn {
  index: number;
  name: string;
  dataType: string;
  nullable: boolean;
  precision?: number;
  scale?: number;
  calculated: boolean;
  hyperlink: boolean;
  supported: boolean;
}

export interface TypedImportDiagnostic {
  code: string;
  severity: 'warning' | 'error';
  table: string;
  columnIndex?: number;
  rowIndex?: number;
  message: string;
}

/** Noms historiques Access maintenus ; la table typée est commune aux bases locales. */
export type AccessSourceKind = TypedImportSourceKind;
export type AccessImportColumn = TypedImportColumn;
export type AccessImportDiagnostic = TypedImportDiagnostic;

export const ODB_STATUS_CODES = [
  'AVAILABLE', 'PLATFORM_UNSUPPORTED', 'ENGINE_MISSING', 'ENGINE_INCOMPLETE',
  'SANDBOX_UNAVAILABLE', 'READ_ONLY_UNAVAILABLE', 'PROTOCOL_INVALID',
  'EXTERNAL_CONNECTION', 'EXTERNAL_TABLE', 'MACRO_CONTENT', 'DRIVER_OPTIONS_UNSUPPORTED',
  'UNSUPPORTED_COLUMN', 'LIMIT_EXCEEDED', 'CORRUPT_SOURCE', 'ENCRYPTED_UNSUPPORTED',
] as const;
export type OdbStatusCode = (typeof ODB_STATUS_CODES)[number];
/** Lecteur de Project OS lui-même (D-751) : aucun composant à installer, page isolée. */
export interface OdbIntegratedIdentity {
  protocol: 1;
  isolationProfile: 'sealed-page-v1';
  /** Version des règles de lecture : un aperçu fait avec d'autres règles est à refaire. */
  readerVersion: string;
}
/** LibreOffice du poste, sur Debian 13 seulement. */
export interface OdbLibreOfficeIdentity {
  protocol: 1;
  bridgeSha256: string;
  isolationProfile: 'linux-base-v1';
  /** Empreinte du runtime calculée par le backend local, pas fournie par le document. */
  runtimeFingerprint: string;
  libreOfficeVersion: string;
  engines: { engine: 'hsqldb' | 'firebird'; version: string }[];
}
export type OdbComponentIdentity = OdbIntegratedIdentity | OdbLibreOfficeIdentity;
export interface OdbReaderStatus {
  state: 'missing' | 'incomplete' | 'available' | 'unsupported';
  code: OdbStatusCode;
  message: string;
  component: OdbComponentIdentity | null;
}

export interface AccessComponentIdentity {
  protocol: 1;
  engineVersion: string;
  engineSha256: string;
  bridgeSha256: string;
}

export interface AccessReaderStatus {
  state: 'available' | 'missing' | 'incomplete';
  message: string;
  /** Java 21 minimum ; présence seule insuffisante pour l’état available. */
  runtime: { version: string; path: string } | null;
  component: AccessComponentIdentity | null;
}

export interface ImportSource {
  fileName: string;
  /**
   * Format lu : texte délimité (CSV), classeur XLSX (feuille simple), contacts vCard, planification MPX ou XML de projet
   * MSPDI (`vcf`, `mpx`, `mspdi` : ajouts du chantier R, EC-45 ; pour MPX et MSPDI, `sheets` et `sheet` désignent la
   * table lue : « Tâches » ou « Ressources »).
   */
  format: 'csv' | 'xlsx' | 'vcf' | 'mpx' | 'mspdi' | 'ics' | 'accdb' | 'odb';
  /** Source Access originale conservée ; les empreintes sont vérifiées par le backend. */
  access?: AccessComponentIdentity & { fileFormat: string; columns: AccessImportColumn[]; diagnostics: AccessImportDiagnostic[] };
  /** ODB embarqué local ; capacités et identité recontrôlées avant l’import. */
  odb?: OdbComponentIdentity & {
    fileFormat: 'odb-hsqldb' | 'odb-firebird';
    engine: 'libreoffice-hsqldb' | 'libreoffice-firebird' | 'project-os-hsqldb' | 'project-os-firebird';
    databaseVersion: string;
    columns: TypedImportColumn[];
    diagnostics: TypedImportDiagnostic[];
  };
  size: number;
  sha256: string;
  /** CSV : encodage retenu (`null` pour un classeur). */
  encoding: ImportEncoding | null;
  /** Vrai si l'encodage a été déterminé automatiquement. */
  encodingDetected: boolean;
  bom: boolean;
  /** CSV : séparateur retenu (`null` pour un classeur). */
  delimiter: ImportDelimiter | null;
  delimiterDetected: boolean;
  /** Feuilles du classeur ou tables locales de la base, et sélection effectivement lue. */
  sheets: string[];
  sheet: string | null;
  headerLine: number;
  dataRows: number;
  emptyLines: number;
}

export interface ImportPreview {
  project: { id: string | null; name: string; methodKey: string; methodVersion: string; isNew: boolean };
  type: { key: string; label: string };
  source: ImportSource;
  columns: ImportColumn[];
  targets: ImportTargetOption[];
  valueChoices: ImportValueChoice[];
  rows: ImportRowPreview[];
  counts: Record<ImportRowStatus, number>;
  /** Nombre de lignes à écrire signalées « décision importée comme prise ». */
  decisionsTaken: number;
  /** Problèmes qui empêchent toute exécution (ex. aucune colonne pour le titre). */
  problems: string[];
  /** D-337 (`keepProgress`) : lignes gardées qui portent des dates de référence (enregistrées comme nouvelle référence) ; absent : aucune. */
  referenceRows?: number;
  /** D-424 (`keepLinks`) : liens entre tâches qui seront créés et écartés ; absent : réglage non coché ou table sans liens. */
  links?: ImportLinksSummary;
  /**
   * D-1236 : jalons du planning, type retenu (`''` : comme les autres tâches), type proposé d'office et types possibles ; absent : aucun jalon, ou
   * un type importé qui est déjà un jalon.
   */
  milestones?: { count: number; typeKey: string; proposed: string; types: { key: string; label: string }[] };
  /** Empreinte de l'aperçu : à renvoyer à `imports.execute`. */
  fingerprint: string;
}

export type ImportOutcome = 'created' | 'updated' | 'unchanged' | 'skipped' | 'error';

export interface ImportRowResult {
  index: number;
  line: number;
  outcome: ImportOutcome;
  itemId: string | null;
  ref: string | null;
  title: string;
  message: string | null;
}

export interface ImportBatch {
  id: string;
  projectId: string;
  kind: 'items' | 'documents';
  typeKey: string;
  typeLabel: string;
  /** Nom du fichier (ou du dossier pour un import de documents). */
  fileName: string;
  fileSha256: string | null;
  size: number | null;
  encoding: ImportEncoding | null;
  delimiter: ImportDelimiter | null;
  /** Copie du fichier source conservée dans l'espace (chemin relatif), si applicable. */
  storedPath: string | null;
  counts: Record<ImportOutcome, number>;
  createdAt: string;
  createdBy: string;
  revertedAt: string | null;
  revertedBy: string | null;
  revertReason: string | null;
  /**
   * Annulation possible, sinon motifs du refus. `kept` : ce qu'une annulation possible ne rendra pourtant pas ; absent : elle rend tout.
   * `added` : travail ajouté depuis sur les éléments créés, qui part à la corbeille avec eux (« 3 commentaires ») ; `detached` : nombre de leurs
   * sous-éléments créés depuis, qui restent sans élément parent (D-1442). Absents : rien.
   */
  revertible: { ok: boolean; reasons: string[]; kept?: string[]; added?: string[]; detached?: number };
  /** D-1530 : tableau repris de Trello ou de Planner par ce lot ; absent : import ordinaire. */
  board?: ImportedBoard;
}

export interface ImportBatchDetail extends ImportBatch {
  /** Confirmation distincte des décisions importées comme prises : qui, quand, combien (`null` s'il n'y en avait pas). */
  decisionConfirmation: { count: number; confirmedBy: string; confirmedAt: string } | null;
  /** Paramètres confirmés (correspondances, décisions). */
  settings: ImportSettings;
  rows: ImportRowResult[];
  /** D-424 (`keepLinks`) : liens entre tâches créés et écartés par ce lot ; absent : aucun lien demandé. */
  links?: ImportLinksSummary;
}

export interface DocumentCandidate {
  fileName: string;
  path: string;
  size: number;
  extension: string;
  /** Titre proposé : nom du fichier sans extension. */
  title: string;
  /** Document existant du même titre (normalisé) dans le projet. */
  match: { itemId: string; ref: string; title: string } | null;
  /** Motif si le fichier ne peut pas être importé (taille, fichier temporaire…). */
  problem: string | null;
  /** S06 (ajout) : date de modification du fichier (ISO), qui range les versions d'un même document. */
  modifiedAt: string;
}

/**
 * S06 (ajout) : fichiers proposés comme versions d'un seul document (même nom une fois la marque de version retirée, même
 * extension ; règle `groupDocumentVersions` de `src/core/imports/plan.ts`). Seulement des fichiers sans motif.
 */
export interface DocumentVersionGroup {
  /** Titre proposé du document : nom commun, sans la marque de version. */
  title: string;
  /** Noms des fichiers, dans l'ordre proposé des versions (marque du nom, puis date du fichier). */
  files: string[];
  /** Conflit de date et noms ambigus, à vérifier avant l'import. */
  notes: string[];
  /** Document existant de ce titre (normalisé) dans le projet. */
  match: { itemId: string; ref: string; title: string } | null;
}

export interface DocumentScan {
  /** Identifiant réservé pour le lot (rien n'est écrit) : à passer en `origin.importId` puis à `imports.recordDocuments`. */
  batchId: string;
  directory: string;
  types: { key: string; label: string }[];
  typeKey: string | null;
  files: DocumentCandidate[];
  /**
   * S06 (ajout) : versions d'un même document proposées ; l'écran les montre, Claire corrige l'ordre ou sépare. Toujours
   * rendu par `imports.scanDocuments` ; facultatif pour un examen construit ailleurs (absent : aucun groupe).
   */
  versionGroups?: DocumentVersionGroup[];
}

export interface ImportSavedMapping {
  id: string;
  projectId: string;
  typeKey: string;
  name: string;
  entries: { header: string; target: string }[];
  valueMappings: NonNullable<ImportSettings['valueMappings']>;
  sheet: string | null;
  encoding: ImportEncodingChoice | null;
  delimiter: ImportDelimiterChoice | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ImportsResults {
  'imports.accessStatus': AccessReaderStatus;
  'imports.odbStatus': OdbReaderStatus;
  'imports.preview': ImportPreview;
  'imports.execute': ImportBatchDetail;
  'imports.list': ImportBatch[];
  'imports.get': ImportBatchDetail;
  'imports.revert': ImportBatchDetail;
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). */
  'imports.exportReport': { path: string; replaced: boolean };
  'imports.scanDocuments': DocumentScan;
  'imports.recordDocuments': ImportBatchDetail;
  'imports.mappings.list': ImportSavedMapping[];
  'imports.mappings.save': ImportSavedMapping;
  'imports.mappings.delete': { id: string };
  'imports.previewBoard': BoardImportPreview;
  'imports.executeBoard': ImportBatchDetail;
}

export type ImportsApi = ModuleApi<typeof importsParams, ImportsResults>;
