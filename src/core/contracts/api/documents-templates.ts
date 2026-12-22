/**
 * Contrat du module `documents` : modèles, leurs versions, formats et bibliothèque. Réexporté par `documents.ts`.
 */
import type { Timestamp } from '../entities';
import type { Binding, BindingIssue } from './documents-sources';
import type { GenerationReport } from './documents-versions';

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
   * point 5) : réunion et version publiée de son compte rendu, lues par l'API (modèle de compte rendu).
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
