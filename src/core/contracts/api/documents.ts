/**
 * CONTRAT DE MODULE « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Les méthodes de ce module sont préfixées par `documents.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un document géré EST un objet (`Item`) d'un type portant le trait `document` ; son statut documentaire est le
 *   workflow du type (configuré dans la méthode). Le module stocke les compléments : versions de fichier, modèle
 *   d'origine, correspondances utilisées, valeurs de référence au moment de la génération ;
 * - un modèle est un fichier (DOCX d'abord, hypothèse réversible derrière un adaptateur de format) importé dans
 *   l'espace, versionné (versions publiées immuables), rattaché à une méthode et à un type de document ;
 * - chaque emplacement du modèle est relié EXPLICITEMENT à une donnée ; une valeur absente est signalée, jamais
 *   inventée ; une divergence est présentée avec sa provenance, l'humain choisit ; aucune correction silencieuse ;
 * - une nouvelle version de document ne remplace jamais une version existante.
 */
import { z } from 'zod';
import type { FieldValue, Item, Timestamp } from '../entities';
import type { Issue } from '../errors';
import { KEY_PATTERN, type StateCategory } from '../method';
import { fileRefSchema, isSafeFileRefName } from '../capture';
import { fieldValuesSchema, idSchema, replayIdSchema, type ModuleApi } from './common';
import type { OnePreviewMetadata, OneReaderStatus } from '../../documents/one';
import { CONTROL_CHARS, PRINT_MAX_COLUMNS, PRINT_MAX_IDS, PRINT_MAX_IDS_PER_COLUMN } from '../../domain/board-print';
import { TIMELINE_PRINT_MAX_GROUPS, TIMELINE_PRINT_MAX_IDS, TIMELINE_PRINT_MAX_IDS_PER_GROUP } from '../../documents/timeline-print';
// SCHEMAS (ajout) : le contenu d'un schéma est le schéma `zod` du noyau ; le contrat l'importe, il ne le recopie pas.
import { DIAGRAM_EXPORT_FORMATS, DIAGRAM_PNG_LIMITS, diagramModelSchema, type AnyDiagramModel, type DiagramExportFormat } from '../../diagrams';
import { documentsExportsParams, type DocumentsExportsResults } from './documents-exports';

/* ------------------------------------------------------------------ Sources de données et correspondances */

/**
 * Source d'une valeur simple, sous forme de chemin :
 * - `project.name`, `project.code`, `project.description`, `project.method`, `project.fields.<clé>` ;
 * - `doc.ref`, `doc.title`, `doc.state`, `doc.fields.<clé>` (l'objet document lui-même) ;
 * - `generation.date`, `generation.author`, `generation.version` ;
 * - données dérivées (BAO-13 étape 2, D-274) : `phases.current`, `phases.milestone` (étape en cours et son jalon de sortie),
 *   `stats.overdue`, `stats.done`, `stats.open` (nombres d'éléments vivants), `budget.totals` (totaux du budget, repris
 *   seulement pour un compte qui lit tout le budget du projet ; sinon rien).
 * Colonne d'une liste : `ref`, `title`, `state`, `fields.<clé>` (champ du type listé) ; liste des étapes (`@etapes`) :
 * `label`, `status`, `milestone`, `plannedEnd`, `exitedAt`.
 *
 * **Modèle de compte rendu de réunion — liste de sources FERMÉE** (CR-MODELE, D-282, CH-312 ; contrat écrit à l'étape 0,
 * branché à l'étape 1). Un tel modèle ne lit que la réunion, la version publiée exportée et l'identité du projet ; jamais un
 * élément du projet (sinon fuite vers qui lit seulement la réunion). Valeurs simples, toutes énumérées
 * (`MINUTES_SCALAR_SOURCES`, plus `reunion.fields.<clé>`) :
 * - version publiée (`cr.*`, figée) : `cr.version` (numéro), `cr.publishedAt` (date de publication, JJ/MM/AAAA comme `generation.date`),
 *   `cr.publishedBy` (qui a publié), `cr.reason` (motif de correction ; absent en version 1, signalé), `cr.meetingType`
 *   (libellé du type de réunion de la version), `cr.participants` (texte de la première section de nature `participants` de
 *   la version publiée, jamais la liste vivante), `cr.section.<clé>` (texte de la section de clé `<clé>` de la version
 *   publiée ; absente : signalée) ;
 * - réunion (`reunion.*`, lue au moment de l'export) : `reunion.ref`, `reunion.title`, `reunion.date`, `reunion.state`
 *   (libellé du statut), `reunion.type` (libellé du type de réunion actuel), `reunion.fields.<clé>` (champ de l'objet réunion)
 *   **sauf** les champs de type `reference` (`MINUTES_REUNION_EXCLUDED_FIELD_TYPES` : ils nommeraient un élément du projet ;
 *   refusés à la validation quand le type est connu, jamais rendus sinon) ;
 * - projet : `project.name`, `project.code` seulement ;
 * - génération : `generation.date` = date de publication de la version, `generation.author` = qui l'a publiée,
 *   `generation.version` = numéro de la version (aucune lecture de l'horloge : rendu reproductible, nom de pièce stable) ;
 * - une seule liste : clé réservée `@cr.sections` (`MINUTES_SECTIONS_LIST`, précédent `@etapes` : `@` est impossible dans une
 *   clé de type), une ligne par section de la version publiée dans son ordre, filtre `all` seulement, colonnes `title`,
 *   `body`, `kind`, `key` (`MINUTES_LIST_COLUMNS`).
 * Un texte sur plusieurs lignes garde ses sauts de ligne (paragraphes du modèle). Les préfixes `cr.` et `reunion.`
 * (`MINUTES_SOURCE_PREFIXES`) et la liste `@cr.sections` sont **interdits dans tout autre modèle** (refus à la validation des
 * correspondances et à la publication) ; un modèle de compte rendu qui nomme une source hors de cette liste est refusé.
 */
export type SourcePath = string;

/** Préfixes réservés au modèle de compte rendu (CR-MODELE) : interdits ailleurs. */
export const MINUTES_SOURCE_PREFIXES = ['cr.', 'reunion.'] as const;
/** Valeurs simples permises dans un modèle de compte rendu, hors `cr.section.<clé>` et `reunion.fields.<clé>` (motifs). */
export const MINUTES_SCALAR_SOURCES = [
  'cr.version',
  'cr.publishedAt',
  'cr.publishedBy',
  'cr.reason',
  'cr.meetingType',
  'cr.participants',
  'reunion.ref',
  'reunion.title',
  'reunion.date',
  'reunion.state',
  'reunion.type',
  'project.name',
  'project.code',
  'generation.date',
  'generation.author',
  'generation.version',
] as const;
/** Motifs de chemins permis en plus : texte d'une section de la version publiée, champ de l'objet réunion (hors `reference`). */
export const MINUTES_SOURCE_PATTERNS = { section: 'cr.section.', meetingField: 'reunion.fields.' } as const;
/** Types de champ de la réunion jamais lus par un modèle de compte rendu. */
export const MINUTES_REUNION_EXCLUDED_FIELD_TYPES = ['reference'] as const;
/** Clé de liste réservée : sections de la version publiée du compte rendu. */
export const MINUTES_SECTIONS_LIST = '@cr.sections';
/** Colonnes de la liste `@cr.sections`. */
export const MINUTES_LIST_COLUMNS = ['title', 'body', 'kind', 'key'] as const;
/**
 * Formats de modèle admis pour un compte rendu et formats de fichier que chacun donne (`meetings.exportMinutes`) : le rendu
 * se fait dans le format du modèle ; `pdf` en est la conversion par le convertisseur facultatif du poste. Aucun autre format
 * de modèle (ni `docm` et autres variantes à macros, ni `fodt`, `rtf`, tableurs ou présentations : refus à l'import comme
 * modèle de compte rendu et à l'export) ; jamais de conversion DOCX ↔ ODT.
 */
export const MINUTES_TEMPLATE_OUTPUTS = { docx: ['docx', 'pdf'], odt: ['odt', 'pdf'] } as const satisfies Partial<Record<TemplateFormat, readonly string[]>>;

/*
 * Contrat des étapes 1 et 2 de CR-MODELE (déclaré à l'étape 0, AJOUTÉ aux schémas par l'étape qui l'implémente, dans le même
 * commit : aucun paramètre accepté puis ignoré entre-temps). Aucune méthode nouvelle, donc aucune clé nouvelle au catalogue
 * des droits (`src/core/access/**` intouché) ; aucune colonne ni migration (C-d) :
 * 1. Marque « modèle de compte rendu » (C-d) : **déduite**, jamais stockée. Un modèle est de compte rendu si et seulement s'il
 *    est sans rattachement (`methodKey` nul) et que les correspondances de sa dernière version (brouillon s'il existe, sinon
 *    publiée) nomment au moins une source `cr.*` ou `reunion.*` ou la liste `@cr.sections`. Un brouillon encore sans
 *    correspondance n'est pas marqué : c'est un modèle ordinaire sans rattachement, qui le devient par sa première
 *    correspondance `cr.*` / `reunion.*` (choix fait dans l'éditeur, état d'écran seulement). Rattacher un modèle marqué à une
 *    méthode est refusé (retirer d'abord ses sources de compte rendu).
 * 2. Publication sans rattachement (étape 1, `documents.publishTemplateVersion`) : permise pour un modèle marqué seulement,
 *    après validation contre la liste fermée (`methodVersion` sans objet) ; un modèle non marqué garde la règle actuelle.
 * 3. Catalogue des sources (étape 1) : `documents.sources` accepte en plus `{ usage: 'minutes', meetingId? }` (union avec la
 *    forme actuelle, inchangée) ; résultat `SourceCatalog` avec `methodKey`/`methodVersion`/`typeKey` vides, valeurs de la
 *    liste fermée, liste `@cr.sections`, et les champs `reunion.fields.<clé>` du type de la réunion désignée (hors
 *    `reference`) quand `meetingId` est donné et lisible par le compte (lecture par `meetings.get`, droits du compte de l'appel).
 * 4. Validation des correspondances d'un modèle sans rattachement (étape 1, `documents.validateBindings`) : modèle marqué →
 *    liste fermée ; `reunion.fields.<clé>` accepté par sa forme (clé de champ), le type étant contrôlé au rendu.
 * 5. Aperçu sur une réunion (étape 1 pour le service, étape 2 pour l'écran) : `documents.previewTemplate` accepte en plus
 *    `meetingId` et `minutesVersion` (exclusifs de `projectId`) ; `TemplatePreview.mode` reçoit `'meeting'`. La réunion est lue
 *    par `meetings.get` sous le compte de l'appel (refus s'il ne la lit pas), la version doit être publiée (dernière par défaut).
 * 6. Présélection (C-b, étape 2) : **faite par l'écran** sur `documents.listTemplates` (le paramètre `usage: 'minutes'` n'est pas
 *    implanté ; règle appliquée par `TemplatesPage.tsx` et `MinutesPanel.tsx`) → modèles marqués ayant une version
 *    publiée et non archivés, triés par date de publication de leur dernière version publiée, la plus récente d'abord ; le
 *    premier est présélectionné, le choix se fait à chaque création ; aucun lien à un type de réunion. Un modèle neutre de
 *    compte rendu est fourni (bibliothèque, étape 1, `library-minutes.ts`).
 * 7. Rendu (étape 1) : service interne du module documents, publié sous une clé `session.service` (précédent
 *    `PEOPLE_DIRECTORY_SERVICE`), appelé par `minutes-export.ts` à l'étape 2 ; il reçoit le compte de l'appel et ne lit la
 *    réunion que par l'API.
 */

export const LIST_FILTERS = ['all', 'open', 'closed'] as const;
/** Objets listés : tous, ouverts (catégories à faire / en cours ou sans workflow), terminés ou annulés. */
export type ListFilter = (typeof LIST_FILTERS)[number];

export interface ScalarBinding {
  slot: string;
  kind: 'scalar';
  source: SourcePath;
  /** Libellé de la source au moment de la correspondance (détection d'un champ renommé). */
  label: string;
}

export interface ListColumnBinding {
  column: string;
  source: SourcePath;
  label: string;
}

export interface ListBinding {
  slot: string;
  kind: 'list';
  /**
   * Type d'objet listé (clé dans la méthode), ou liste réservée `@etapes` (« Étapes du projet », BAO-13 étape 2 : une ligne
   * par étape de la méthode ; `@` est impossible dans une clé de type).
   */
  typeKey: string;
  /** Libellé du type au moment de la correspondance. */
  label: string;
  filter: ListFilter;
  columns: ListColumnBinding[];
}

export type Binding = ScalarBinding | ListBinding;

export interface SourceOption {
  source: SourcePath;
  label: string;
  group: string;
}

export interface ListSourceOption {
  typeKey: string;
  label: string;
  columns: SourceOption[];
}

/** Catalogue des données disponibles pour un type de document d'une version de méthode. */
export interface SourceCatalog {
  methodKey: string;
  methodVersion: string;
  typeKey: string;
  scalars: SourceOption[];
  lists: ListSourceOption[];
}

export interface BindingIssue {
  slot: string | null;
  severity: 'error' | 'warning';
  message: string;
  /** Correction proposée (ex. champ renommé) : jamais appliquée sans action humaine. */
  suggestion?: { source?: SourcePath; typeKey?: string; column?: string; label: string } | undefined;
}

/* ------------------------------------------------------------------ Modèles */

/**
 * Familles de modèles (un adaptateur par famille) : `docx` (.docx, .dotx), `odt` (.odt, .ott, lot FMT-1) ; mission 2 de L
 * (ajouts) : `ods` (.ods, .ots), `odp` (.odp, .otp), `xlsx` (.xlsx, .xltx), `pptx` (.pptx, .potx, .ppsx) ; mission 3 de L
 * (ajouts) : documents ODF à plat `fodt` (.fodt), `fods` (.fods), `fodp` (.fodp) ; variantes avec macros `docm` (.docm,
 * .dotm), `xlsm` (.xlsm, .xltm), `pptm` (.pptm, .potm). Colonne `format` libre en base : aucune migration.
 */
export const TEMPLATE_FORMATS = ['docx', 'odt', 'ods', 'odp', 'xlsx', 'pptx', 'fodt', 'fods', 'fodp', 'docm', 'xlsm', 'pptm', 'rtf'] as const;
export type TemplateFormat = (typeof TEMPLATE_FORMATS)[number];

/** Formats de l'export d'une vue de la méthode (mission 3 de L, point 4). */
export const VIEW_EXPORT_FORMATS = ['xlsx', 'ods', 'csv', 'pdf'] as const;
/**
 * Éléments affichés transmis à l'export de la Liste (TL3B), au plus : 4 fois les 5 000 de `items.list.ids` sans conséquence ici (le
 * croisement se fait en mémoire, jamais par `items.list`), et la borne de lignes d'une impression (`PRINT_HTML_LIMITS.maxRows`). Une
 * liste pleine pèse environ 1,3 Mo (identifiants de 64 signes) : une fois, par l'IPC, au clic. Constante unique, reprise par l'écran.
 */
export const EXPORT_IDS_MAX = 20_000;
export type ViewExportFormat = (typeof VIEW_EXPORT_FORMATS)[number];

/** Familles que le convertisseur facultatif du poste sait traiter (mission 4 de L, FMT-4 et FMT-5 ; ADR-L3-2). */
export type ConverterFamily = 'text' | 'spreadsheet' | 'presentation' | 'drawing';

/**
 * État du convertisseur facultatif (LibreOffice déjà installé, jamais obligatoire) : `available` si la conversion
 * témoin réussit pour les quatre familles (dessins : mission 4, FMT-6), `incomplete` si elle échoue pour au moins une (composant absent), `absent`
 * sans convertisseur. `detail` est la phrase affichée telle quelle.
 */
export interface ConverterStatus {
  state: 'available' | 'incomplete' | 'absent';
  name: string | null;
  version: string | null;
  path: string | null;
  families: Record<ConverterFamily, boolean>;
  detail: string;
}

/** Emplacement détecté dans un fichier modèle. */
/**
 * Remarque non bloquante d'une inspection, avec un code stable pour qu'un appelant écarte ce qu'il couvre déjà
 * sans filtrer sur le texte (revue de la relance 1 de I, C-I-8) : contenu actif (aussi rendu par `activeContent`),
 * métadonnées identifiantes (aussi rendues par `identifying`), images (logo possible).
 */
/*
 * `unreadable_part` (relance 2 de L, ajout) : partie XML du paquet illisible (encodage non pris en charge, XML mal formé,
 * déclaration de type avec sous-ensemble interne), aussi rendue par `unreadable` ; jamais mêlée aux métadonnées
 * identifiantes (`identifying`).
 */
export const TEMPLATE_REMARK_CODES = ['active_content', 'identifying_metadata', 'images', 'unreadable_part'] as const;
export type TemplateRemarkCode = (typeof TEMPLATE_REMARK_CODES)[number];

/**
 * Partie illisible d'un paquet (relance 2 de L) : non analysée. `metadata` : elle peut porter des métadonnées
 * identifiantes ; le retrait des métadonnées est alors refusé (VALIDATION, `details.unreadable`) au lieu d'être ignoré
 * en silence. Vrai pour toute partie illisible, sauf, dans un paquet ODF et à la casse exacte, les bibliothèques de
 * macros et de boîtes de dialogue, la configuration de l'interface et le manifeste (relance 4, R3-L-1).
 */
export interface UnreadablePart {
  part: string;
  reason: string;
  metadata: boolean;
}
export interface TemplateRemark {
  code: TemplateRemarkCode;
  message: string;
}

/**
 * Aide à la relecture d'un modèle avant partage ou ajout à la bibliothèque générique (écart EC-33, contrôle R-16) :
 * texte visible hors emplacements, par partie, et images du paquet. Aide seulement, sans garantie d'anonymat : le
 * contenu des images (logos, photos) n'est pas lu.
 */
export interface ContentReview {
  /** Paragraphes non vides (emplacements remplacés par « […] »), dans l'ordre des parties ; liste bornée. */
  texts: { part: string; text: string }[];
  /** Nombre total de paragraphes non vides (la liste peut être tronquée). */
  totalTexts: number;
  /** Images du modèle : nom du fichier dans le paquet et taille en octets. */
  images: { name: string; bytes: number }[];
}

export interface TemplateSlot {
  slot: string;
  kind: 'scalar' | 'list';
  /** Colonnes utilisées (`{{liste.colonne}}`), pour une liste. */
  columns: string[];
  occurrences: number;
}

export interface TemplateVersion {
  id: string;
  templateId: string;
  version: number;
  status: 'draft' | 'published';
  fileName: string;
  relativePath: string;
  absolutePath: string;
  size: number;
  sha256: string;
  slots: TemplateSlot[];
  /** Problèmes de syntaxe détectés dans le fichier (emplacement mal formé, liste hors tableau…). */
  problems: string[];
  /**
   * Informations non bloquantes à l'import : métadonnées identifiantes présentes (auteur, société…), images (logo
   * possible) ; l'utilisateur décide de les conserver ou de faire une copie qui les retire (le contenu visible n'est
   * pas modifié : il reste à relire, contrôle R-16).
   */
  notices: string[];
  bindings: Binding[];
  note: string | null;
  createdAt: Timestamp;
  createdBy: string;
  publishedAt: Timestamp | null;
  publishedBy: string | null;
  /** Version de méthode contre laquelle les correspondances ont été validées à la publication. */
  validatedMethodVersion: string | null;
}

/**
 * Origine d'un modèle de l'espace : importé depuis un fichier, ajouté depuis la bibliothèque générique (copie), ou
 * copie d'un autre modèle de l'espace. Dans tous les cas le modèle appartient à l'espace : une évolution ou un
 * retrait dans la bibliothèque ne le modifie ni ne le supprime.
 */
export const TEMPLATE_ORIGINS = ['imported', 'library', 'copy'] as const;
export type TemplateOrigin = (typeof TEMPLATE_ORIGINS)[number];

/**
 * Portée d'un modèle de l'espace : `library` = versé dans la bibliothèque générique de l'espace (métadonnées
 * identifiantes retirées, sans rattachement : à copier pour l'associer ; contenu visible non modifié, à relire par
 * l'utilisateur) ; `private` = modèle de travail de l'utilisateur.
 */
export const TEMPLATE_SCOPES = ['private', 'library'] as const;
export type TemplateScope = (typeof TEMPLATE_SCOPES)[number];

export interface TemplateSummary {
  id: string;
  name: string;
  description: string;
  /**
   * Association FACULTATIVE à une méthode et à un type de document : `null` tant que l'utilisateur ne l'a pas décidée
   * (modèle de bibliothèque, modèle en préparation). Nécessaire seulement pour publier et générer.
   */
  methodKey: string | null;
  methodName: string | null;
  typeKey: string | null;
  typeLabel: string | null;
  origin: TemplateOrigin;
  /** Clé du modèle de bibliothèque ou nom du modèle copié, pour information. */
  originRef: string | null;
  scope: TemplateScope;
  /**
   * Modèle partagé avec l'équipe (DOC-2, D-49) : l'espace est un espace d'équipe dont un point est configuré, donc ses modèles
   * (et leurs fichiers) parviennent aux autres postes. Toujours `false` dans un espace individuel. Information seulement :
   * le modèle `private` / `library` reste un filtre, jamais un droit.
   */
  shared?: boolean;
  /**
   * Signaux d'évolution du catalogue (méthode retirée, version de méthode plus récente que celle de la publication,
   * modèle fourni retiré ou mis à jour dans la bibliothèque). Information seulement : rien n'est retiré ni converti.
   */
  catalogNotices: string[];
  format: TemplateFormat;
  archived: boolean;
  /** Dernière version publiée (utilisée pour générer). */
  publishedVersion: number | null;
  /** Brouillon en cours, s'il existe. */
  draftVersion: number | null;
  /** SM-19 : documents attendus (identifiants) auxquels ce modèle est rattaché ; absent quand il n'en sert aucun. */
  deliverables?: string[];
  /** SM-19 : pour un projet (`listTemplates.projectId`), modèle de la méthode d'origine du projet (filiation `derived_from_key`). */
  inheritedFrom?: { key: string; name: string | null };
  updatedAt: Timestamp;
}

export interface TemplateDetail extends TemplateSummary {
  versions: TemplateVersion[];
}

export interface BindingValidation {
  versionId: string;
  methodKey: string;
  methodVersion: string;
  issues: BindingIssue[];
  /** Vrai si aucune erreur bloquante. */
  valid: boolean;
}

/** Aperçu d'un modèle rendu avec des données d'exemple ou celles d'un projet. */
export interface TemplatePreview {
  versionId: string;
  /**
   * `sample` : valeurs d'exemple (libellés des sources) ; `project` : données réelles du projet ; `meeting` (CR-MODELE,
   * point 5) : réunion et version publiée de son compte rendu, lues sous le compte de l'appel (modèle de compte rendu).
   */
  mode: 'sample' | 'project' | 'meeting';
  paragraphs: string[];
  report: GenerationReport;
}

/** Modèle de la bibliothèque générique (fourni avec l'application, anonyme et sans appartenance). */
export interface LibraryEntry {
  key: string;
  version: number;
  name: string;
  description: string;
  slots: TemplateSlot[];
  /** Aperçu : texte de chaque paragraphe, emplacements affichés par leur nom. */
  paragraphs: string[];
}

/* ------------------------------------------------------------------ Documents */

export const VERSION_SOURCES = ['generated', 'external', 'imported'] as const;
/** Origine d'une version : générée depuis un modèle, modifiée hors application, importée. */
export type VersionSource = (typeof VERSION_SOURCES)[number];

export interface MissingValue {
  slot: string;
  /** Référence de l'objet (ligne de liste), le cas échéant. */
  rowKey: string | null;
  column: string | null;
  label: string;
  reason: string;
}

export interface GenerationReport {
  templateId: string | null;
  templateVersion: number | null;
  methodVersion: string | null;
  filled: string[];
  missing: MissingValue[];
  /** Problèmes de correspondance rencontrés (champ supprimé, emplacement sans correspondance…). */
  issues: BindingIssue[];
  /** Nombre de lignes par liste. */
  lists: { slot: string; label: string; rows: number }[];
  /**
   * Informations (relance 1 de la mission 3, M3-L-9) : « contient les macros du modèle » quand le modèle a des macros
   * (confirmées à son import, reprises à l'identique par la génération : ADR-L3-1, option (a)). Absent des comptes
   * rendus plus anciens.
   */
  notices?: string[];
  /**
   * Reprise des valeurs d'un autre document (B3, additif) : référence et version du document d'origine, clé et libellé de
   * chaque valeur reprise. Jamais le texte d'une valeur. Absent quand rien n'est repris.
   */
  carryOver?: {
    /** Cas 1 et 2 : référence du document d'origine. Absente pour le cas 3 (aucune référence d'un autre projet). */
    fromRef?: string;
    /** Cas 3 (B4, additif) : `other_project` ; `source` = deux identifiants opaques (document, projet), jamais un nom. */
    kind?: 'other_project';
    fromVersion: number;
    values: { key: string; label: string; kind: 'field' | 'slot' }[];
    source?: { projectId: string; documentId: string };
  };
  /**
   * Génération restreinte (BAO-14 étape 4, UC-25, additif) : pour chaque type restreint par `restrictLists`, son libellé et le
   * **nombre** d'éléments écrits dans les listes de ce type. Jamais un identifiant, un titre ni une référence : les identifiants
   * retenus sont rangés par le serveur sous une clé interne de la version, retirée de toute réponse. Absent sans restriction.
   */
  restricted?: { typeKey: string; label: string; rows: number }[];
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  version: number;
  source: VersionSource;
  fileName: string;
  relativePath: string;
  absolutePath: string;
  size: number;
  sha256: string;
  templateVersionId: string | null;
  /** Compte rendu de génération (versions générées). */
  report: GenerationReport | null;
  /** État de workflow du document au moment de la création de la version. */
  stateAtCreation: string | null;
  note: string | null;
  createdAt: Timestamp;
  createdBy: string;
  /** Faux si le fichier de la version a disparu ou a été altéré sur le disque. */
  intact: boolean;
  /**
   * D-288 (Doc-F, ajout) — fichier d'origine gardé d'une version importée par conversion (`.doc`, `.xls`, `.ppt`… converti par
   * LibreOffice, D-305) : nom et taille. Absent pour toute autre version (et pour une version importée avant Doc-F).
   */
  original?: VersionOriginal;
  /**
   * D-288 (doc-h2, ajout) — version née de la fusion de deux versions enregistrées : leurs numéros (ordre croissant) et celui de
   * leur version commune. Absent pour toute autre version (une fusion depuis un brouillon refusé ne le porte pas : sa note le dit).
   */
  merged?: VersionMerge;
}

/** D-288 (doc-h2, ajout) — provenance d'une version fusionnée : les deux versions de départ et leur version commune. */
export interface VersionMerge {
  versions: [number, number];
  common: number;
}

/** D-288 (Doc-F, ajout) — fichier d'origine d'une version importée par conversion, gardé tel quel à côté de la version. */
export interface VersionOriginal {
  fileName: string;
  size: number;
}

/** État de la copie de travail (fichier ouvert dans l'éditeur du poste). */
export type WorkingCopyStatus = 'unchanged' | 'modified' | 'missing';

export interface DocumentSummary {
  item: Item;
  typeLabel: string;
  stateLabel: string | null;
  category: StateCategory | null;
  templateId: string | null;
  templateName: string | null;
  currentVersion: number | null;
  archived: boolean;
  workingCopy: WorkingCopyStatus;
  /**
   * Le document est dans un état « terminé » (validé) mais sa version courante est postérieure à la dernière
   * version validée : nouvelle version à examiner. Signal seulement : aucun statut n'est changé automatiquement.
   */
  awaitingReview: boolean;
  updatedAt: Timestamp;
}

export interface DocumentDetail extends DocumentSummary {
  archivedAt: Timestamp | null;
  archivedBy: string | null;
  /** Chemin absolu de la copie de travail (à ouvrir avec l'éditeur du poste). */
  workingPath: string | null;
  versions: DocumentVersion[];
  /**
   * Version validée : version en place au passage à un état de catégorie `done` (confirmé, D-Q6), et libellé de cet
   * état dans la méthode (ex. « Validé », « Diffusé »).
   */
  lastValidatedVersion: number | null;
  lastValidatedStateLabel: string | null;
  /**
   * Présent seulement si la copie de travail est modifiée et part d'une version plus ancienne que la dernière (une version
   * est arrivée d'un autre poste depuis) : « Votre copie part de la version N ; la version M est arrivée. »
   */
  workingCopyBase?: { version: number; latestVersion: number };
}

export type DivergenceKind =
  /** La valeur a été modifiée dans le document depuis la génération ; la donnée n'a pas changé. */
  | 'document_changed'
  /** La donnée de référence a changé depuis la génération ; le document n'a pas changé. */
  | 'data_changed'
  /** Les deux ont changé et diffèrent. */
  | 'both_changed'
  /** L'emplacement a été supprimé du document. */
  | 'removed_from_document'
  /** Ligne de liste : l'objet n'est plus dans la liste, ou un objet nouveau n'y figure pas. */
  | 'row_removed'
  | 'row_added';

export interface Divergence {
  key: string;
  kind: DivergenceKind;
  slot: string;
  rowKey: string | null;
  column: string | null;
  label: string;
  /** Provenance lisible de la donnée de référence (ex. « Champ « Objectif » du projet PRJ »). */
  provenance: string;
  source: SourcePath | null;
  /** Objet de référence concerné (document, objet listé), pour ouvrir sa fiche. */
  itemId: string | null;
  documentValue: string | null;
  referenceValue: string | null;
  generatedValue: string | null;
  /** La valeur du document peut être reportée dans la donnée de référence (par le noyau). */
  applicable: boolean;
  /** Raison lorsque `applicable` est faux. */
  notApplicableReason: string | null;
}

/* ------------------------------------------------------------------ Reprise des valeurs d'un document (B3) */

export type ReuseState = 'will' | 'same' | 'missing' | 'differs' | 'cannot';

/** Une ligne du plan de reprise : une valeur reprise, ou une raison de ne pas la reprendre. */
export interface ReuseLine {
  /** `field` : champ du document ; `slot` : valeur saisie dans le fichier ; `list` : liste (jamais reprise). */
  kind: 'field' | 'slot' | 'list';
  key: string;
  label: string;
  state: ReuseState;
  reason: string;
  /** Valeur reprise (champ : normalisée ; emplacement : texte du fichier) ; `null` si la ligne n'est pas reprenable. */
  value: FieldValue;
  /** Texte montré pour `value` (libellé d'option, date lisible…). */
  shown: string | null;
  /** Emplacement : valeur actuelle de la donnée du projet (jamais modifiée par la reprise). */
  dataValue: string | null;
  carriable: boolean;
  defaultChecked: boolean;
}

/**
 * Plan de reprise (lecture, aucune écriture). `previous` : version précédente du même document ; `project` : autre
 * document du même projet ; `other_project` : document d'un autre projet de la même méthode (champs seulement).
 */
export interface ReusePlan {
  mode: 'previous' | 'project' | 'other_project';
  fromDocumentId: string;
  /** Référence du document d'origine (jamais son titre dans la trace). */
  fromRef: string;
  fromVersionId: string | null;
  fromVersion: number | null;
  fields: ReuseLine[];
  slots: ReuseLine[];
  /** Phrases d'ensemble (valeurs du fichier non disponibles, modification non enregistrée…). */
  notes: string[];
}

/** Un document d'un autre projet que l'on peut reprendre (B4). */
export interface ReuseSourceDocument {
  id: string;
  ref: string;
  title: string;
  updatedAt: string;
}

/** Un autre projet de la même méthode que le compte lit, avec les seuls documents qu'il lit. */
export interface ReuseSourceProject {
  id: string;
  name: string;
  documents: ReuseSourceDocument[];
  /** Documents lus non montrés (borne). Ne compte jamais un document illisible. */
  more: number;
}

/**
 * Sources de reprise d'un autre projet (B4). `more` : projets listés non montrés (borne), jamais un projet illisible ;
 * `partial` : le plafond de décisions a été atteint, la liste est incomplète (sans compte).
 */
export interface ReuseSources {
  projects: ReuseSourceProject[];
  more: number;
  partial: boolean;
}

/** Réglage « Dossier des documents » de ce poste (P4B) : jamais synchronisé ni sauvegardé avec l'espace. */
export interface DocumentsFolderState {
  /** Dossier contrôlé (réglé sur ce poste, ou candidat) ; `null` : les documents sont dans l'espace. */
  folder: string | null;
  /** `none` : documents dans l'espace ; `reachable` ; `unreachable` : dossier absent, non inscriptible ou trop lent. */
  status: 'none' | 'reachable' | 'unreachable';
  /** Raison en français quand le dossier est injoignable, sinon `null`. */
  message: string | null;
  /** Documents (versions de documents et de modèles) rangés dans le dossier réglé : non inclus dans les sauvegardes. */
  notInBackups: number;
}

export interface DocumentsFolderChange extends DocumentsFolderState {
  /** Fichiers copiés (empreinte vérifiée) vers le nouveau dossier. */
  copied: number;
  /** Fichiers déjà présents à l'identique (rien n'est écrasé). */
  alreadyThere: number;
  /** Documents enregistrés dont le fichier manque encore dans le nouveau dossier. */
  missing: number;
  /** Éléments refusés (lien, second nom, illisible…), au plus 50 décrits ; absent sans refus (D234-CHANGEMENT-DOSSIER). */
  refused?: DocumentsFolderRefusal[];
  /** Nombre total d'éléments refusés (y compris ceux au-delà des 50 décrits) ; absent sans refus. */
  refusedCount?: number;
}

/**
 * Élément refusé lors d'un changement du dossier des documents (D234-CHANGEMENT-DOSSIER) : rien n'a été lu ni écrit à travers
 * lui. `label` et `advice` sont écrits pour une personne, sans identifiant ni chemin sous le dossier. Le même objet est porté
 * par `details.refused` d'un refus `CONFLICT` de `documents.setFolder` (avec `refusedCount`, `copied`, `alreadyThere`).
 */
export interface DocumentsFolderRefusal {
  /** `old` : dans le dossier quitté ; `new` : dans le nouveau dossier. */
  side: 'old' | 'new';
  /** Libellé sans identifiant (par exemple « Dossier du document « Titre » », suivi au besoin de « , une version »). */
  label: string;
  /** `notRegular` couvre aussi un élément qui n'est pas un dossier là où un dossier est attendu. */
  cause: 'link' | 'elsewhere' | 'unletteredMount' | 'otherName' | 'notRegular' | 'changed' | 'unreadable';
  /** Ce qui est arrivé et quoi faire, en français. */
  advice: string;
  /** Vrai si l'élément contient un fichier enregistré absent du nouveau dossier (ou d'un autre contenu) : il retient le réglage. */
  holdsRecorded: boolean;
}

export interface DivergenceReport {
  documentId: string;
  versionId: string;
  version: number;
  /** Version générée servant de base de comparaison. */
  baseVersion: number | null;
  divergences: Divergence[];
  /** Pourquoi la comparaison n'est pas possible (version importée, fichier illisible…). */
  unavailable: string | null;
}

export interface SearchHit {
  document: DocumentSummary;
  /** Où le texte a été trouvé. */
  matchedIn: ('title' | 'ref' | 'state' | 'text')[];
  excerpt: string | null;
}

/* ------------------------------------------------------------------ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

/**
 * Bornes de l'édition dans Project OS (choix réversibles). `fileBytes` : un DOCX plus gros n'est pas proposé à l'édition (il reste
 * consultable et modifiable dans l'éditeur du poste) ; `blocks`, `rows`, `columns`, `text` : bornes d'une demande d'enregistrement,
 * contrôlées avant toute lecture du fichier.
 */
export const NATIVE_LIMITS = { fileBytes: 16 * 1024 * 1024, blocks: 2000, rows: 2000, columns: 30, text: 20_000, paragraphs: 5000, cells: 10_000 } as const;

/**
 * Formats d'export d'une version, écrits sans programme tiers (`documents.exportNative`). D-288 (Doc-C, ajout) : `original`,
 * copie à l'identique d'une version de **tout** format (XLSX, PPTX, DOCX, PDF, ODT…) dans son extension d'origine.
 */
export const NATIVE_EXPORT_FORMATS = ['docx', 'pdf', 'original'] as const;
export type NativeExportFormat = (typeof NATIVE_EXPORT_FORMATS)[number];

/**
 * Passage d'un paragraphe libre : texte et mise en forme simple (gras, italique, souligné ; une seule à la fois). L'écran le
 * réécrit avec les marques de l'éditeur riche (`**gras**`, `*italique*`, `++souligné++`).
 */
export interface NativeSpan {
  kind: 'text' | 'strong' | 'em' | 'u';
  text: string;
}

/**
 * Valeur reliée à une donnée du projet (contrôle de contenu `pos:` posé par la génération) : `key` est la clé de l'écart
 * (`documents.divergences`, même règle `valueKey`) ; `text` le texte actuel dans le document.
 */
export interface NativeLink {
  key: string;
  text: string;
  /** Vrai : la valeur est encore le marqueur visible d'une valeur absente (à saisir par une personne). */
  missing: boolean;
}

/**
 * Bloc d'une version lue par `documents.readNative` (sous-ensemble DOCX écrit par la bibliothèque générique : titre, intertitre,
 * champ « libellé : valeur », paragraphe, tableau). `links` : valeurs reliées du bloc, dans l'ordre. Un contenu hors de ce
 * sous-ensemble (image, style, révision, commentaire, champ calculé, cellule fusionnée…) est un bloc `locked` : montré, gardé tel
 * quel à l'enregistrement, jamais modifié par Project OS ; `reason` dit pourquoi.
 */
export type NativeBlock =
  | { kind: 'title' | 'heading'; text: string; links: NativeLink[] }
  | { kind: 'field'; label: string; text: string; links: NativeLink[] }
  | { kind: 'text'; text: string; links: NativeLink[]; spans: NativeSpan[] }
  | { kind: 'table'; columns: string[]; rows: { cells: string[]; links: NativeLink[][] }[] }
  | { kind: 'locked'; reason: string; preview: string };

/** Résultat de `documents.readNative`. */
export interface NativeDocument {
  documentId: string;
  versionId: string;
  version: number;
  /** Dernière version du document : à rendre comme `baseVersion` à l'enregistrement. */
  latestVersion: number;
  fileName: string;
  title: string;
  /** Vrai si la version peut être modifiée dans Project OS ; sinon `refusal` dit pourquoi, et `blocks` est vide. */
  editable: boolean;
  refusal: string | null;
  blocks: NativeBlock[];
  /** D-288 (Doc-G, ajout) — présentation PowerPoint (`.pptx`) modifiable : diapositives dans l'ordre (`blocks` est vide). */
  slides?: NativeSlide[];
  /** D-288 (Doc-G, ajout) — classeur Excel (`.xlsx`) modifiable : feuilles dans l'ordre des onglets (`blocks` est vide). */
  sheets?: NativeSheet[];
  /** D-288 (Doc-G, ajout) — pertes dites avant toute saisie (présentation, classeur). Absent pour un document Word. */
  losses?: string[];
  /**
   * D-288 (Doc-I, ajout) — document Word : commentaires de relecture du fichier (`word/comments.xml`), dans l'ordre du document.
   * Absent si le fichier n'en porte aucun. Lecture seule : Project OS ne les modifie, ne les retire ni ne les ajoute.
   */
  comments?: NativeComment[];
  /**
   * D-288 (Doc-I, ajout) — document Word : révisions suivies du corps, non acceptées, dans l'ordre du document. Absent si le corps
   * n'en porte aucune. Un bloc qui porte une révision est verrouillé (motif « révisions ») : Project OS ne l'accepte ni ne la rejette.
   */
  revisions?: NativeRevision[];
  /** D-288 (Doc-I, ajout) — au-delà de `NATIVE_REVIEW_LIMITS.items`, nombre de commentaires et de révisions non listés. Absent sinon. */
  reviewOmitted?: { comments: number; revisions: number };
  /** D-288 (Doc-I, ajout) — document Word : en-tête par défaut de la dernière section, en texte. Absent s'il n'y en a pas. */
  header?: NativeRunningText;
  /** D-288 (Doc-I, ajout) — document Word : pied de page par défaut de la dernière section, en texte. Absent s'il n'y en a pas. */
  footer?: NativeRunningText;
}

/**
 * D-288 (Doc-I, ajout) — bornes de la lecture des annotations : éléments listés par sorte, caractères d'un texte, d'un passage et
 * (relance 1) d'un auteur, d'une date ou d'un identifiant (au-delà : « … »).
 */
export const NATIVE_REVIEW_LIMITS = { items: 2000, text: 2000, passage: 300, name: 200 } as const;

/**
 * D-288 (Doc-F, ajout) — relevé de préservation : état d'une partie d'un paquet Office (DOCX, XLSX, PPTX) entre une version et la
 * précédente. Comparaison des octets décompressés de chaque partie ; aucun contenu n'est rendu.
 */
export type PackagePartStatus = 'identical' | 'modified' | 'added' | 'removed';

/** D-288 (Doc-F, ajout) — familles de parties d'un paquet Office, dans l'ordre du relevé. */
export const PACKAGE_CATEGORIES = ['text', 'styles', 'headersFooters', 'comments', 'media', 'properties', 'structure'] as const;
export type PackageCategory = (typeof PACKAGE_CATEGORIES)[number];

/**
 * D-288 (Doc-F, ajout) — une famille du relevé : `status` (`absent` : aucune partie de cette famille dans les deux versions),
 * nombre de parties par état, et les parties **non identiques** (nom de partie et état ; au plus `PACKAGE_DIFF_LIMITS.names`,
 * `omitted` dit le reste). Aucun texte, aucune donnée du document.
 */
export interface PackageCategoryChange {
  category: PackageCategory;
  status: PackagePartStatus | 'absent';
  counts: Record<PackagePartStatus, number>;
  parts: Array<{ name: string; status: Exclude<PackagePartStatus, 'identical'> }>;
  omitted: number;
}

/**
 * D-288 (Doc-F, ajout) — réponse de `documents.versionChanges`. `previousVersion` : numéro de la version comparée (`null` pour la
 * première version). `available` faux : relevé impossible, `reason` le dit (première version, autre format, fichier trop gros ou
 * hostile, version altérée) ; `categories` est alors vide. `original` : fichier d'origine gardé de cette version, s'il y en a un.
 */
export interface VersionChanges {
  documentId: string;
  versionId: string;
  version: number;
  previousVersion: number | null;
  format: 'docx' | 'xlsx' | 'pptx' | null;
  available: boolean;
  reason: string | null;
  categories: PackageCategoryChange[];
  original: VersionOriginal | null;
}

/**
 * D-288 (Doc-F, ajout) — bornes du relevé (paquet hostile : refus nommé, jamais de gel) : taille de chaque fichier (celle de
 * l'éditeur natif, Doc-I), total décompressé de chaque paquet, nombre de parties, noms de parties listés par famille, longueur d'un
 * nom de partie montré, durée de lecture des deux paquets (millisecondes).
 */
export const PACKAGE_DIFF_LIMITS = { fileBytes: NATIVE_LIMITS.fileBytes, expandedBytes: 64 * 1024 * 1024, parts: 5000, names: 100, name: 200, millis: 4000 } as const;

/** D-288 (Doc-I, ajout) — commentaire de relecture d'un document Word, lu par `documents.readNative`. */
export interface NativeComment {
  /** Identifiant du commentaire dans le fichier (`w:id`). */
  id: string;
  /** Auteur tel qu'écrit dans le fichier (vide s'il manque). */
  author: string;
  /** Date telle qu'écrite dans le fichier (ISO 8601), ou `null`. */
  date: string | null;
  /** Texte du commentaire, un paragraphe par ligne (borné). */
  text: string;
  /** Passage visé dans le corps (borné) ; vide pour un commentaire posé sur un point. */
  passage: string;
  /** Rang dans `blocks` du bloc où commence le passage, ou `null` (commentaire hors du corps). */
  block: number | null;
}

/** D-288 (Doc-I, ajout) — révision suivie d'un document Word, lue par `documents.readNative`. */
export interface NativeRevision {
  /** Insertion, suppression, déplacement (origine, destination), mise en forme modifiée. */
  kind: 'insertion' | 'deletion' | 'moveFrom' | 'moveTo' | 'format';
  author: string;
  date: string | null;
  /** Texte inséré, supprimé, déplacé ou remis en forme (borné) ; vide pour une marque de paragraphe ou de ligne sans texte. */
  text: string;
  /** Rang dans `blocks` du bloc qui porte la révision (verrouillé), ou `null` (propriétés de section). */
  block: number | null;
}

/** D-288 (Doc-I, ajout) — morceau d'une ligne d'en-tête ou de pied : texte, numéro de la page, nombre de pages. */
export type NativeRunningPiece = { kind: 'text'; text: string } | { kind: 'page' } | { kind: 'pages' };

/** D-288 (Doc-I, ajout) — en-tête ou pied de page d'un document Word, en texte : une ligne par paragraphe non vide (bornées). */
export interface NativeRunningText {
  /** Partie du paquet (`word/header1.xml`). */
  part: string;
  lines: NativeRunningPiece[][];
  /**
   * Relance 1 (ajout) : la partie porte une révision non acceptée ; le PDF natif est alors refusé (jamais un état accepté imprimé).
   * Relance 3 : la partie est alors rendue même si `lines` est vide (révision suivie sans texte lisible : texte supprimé, marque de
   * paragraphe insérée, mise en forme modifiée sur un paragraphe vide, image insérée…).
   */
  revised?: true;
}

/**
 * D-288 (Doc-G, ajout) — paragraphe d'une diapositive ou de ses notes de l'orateur, lu par `documents.readNative`. Règle « sans
 * perte ou verrouillé » : un paragraphe modifiable est réécrit en un seul passage avec sa mise en forme commune ; un paragraphe
 * verrouillé (`locked` : motif) est montré et gardé tel quel.
 */
export interface NativeSlideParagraph {
  /** Partie du paquet (`ppt/slides/slide2.xml`, `ppt/notesSlides/notesSlide1.xml`) : à rendre à l'enregistrement. */
  part: string;
  /** Rang du paragraphe dans la partie (ordre du document, à partir de 0) : à rendre à l'enregistrement. */
  paragraph: number;
  text: string;
  /** Paragraphe du cadre « titre » de la diapositive. */
  title: boolean;
  /** Cellule d'un tableau : rang du tableau dans la diapositive, ligne, colonne (à partir de 0). */
  cell: { table: number; row: number; col: number } | null;
  locked: string | null;
}

/** D-288 (Doc-G, ajout) — diapositive d'une présentation lue par `documents.readNative`. */
export interface NativeSlide {
  /** Rang de présentation (1, 2…), diapositives masquées comprises. */
  number: number;
  part: string;
  hidden: boolean;
  paragraphs: NativeSlideParagraph[];
  /** Notes de l'orateur (cadre « corps »), trouvées par la relation de la diapositive. */
  notes: NativeSlideParagraph[];
  /**
   * D-288 (b3-editeur, ajout) — motif pour lequel la diapositive ne se duplique pas dans Project OS (média lié, contrôle,
   * graphique, partie inconnue…) ; `null` : elle se duplique. Elle se déplace et se retire dans tous les cas.
   */
  copyLock?: string | null;
}

/** D-288 (Doc-G, ajout) — cellule d'une feuille : texte affiché à la française, nature, motif de verrouillage. */
export interface NativeSheetCell {
  /** Référence (`B3`). */
  ref: string;
  text: string;
  kind: 'text' | 'number' | 'date' | 'empty';
  locked: string | null;
}

/** D-288 (Doc-G, ajout) — feuille d'un classeur lue par `documents.readNative` ; `locked` : feuille non modifiable ici (sans cellule). */
export interface NativeSheet {
  name: string;
  locked: string | null;
  /** Nombre de colonnes de la grille (de A à la dernière colonne lue). */
  columns: number;
  rows: { line: number; cells: NativeSheetCell[] }[];
}

/* ------------------------------------------------------------------ Paramètres */

const text = (max: number) => z.string().trim().max(max);
/** Texte d'un bloc édité dans Project OS : jamais rogné (les espaces saisis sont gardés), borné. */
const nativeText = z.string().max(NATIVE_LIMITS.text, `Un bloc dépasse ${NATIVE_LIMITS.text.toLocaleString('fr-FR')} caractères.`);
/** Rang d'un bloc (ou d'une ligne de tableau) dans la version de départ lue par `documents.readNative`. */
const nativeFrom = z.number().int().min(0).max(NATIVE_LIMITS.blocks * 2);
/**
 * Bloc envoyé à `documents.saveNativeVersion`. `keep` : bloc de la version de départ gardé tel quel (obligatoire pour un bloc
 * `locked`). `from` : bloc de départ modifié (ses valeurs reliées gardent leur lien quand le texte fixe autour d'elles est
 * inchangé) ; absent : bloc nouveau. `marks` (paragraphe) : le texte porte les marques de l'éditeur riche.
 */
const nativeEditBlockSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('keep'), from: nativeFrom }),
  z.strictObject({ kind: z.enum(['title', 'heading']), text: nativeText, from: nativeFrom.optional() }),
  z.strictObject({ kind: z.literal('field'), label: nativeText, text: nativeText, from: nativeFrom.optional() }),
  z.strictObject({ kind: z.literal('text'), text: nativeText, marks: z.boolean().optional(), from: nativeFrom.optional() }),
  z.strictObject({
    kind: z.literal('table'),
    from: nativeFrom.optional(),
    columns: z.array(nativeText).min(1).max(NATIVE_LIMITS.columns),
    rows: z.array(z.strictObject({ cells: z.array(nativeText).max(NATIVE_LIMITS.columns), from: nativeFrom.optional() })).max(NATIVE_LIMITS.rows, `Un tableau compte au plus ${NATIVE_LIMITS.rows} lignes.`),
  }),
]);
export type NativeEditBlock = z.infer<typeof nativeEditBlockSchema>;
const pathParam = z.string().min(1).max(4096);
/**
 * Nom d'emplacement : même grammaire que `SLOT_NAME_PATTERN` de `core/documents/wordml.ts` (un essai les compare) — toute lettre
 * puis lettres, signes combinants, chiffres ou « _ » — et **forme composée (NFC) imposée** : un nom décomposé ne correspondrait
 * jamais au nom, ramené en NFC, de l'emplacement. Relâchement du contrat (B2) : un poste d'une version antérieure refuse les
 * opérations rejouées qui portent un nom accentué (`docs/CONTRACTS.md`, règle R-ANCIEN du guide).
 */
const SLOT_NAME_PATTERN = String.raw`\p{L}[\p{L}\p{M}\p{Nd}_]*`;
const slotName = z
  .string()
  .regex(new RegExp(`^${SLOT_NAME_PATTERN}$`, 'u'), 'Nom d’emplacement invalide.')
  .refine((s) => s === s.normalize('NFC'), 'Nom d’emplacement : utilisez la forme composée (NFC) des lettres accentuées.');
const sourcePath = z.string().min(1).max(200);

export const bindingSchema = z.discriminatedUnion('kind', [
  z.strictObject({ slot: slotName, kind: z.literal('scalar'), source: sourcePath, label: text(300) }),
  z.strictObject({
    slot: slotName,
    kind: z.literal('list'),
    typeKey: z.string().min(1).max(64),
    label: text(300),
    filter: z.enum(LIST_FILTERS),
    columns: z.array(z.strictObject({ column: slotName, source: sourcePath, label: text(300) })).max(50),
  }),
]);

/* ------------------------------------------------------------------ Méthodes « enregistrer » (rejeu seul, DOC-0) */

/**
 * Bornes des opérations « enregistrer » (tranche DOC-0, `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` §3.2-§3.3) :
 * une opération reste petite (le point en accepte 200 par envoi, 8 Mio au total) ; les octets ne voyagent jamais ici.
 */
export const DOCUMENT_RECORD_LIMITS = {
  /** Versions portées par une seule opération (relevé éventuel de la copie de travail et nouvelle version, ou création). */
  versions: 20,
  /** Texte de recherche d'une version : au-delà, `text` vaut `null` et le poste récepteur le recalcule depuis le fichier. */
  textBytes: 1_048_576,
  /** Notes et libellés libres. */
  note: 2000,
} as const;

const portableName = z
  .string()
  .min(1)
  .max(255)
  .refine(isSafeFileRefName, 'Nom de fichier portable attendu (sans dossier, caractère interdit, point final ni nom réservé).');

/**
 * Une version portée par une opération « enregistrer ». Aucun chemin, aucun octet : le contenu est désigné par
 * `contentIndex`, rang dans `fileRefs` du premier niveau de l'opération (une référence imbriquée n'est pas vue par la
 * synchronisation, règle `FILE_REF_PARAM`) ; le récepteur dérive lui-même le chemin de `documentId`, `number` et
 * `fileName`.
 */
const recordedVersionSchema = z
  .strictObject({
    // Identifiant imposé : le récepteur ne bâtit aucun chemin avec lui, mais il suit la même forme que `documentId` (SEC-REPLAY).
    versionId: replayIdSchema,
    number: z.number().int().min(1).max(1_000_000),
    source: z.enum(VERSION_SOURCES),
    fileName: portableName,
    contentIndex: z.number().int().min(0).max(DOCUMENT_RECORD_LIMITS.versions - 1),
    templateVersionId: idSchema.nullable().optional(),
    bindings: z.array(bindingSchema).max(500).nullable().optional(),
    referenceValues: z.record(z.string().max(300), z.unknown()).nullable().optional(),
    report: z.record(z.string().max(80), z.unknown()).nullable().optional(),
    /** Texte de recherche, plafonné ; `null` : recalculé par le récepteur. */
    text: z.string().max(DOCUMENT_RECORD_LIMITS.textBytes).nullable().optional(),
    stateAtCreation: z.string().max(120).nullable().optional(),
    note: text(DOCUMENT_RECORD_LIMITS.note).nullable().optional(),
  });

const recordedVersions = z.array(recordedVersionSchema).max(DOCUMENT_RECORD_LIMITS.versions);
const CONTENT_OUT_OF_RANGE = 'Une version désigne un contenu absent de fileRefs.';
/** Chaque `contentIndex` désigne une référence existante de `fileRefs` (jamais un rang dans le vide). */
const contentsInRange = (p: { versions: { contentIndex: number }[]; fileRefs: unknown[] }) => p.versions.every((v) => v.contentIndex < p.fileRefs.length);
const recordedFileRefs = z.array(fileRefSchema).max(DOCUMENT_RECORD_LIMITS.versions);

/** Version d'un modèle portée par une opération « enregistrer » (même règle que `recordedVersionSchema`). */
const recordedTemplateVersionSchema = z
  .strictObject({
    versionId: idSchema,
    number: z.number().int().min(1).max(1_000_000),
    fileName: portableName,
    contentIndex: z.literal(0),
    slots: z.array(z.unknown()).max(2000),
    problems: z.array(z.string().max(2000)).max(500),
    notices: z.array(z.string().max(2000)).max(500).optional(),
    bindings: z.array(bindingSchema).max(500),
    note: text(DOCUMENT_RECORD_LIMITS.note).nullable().optional(),
  });

export const documentsParams = {
  /** Données disponibles pour un type de document (version de méthode : dernière publiée par défaut). */
  'documents.sources': z.union([
    z.strictObject({ methodKey: z.string().min(1), methodVersion: z.string().min(1).optional(), typeKey: z.string().min(1) }),
    /** CR-MODELE (point 3) : catalogue d'un modèle de compte rendu ; avec `meetingId`, sections et champs de cette réunion (lue sous le compte de l'appel). */
    z.strictObject({ usage: z.literal('minutes'), meetingId: idSchema.optional() }),
  ]),

  'documents.listTemplates': z
    .strictObject({
      methodKey: z.string().min(1).optional(),
      includeArchived: z.boolean().optional(),
      /** Filtre de rattachement : `none` = sans rattachement. */
      association: z.enum(['all', 'none', 'associated']).optional(),
      scope: z.enum(TEMPLATE_SCOPES).optional(),
      /** SM-19 : les modèles qui servent ce projet (ceux de sa méthode, puis ceux de ses méthodes d'origine) ; remplace `methodKey`. */
      projectId: idSchema.optional(),
    })
    .optional(),
  'documents.getTemplate': z.strictObject({ templateId: idSchema }),
  /** Importe un fichier modèle : crée le modèle et son brouillon v1 (emplacements détectés). */
  /**
   * Importe un fichier modèle : crée le modèle et son brouillon v1 (emplacements détectés). L'association à une méthode
   * et à un type de document est facultative (les deux ou aucun) ; `anonymize` retire les métadonnées identifiantes
   * de la copie conservée dans l'espace (le fichier source n'est jamais modifié).
   */
  'documents.importTemplate': z
    .strictObject({
      sourcePath: pathParam,
      name: text(200).min(1, 'Le nom du modèle est obligatoire.'),
      description: text(2000).optional(),
      methodKey: z.string().min(1).optional(),
      typeKey: z.string().min(1).optional(),
      /**
       * Métadonnées identifiantes du fichier (auteur, dernier modificateur, société, responsable, modèle d'origine…) :
       * retirées par défaut (`remove`) ; `keep` = conservation choisie explicitement (modèle privé seulement).
       */
      metadata: z.enum(['remove', 'keep']).optional(),
      /** Verser directement dans la bibliothèque générique de l'espace (retrait des métadonnées identifiantes imposé, sans rattachement). */
      library: z.boolean().optional(),
      /**
       * Contenu actif accepté explicitement (macros, objets incorporés, ressources externes : écart EC-31) ; sans cette
       * confirmation, un fichier qui en contient est refusé (VALIDATION, `details.activeContent`).
       */
      acceptActiveContent: z.boolean().optional(),
    })
    .refine((p) => !!p.methodKey === !!p.typeKey, 'Indiquez la méthode et le type de document ensemble, ou aucun des deux.')
    .refine((p) => !p.library || (!p.methodKey && p.metadata !== 'keep'), 'Un modèle de la bibliothèque générique est sans rattachement et ses métadonnées identifiantes sont retirées.'),
  /** Inspection d'un fichier avant import (rien n'est écrit) : emplacements, problèmes, métadonnées identifiantes. */
  'documents.inspectFile': z.strictObject({ sourcePath: pathParam }),
  /**
   * Écrit hors de l'espace une copie du fichier d'une version de modèle (partage, création d'une extension : revue du
   * lancement de I, NOUVEAU-3) ; `anonymize` retire les métadonnées identifiantes par l'adaptateur du format. Aucune
   * écriture dans l'espace ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), jamais dans le dossier de l'espace ; dossier de destination absent : refus.
   */
  'documents.exportTemplateFile': z.strictObject({ versionId: idSchema, targetPath: pathParam, anonymize: z.boolean().optional(), overwrite: z.boolean().optional() }),
  /**
   * Export d'une vue de la méthode (mission 3 de L, point 4 ; UC-16, fin de FMT-2) : colonnes et lignes **telles
   * qu'affichées** (table calculée par le noyau, `core/domain/view-table.ts`, avec les options de l'écran), écrites en
   * `.xlsx`, `.ods`, `.csv` ou `.pdf` à l'emplacement choisi (PDF : impression intégrée, `ctx.print`, décision Q-23 ;
   * 20 000 lignes au plus par impression, refus `VALIDATION` avant l'impression ; sans imprimeur, `UNSUPPORTED`). Chaque valeur est écrite comme du texte : une valeur qui commence
   * par `=`, `+`, `-` ou `@` n'est jamais une formule (préfixe « ' » en CSV). Hors de l'espace ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), jamais dans le dossier de l'espace ; dossier de destination absent : refus. Portée : les vues de la méthode (les registres propres des modules sont hors mission).
   *
   * `itemIds` (TL3B, facultatif) : les éléments affichés par la Liste. Absent : toutes les lignes de la vue, comme avant, octet pour
   * octet. Présent : le serveur ne garde, parmi les éléments que le compte lit, que ceux dont l'identifiant figure dans la liste (en
   * mémoire, avant la règle de la table : même ordre qu'à l'écran) ; un identifiant bien formé mais inconnu, d'un autre projet, supprimé
   * ou illisible est ignoré sans le dire ; une liste vide, un identifiant mal formé ou plus de `EXPORT_IDS_MAX` identifiants sont refusés
   * en entier ; zéro ligne après croisement : refus « Aucune ligne à exporter. » avant toute écriture. Le résultat dit les lignes écrites.
   */
  'documents.exportView': z.strictObject({
    projectId: idSchema,
    viewKey: z.string().min(1).max(120),
    format: z.enum(VIEW_EXPORT_FORMATS),
    targetPath: pathParam,
    overwrite: z.boolean().optional(),
    options: z
      .strictObject({
        query: z.string().max(500),
        hideClosed: z.boolean(),
        sort: z.strictObject({ key: z.string().min(1).max(200), dir: z.union([z.literal(1), z.literal(-1)]) }),
      })
      .optional(),
    itemIds: z
      .array(idSchema)
      .min(1, 'Aucune ligne à exporter.')
      .max(EXPORT_IDS_MAX, `On n’exporte pas plus de ${EXPORT_IDS_MAX.toLocaleString('fr-FR')} lignes choisies à la fois : filtrez davantage ou exportez tout.`)
      .optional(),
  }),
  /**
   * Imprime un tableau en colonnes (T9c, UC-16 partiel) : PDF paysage, une colonne du tableau par colonne de la page, cinq colonnes au plus par
   * tableau imprimé, numéro, titre et échéance de chaque carte. Lecture seule (aucune écriture dans une table, aucun événement). L'écran envoie
   * **ce qu'il montre** (colonnes dans l'ordre de l'écran, cartes dans l'ordre de la colonne, filtre appliqué, cartes archivées exclues,
   * colonnes repliées comprises) ; le serveur croise chaque identifiant avec ce que le compte lit (`items.list`, comme `documents.exportView`) :
   * un identifiant bien formé mais inconnu, d'un autre projet, supprimé ou illisible est ignoré sans le dire. **Le serveur ne filtre pas
   * l'archive** (seul l'écran exclut les cartes archivées). 30 colonnes, 500 identifiants par colonne et 2 000 au total au plus : au-delà, un
   * nom de colonne à saut de ligne ou trop long, ou un identifiant mal formé, l'appel est refusé en entier avant toute écriture. Aucune carte
   * restante : refus « Aucune carte à imprimer. ». Destination : mêmes refus que `projectfile.build` (extension `.pdf`, noms réservés de
   * Windows, « : », noms de programmes, dossier de l'espace) ; un fichier existant n'est remplacé que s'il l'a été confirmé (`overwrite`, venu
   * de `shell.chooseSaveTarget`). Non rejouée, non captée.
   */
  'documents.exportBoardPdf': z
    .strictObject({
      projectId: idSchema,
      viewKey: z.string().min(1).max(120),
      columns: z
        .array(
          z.strictObject({
            label: z.string().max(200).refine((v) => !CONTROL_CHARS.test(v), 'Le nom d’une colonne ne peut pas contenir de saut de ligne ni de caractère de contrôle.'),
            itemIds: z.array(idSchema).max(PRINT_MAX_IDS_PER_COLUMN, `On n’imprime pas plus de ${PRINT_MAX_IDS_PER_COLUMN} cartes dans une colonne.`),
          }),
        )
        .min(1, 'Aucune colonne à imprimer.')
        .max(PRINT_MAX_COLUMNS, `On n’imprime pas plus de ${PRINT_MAX_COLUMNS} colonnes à la fois.`),
      targetPath: pathParam,
      overwrite: z.boolean().optional(),
    })
    .superRefine((v, ctx) => {
      const total = v.columns.reduce((n, c) => n + c.itemIds.length, 0);
      if (total > PRINT_MAX_IDS) ctx.addIssue({ code: 'custom', message: `On n’imprime pas plus de ${PRINT_MAX_IDS.toLocaleString('fr-FR')} cartes à la fois : filtrez davantage.`, path: ['columns'] });
    }),
  /**
   * PLAN-PDF (UC-16) : imprime la frise du projet (vue Planning) **telle qu'affichée** : PDF A4 paysage, pages numérotées, titre du projet et
   * date de production sur chaque page. Lecture seule (aucune écriture dans une table, aucun événement). L'écran envoie l'échelle réellement
   * dessinée (`scale` : jour, semaine ou mois), le regroupement (`groupBy`) et, par groupe, les identifiants des éléments datés qu'il montre,
   * puis ceux de « Non planifiés » ; **les dates viennent du serveur** (règle `planningSpan`), qui croise chaque identifiant avec ce que le
   * compte lit (`items.list`) : un identifiant inconnu, d'un autre projet, supprimé, d'un autre type que la vue ou illisible est ignoré sans le
   * dire, et aucun titre d'un élément non lu n'atteint le document. Un élément dans plusieurs groupes (étiquettes) est imprimé dans chacun et
   * compté une fois. Bornes : 100 groupes, 500 identifiants par groupe, 2 000 au total ; une frise de plus de 400 unités de temps est refusée
   * (choisir une échelle plus large) ; un nom de groupe à saut de ligne ou trop long, un identifiant mal formé : refus en entier avant toute
   * écriture. Aucun élément à imprimer : refus « Aucun élément à imprimer. ». Destination : mêmes refus que `documents.exportBoardPdf`
   * (extension `.pdf`, noms réservés de Windows, « : », noms de programmes, dossier) ; un fichier existant n'est remplacé que s'il l'a été confirmé
   * (`overwrite`, venu de `shell.chooseSaveTarget`). Non rejouée, non captée. Format A4 paysage seulement (le port d'impression n'accepte que l'A4).
   */
  'documents.exportTimelinePdf': z
    .strictObject({
      projectId: idSchema,
      viewKey: z.string().min(1).max(120),
      scale: z.enum(['day', 'week', 'month']),
      groupBy: z.enum(['none', 'assignee', 'label', 'column']),
      groups: z
        .array(
          z.strictObject({
            label: z
              .string()
              .max(200)
              .refine((v) => !CONTROL_CHARS.test(v), 'Le nom d’un groupe ne peut pas contenir de saut de ligne ni de caractère de contrôle.')
              .nullable(),
            itemIds: z.array(idSchema).max(TIMELINE_PRINT_MAX_IDS_PER_GROUP, `On n’imprime pas plus de ${TIMELINE_PRINT_MAX_IDS_PER_GROUP} éléments dans un groupe.`),
          }),
        )
        .max(TIMELINE_PRINT_MAX_GROUPS, `On n’imprime pas plus de ${TIMELINE_PRINT_MAX_GROUPS} groupes à la fois.`),
      unplannedIds: z.array(idSchema).max(TIMELINE_PRINT_MAX_IDS),
      targetPath: pathParam,
      overwrite: z.boolean().optional(),
    })
    .superRefine((v, ctx) => {
      const total = v.groups.reduce((n, g) => n + g.itemIds.length, 0) + v.unplannedIds.length;
      if (total > TIMELINE_PRINT_MAX_IDS) ctx.addIssue({ code: 'custom', message: `On n’imprime pas plus de ${TIMELINE_PRINT_MAX_IDS.toLocaleString('fr-FR')} éléments à la fois : filtrez davantage.`, path: ['groups'] });
    }),
  /**
   * SCHEMAS (UC-16, UC-21) — **crée un schéma** (carte d'idées, procédure ou, TABLEAU-BLANC TB-3, tableau blanc) : nouveau document du
   * projet, du type de document choisi (`typeKey`, un type de la méthode d'usage « document », comme `documents.importFile`), version 1. Le
   * contenu est le modèle du produit, aiguillé par sa sorte (`kind`) : carte et procédure en `schemaVersion: 1` (`src/core/diagrams/model.ts`),
   * tableau blanc en `schemaVersion: 2` (`whiteboard-model.ts`) ; bornes de nombre contrôlées avant l'analyse des éléments, `zod` strict (clé inconnue
   * refusée), structure contrôlée ; le service le revalide, borne ses octets (4 Mio) et l'écrit lui-même en fichier `.posschema`. Le texte de
   * recherche du document est le plan textuel du schéma (sans titre ni identifiant de tâche). Tout refus : en entier, avant toute écriture.
   * Se journalise sous `documents.recordCreation` (comme un import) ; Journal : « Schéma créé ».
   */
  'documents.createDiagram': z.strictObject({
    projectId: idSchema,
    typeKey: z.string().min(1).max(80),
    title: text(500).min(1),
    fields: fieldValuesSchema.optional(),
    content: diagramModelSchema,
  }),
  /**
   * SCHEMAS — **enregistre une nouvelle version** d'un schéma existant. `baseVersion` (numéro de la version que l'écran a ouverte) est
   * **exigée** : refus `CONFLICT` si une version plus récente existe (rien n'est écrasé ; la personne rouvre le schéma). Refusé si le document
   * n'est pas un schéma (`.posschema`). Une copie de travail modifiée hors de l'application est d'abord conservée comme version, comme pour
   * `documents.importVersion`. Se journalise sous `documents.recordVersion` ; Journal : « Version N du schéma enregistrée ».
   */
  'documents.saveDiagramVersion': z.strictObject({
    documentId: idSchema,
    baseVersion: z.number({ error: 'La version de départ du schéma est exigée.' }).int().min(1),
    content: diagramModelSchema,
    note: text(2000).optional(),
  }),
  /**
   * SCHEMAS — **lit une version** d'un schéma (la dernière par défaut). Le fichier rangé est une entrée non fiable (autre poste, copie de
   * travail modifiée hors de l'application) : empreinte contrôlée, taille bornée **avant** toute analyse, puis validation entière ; un contenu
   * non valide est refusé (`VALIDATION`, message en français), jamais rendu « au mieux ». Lecture seule, non captée.
   */
  'documents.readDiagram': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * D-288 (Doc-A, ajout) — **lit en blocs** une version d'un document Word (`.docx`, la dernière par défaut) pour la modifier dans
   * Project OS : titre, intertitres, champs « libellé : valeur », paragraphes, tableaux (le sous-ensemble écrit par la bibliothèque
   * générique). Tout autre contenu est un bloc `locked` avec son motif. Fichier contrôlé par son empreinte, borné
   * (`NATIVE_LIMITS.fileBytes`) ; un fichier d'un autre format, trop gros ou illisible rend `editable: false` avec la raison (jamais
   * un refus pour un document lisible : la page le montre). Lecture seule, non captée.
   * D-288 (Doc-G, ajout) — une présentation `.pptx` ou un classeur `.xlsx` sans macros se lit aussi : `blocks` vide, `slides` ou
   * `sheets`, et `losses` (pertes dites avant toute saisie). Fichier avec macros, modèle, trop gros ou illisible : `editable: false`
   * avec le motif. La réponse d'un document Word ne change pas.
   * D-288 (Doc-I, ajout) — document Word : `comments`, `revisions` (et `reviewOmitted`), `header`, `footer`, présents seulement si le
   * fichier en porte ; lus sans rien écrire. Partie des commentaires, de l'en-tête ou du pied illisible : `editable: false` avec le motif.
   */
  'documents.readNative': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * D-288 (Doc-F, ajout) — **relevé de préservation** d'une version d'un DOCX, XLSX ou PPTX : partie par partie du paquet (texte,
   * styles, en-têtes et pieds, commentaires, médias, propriétés, structure), « identique », « modifiée », « ajoutée » ou « retirée »
   * depuis la version précédente. Octets des deux versions relus et contrôlés (empreinte) ; lecture bornée (`PACKAGE_DIFF_LIMITS`) :
   * un paquet hors bornes ou illisible rend `available: false` avec le motif. Aucun contenu rendu, rien n'est écrit. Rend aussi le
   * fichier d'origine gardé de la version (`original`). Lecture seule, non captée.
   */
  'documents.versionChanges': z.strictObject({ documentId: idSchema, versionId: idSchema }),
  /**
   * D-288 (Doc-F, ajout) — **exporte à l'identique le fichier d'origine** d'une version importée par conversion (`.doc`, `.xls`,
   * `.ppt`…, D-305) : octets relus et comparés à l'empreinte gardée à l'import. Destination : mêmes refus que
   * `documents.exportNative` (jamais dans l'espace, remplacement seulement confirmé par `overwrite`, venu de `shell.chooseSaveTarget`) ;
   * elle doit porter l'extension du fichier d'origine. Version sans original : `NOT_FOUND`. Lecture seule, non rejouée, non captée.
   */
  'documents.exportOriginal': z.strictObject({ documentId: idSchema, versionId: idSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  /**
   * D-288 (Doc-A, ajout) — **enregistre une nouvelle version** d'un document Word modifié dans Project OS. Modèle de
   * `documents.saveDiagramVersion` : `baseVersion` (dernière version que l'écran a vue) est **exigée** ; si une version plus récente
   * existe, rien n'est écrit (`CONFLICT`, `details.latestVersion`). `sourceVersion` (facultatif, défaut `baseVersion`) : version d'où
   * part le brouillon, à laquelle renvoient les `from` — reprise d'un brouillon refusé : il s'enregistre **après** la version arrivée,
   * qui reste intacte. Chaque bloc `locked` de la version de départ doit être gardé (`keep`) une fois ; un rang n'est repris qu'une
   * fois. Le fichier est écrit par le service (paquet de départ, seule la partie principale réécrite ; blocs gardés à l'octet) :
   * version DOCX immuable, les précédentes restent. Une copie de travail modifiée hors de l'application est d'abord conservée comme
   * version, comme pour `documents.importVersion`. Se journalise sous `documents.recordVersion` ; Journal : « Version N modifiée
   * dans Project OS ».
   */
  'documents.saveNativeVersion': z.strictObject({
    documentId: idSchema,
    baseVersion: z.number({ error: 'La version de départ du document est exigée.' }).int().min(1),
    sourceVersion: z.number().int().min(1).optional(),
    blocks: z.array(nativeEditBlockSchema).max(NATIVE_LIMITS.blocks, `Un document compte au plus ${NATIVE_LIMITS.blocks} blocs.`),
    note: text(2000).optional(),
    /**
     * D-288 (Doc-G, ajout) — présentation PowerPoint (`.pptx`) : paragraphes réécrits (partie et rang lus par `readNative`).
     * `blocks` est alors vide. Un paragraphe verrouillé, inconnu ou visé deux fois : `VALIDATION`, rien d'écrit.
     */
    slides: z
      .array(z.strictObject({ part: z.string().min(1).max(200), paragraph: z.number().int().min(0).max(1_000_000), text: z.string().max(NATIVE_LIMITS.text, `Un paragraphe dépasse ${NATIVE_LIMITS.text.toLocaleString('fr-FR')} caractères.`) }))
      .max(NATIVE_LIMITS.paragraphs, `Au plus ${NATIVE_LIMITS.paragraphs} paragraphes par enregistrement.`)
      .optional(),
    /**
     * D-288 (b3-editeur, ajout) — présentation PowerPoint (`.pptx`) : **liste finale** des diapositives, chacune nommée par sa
     * partie lue par `readNative` (`NativeSlide.part`). Une partie absente est retirée, une partie répétée est dupliquée (copie
     * placée à ce rang, notes comprises) ; appliquée après `slides`. Partie inconnue, liste vide, duplication d'une diapositive
     * verrouillée (`copyLock`), section coupée, diapositive retirée encore visée par un lien ou paragraphe modifié d'une diapositive
     * retirée : `VALIDATION`, rien d'écrit.
     */
    slideOrder: z.array(z.string().min(1).max(200)).min(1, 'Une présentation garde au moins une diapositive.').max(500, 'Au plus 500 diapositives.').optional(),
    /**
     * D-288 (Doc-G, ajout) — classeur Excel (`.xlsx`) : valeurs de cellules (feuille, référence, texte saisi à la française).
     * `blocks` est alors vide. Une cellule calculée ou verrouillée : `VALIDATION`, rien d'écrit.
     */
    cells: z
      .array(z.strictObject({ sheet: z.string().min(1).max(100), ref: z.string().regex(/^[A-Z]{1,3}[1-9]\d{0,6}$/, 'Référence de cellule illisible.'), value: z.string().max(NATIVE_LIMITS.text, `Une cellule dépasse ${NATIVE_LIMITS.text.toLocaleString('fr-FR')} caractères.`) }))
      .max(NATIVE_LIMITS.cells, `Au plus ${NATIVE_LIMITS.cells.toLocaleString('fr-FR')} cellules par enregistrement.`)
      .optional(),
    /**
     * D-288 (doc-h2, ajout) — fusion de deux versions **déjà enregistrées** (document Word seulement) : la version de départ
     * (`sourceVersion`, gardée à l'octet) et la version `other`, comparées depuis leur version commune `common`. Provenance gardée
     * avec la nouvelle version (`DocumentVersion.merged`) et note « Fusion dans Project OS des versions A et B (version commune
     * C) ». `other` différente de la version de départ, `common` plus ancienne que les deux, toutes existantes : sinon
     * `VALIDATION`, rien d'écrit. Le résultat (`blocks`) est calculé à l'écran par `core/documents/native-merge.ts`.
     */
    merge: z.strictObject({ other: z.number().int().min(1), common: z.number().int().min(1) }).optional(),
  }),
  /**
   * D-288 (Doc-A, ajout) — **exporte** une version d'un document Word sans programme tiers : `docx`, copie à l'identique du fichier
   * de la version (empreinte contrôlée) ; `pdf`, imprimé par le port d'impression de l'application depuis ses blocs (refus expliqué si
   * la version contient un bloc hors du sous-ensemble : « Exporter en PDF… » par le convertisseur reste proposé). Fichier dérivé hors
   * de l'espace, jamais une nouvelle version ; destination : mêmes refus que `documents.exportPdf` (R-41). Lecture seule, non captée.
   * D-288 (Doc-C, ajout) — `original` : copie à l'identique d'une version de tout format (octets relus et comparés à l'empreinte,
   * aucun convertisseur) ; la destination doit porter l'extension du fichier de la version (`VALIDATION` sinon). Seule exception :
   * une présentation OOXML qui porte des repères invisibles sort sans eux (D-255/D-256, `identical: false`, `markersRemoved: true`).
   */
  'documents.exportNative': z.strictObject({
    documentId: idSchema,
    versionId: idSchema.optional(),
    format: z.enum(NATIVE_EXPORT_FORMATS),
    targetPath: pathParam,
    overwrite: z.boolean().optional(),
  }),
  /**
   * SCHEMAS — **exporte** une version d'un schéma (la dernière par défaut) en SVG, `.vsdx` ou PDF. Le fichier est produit **par le service
   * depuis la version rangée**, relue et validée : rien de ce que l'écran affiche n'est envoyé. SVG : écrivain du noyau. `.vsdx` : écrivain
   * existant, qui recalcule la disposition et ne dessine que des rectangles (positions, losanges, couleurs et couloirs perdus). PDF : port
   * d'impression, figure puis plan textuel. Destination : mêmes refus que `documents.exportTimelinePdf` ; `overwrite` vient de
   * `shell.chooseSaveTarget`. Lecture seule, non rejouée, non captée.
   */
  'documents.exportDiagram': z.strictObject({
    documentId: idSchema,
    versionId: idSchema.optional(),
    format: z.enum(DIAGRAM_EXPORT_FORMATS),
    targetPath: pathParam,
    overwrite: z.boolean().optional(),
  }),
  /**
   * SCHEMAS — **écrit le PNG** d'un schéma. Seule exception à « produit par le service » : le PNG est dessiné dans la fenêtre depuis le SVG
   * du noyau (aucune fenêtre cachée nouvelle) et envoyé en base64 ; le service contrôle le droit de lire le document, la signature PNG,
   * l'en-tête (dimensions bornées) et la taille (16 Mio) avant d'écrire. Lecture seule, non rejouée, non captée.
   */
  'documents.exportDiagramPng': z.strictObject({
    documentId: idSchema,
    versionId: idSchema.optional(),
    png: z
      .string()
      .min(1)
      .max(Math.ceil(DIAGRAM_PNG_LIMITS.maxBytes / 3) * 4, `L’image dépasse ${DIAGRAM_PNG_LIMITS.maxBytes / 1024 / 1024} Mio.`)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Image illisible (base64 attendu).'),
    targetPath: pathParam,
    overwrite: z.boolean().optional(),
  }),
  /**
   * SCHEMAS — **liste les schémas** d'un projet : les documents de `documents.list` (même contrôle d'accès, même filtrage du résultat :
   * la méthode passe par elle) dont le fichier est un schéma (`.posschema`). Lecture seule, non captée.
   */
  'documents.listDiagrams': z.strictObject({ projectId: idSchema, includeArchived: z.boolean().optional() }),
  /**
   * État du convertisseur facultatif du poste (mission 4 de L, FMT-4 et FMT-5) : détection, version et conversion
   * témoin par famille ; `refresh` refait la détection (sinon résultat mémorisé). Lecture seule.
   */
  'documents.converterStatus': z.strictObject({ refresh: z.boolean().optional() }).optional(),
  /**
   * Export PDF d'une version de document (FMT-4) par le convertisseur facultatif : fichier dérivé écrit hors de l'espace,
   * jamais une nouvelle version ; dernière version par défaut ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), jamais dans le dossier de l'espace ; dossier de destination absent : refus. Sans
   * convertisseur capable de traiter la famille du document : refus expliqué, rien d'écrit.
   */
  'documents.exportPdf': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  /** Export dérivé explicite vers un format Office compatible ; conversion facultative et fidélité à relire. */
  'documents.exportOfficeFile': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), targetPath: pathParam, format: z.enum(['doc', 'dot', 'xls', 'xlt', 'xlsb', 'ppt', 'pot', 'pps', 'odg', 'otg', 'fodg']), overwrite: z.boolean().optional(), acknowledgeLosses: z.boolean().optional() }),
  /**
   * Aperçu fidèle d'une version de document (FMT-4) : PDF produit par le convertisseur facultatif dans le dossier
   * temporaire du système (jamais dans l'espace), à montrer dans son dossier ; rend son chemin.
   */
  'documents.previewPdf': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * Visionneuse de l'onglet Documents (B1-VISIONNEUSE-DOCUMENTS ; UC-26, UC-27, UC-30 ; D-59) : octets à afficher d'une
   * version (PDF ou image tels quels ; texte, classeur, présentation ou dessin convertis en PDF par le convertisseur
   * facultatif), en base64 dans le résultat (la fenêtre n'a pas accès aux fichiers). Dernière version par défaut. Lecture
   * seule : rien n'est écrit, aucun cache ; non captée.
   */
  'documents.viewVersion': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * Export en XML de projet (MSPDI) d'une version de planning importée comme pièce (`.mpx`, ou XML de projet en `.xml` ;
   * mission 4 de L, FMT-6) : écrit par Project OS sans convertisseur, à partir de la lecture unique de l'import (R) ;
   * fichier dérivé hors de l'espace, jamais une nouvelle version ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), jamais dans le dossier de l'espace ; dossier de destination absent : refus. Planning
   * coupé à la lecture (bornes de R) : refus expliqué, rien d'écrit.
   */
  'documents.exportProjectXml': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  /**
   * Export du planning d'un projet vers Microsoft Project (XML de projet, MSPDI ; D-337) depuis le Gantt : éléments de la vue `viewKey` que le compte lit,
   * arbre, dates, dépendances (type et décalage), avancement réel (D-333) et, si `baselineId` est donné, les dates de cette référence du projet en
   * référence n° 0 (règle pure `core/formats/planning-mspdi.ts`). **Les données viennent du serveur**, jamais de l'écran. Fichier relu par la lecture
   * unique de l'import avant d'être écrit ; destination : aide commune R-41 (`.xml`, remplacement seulement s'il est confirmé, jamais dans l'espace).
   * Aucun élément daté : refus « Aucune tâche datée à exporter. ». Lecture seule : rien n'est écrit dans l'espace, aucun événement.
   */
  'documents.exportProjectPlanXml': z.strictObject({ projectId: idSchema, viewKey: z.string().min(1).max(120), baselineId: idSchema.optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  /**
   * Export en PDF d'une version de planning importée comme pièce (`.mpx`, XML de projet ; décision Q-23, demande L-17) :
   * planning lu par la lecture unique de R, document imprimable de Project OS (`core/documents/print-html.ts`), imprimé
   * par le port d'impression (`ctx.print`, aucun convertisseur) ; fichier dérivé écrit par l'aide commune R-41
   * (remplacement seulement s'il est confirmé, jamais dans l'espace), jamais une nouvelle version. Refus : pas un
   * planning (`UNSUPPORTED`), planning coupé à la lecture ou plus de 20 000 lignes (`VALIDATION`), sans imprimeur
   * (`UNSUPPORTED`).
   */
  'documents.exportPlanningPdf': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  /** Bibliothèque générique fournie : modèles anonymes, sans appartenance, avec aperçu. */
  'documents.library': z.strictObject({}).optional(),
  /**
   * Aide à la relecture d'un modèle de l'espace (EC-33) : version donnée, ou dernière version publiée du modèle (à
   * défaut la dernière version). Lecture seule.
   */
  'documents.reviewTemplate': z.union([z.strictObject({ versionId: idSchema }), z.strictObject({ templateId: idSchema })]),
  /** Ajoute à l'espace une copie d'un modèle de la bibliothèque (brouillon, association facultative). */
  'documents.addFromLibrary': z.strictObject({ libraryKey: z.string().min(1).max(100), name: text(200).min(1).optional() }),
  /**
   * Copie un modèle de l'espace (version donnée, dernière par défaut) en un nouveau modèle, pour l'adapter sans toucher
   * l'original ; association et correspondances reprises sauf `detach` ; `anonymize` retire les métadonnées.
   */
  'documents.copyTemplate': z
    .strictObject({
      templateId: idSchema,
      versionId: idSchema.optional(),
      name: text(200).min(1, 'Le nom de la copie est obligatoire.'),
      detach: z.boolean().optional(),
      anonymize: z.boolean().optional(),
      /** Rattacher la copie à une autre méthode / un autre type (l'original et ses versions restent inchangés). */
      methodKey: z.string().min(1).optional(),
      typeKey: z.string().min(1).optional(),
      /** Verser la copie dans la bibliothèque générique (anonymisée, sans rattachement). */
      library: z.boolean().optional(),
    })
    .refine((p) => !!p.methodKey === !!p.typeKey, 'Indiquez la méthode et le type de document ensemble, ou aucun des deux.')
    .refine((p) => !p.library || !p.methodKey, 'Un modèle de la bibliothèque générique est sans rattachement.'),
  /** Associe un modèle non encore publié à une méthode et à un type de document (décision de l'utilisateur). */
  'documents.associateTemplate': z.strictObject({ templateId: idSchema, methodKey: z.string().min(1), typeKey: z.string().min(1) }),
  /** Retire volontairement le rattachement d'un modèle non publié (correspondances conservées dans la version). */
  'documents.dissociateTemplate': z.strictObject({ templateId: idSchema }),
  /** SM-19 (ARB-R-16) : rattache un modèle à un document attendu d'une méthode (`null` : retire le lien). Le lien reste au module Documents. */
  'documents.setDeliverableTemplate': z.strictObject({ methodKey: z.string().min(1), deliverableId: z.string().min(1).max(120), templateId: idSchema.nullable() }),
  /** Nouveau brouillon à partir d'un nouveau fichier ; les correspondances des emplacements conservés sont reprises. */
  'documents.importTemplateVersion': z.strictObject({
    templateId: idSchema,
    sourcePath: pathParam,
    note: text(2000).optional(),
    /** Même règle que `documents.importTemplate` (écart EC-31). */
    acceptActiveContent: z.boolean().optional(),
  }),
  'documents.updateTemplate': z.strictObject({
    templateId: idSchema,
    name: text(200).min(1).optional(),
    description: text(2000).optional(),
    archived: z.boolean().optional(),
  }),
  'documents.setBindings': z.strictObject({ versionId: idSchema, bindings: z.array(bindingSchema).max(500) }),
  /** Valide les correspondances d'une version contre une version de méthode (dernière publiée par défaut). */
  'documents.validateBindings': z.strictObject({ versionId: idSchema, methodVersion: z.string().min(1).optional() }),
  /** Impact d'une version de méthode (y compris brouillon) sur les modèles publiés rattachés : pour la migration. */
  'documents.checkMethodVersion': z.strictObject({ methodKey: z.string().min(1), version: z.string().min(1) }),
  /**
   * Publie une version ; les correspondances sont validées contre `methodVersion` (par défaut la dernière version en
   * service de la méthode, ou la dernière version dépréciée si la méthode est retirée du catalogue).
   */
  'documents.publishTemplateVersion': z.strictObject({ versionId: idSchema, methodVersion: z.string().min(1).optional() }),
  'documents.discardTemplateDraft': z.strictObject({ versionId: idSchema }),
  /**
   * Aperçu : exemple, projet (`projectId`) ou, pour un modèle de compte rendu (CR-MODELE, point 5), réunion (`meetingId`, lue
   * sous le compte de l'appel) et version **publiée** de son compte rendu (`minutesVersion`, la dernière par défaut) ;
   * `meetingId` et `projectId` s'excluent, `minutesVersion` exige `meetingId`.
   */
  'documents.previewTemplate': z
    .strictObject({ versionId: idSchema, projectId: idSchema.optional(), meetingId: idSchema.optional(), minutesVersion: z.number().int().min(1).optional() })
    .refine((p) => p.projectId === undefined || p.meetingId === undefined, { message: 'Aperçu sur un projet ou sur une réunion, pas les deux.', path: ['meetingId'] })
    .refine((p) => p.minutesVersion === undefined || p.meetingId !== undefined, { message: 'Une version de compte rendu se choisit avec sa réunion.', path: ['minutesVersion'] }),

  /**
   * **Méthode interne de rejeu** (DOC-0 : contrat posé, rien n'est encore implémenté) : écrit les lignes d'un document
   * créé sur un autre poste (objet du noyau à l'identifiant imposé, compléments, puis ses versions) sans rien régénérer.
   * `generate` (nouveau document) et `importFile` se journaliseront sous ce nom ; un appel direct est refusé (règle 5 de
   * `docs/CONTRACTS.md`). Le chemin de chaque fichier est dérivé par le récepteur de `documentId`, `number` et
   * `fileName` ; les octets arrivent par `fileRefs` (magasin du point), jamais dans l'opération.
   */
  'documents.recordCreation': z.strictObject({
    projectId: idSchema,
    // Identifiant imposé dont le récepteur dérive `files/documents/<documentId>/…` : forme d'un identifiant créé par l'application.
    documentId: replayIdSchema,
    typeKey: z.string().min(1).max(80),
    title: text(500).min(1),
    fields: fieldValuesSchema.optional(),
    origin: z.strictObject({ kind: z.literal('import'), importId: idSchema, sourceLabel: text(500).min(1) }).optional(),
    templateId: idSchema.nullable().optional(),
    /** Nom de la copie de travail (nom portable) ; jamais un chemin. */
    workingName: portableName,
    versions: recordedVersions.min(1),
    fileRefs: recordedFileRefs,
  })
    .refine(contentsInRange, CONTENT_OUT_OF_RANGE),
  /**
   * **Méthode interne de rejeu** : écrit 0, 1 ou plusieurs versions d'un document existant (relevé d'une modification
   * hors application puis nouvelle version, dans la même opération), puis son archivage si `archived` est présent.
   * `baseVersionId` : dernière version connue de l'auteur ; la version déposée en même temps par deux postes reste « en
   * attente » sur le second jusqu'à l'accord du point (D-SD-1 A, D-49). `generate` (document existant), `importVersion`,
   * `syncExternal` et `setArchived` se journaliseront sous ce nom.
   */
  'documents.recordVersion': z.strictObject({
    projectId: idSchema,
    documentId: replayIdSchema,
    baseVersionId: idSchema.nullable(),
    versions: recordedVersions,
    fileRefs: recordedFileRefs,
    archived: z.boolean().optional(),
  })
    .refine(contentsInRange, CONTENT_OUT_OF_RANGE),
  /**
   * **Méthode interne de rejeu** (DOC-2) : écrit un modèle et sa première version (brouillon). `importTemplate`,
   * `addFromLibrary` et `copyTemplate` se journalisent sous ce nom. Sans `projectId` : un modèle est de portée espace ; son
   * fichier voyage par le magasin du point comme **contenu d'espace** (`?scope=space`, clé = empreinte seule). Le chemin du
   * fichier est dérivé par le récepteur de `templateId`, du numéro et de `fileName` (identifiants de la forme d'un
   * identifiant créé par l'application seulement) ; aucun chemin ni octet dans l'opération.
   */
  'documents.recordTemplate': z.strictObject({
    templateId: idSchema,
    name: text(200).min(1),
    description: text(2000),
    methodKey: z.string().min(1).max(120).nullable(),
    typeKey: z.string().min(1).max(80).nullable(),
    format: z.enum(TEMPLATE_FORMATS),
    origin: z.enum(TEMPLATE_ORIGINS),
    originRef: z.string().max(200).nullable().optional(),
    scope: z.enum(TEMPLATE_SCOPES),
    version: recordedTemplateVersionSchema,
    fileRefs: z.array(fileRefSchema).max(1),
  })
    .refine((p) => p.version.contentIndex === undefined || p.fileRefs.length > 0, CONTENT_OUT_OF_RANGE),
  /** **Méthode interne de rejeu** (DOC-2) : écrit une nouvelle version (brouillon) d'un modèle existant (`importTemplateVersion`) ; au point, refusée avec le nom de l'auteur si le numéro est déjà pris. Exige la connexion au point à l'origine (D-SD-15 B). */
  'documents.recordTemplateVersion': z.strictObject({
    templateId: idSchema,
    version: recordedTemplateVersionSchema,
    fileRefs: z.array(fileRefSchema).max(1),
  })
    .refine((p) => p.version.contentIndex === undefined || p.fileRefs.length > 0, CONTENT_OUT_OF_RANGE),

  'documents.list': z.strictObject({ projectId: idSchema, includeArchived: z.boolean().optional() }),
  'documents.get': z.strictObject({ documentId: idSchema }),
  /**
   * Génère un document depuis la dernière version publiée d'un modèle : nouveau document (objet du type du
   * modèle) ou nouvelle version d'un document existant (`documentId`).
   */
  'documents.generate': z.strictObject({
    projectId: idSchema,
    templateId: idSchema,
    documentId: idSchema.optional(),
    title: text(500).min(1).optional(),
    fields: fieldValuesSchema.optional(),
    /** Version publiée du modèle à utiliser (projet historique) ; la dernière publiée par défaut. */
    templateVersion: z.number().int().positive().optional(),
    /**
     * Reprise des valeurs d'un autre document (B3) : des **clés seulement**. Le serveur relit la version d'origine, refait le
     * calcul et écrit la valeur qu'il a lue ; les clés de `fields` déclarent les champs du formulaire restés tels que
     * préremplis (leur valeur, envoyée dans `fields`, est vérifiée). Aucun texte d'emplacement ne voyage ici.
     */
    carryOver: z
      .strictObject({
        fromDocumentId: idSchema,
        fromVersionId: idSchema.optional(),
        fields: z.array(z.string().regex(KEY_PATTERN).max(120)).max(200).optional(),
        slots: z.array(slotName).max(200).optional(),
      })
      .optional(),
    /**
     * Restriction des listes (BAO-14 étape 4, UC-25 : procès-verbal d'une campagne). Chaque liste du modèle qui porte un type
     * donné ne garde que ces identifiants, parmi les éléments vivants de ce type du projet, dans l'ordre des références ; un
     * identifiant inconnu, d'un autre type, d'un autre projet ou supprimé est ignoré sans le dire ; une liste vide d'un type
     * (rôle sans élément) ou zéro ligne restante : liste vide, dite au compte rendu (`restricted`). Au plus 20 types, aucun en
     * double, `EXPORT_IDS_MAX` identifiants en tout. Absent : génération identique. Avec `documentId` : refus `VALIDATION`
     * (une génération restreinte crée toujours un nouveau document) ; une régénération réapplique la restriction rangée avec la
     * dernière version générée. La lecture des éléments reste décidée **par type** (`assertReadsEveryUsedItem`, inchangé).
     */
    restrictLists: z
      .array(z.strictObject({ typeKey: z.string().regex(KEY_PATTERN).max(120), itemIds: z.array(idSchema).max(EXPORT_IDS_MAX) }))
      .min(1)
      .max(20, 'Une génération restreinte porte sur 20 types au plus.')
      .refine((l) => new Set(l.map((r) => r.typeKey)).size === l.length, 'Un type ne figure qu’une fois dans la restriction des listes.')
      .refine((l) => l.reduce((n, r) => n + r.itemIds.length, 0) <= EXPORT_IDS_MAX, `Une génération restreinte porte sur ${EXPORT_IDS_MAX.toLocaleString('fr-FR')} éléments au plus.`)
      .optional(),
  }),
  /** Importe un fichier existant comme document géré (sans modèle). */
  'documents.importFile': z.strictObject({
    projectId: idSchema,
    typeKey: z.string().min(1),
    sourcePath: pathParam,
    title: text(500).min(1),
    fields: fieldValuesSchema.optional(),
    /** Provenance facultative (reprise d'un projet déjà commencé, demande H-3), enregistrée sur l'objet document. */
    origin: z.strictObject({ kind: z.literal('import'), importId: idSchema, sourceLabel: text(500).min(1) }).optional(),
  }),
  /** Ajoute un fichier comme nouvelle version d'un document existant. */
  'documents.importVersion': z.strictObject({ documentId: idSchema, sourcePath: pathParam, note: text(2000).optional() }),
  /**
   * Détecte les copies de travail modifiées hors application (empreinte) et les enregistre comme nouvelles
   * versions (source `external`). Sans paramètre de document : tous les documents du projet.
   * `automatic` (facultatif, projet seulement) : relevé automatique au retour dans l'application, sans demande de la
   * personne — une copie dont l'identité complète n'a pas bougé n'est pas relue (coût borné) et une copie trop
   * volumineuse pour une version est passée sans erreur. Absent : demande de la personne (« Vérifier les fichiers
   * modifiés », « Relire ») — chaque copie est relue en entier. Dans les deux cas, un document que le relevé d'un projet
   * refuse (copie OneNote refusée par le lecteur ou illisible, copie trop volumineuse sur demande) n'arrête pas le relevé
   * des autres : il est signalé à la fin, avec les versions enregistrées. Une copie ordinaire présente mais illisible
   * (verrou de l'éditeur, droits) est passée sans erreur dans les deux modes : elle reste sur le disque, hors des
   * versions (point ouvert : la signaler suppose un champ d'avertissement dans le contrat, décision du propriétaire).
   */
  'documents.syncExternal': z.union([z.strictObject({ projectId: idSchema, automatic: z.boolean().optional() }), z.strictObject({ documentId: idSchema })]),
  /** Prépare l'ouverture : copie de travail (modifiable) ou fichier d'une version (lecture seule). */
  'documents.pathToOpen': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * Aperçu du texte d'une version de document (mission 4 de L ; dernière version par défaut) : paragraphes lus par
   * l'adaptateur du format ou par un lecteur en lecture seule (formats importés comme pièce, FMT-6). Lecture seule.
   */
  'documents.previewFile': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  'documents.oneStatus': z.strictObject({ refresh: z.boolean().optional() }).optional(),
  'documents.search': z.strictObject({ projectId: idSchema, query: text(200), includeArchived: z.boolean().optional() }),
  'documents.setArchived': z.strictObject({ documentId: idSchema, archived: z.boolean() }),
  'documents.divergences': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * Plan de reprise des valeurs d'un document (B3, lecture seule, aucune écriture, non captée) : ce qui serait repris du
   * document `fromDocumentId` (version `fromVersionId`, la dernière par défaut) pour générer depuis `templateId`. Le
   * document d'origine ne se nomme jamais `documentId` : ce nom de premier niveau désigne le document **écrit** (cible
   * d'accès) ; `documentId` n'est donné que pour la version précédente du même document.
   */
  'documents.reusePlan': z.strictObject({
    projectId: idSchema,
    templateId: idSchema,
    templateVersion: z.number().int().positive().optional(),
    fromDocumentId: idSchema,
    fromVersionId: idSchema.optional(),
    documentId: idSchema.optional(),
  }),
  /**
   * Documents d'autres projets de la même méthode que ce compte peut reprendre (B4, lecture seule, non captée) : `projectId`
   * est le projet où l'on génère (cible d'accès), rien d'autre. Le serveur filtre selon les droits de lecture du compte.
   */
  'documents.reuseSources': z.strictObject({ projectId: idSchema }),
  /** Reporte la valeur lue dans le document vers la donnée de référence (écriture par le noyau, tracée). */
  'documents.applyDivergence': z.strictObject({ documentId: idSchema, versionId: idSchema, key: z.string().min(1).max(300) }),
  /** « Dossier des documents » de ce poste (P4B) : état du réglage et du dossier. */
  'documents.getFolder': z.strictObject({}),
  /**
   * Règle (chemin absolu choisi par `shell.chooseDirectory`) ou retire (`null`) le dossier des documents de ce poste.
   * `acceptRefused` : « Changer quand même » malgré des éléments refusés qui retiennent le réglage (case cochée à l'écran) ;
   * sans effet pour le retour dans l'espace.
   */
  'documents.setFolder': z.strictObject({ folderPath: z.string().min(1).max(1024).nullable(), acceptRefused: z.boolean().optional() }),
  /** Contrôle un dossier candidat (`folderPath`) ou, sans paramètre, le dossier réglé : joignable, inscriptible. */
  'documents.checkFolder': z.strictObject({ folderPath: z.string().min(1).max(1024).optional() }),
  ...documentsExportsParams,
} as const;

/** Paramètres de `documents.generate`. */
export type GenerateParams = z.infer<(typeof documentsParams)['documents.generate']>;
/** Restriction des listes d'une génération (BAO-14 M5) : un type et ses identifiants retenus ; seule déclaration du produit. */
export type ListRestriction = NonNullable<GenerateParams['restrictLists']>[number];

/**
 * Début du paragraphe qui signale un texte d'aperçu tronqué (lecteurs bornés, MC13-L-1) ; il est placé en tête et en
 * fin des paragraphes de `documents.previewFile`, et l'écran d'aperçu le montre comme avertissement.
 */
export const PREVIEW_TRUNCATED_PREFIX = 'Aperçu tronqué';

export interface DocumentsResults extends DocumentsExportsResults {
  'documents.sources': SourceCatalog;
  'documents.listTemplates': TemplateSummary[];
  'documents.getTemplate': TemplateDetail;
  'documents.importTemplate': TemplateDetail;
  /** `activeContent` : contenu actif détecté (écart EC-31), dont l'import exige une confirmation explicite. */
  /** `notices` : textes de `remarks`, dans le même ordre. */
  /** `review` : aide à la relecture du contenu visible (EC-33). */
  /** `unreadable` : parties illisibles (relance 2 de L, ajout) ; `identifying` ne contient que des métadonnées lues. */
  /** `convertedFrom` (mission 4, FMT-5) : phrase de trace quand le fichier est un format binaire ancien converti avant l'inspection. */
  'documents.inspectFile': { format: TemplateFormat; slots: TemplateSlot[]; problems: string[]; notices: string[]; remarks: TemplateRemark[]; identifying: string[]; activeContent: string[]; unreadable: UnreadablePart[]; review: ContentReview; convertedFrom?: string };
  'documents.reviewTemplate': ContentReview;
  /** `removed` : métadonnées retirées par l'anonymisation ; `sha256` : empreinte du fichier écrit. */
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). */
  'documents.exportTemplateFile': { path: string; removed: string[]; sha256: string; replaced: boolean };
  /**
   * Fichier écrit, nombre de colonnes et de lignes exportées (en-tête non compris), empreinte ; `truncated` : cellules
   * raccourcies à 32 767 caractères, limite d'une cellule de classeur (`.xlsx`, `.ods` ; 0 pour le CSV, écrit en entier).
   */
  'documents.exportView': { path: string; format: ViewExportFormat; columns: number; rows: number; truncated: number; sha256: string; replaced: boolean };
  /** Fichier écrit, colonnes et cartes imprimées, tableaux imprimés (groupes de cinq colonnes au plus), empreinte ; `replaced` : un fichier existant confirmé a été remplacé. */
  'documents.exportBoardPdf': { path: string; columns: number; cards: number; tables: number; sha256: string; replaced: boolean };
  'documents.exportTimelinePdf': { path: string; items: number; unplanned: number; tables: number; sha256: string; replaced: boolean };
  /** SCHEMAS : le document créé (version 1) ; puis le document avec sa nouvelle version. */
  'documents.createDiagram': DocumentDetail;
  'documents.saveDiagramVersion': DocumentDetail;
  /** SCHEMAS : version lue (`version`), dernière version du document (`latestVersion`, à rendre comme `baseVersion`), contenu validé, plan textuel. */
  'documents.readDiagram': { documentId: string; versionId: string; version: number; latestVersion: number; title: string; content: AnyDiagramModel; outline: string };
  /** D-288 (Doc-A) : version lue en blocs ; le document avec sa nouvelle version ; fichier exporté (`engine` : « Project OS »). */
  'documents.readNative': NativeDocument;
  /** D-288 (Doc-F, ajout) : relevé de préservation d'une version ; fichier d'origine écrit (`identical` : toujours vrai). */
  'documents.versionChanges': VersionChanges;
  'documents.exportOriginal': { path: string; version: number; fileName: string; sha256: string; size: number; replaced: boolean; identical: true };
  'documents.saveNativeVersion': DocumentDetail;
  /**
   * D-288 (Doc-C, ajout) : `identical` (copies `docx` et `original`) — vrai si les octets écrits sont ceux de la version (empreinte
   * égale) ; `markersRemoved` — vrai si une présentation est sortie sans ses repères invisibles (seul cas où `identical` est faux).
   */
  'documents.exportNative': { path: string; format: NativeExportFormat; version: number; sha256: string; size: number; replaced: boolean; engine: string; identical?: boolean; markersRemoved?: boolean };
  /** SCHEMAS : fichier écrit, format, version exportée, empreinte, taille ; `replaced` : un fichier existant confirmé a été remplacé. */
  'documents.exportDiagram': { path: string; format: DiagramExportFormat; version: number; sha256: string; size: number; replaced: boolean };
  'documents.exportDiagramPng': { path: string; format: 'png'; version: number; width: number; height: number; sha256: string; size: number; replaced: boolean };
  'documents.listDiagrams': DocumentSummary[];
  'documents.converterStatus': ConverterStatus;
  /** Fichier écrit, empreinte, taille ; `version` : numéro de la version exportée ; `converter` : « LibreOffice x.y ». */
  'documents.exportPdf': { path: string; sha256: string; size: number; version: number; converter: string; replaced: boolean };
  'documents.exportOfficeFile': { path: string; sha256: string; size: number; version: number; converter: string | null; replaced: boolean; warnings?: string[] };
  'documents.previewPdf': { path: string; version: number; converter: string };
  /**
   * `kind` : genre contrôlé sur les octets ; `imageType` : type d'image (genre « image ») ; `converted` : les octets sont le
   * PDF produit par `converter` (« LibreOffice x.y ») ; `notes` : notes de l'orateur par diapositive (`.pptx` seulement).
   */
  'documents.viewVersion': { fileName: string; version: number; kind: 'pdf' | 'image'; imageType?: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'; converted: boolean; converter?: string; dataBase64: string; notes?: Array<string | null> };
  /** Fichier écrit, empreinte, taille, numéro de la version exportée ; nombre de tâches et de ressources écrites. */
  'documents.exportProjectXml': { path: string; sha256: string; size: number; version: number; tasks: number; resources: number; replaced: boolean };
  'documents.exportProjectPlanXml': { path: string; sha256: string; size: number; tasks: number; unplanned: number; links: number; ignoredLinks: number; resources: number; withReference: number; replaced: boolean };
  'documents.exportPlanningPdf': { path: string; sha256: string; size: number; version: number; tasks: number; resources: number; replaced: boolean };
  'documents.library': LibraryEntry[];
  'documents.addFromLibrary': TemplateDetail;
  'documents.copyTemplate': TemplateDetail;
  'documents.associateTemplate': TemplateDetail;
  'documents.dissociateTemplate': TemplateDetail;
  'documents.setDeliverableTemplate': { methodKey: string; deliverableId: string; templateId: string | null };
  'documents.importTemplateVersion': TemplateDetail;
  'documents.updateTemplate': TemplateDetail;
  'documents.setBindings': TemplateVersion;
  'documents.validateBindings': BindingValidation;
  'documents.checkMethodVersion': { templateId: string; templateName: string; version: number; issues: BindingIssue[] }[];
  'documents.publishTemplateVersion': TemplateDetail;
  'documents.discardTemplateDraft': null;
  'documents.previewTemplate': TemplatePreview;
  'documents.recordCreation': { documentId: string };
  'documents.recordVersion': { documentId: string; versionIds: string[] };
  'documents.recordTemplate': { templateId: string; versionId: string };
  'documents.recordTemplateVersion': { templateId: string; versionId: string };
  'documents.list': DocumentSummary[];
  'documents.get': DocumentDetail;
  'documents.generate': { document: DocumentDetail; version: DocumentVersion; report: GenerationReport };
  'documents.importFile': DocumentDetail;
  'documents.importVersion': DocumentDetail;
  'documents.syncExternal': { documentId: string; ref: string; version: number }[];
  'documents.pathToOpen': { path: string; readOnly: boolean; /** Marque « venu d'Internet » posée (Windows, SEC-N17). */ protectedView: boolean; /** Macros, liaisons (avis avant l'ouverture). */ activeContent: string[] };
  'documents.previewFile': { version: number; fileName: string; paragraphs: string[]; one?: OnePreviewMetadata };
  'documents.oneStatus': OneReaderStatus;
  'documents.search': SearchHit[];
  'documents.setArchived': DocumentDetail;
  'documents.divergences': DivergenceReport;
  'documents.reusePlan': ReusePlan;
  'documents.reuseSources': ReuseSources;
  'documents.applyDivergence': { divergences: DivergenceReport; issues: Issue[] };
  'documents.getFolder': DocumentsFolderState;
  'documents.setFolder': DocumentsFolderChange;
  'documents.checkFolder': DocumentsFolderState;
}

/**
 * Méthodes « enregistrer » dont le contrat est posé (DOC-0) mais qui n'ont **pas encore de gestionnaire** : « à venir ».
 * Elles sont retirées du type d'API (`DocumentsApi`). **Vide depuis DOC-2** : DOC-1a a livré `documents.recordCreation` et
 * `documents.recordVersion`, DOC-2 livre `documents.recordTemplate` et `documents.recordTemplateVersion` ; chacune est typée
 * dans `DocumentsApi`, et le répartiteur répond `FORBIDDEN` à un appel direct (rejeu seul) au lieu de `UNSUPPORTED`.
 */
export const DOCUMENT_RECORD_METHODS_PENDING = [] as const;
export type DocumentRecordMethodPending = (typeof DOCUMENT_RECORD_METHODS_PENDING)[number];

export type DocumentsApi = Omit<ModuleApi<typeof documentsParams, DocumentsResults>, DocumentRecordMethodPending>;
