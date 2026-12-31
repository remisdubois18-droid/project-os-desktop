/**
 * CONTRAT PARTAGÉ — Entités d'exécution d'un espace de travail.
 *
 * Invariants (docs/ARCHITECTURE.md) :
 * - chaque entité possède un identifiant stable (UUID v7) ; les vues n'en font jamais de copie ;
 * - `rev` sert au contrôle de concurrence optimiste : une écriture avec une révision obsolète
 *   est refusée (CONFLICT) ;
 * - toute écriture produit au moins un événement d'historique, dans la même transaction.
 */
import type { ConstraintType } from '../domain/task-constraint';
import type { TaskPause } from '../domain/task-pauses';
import type { TeamRight, TeamRubric } from '../team/profiles';
import type { MethodDefinition, MethodOrigin, MethodStatus, StateCategory, Trait } from './method';

/** Identifiant stable (UUID v7, triable chronologiquement). */
export type Id = string;
/** Horodatage ISO 8601 UTC. */
export type Timestamp = string;

/** Valeur de champ sérialisable. `null` = non renseigné. */
export type FieldValue = string | number | boolean | string[] | null;
export type FieldValues = Record<string, FieldValue>;

/** Personne qui agit dans l'espace. En mode local individuel : le profil local du poste. */
export interface Actor {
  id: Id;
  name: string;
}

/* ---------------------------------------------------------------- Espace */

export interface WorkspaceInfo {
  id: Id;
  name: string;
  /** Dossier de l'espace sur le disque. */
  directory: string;
  formatVersion: number;
  createdAt: Timestamp;
  /** Modules dont les migrations sont appliquées, ex. `core`, `backup`. */
  modules: string[];
  /**
   * Vrai si le dossier de l'espace est sur un partage réseau reconnu (écart EC-24) : avertissement non bloquant, une
   * seule personne à la fois ; le travail à plusieurs n'est pas pris en charge.
   */
  networkShare: boolean;
  /** Vrai si l'espace est rangé dans le dossier où Project OS est installé (D-1300) : avertissement non bloquant, à déplacer. */
  inProgramFolder?: true;
}

/**
 * Ouverture d'un espace en cours, quand elle met l'espace à jour (écart EC-25, réponse A-9) : sauvegarde de sécurité
 * puis migrations. Diffusée par l'événement `workspace.opening` (puis `null` à la fin, réussie ou non) et par
 * `app.startup` pour une réouverture au démarrage. Une ouverture sans mise à jour n'est pas annoncée.
 */
export interface WorkspaceOpening {
  directory: string;
  /** Étape de l'ouverture, en français (ex. « Sauvegarde de sécurité avant mise à jour »). */
  phase: string;
  /** Sous-étape en cours (ex. « Copie des fichiers »), si l'étape en donne une. */
  detail: string | null;
  doneBytes: number;
  /** 0 si le volume n'est pas connu. */
  totalBytes: number;
  currentEntry: string | null;
  startedAt: Timestamp;
  /** Faux dès que l'espace commence à être modifié (application des migrations) : l'ouverture ne s'annule plus. */
  cancellable: boolean;
  /** Vrai si l'annulation a été demandée et n'a pas encore abouti. */
  cancelling: boolean;
}

export interface RecentWorkspace {
  directory: string;
  name: string;
  lastOpenedAt: Timestamp;
  /** Faux si le dossier n'est plus accessible au moment de la lecture. */
  available: boolean;
}

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  /** Vrai si l'application tourne dans le shell desktop (dialogues natifs disponibles). */
  desktop: boolean;
  /** Construction d'où vient l'application (OPS-N01) ; `null` hors application construite (essais, développement sans build). */
  build: AppBuild | null;
}

/** Empreinte de la construction, inscrite par `scripts/build.mjs` (OPS-N01, audit du 2026-12-16). */
export interface AppBuild {
  /** Empreinte courte du commit construit. */
  commit: string;
  /** Vrai si la copie de travail avait des modifications non enregistrées : construction d'essai, jamais remise. */
  dirty: boolean;
  /** Date et heure de la construction (ISO 8601, UTC). */
  builtAt: string;
}

/** Composant tiers livré avec l'application (EFC-06, EFC-13, audit du 21/12/2026), lu dans la liste écrite à la construction. */
export interface ShippedComponent {
  name: string;
  version: string;
  license: string;
  /** À quoi il sert, en français ; `null` pour une bibliothèque npm. */
  role: string | null;
  /** Nombre d'autres composants qu'il réunit. */
  parts: number;
  /** Précision sur ces composants, en français. */
  note: string | null;
}

/** Ce que l'onglet « Licences » de l'Aide montre. */
export interface ShippedComponents {
  components: ShippedComponent[];
  /** `LICENCE-PROJECT-OS.txt` : licence de Project OS lui-même (D-1252). */
  licence: string;
  /** `LOGICIELS-LIBRES.txt` : codes sources et droits accordés. */
  freeSoftware: string;
  /** `THIRD_PARTY_NOTICES.txt` : textes des licences. */
  notices: string;
}

/* ---------------------------------------------------------------- Méthodes */

export interface MethodVersionSummary {
  key: string;
  version: string;
  name: string;
  description: string;
  status: MethodStatus;
  origin: MethodOrigin;
  createdAt: Timestamp;
  publishedAt: Timestamp | null;
  /** Nombre de projets rattachés à cette version. */
  projectCount: number;
  /**
   * Dépréciation (statut `deprecated`) : la version n'est plus proposée pour un nouveau projet ni comme cible de
   * migration ; les projets qui l'utilisent continuent de fonctionner. Réversible (`methods.reinstate`).
   */
  deprecation: { at: Timestamp; by: string; reason: string } | null;
  /**
   * Filiation (stu-C2, REV-ST-1) : clé du **parent direct**, la méthode dont cette clé est une copie ; enregistrée à la copie,
   * portée par **toutes les versions** de la clé (une nouvelle version d'une même clé n'est pas une copie). La
   * filiation complète s'obtient en remontant de parent en parent. Absente pour une méthode sans origine connue (créée vide,
   * importée, copiée avant la filiation, ou servie par une version plus ancienne du logiciel).
   */
  derivedFromKey?: string;
  /** Version copiée (SM-11, ARB-R-01) : avec `derivedFromKey`, « copiée de clé@version ». Jamais devinée pour l'existant. */
  derivedFromVersion?: string;
  /** Auteur du brouillon et de la publication (SM-11) ; absents des versions servies par une installation plus ancienne. */
  createdBy?: string;
  publishedBy?: string;
  /** Note de version posée à la publication (SM-11), figée ensuite. */
  releaseNote?: string;
  /** « À quels projets » (SM-11, ARB-I-03) : texte libre, jamais dans la définition. */
  appliesTo?: string;
  /** Identité de la méthode (SM-11, ARB-R-01) : commune à toutes les versions d'une clé ; absente des méthodes fournies, importées ou existantes. */
  methodUid?: string;
}

/** Brouillon archivé (SM-11, ARB-I-06) : `restoreAs` est la version à laquelle il serait restauré maintenant. */
export interface ArchivedDraft {
  id: string;
  key: string;
  version: string;
  name: string;
  createdBy: string;
  archivedAt: Timestamp;
  archivedBy: string;
  reason: string | null;
  restoreAs: string;
}

export interface MethodVersionRecord extends MethodVersionSummary {
  definition: MethodDefinition;
  /** Empreinte SHA-256 de la définition canonique (intégrité, détection de divergence). */
  checksum: string;
}

/* ---------------------------------------------------------------- Projets */

export const PROJECT_STATUSES = ['active', 'closed', 'archived'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export interface Project {
  id: Id;
  code: string | null;
  name: string;
  description: string;
  methodKey: string;
  methodVersion: string;
  status: ProjectStatus;
  fields: FieldValues;
  /** Phase courante (méthodes à phases, UC-09) ; `null` sans phase ou après la dernière. */
  currentPhase: string | null;
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
  /**
   * Projet supprimé (A5, UC-37) : instant de la suppression. **Présent seulement quand il est posé** (absent = pas supprimé,
   * comme `copy`) ; le statut ne change pas et rien n'est effacé.
   */
  deletedAt?: Timestamp;
  /**
   * Rendu d'une **copie partielle** reçue du point (lecture seule, L5-3) — jamais une ligne réelle. Présent et
   * `true` seulement quand l'entité vient de `sync_copy_documents` ; absent ou indéfini pour toute donnée réelle.
   */
  copy?: true;
  /**
   * Copie **rendue** (F3D, D-132 (4)) : ce poste a emprunté ce projet puis l'a rendu ; il se lit, il ne se modifie plus. Rempli par
   * le service dans `projects.list` et `projects.get` seulement, **présent seulement quand la copie est rendue** (comme `copy`) ;
   * jamais écrit, ne voyage pas. `to` : à qui (nettoyé), `at` : quand.
   */
  handedBack?: { to: string | null; at: Timestamp };
  /**
   * Droits de la personne de cet ordinateur dans un projet partagé avec son équipe (D-535). Rempli par le service dans `projects.list` et
   * `projects.get` seulement ; **absent quand le projet n'est pas partagé** : rien n'est alors limité. Jamais écrit, ne voyage pas.
   */
  teamRights?: ProjectTeamRights;
}

export interface ProjectTeamRights {
  /** Responsable du projet : tous les gestes, ceux du projet entier compris. */
  owner: boolean;
  rights: Readonly<Record<TeamRubric, TeamRight>>;
  /** Le projet ne s'échange plus avec cet ordinateur : ce qui a été reçu y reste, en lecture (D-548). */
  closed?: ClosedProject;
  /** Le projet lui est ouvert, ne serait-ce qu'en Lecture : elle peut commenter. Absent : son accès est retiré, ou elle n'est plus dans l'équipe. */
  comments?: true;
}

export interface ClosedProject {
  /**
   * `access` : accès retiré ; `left` : équipe quittée ; `device` : cet ordinateur en est sorti, la personne y est encore par un autre ; `waiting` : un
   * administrateur doit répondre (entrée en cours, ou deux ordinateurs à départager). `beside` : jamais dit par le service, posé par la fenêtre
   * « à côté », qui montre tout projet en lecture (D-1393).
   */
  why: 'access' | 'left' | 'device' | 'waiting' | 'beside';
  at: string | null;
  /** Avec `beside` : ce projet est partagé avec l'équipe. */
  shared?: true;
  /** La copie se retire de cet ordinateur : ni un projet de la personne, ni un projet qui peut lui revenir d'un instant à l'autre. */
  removable: boolean;
}

export interface ProjectSummary extends Project {
  methodName: string;
  /** Nombre d'objets non supprimés, par catégorie d'état (objets sans workflow : `none`). */
  counts: { total: number; todo: number; active: number; done: number; cancelled: number; none: number };
  /**
   * Ajout D-422 (FUN-N23) : mêmes nombres, limités aux types qui comptent dans l'avancement (`countsInProgress`, règle unique du tableau
   * de bord et du portefeuille). `open` : à faire ou en cours. Absent d'un ancien service : l'écran retombe sur `counts`.
   */
  work?: { open: number; done: number; cancelled: number };
}

/** Projet et définition de méthode épinglée : ce dont l'interface a besoin pour l'afficher. */
export interface ProjectDetail {
  project: Project;
  method: MethodVersionRecord;
  /**
   * Modules qui ont des données pour ce projet (écart EC-21) : un onglet de module peut s'afficher même si la méthode
   * ne le configure plus. Seuls les modules qui savent le dire figurent ici.
   */
  moduleData: Record<string, boolean>;
  /** Tableaux ajoutés au projet (D-606), retirés compris ; vide pour une copie partielle. */
  boards: ProjectBoard[];
}

/** Tableau ajouté à un projet, en plus de ceux de sa méthode (D-606). */
export interface ProjectBoard {
  id: string;
  /** Clé de vue sous laquelle colonnes, places et réglages du tableau sont rangés. */
  viewKey: string;
  name: string;
  typeKeys: string[];
  /** Étiquette qui réunit ses cartes ; `null` : toutes les cartes de ses types. */
  labelId: string | null;
  retiredAt: string | null;
}

/* ------------------------------------------- Colonnes calculées par un module */

/** Colonne qu'un module sait calculer pour les vues d'une méthode (écarts EC-09, EC-16). */
export interface ModuleColumnDef {
  /** Clé dans `ViewDef.columns` : `<module>.<colonne>`. */
  key: string;
  /** Identifiant du module qui calcule la valeur. */
  module: string;
  label: string;
  /** Types d'objets pour lesquels le module calcule une valeur. */
  typeKeys: string[];
  /** Règle de calcul, en clair (en-tête de colonne, Studio). */
  description: string;
}

/** Valeur calculée par un module pour un objet. */
export interface ModuleCell {
  /** Texte affiché. */
  text: string;
  /** Clé de tri (`null` : en dernier). */
  sort: number | string | null;
  /** Signal à mettre en évidence (ex. document à examiner). */
  tone: 'warning' | 'danger' | 'success' | 'info' | null;
  /** Couleur définie par la méthode (ex. couleur d'un niveau de risque), sinon `null`. */
  color: string | null;
  /** Explication (infobulle), sinon `null`. */
  detail: string | null;
}

/** Valeurs par colonne demandée, puis par identifiant d'objet ; un objet sans valeur est absent. */
export type ModuleColumnValues = Record<string, Record<string, ModuleCell>>;

/* ------------------------------------------------------ Migration de méthode */

/** Impact d'un changement de version de méthode sur un projet (UC-14). */
export interface MigrationPlan {
  projectId: Id;
  /** Méthode **d'origine** (celle du projet au moment du plan). */
  methodKey: string;
  fromVersion: string;
  toVersion: string;
  /**
   * Méthode **de destination** (stu-C2), toujours remplie : égale à `methodKey` pour une nouvelle version de la même méthode,
   * différente pour un changement de méthode vers une copie. Une réponse d'une version plus ancienne du logiciel ne la porte
   * pas : le lecteur prend alors `methodKey`.
   */
  toKey: string;
  itemCount: number;
  types: { typeKey: string; label: string; change: 'kept' | 'added' | 'removed'; itemCount: number }[];
  /**
   * Usages (traits) retirés d'un type conservé (écart EC-22) : signalés, jamais bloquants. Les éléments et leurs
   * données restent ; les fonctions liées à cet usage (registre, onglet, encart) ne les présentent plus comme tels.
   * `itemCount` compte les éléments du type, supprimés compris, comme `types`.
   */
  lostTraits: { typeKey: string; label: string; trait: Trait; itemCount: number }[];
  fields: {
    typeKey: string | null; // null = champ de la fiche projet
    fieldKey: string;
    label: string;
    change: 'added' | 'removed' | 'type_changed' | 'options_removed' | 'became_required' | 'became_computed' | 'formula_changed';
    /** Objets dont une valeur sera perdue, recalculée ou à compléter. */
    affectedItems: number;
  }[];
  /** États qui n'existent plus et qui sont utilisés : une correspondance est requise. */
  stateMappings: {
    typeKey: string;
    fromState: string;
    fromLabel: string;
    itemCount: number;
    candidates: { key: string; label: string }[];
    /** Statut proposé ; `''` : aucun ne s'impose, la personne choisit (STU-04). */
    suggested: string;
  }[];
  /** Objets qui ne respecteraient pas un contrôle bloquant de la nouvelle version. */
  ruleViolations: { itemId: Id; ref: string; messages: string[] }[];
  /** Valeurs qui seraient perdues (conservées dans l'instantané et l'historique) ; `shown` : la valeur telle qu'elle se lit à l'écran. */
  dataLoss: { itemId: Id | null; ref: string; field: string; value: unknown; shown?: string }[];
  /** D-1091 : retour à la version d'avant ; valeurs, statuts et étapes que l'élément retrouve. Absent : passage ordinaire. */
  givenBack?: { ref: string; label: string; shown: string }[];
  /** D-1424 : au même retour, choix d'avant laissés de côté parce que celui dont ils dépendent a changé ; `why` : la raison. */
  leftAside?: { ref: string; label: string; shown: string; why?: string }[];
  /** Motifs empêchant la migration. */
  blocking: string[];
  /**
   * Lignes « à vérifier » du plan (garde provisoire de SM-06, devenue sans objet quand les éléments restés derrière sont tranchés ;
   * gardée pour une réponse d'un plan sans état d'étapes). Absente d'une réponse d'une version plus ancienne du logiciel.
   */
  toVerify?: string[];
  /**
   * Éléments NOUVEAUX restés derrière le projet (SM-26, D-145) : étape, document, réunion, point de validation à trancher un par un,
   * « À compléter » ou « Non applicable : projet géré sous la version ‹x.y.z› ». Absent d'une réponse d'une version plus ancienne.
   */
  leftBehind?: LeftBehindItem[];
  /**
   * Ce qui change POUR CE PROJET (SM-26, E16) : phrases en mots simples sur les documents et réunions attendus qui deviennent obligatoires,
   * facultatifs, apparaissent ou ne sont plus demandés, les règles de la méthode et les réponses du projet étant lues sur les deux versions.
   * Absent d'une réponse d'une version plus ancienne.
   */
  impacts?: string[];
  /** Ce qui marche aujourd'hui et que la version visée arrête, sans rien supprimer. Absent d'une réponse d'une version plus ancienne. */
  stops?: MigrationStop[];
}

/** Automatisme du projet (D-603) ou tableau ajouté (D-606) qui ne servira plus après le changement de version, et pourquoi. */
export interface MigrationStop {
  kind: 'flow' | 'board';
  name: string;
  why: string;
}

/** Ce qu'une personne décide d'un élément resté derrière le projet. */
export type LeftBehindDecision = 'complete' | 'not_applicable';
export type LeftBehindKind = 'phase' | 'deliverable' | 'meeting' | 'point';

export interface LeftBehindItem {
  /** `‹sorte›:‹identifiant›` (`phase:etude`, `deliverable:doc_charte`) : la clé de la décision. */
  key: string;
  kind: LeftBehindKind;
  label: string;
  /** Étape qui porte l'élément (libellé) ; `null` pour une étape. */
  phaseLabel: string | null;
  /** Phrase prête à afficher : « 1 étape ajoutée avant l'étape en cours : Étude ». */
  text: string;
  /** Décision donnée au plan (`resolutions`) ; `null` : à trancher. */
  decision: LeftBehindDecision | null;
}

/** Une décision enregistrée sur un élément resté derrière (table en ajout seul) : la première n'est jamais effacée. */
export interface LeftBehindRecord {
  id: Id;
  migrationId: Id;
  key: string;
  kind: LeftBehindKind;
  label: string;
  decision: LeftBehindDecision;
  /** Version de la méthode sous laquelle le projet était géré avant le changement. */
  version: string;
  decidedBy: string;
  decidedAt: Timestamp;
  /** Vrai pour la décision qui compte aujourd'hui (la dernière, d'une migration non annulée). */
  active: boolean;
}

export interface MigrationRecord {
  id: Id;
  projectId: Id;
  fromVersion: string;
  toVersion: string;
  /**
   * Méthodes d'origine et de destination (stu-C2), toujours remplies ; égales pour une migration de version de la même méthode
   * (toutes celles d'avant le changement de méthode).
   */
  fromKey: string;
  toKey: string;
  at: Timestamp;
  by: string;
  revertedAt: Timestamp | null;
  revertedBy: string | null;
  /** Vrai si aucune modification n'a eu lieu depuis : le retour arrière est possible. */
  revertible: boolean;
  /** D-1091 : le projet a changé depuis, mais il peut revenir à cette version en gardant son travail (`back` de `projects.migrate`). */
  back?: { key: string; version: string };
  /** Personnes retirées de la liste depuis, que le retour arrière y remettrait avec leurs valeurs ; absent : aucune. */
  peopleBack?: string[];
}

/* ------------------------------------------------------------------ Objets */

/**
 * Provenance d'un objet : manuelle, issue d'une proposition validée par un humain, d'un import ou d'une
 * synchronisation de connecteur confirmée (UC-39, règle 5 de `docs/CONTRACTS.md`). Contrat de validation humaine
 * (D-08) : un objet dont la provenance est `proposal` a toujours `validatedBy` et `validatedAt`.
 */
export type Provenance =
  | { kind: 'manual' }
  | {
      kind: 'proposal';
      proposalId: Id;
      sourceKind: string;
      sourceId: Id | null;
      validatedBy: string;
      validatedAt: Timestamp;
      modified: boolean;
      /** Appliquée par une politique (RC-01, RC-04) : politique ou accord ; `validatedBy` est alors l'auteur de l'opération. */
      policy?: string;
    }
  /**
   * `externalKey` / `externalSource` (facultatifs, D-41) : numéro de ticket de l'outil d'origine et clé de son profil ; absents
   * d'un élément créé avant, ou à la main.
   */
  /**
   * `tool` (facultatif, S35-a, mandat D-288 x-c-connecteurs) : nom court de l'outil d'origine (« GLPI », « Redmine »), quand
   * l'import passe par un profil d'outil et que la ligne porte un numéro de ticket ; absent sinon, ou d'un élément créé avant. La fiche dit alors
   * « Repris de <outil> le <date de création> ».
   */
  | { kind: 'import'; importId: Id; sourceLabel: string; externalKey?: string; externalSource?: string; tool?: string }
  /**
   * Synchronisation confirmée d'une connexion (UC-39) : connexion, synchronisation et source lisible (fichier, ligne).
   * `tool` et `externalKey` (facultatifs, S35-a, mandat D-288 x-c-connecteurs) : nom de l'outil au moment de la reprise
   * (libellé du descripteur d'une source, sinon nom de la connexion) et identifiant de l'enregistrement dans l'outil (source
   * d'enregistrements seulement) ; absents d'un élément créé avant.
   */
  | { kind: 'connector'; connectionId: Id; syncId: Id; sourceLabel: string; tool?: string; externalKey?: string };

/**
 * Fiche enregistrée que l'application ne sait pas lire en entier. `type` : la méthode du projet n'a pas son type ; `values` : une valeur ne correspond
 * plus à son champ. `shown` : elle est dans les listes, sans ce qui ne se lit pas.
 */
export interface UnreadableItem {
  id: string;
  ref: string;
  title: string;
  reason: 'type' | 'values';
  shown: boolean;
  /** Dans la corbeille ; `items.unreadable` ne la rend pas. */
  deleted?: true;
}

/** Fiches d'un projet qui ne se lisent pas, absentes d'un calcul sur plusieurs projets. */
export interface UnreadableCount {
  projectId: Id;
  projectName: string;
  count: number;
}

export interface Item {
  id: Id;
  projectId: Id;
  typeKey: string;
  /** Référence lisible, unique dans le projet et stable (ex. `A-12`). */
  ref: string;
  title: string;
  /** Clé de l'état de workflow ; `null` si le type n'a pas de workflow. */
  state: string | null;
  fields: FieldValues;
  /** Phase de rattachement (méthodes à phases) ; `null` sinon. */
  phase: string | null;
  origin: Provenance;
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
  deletedAt: Timestamp | null;
  /**
   * Rang d'ordre manuel des cartes d'un projet (D1A) : clé en chaîne, comparée octet à octet (`src/core/domain/rank.ts`).
   * Absent ou vide : sans rang (copie partielle, ligne ancienne), rangé après les cartes à rang.
   */
  rank?: string;
  /**
   * Document attendu de la méthode que porte cet élément (SM-17, ARB-I-09) : identifiant d'un `deliverables[]` de la version du projet.
   * Absent : élément libre. Seul l'état de l'élément dit si le document est « fourni » (catégorie « fait ») ; rien d'autre n'y compte.
   */
  methodElement?: string;
  /**
   * Parent de l'élément dans le découpage du projet (BAO-2, D-259) : un élément du même projet. Absent : à la racine
   * (élément créé avant `core.0019`, ou sans parent). Cycle et profondeur (`WBS_MAX_DEPTH`) : `src/core/domain/wbs-tree.ts`.
   */
  parentId?: Id;
  /** Place parmi les lignes sœurs du planning (D-945, `planKey` de `rank.ts`) ; absent : celle de la référence. Écrite par `items.setPlanPlace`. */
  planRank?: string;
  /**
   * Avancement réel de l'élément (D-333, comme Microsoft Project) : pourcentage achevé (entier de 0 à 100), début réel et fin réelle (AAAA-MM-JJ).
   * Absents : rien de saisi (0 %, ni commencé ni fini au réel). Règles (`src/core/domain/actual-progress.ts`) : une fin réelle exige un début réel
   * et vaut 100 % ; un pourcentage au-dessus de 0 exige un début réel. Écrits par `items.setProgress` seulement.
   */
  percentComplete?: number;
  actualStart?: string;
  actualEnd?: string;
  /**
   * Contrainte de date et date limite de l'élément (D-555, comme Microsoft Project). Absents : aucune. Règles (`src/core/domain/task-constraint.ts`) :
   * une contrainte porte une date, sauf « le plus tard possible ». Écrits par `items.setScheduling` seulement.
   */
  constraintType?: ConstraintType;
  constraintDate?: string;
  deadline?: string;
  /**
   * Demi-journées (D-1368) : commence l'après-midi de son premier jour, finit à midi de son dernier. Absents : journées entières. Écrits par
   * `items.setScheduling` seulement ; règles : `day-halves.ts`.
   */
  startHalf?: true;
  endHalf?: true;
  /**
   * Arrêts de la tâche (D-1555) : périodes sans travail entre son début et sa fin, dans l'ordre. Absents : aucun. Écrits par `items.setScheduling`
   * seulement ; règles : `task-pauses.ts`.
   */
  pauses?: TaskPause[];
  /** Rendu d'une copie partielle (voir `Project.copy`) — jamais une ligne réelle. */
  copy?: true;
}

/** Éléments dont les statuts possibles se lisent en une fois, au plus (`items.listTransitions`) : une tranche de tableau. */
export const TRANSITIONS_MAX = 200;

export interface TransitionOption {
  to: string;
  label: string;
  allowed: boolean;
  commentRequired: boolean;
  /** Explications lorsque `allowed` est faux (UC-10). */
  reasons: string[];
  /** Transition bloquée mais dérogeable avec justification (UC-11). */
  derogable: boolean;
  /**
   * Champs à demander avant de passer (D-596) : ceux que la méthode demande, et ceux que le statut d'arrivée rend obligatoires et qui
   * sont vides. Une condition qui lit l'un d'eux n'est jugée qu'avec la réponse. Absent : rien à demander.
   */
  ask?: { field: string; required: boolean }[];
  /** À qui la méthode réserve ce passage, dit sans bloquer (D-631) ; un refus est dans `reasons`. */
  reserved?: string;
  /** À savoir avant de confirmer, sans rien empêcher (D-864) : une vague terminée avec des lignes ouvertes. */
  warning?: string;
  /** Rangs, dans la méthode, des passages vers ce statut réservés à quelqu'un d'autre, et s'ils sont refusés (D-631) : l'écran juge ainsi le même passage. */
  unmet?: { passages: number[]; blocks: boolean };
}

/* ------------------------------------------------------- Phases et jalons */

/** Résultat d'un prérequis de jalon, avec les objets qui l'empêchent. */
export interface CheckResult {
  message: string;
  ok: boolean;
  /** Explication chiffrée (ex. « 2 sur 3 conformes »). */
  detail: string;
  failing: { id: Id; ref: string; title: string }[];
}

export const MILESTONE_DECISIONS = ['approved', 'approved_with_reserves', 'rejected', 'derogation'] as const;
export type MilestoneDecisionKind = (typeof MILESTONE_DECISIONS)[number];

/** Décision humaine sur un jalon de phase ou sur la clôture (`phaseKey` null). Immuable. */
export interface MilestoneDecision {
  id: Id;
  projectId: Id;
  phaseKey: string | null;
  kind: MilestoneDecisionKind;
  comment: string | null;
  reserves: string | null;
  /** État des prérequis au moment de la décision. */
  checks: CheckResult[];
  decidedBy: string;
  decidedAt: Timestamp;
  /** Identifiant du point de validation d'étape décidé (SM-14) ; `null` ou absent : décision de la sortie de l'étape ou de la clôture. */
  pointKey?: string | null;
}

export type PhaseStatus = 'pending' | 'active' | 'passed';

export interface PhaseState {
  key: string;
  label: string;
  status: PhaseStatus;
  enteredAt: Timestamp | null;
  exitedAt: Timestamp | null;
  /** Date prévue (AAAA-MM-JJ) du jalon de sortie de la phase, planifiée pour ce projet ; null si non planifiée. */
  plannedEnd: string | null;
  /**
   * Date suggérée par la méthode (durée indicative de la phase, écart EC-38) pour une phase non passée ; jamais
   * appliquée d'office. Fournie par `phases.overview` ; null ou absente sans suggestion.
   */
  suggestedEnd?: string | null;
  /** Comment la date suggérée est obtenue (ex. « 30 jours après l'entrée dans la phase (01/10/2026) »). */
  suggestionBasis?: string | null;
  /** Décision prise sur cette étape restée derrière le projet (SM-26) ; absente sinon. */
  resolution?: { decision: LeftBehindDecision; version: string; decidedBy: string; decidedAt: Timestamp };
}

/**
 * Rôle de projet dans un projet (UC-09, ADR-R7) : déclaration de la méthode et attribution propre au projet. Un rôle
 * attribué puis retiré de la méthode (nouvelle version) reste listé avec `inMethod: false`, jamais effacé.
 */
export interface ProjectRoleView {
  key: string;
  label: string;
  description: string | null;
  /** Personne attribuée dans ce projet (nom libre) ; null si non attribué. */
  person: string | null;
  /** Ancien compte associé : relu tel quel des projets d'avant, plus jamais proposé. */
  accountId: string | null;
  inMethod: boolean;
  /**
   * Phases pilotées (`owner`) et jalons décidés (`decider`) par ce rôle. `reserved` (mandat D-288, jalons-suites, ajout seul) : présent,
   * à `true`, seulement pour la sortie d'un jalon à approbation réservée ; absent sinon (forme d'avant).
   */
  phases: { key: string; label: string; as: 'owner' | 'decider'; reserved?: true }[];
  /**
   * Points de validation et clôture que ce rôle décide (mandat D-288, jalons-suites, EXT-A-10 ; ajout seul), dans l'ordre de la méthode,
   * avec leur approbation (`reserved`). Absent si le rôle n'en décide aucun : la vue d'avant ne change pas. Les sorties d'étape restent
   * dans `phases`.
   */
  decides?: { kind: 'point' | 'closure'; phaseKey: string | null; pointKey: string | null; label: string; reserved: boolean }[];
  /**
   * Absences datées du titulaire (mandat D-288, j4a, S04-b ; D-297), triées par début puis identifiant ; retirées comprises (D-64).
   * Absent si le rôle n'en a jamais eu : la vue d'avant ne change pas.
   */
  absences?: ProjectRoleAbsenceView[];
}

/**
 * Absence datée du titulaire d'un rôle de projet (mandat D-288, j4a ; D-297), gardée dans `projects.role_assignments`. Dates
 * `AAAA-MM-JJ`, bornes comprises ; jamais de motif. `holder` : titulaire relevé à l'enregistrement (l'absence ne vaut que s'il tient
 * encore le rôle) ; `delegates` : personnes qui tenaient alors les rôles délégataires prévus par la méthode (variante A+), jamais
 * choisies par le chef de projet. Un retrait est marqué (`withdrawnAt`), jamais effacé.
 */
export interface ProjectRoleAbsence {
  id: string;
  from: string;
  to: string;
  holder: { person: string; accountId: string | null };
  delegates: { roleKey: string; label: string; person: string | null; accountId: string | null }[];
  withdrawnAt?: string;
}

/** État d'une absence le jour de la lecture : en vigueur, à venir, passée, retirée, ou sans effet (titulaire remplacé). */
export type RoleAbsenceState = 'current' | 'upcoming' | 'past' | 'withdrawn' | 'stale';

export interface ProjectRoleAbsenceView extends ProjectRoleAbsence {
  state: RoleAbsenceState;
}

/**
 * Approbation réservée d'un jalon (sortie, point ou clôture) : présente seulement quand la méthode la réserve au rôle décideur
 * (`approval: 'reserved'`). Information : la personne du poste décide toujours, un écart avec le décideur attendu est tracé.
 * Avec le blocage strict (D-770), une autre personne est refusée : voir `strict`.
 */
export interface MilestoneApprovalView {
  mode: 'reserved';
  /** Rôle décideur et personne attribuée (null : non nommé). */
  role: { key: string; label: string; person: string | null };
  /** Rôles délégataires prévus par la méthode, dans son ordre, et leur personne attribuée. */
  delegates: { key: string; label: string; person: string | null }[];
  /**
   * Absence datée du titulaire en vigueur aujourd'hui (mandat D-288, j4a ; D-297) et délégataires de ce jalon relevés avec elle.
   * Absent sinon : la vue d'avant ne change pas.
   */
  holderAbsence?: { id: string; from: string; to: string; holder: string; delegates: { key: string; label: string; person: string | null }[] };
  /** Blocage strict du décideur (D-770) ; absent : la décision d'une autre personne est acceptée et notée. */
  strict?: StrictDecider;
}

/** Ce que le blocage strict permet à la personne de cet ordinateur (D-770, D-771) ; règle dans `core/domain/decider-who.ts`. */
export interface StrictDecider {
  /** Personnes qui peuvent décider aujourd'hui : le titulaire, puis les délégataires de son absence en vigueur. Vide : rôle non attribué. */
  deciders: string[];
  /** La personne de cet ordinateur en fait partie. */
  mine: boolean;
  /** Elle n'en fait pas partie, mais peut inscrire la décision reçue (personne responsable du projet, ou projet non partagé). */
  receive: boolean;
  /** Pourquoi elle ne peut ni décider ni inscrire ; `null` sinon. */
  refusal: string | null;
}

/** Décision reçue du décideur, inscrite par la personne responsable du projet (D-771). */
export interface ReceivedDecision {
  person: string;
  /** Où et quand la décision a été prise, en mots. */
  source: string;
}

/** État d'un point de validation d'étape : sa dernière décision, ou « non décidé » (SM-14). */
export type PointState = 'undecided' | 'approved' | 'approved_with_reserves' | 'refused' | 'derogated';

/** Point de validation de l'étape courante, tel que le projet le voit (SM-14, D-139 Q-VALIDATIONS : deux niveaux). */
export interface PointOverview {
  /** Identifiant du point, à rendre dans `phases.decide.pointKey`. */
  key: string;
  label: string;
  description: string | null;
  /** « pour information » : n'arrête rien ; « obligatoire » : le passage de l'étape est refusé tant qu'il n'est pas décidé. */
  level: 'info' | 'required';
  /** Exception justifiée permise pour ce point (sans objet pour un point « pour information »). */
  derogable: boolean;
  state: PointState;
  decidedBy: string | null;
  decidedAt: Timestamp | null;
  /** Prérequis du point évalués ; ceux d'un point « pour information » sont montrés, jamais bloquants. */
  checks: CheckResult[];
  /** Validation possible sans exception : toujours vraie pour un point « pour information ». */
  canApprove: boolean;
  /** Approbation réservée au rôle décideur du point (mandat D-288) ; absente pour un point indicatif. */
  approval?: MilestoneApprovalView;
}

export interface PhaseOverview {
  phases: PhaseState[];
  current: string | null;
  /** Libellé du jalon de sortie de la phase courante. */
  milestoneLabel: string | null;
  checks: CheckResult[];
  /** Validation possible sans dérogation (tous les prérequis remplis). */
  canApprove: boolean;
  derogable: boolean;
  decisions: MilestoneDecision[];
  /** Rôles de projet de la méthode et leur attribution (ADR-R7) ; vide si la méthode n'en déclare pas. */
  roles?: ProjectRoleView[];
  /** Points de validation de l'étape courante (SM-14) ; vide pour une méthode sans point. */
  points?: PointOverview[];
  /** Points « obligatoires » de l'étape courante à décider avant le passage (SM-14) ; leur décision, jamais leur nombre d'éléments. */
  missingPoints?: { key: string; label: string }[];
  /**
   * Documents et réunions attendus avec leur obligation EFFECTIVE (SM-26, D4 de SM-22) : calculée par le code même du passage
   * d'étape (méthode, règles de la méthode, éléments tranchés au changement de version). Les écrans l'affichent sans recalculer.
   * Absent d'une réponse d'une version plus ancienne.
   */
  expected?: { documents: ExpectedObligationView[]; meetings: ExpectedObligationView[] };
  /** Création d'office (D-767) ; absent quand la méthode n'en prévoit aucune. */
  auto?: AutoCreationView;
  /** Approbation réservée du jalon de sortie de l'étape courante (mandat D-288) ; absente pour un jalon indicatif. */
  approval?: MilestoneApprovalView;
}

export interface AutoCreationView {
  /** Prévus d'office à cette étape et jamais créés. `why` : la raison, si elle est connue ; `blocked` : réessayer ne changerait rien. */
  missing: { kind: 'deliverable' | 'meeting'; id: string; label: string; why: string | null; blocked: boolean }[];
  /** Réunions planifiées d'office : date proposée à la création, pour dire qu'elle reste à vérifier tant que personne ne l'a changée. */
  proposedDates: { itemId: Id; date: string }[];
}

/** Obligation effective d'un document ou d'une réunion attendus (jamais de porteur ici). */
export interface ExpectedObligationView {
  id: string;
  label: string;
  /** Étape de la méthode qui l'attend ; `null` : fin du projet. */
  phase: string | null;
  required: boolean;
  /** Où il est contrôlé aujourd'hui. */
  checkpoint: { kind: 'point' | 'exit' | 'closure' | 'reminder'; phaseKey: string | null; pointId: string | null };
  /** Obligatoire depuis… : date du changement de version ou de la réponse qui l'a rendu obligatoire (AAAA-MM-JJ…) ; `null` : depuis toujours ou inconnue. */
  becameRequiredOn: string | null;
  /** Attendu au prochain point parce que son point d'origine était déjà décidé. */
  late: boolean;
}

export interface ClosureOverview {
  status: ProjectStatus;
  /** Toutes les phases sont passées (vrai s'il n'y a pas de phases). */
  phasesComplete: boolean;
  checks: CheckResult[];
  canClose: boolean;
  derogable: boolean;
  decisions: MilestoneDecision[];
  /** Décideur attendu de la clôture (rôle de la méthode et personne attribuée), lu pour information (SM-14) ; absent sans rôle déclaré. */
  decider?: { key: string; label: string; person: string | null } | null;
  /** Approbation réservée du jalon de clôture (mandat D-288) ; absente pour une clôture indicative. */
  approval?: MilestoneApprovalView;
}

/* ------------------------------------------------ Références et changements */

/** Élément tel qu'enregistré dans une référence (UC-19). */
export interface BaselineItem {
  id: Id;
  ref: string;
  typeKey: string;
  title: string;
  state: string | null;
  phase: string | null;
  start: string | null;
  due: string | null;
  fields: FieldValues;
  /** Élément parent au jour de la référence (D-1235) ; absent d'une référence enregistrée avant la 0.10.11. */
  parentId?: Id | null;
}

/** Référence approuvée du projet : instantané immuable du périmètre et du planning. */
export interface Baseline {
  id: Id;
  projectId: Id;
  number: number;
  label: string;
  /** Demande de changement approuvée à l'origine de cette référence (null : référence initiale). */
  changeId: Id | null;
  capturedAt: Timestamp;
  capturedBy: string;
  itemCount: number;
}

/** Date prévue d'un jalon de sortie de phase capturée dans une référence (écart EC-27). */
export interface BaselineMilestone {
  phaseKey: string;
  label: string;
  plannedEnd: string | null;
}

/**
 * Budget capturé dans une référence (EC-55) : totaux des seules mesures disponibles (les autres valent `null`, jamais
 * 0) et enveloppe du projet si la méthode en déclare une ; `null` quand la méthode ne configure pas de budget.
 */
export interface BaselineBudgetSnapshot {
  currency: string;
  planned: number | null;
  committed: number | null;
  actual: number | null;
  envelope: { label: string; value: number | null } | null;
}

/** Écart d'une mesure entre la référence et l'état actuel ; `delta` seulement quand les deux montants existent. */
export interface BaselineBudgetChange {
  measure: 'planned' | 'committed' | 'actual' | 'envelope';
  label: string;
  baseline: number | null;
  current: number | null;
  delta?: number;
}

/**
 * Comparaison du budget. `baseline` vaut `null` si le budget n'était pas configuré à la capture ; `current` vaut `null`
 * s'il ne l'est plus. Devises différentes : montants montrés côte à côte, aucun écart calculé (`currencyChanged`).
 */
export interface BaselineBudgetComparison {
  baseline: BaselineBudgetSnapshot | null;
  current: BaselineBudgetSnapshot | null;
  currencyChanged: boolean;
  changes: BaselineBudgetChange[];
}

export interface BaselineComparison {
  baseline: Baseline;
  /**
   * Jalons de phase dont la date prévue a changé depuis la référence (écart EC-27) ; `milestonesCaptured` est faux pour
   * une référence antérieure qui ne les capturait pas (aucune comparaison possible, rien n'est supposé).
   */
  milestonesCaptured: boolean;
  milestones: { phaseKey: string; label: string; baseline: string | null; current: string | null; days?: number }[];
  /**
   * Coût prévu (EC-55, ajout du chantier R) : `budgetCaptured` est faux pour une référence antérieure qui ne capturait
   * pas le budget ; `budget` vaut `null` si aucun budget n'était ni n'est configuré (rien n'est supposé).
   */
  budgetCaptured: boolean;
  budget: BaselineBudgetComparison | null;
  added: { id: Id; ref: string; title: string }[];
  removed: { id: Id; ref: string; title: string }[];
  changed: {
    id: Id;
    ref: string;
    title: string;
    changes: { field: string; label: string; baseline: unknown; current: unknown; days?: number }[];
  }[];
  /** Planning tel que la référence le montrait (D-1235), d'après elle seule. */
  plan: BaselinePlan;
}

export interface BaselinePlan {
  /** Barre de chaque élément daté ; un parent va du premier au dernier jour de ses sous-éléments d'alors. */
  bars: { id: Id; start: string; end: string }[];
  /** Dernier jour du planning, annulés d'alors exclus ; `null` : rien de daté. */
  finish: string | null;
}

/* ------------------------------------------------------------------- Liens */

/**
 * Lien typé entre deux objets. Genres connus :
 * `relates` (lien simple), `depends_on` (dépendance : `fromId` dépend de `toId`),
 * `produced_by` (objet issu d'une réunion), `decided_in` (décision prise en réunion).
 * Les modules peuvent définir leurs propres genres, préfixés par leur identifiant.
 * Un lien appartient au projet de `fromId` (`projectId`). Seuls les genres de `CROSS_PROJECT_LINK_KINDS` peuvent
 * viser un objet d'un autre projet (UC-21) ; les dépendances circulaires sont refusées.
 */
export const CROSS_PROJECT_LINK_KINDS = ['depends_on'] as const;

/**
 * Types d'une dépendance `depends_on` (GANTT-LIENS, D-258, contrat accordé CH-128) : `fs` fin → début, `ss` début → début, `ff` fin → fin,
 * `sf` début → fin. Règles de calcul : `core/domain/link-timing.ts`.
 */
export const DEPENDENCY_TYPES = ['fs', 'ss', 'ff', 'sf'] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

export interface Link {
  id: Id;
  projectId: Id;
  fromId: Id;
  toId: Id;
  kind: string;
  createdAt: Timestamp;
  createdBy: string;
  /**
   * Extrémité de remplacement de la cible (lot L5, champ additif — gel L5-0 REP-20261008-1715 §D1/D8) : servie
   * par `links.list` quand l'objet `toId` est absent de la copie détenue ; jamais à la place du vrai objet (D4 :
   * au gain du droit, `toId` le désigne déjà et `items` prime).
   */
  toEnd?: LinkEnd;
  /**
   * Type d'une dépendance (GANTT-LIENS, champ additif, CH-128) : seulement pour `depends_on` d'un même projet. **Absent quand il vaut le défaut**
   * (`fs`, fin → début) : un lien simple reste identique, octet pour octet, à celui d'avant, et lisible par une version ancienne.
   */
  dependencyType?: DependencyType;
  /** Décalage en jours de travail (GANTT-LIENS, champ additif) : positif = attente, négatif = chevauchement, de −365 à 365. Absent quand il vaut 0. */
  lagDays?: number;
}

/**
 * Extrémité de remplacement d'un lien dont la cible est hors portée du poste (lot L5, gel L5-0 §D8) : la charge
 * minimale autorisée par Q-12/Q-13 (référence, titre, état) plus `category` et `deleted`, la forme machine exigée
 * par `dependencyConflicts`. Calculée au point (`computedAt`) — jamais de nom ni de statut de projet, de type
 * d'objet ni de dates : une fuite que l'affichage (`EndCell`) ne doit pas pouvoir lire. `itemId` est
 * l'identifiant réel de l'objet cible (D4 : remplacement sans réécriture au réalignement) ; la ligne posée est
 * indexée par le lien (`link_ends.link_id`), pas portée ici.
 */
export interface LinkEnd {
  itemId: Id;
  /** Projet propriétaire de l'objet cible. */
  projectId: Id;
  ref: string;
  title: string;
  /** Libellé de l'état dans la méthode du projet de la cible ; `null` si l'objet est sans état. */
  stateLabel: string | null;
  /** Catégorie de l'état (seule sémantique d'état connue du noyau) ; `null` si l'objet est sans état. */
  category: StateCategory | null;
  /** Vrai si l'objet était supprimé logiquement au moment du calcul. */
  deleted: boolean;
  /** Horodatage du calcul de la charge au point. */
  computedAt: Timestamp;
}

/* -------------------------------------------------------------- Propositions */

export const PROPOSAL_STATUSES = ['pending', 'accepted', 'rejected'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/**
 * Nature d'une proposition (pré-câblage P3-6, D2-8 ; besoins de N, ADR-N9) : création d'un objet (défaut), modification
 * des champs ou du titre d'un objet existant, transition d'un objet existant vers un état de son workflow.
 */
export const PROPOSAL_KINDS = ['create', 'update', 'transition'] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

/** Valeurs attendues avant la modification ou la transition (lues par le noyau à la proposition). */
export interface ProposalExpected {
  /** Titre avant (présent seulement si la proposition change le titre). */
  title?: string;
  /** Valeurs avant des seuls champs modifiés. */
  fields?: FieldValues;
  /** État de départ (transition). */
  state?: string | null;
}

/** Lien ajouté par une modification (D-1355) : `depends_on`, l'objet visé attend `toId` ; `relates`, les deux sont reliés. */
export interface ProposedLink {
  toId: Id;
  kind: 'depends_on' | 'relates';
}

/**
 * Proposition d'objet (action, décision…) issue d'une réunion, d'un import ou d'une IA.
 * Elle n'entre dans les registres officiels qu'après acceptation explicite par un humain (D-08).
 */
export interface Proposal {
  id: Id;
  projectId: Id;
  /** Origine : `meeting`, `import`, `ai`… */
  sourceKind: string;
  /** Identifiant de l'objet source (ex. la réunion), si applicable. */
  sourceId: Id | null;
  /** Extrait de la note ou transcription source (UC-34). */
  sourceExcerpt: string | null;
  targetTypeKey: string;
  /**
   * Création : titre et valeurs de l'objet à créer. Modification : titre (nouveau si modifié, sinon actuel) et valeurs
   * nouvelles des seuls champs modifiés. Transition : titre de l'objet, aucun champ. Modification qui porte `link` : le
   * lien à ajouter, et rien d'autre (D-1355).
   */
  payload: { title: string; fields: FieldValues; link?: ProposedLink };
  status: ProposalStatus;
  createdAt: Timestamp;
  createdBy: string;
  decidedAt: Timestamp | null;
  decidedBy: string | null;
  decisionNote: string | null;
  /** Objet créé (création) ou objet modifié (modification, transition) à l'acceptation. */
  resultItemId: Id | null;
  /** Nature de la proposition (P3-6). */
  kind: ProposalKind;
  /** Objet visé (modification, transition), sinon `null`. */
  targetItemId: Id | null;
  /** Révision de l'objet visé lue à la proposition. */
  baseRev: number | null;
  /** Valeurs attendues avant (modification, transition), sinon `null`. */
  expected: ProposalExpected | null;
  /** État visé (transition), sinon `null`. */
  toState: string | null;
  /**
   * Calculé à la lecture, pour une proposition en attente de modification ou de transition : une des valeurs que la
   * proposition remplace (`expected`) n'est plus celle de l'objet visé, ou il a été supprimé (D-584). Un changement étranger à
   * la proposition ne la périme pas. Une proposition périmée ne peut pas être acceptée (aucune fusion, aucun écrasement) :
   * elle se rejette, une nouvelle peut être faite.
   */
  stale: boolean;
  /**
   * Mode de la décision (revue P3-6, P36-5) : `human` (acceptée ou rejetée par une personne, `decidedBy`) ou `policy`
   * (appliquée par une politique de l'espace, RC-01, RC-04 : `decidedBy` = personne qui a configuré ou lancé
   * l'opération, `decisionRef` = politique ou accord appliqué, `decisionOperationId` = opération de service).
   */
  decisionMode: ProposalDecisionMode;
  decisionRef: string | null;
  decisionOperationId: string | null;
  /**
   * Source lisible écrite par le module qui a ouvert l'opération de service (ex. « Extension « nom » 1.0.0 »), jamais
   * par le code d'une extension ni par l'appelant de l'API (P36-11) ; `null` hors opération de service.
   */
  sourceLabel: string | null;
  /** Gardée sur cet ordinateur, hors du projet, tant que la personne ne l'a pas acceptée (D-1141). */
  onlyHere?: true;
}

export const PROPOSAL_DECISION_MODES = ['human', 'policy'] as const;
export type ProposalDecisionMode = (typeof PROPOSAL_DECISION_MODES)[number];

/* --------------------------------------------------------------- Historique */

export type EntityKind = 'workspace' | 'method' | 'project' | 'item' | 'link' | 'proposal' | (string & {});

export interface Change {
  field: string;
  before: unknown;
  after: unknown;
}

/**
 * Événement d'historique, en ajout seul (modification et suppression refusées par la base).
 * `seq` donne l'ordre total dans l'espace.
 */
export interface HistoryEvent {
  seq: number;
  id: Id;
  at: Timestamp;
  actorId: string | null;
  actorName: string | null;
  projectId: Id | null;
  entityKind: EntityKind;
  entityId: string;
  action: string;
  changes: Change[];
  data: unknown;
  correlationId: string | null;
}

/** Notification émise après chaque écriture validée, pour rafraîchir les vues. */
export interface ChangeNotice {
  entityKind: EntityKind;
  entityId: string;
  projectId: Id | null;
  action: string;
}
