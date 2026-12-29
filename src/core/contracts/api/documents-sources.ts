/**
 * Contrat du module `documents` : sources de données d'un modèle et correspondances emplacement → donnée. Réexporté par
 * `documents.ts`, qui reste le point d'entrée du contrat.
 */
import type { TemplateFormat } from './documents-templates';

/* ------------------------------------------------------------------ Sources de données et correspondances */

/**
 * Source d'une valeur simple, sous forme de chemin :
 * - `project.name`, `project.code`, `project.description`, `project.method`, `project.fields.<clé>` ;
 * - `doc.ref`, `doc.title`, `doc.state`, `doc.fields.<clé>` (l'objet document lui-même) ;
 * - `generation.date`, `generation.author`, `generation.version` ;
 * - données dérivées (BAO-13 étape 2, D-274) : `phases.current`, `phases.milestone` (étape en cours et son jalon de sortie),
 *   `stats.overdue`, `stats.done`, `stats.open` (nombres d'éléments vivants), `budget.totals` (totaux du budget).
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
 * commit : aucun paramètre accepté puis ignoré entre-temps). Aucune méthode, colonne ni migration nouvelle (C-d) :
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
 *    `reference`) quand `meetingId` est donné (lecture par `meetings.get`).
 * 4. Validation des correspondances d'un modèle sans rattachement (étape 1, `documents.validateBindings`) : modèle marqué →
 *    liste fermée ; `reunion.fields.<clé>` accepté par sa forme (clé de champ), le type étant contrôlé au rendu.
 * 5. Aperçu sur une réunion (étape 1 pour le service, étape 2 pour l'écran) : `documents.previewTemplate` accepte en plus
 *    `meetingId` et `minutesVersion` (exclusifs de `projectId`) ; `TemplatePreview.mode` reçoit `'meeting'`. La réunion est lue
 *    par `meetings.get` (refus propagé), la version doit être publiée (dernière par défaut).
 * 6. Présélection (C-b, étape 2) : **faite par l'écran** sur `documents.listTemplates` (le paramètre `usage: 'minutes'` n'est pas
 *    implanté ; règle appliquée par `TemplatesPage.tsx` et `MinutesPanel.tsx`) → modèles marqués ayant une version
 *    publiée et non archivés, triés par date de publication de leur dernière version publiée, la plus récente d'abord ; le
 *    premier est présélectionné, le choix se fait à chaque création ; aucun lien à un type de réunion. Un modèle neutre de
 *    compte rendu est fourni (bibliothèque, étape 1, `library-minutes.ts`).
 * 7. Rendu (étape 1) : service interne du module documents, publié sous une clé `session.service` (précédent
 *    `PEOPLE_DIRECTORY_SERVICE`), appelé par `minutes-export.ts` à l'étape 2 ; il ne lit la réunion que par l'API.
 */

export const LIST_FILTERS = ['all', 'open', 'closed'] as const;
/** Objets listés : tous, ouverts (catégories à faire / en cours ou sans workflow), terminés ou annulés. */
export type ListFilter = (typeof LIST_FILTERS)[number];

/** D-882 : ce qui s'écrit quand la donnée est vide : « À compléter : … » surligné, rien, ou un tiret. */
export const EMPTY_CHOICES = ['mark', 'blank', 'dash'] as const;
export type EmptyChoice = (typeof EMPTY_CHOICES)[number];

export interface ScalarBinding {
  slot: string;
  kind: 'scalar';
  source: SourcePath;
  /** Libellé de la source au moment de la correspondance (détection d'un champ renommé). */
  label: string;
  /** Absent : « À compléter », ou rien dans l'en-tête et le pied de page. */
  empty?: EmptyChoice | undefined;
}

export interface ListColumnBinding {
  column: string;
  source: SourcePath;
  label: string;
  /** Absent : la case reste vide. */
  empty?: EmptyChoice | undefined;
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
  /** Nombre, qu'un graphique peut additionner (D-694). */
  measure?: true;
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
  /** Phrase qui ne cite que des libellés ; `detail` : noms internes en cause, montrés repliés sous « Détails » (STU-12). */
  message: string; detail?: string | undefined;
  suggestion?: { source?: SourcePath; typeKey?: string; column?: string; label: string } | undefined; // correction proposée, jamais appliquée sans action humaine
}
