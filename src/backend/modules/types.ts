/**
 * Contrat des modules backend : chaque module apporte ses migrations (espace de noms
 * `<module>.`) et ses gestionnaires d'API (méthodes préfixées par son identifiant).
 */
import type { ApiMethod, ApiParsedParams, ApiResult } from '../../core/contracts/api';
import type { MeetingHours } from '../../core/contracts/api/meetings';
import type { FileRef } from '../../core/contracts/capture';
import type { FieldValues, Item, ModuleCell, Project, ProjectTeamRights, WorkspaceOpening } from '../../core/contracts/entities';
import type { Issue } from '../../core/contracts/errors';
import type { MethodDefinition } from '../../core/contracts/method';
import type { Migration } from '../db/migrations';
import type { Db } from '../db/sqlite';
import type { BackendApp } from '../app/backend-app';
import type { SecretStore } from '../app/secrets';
import type { MediaGate } from '../app/media-gate';
import type { PrintPort } from '../app/print-gate';
import type { FileProblem } from '../workspace/integrity';
import type { WorkspaceSession } from '../workspace/session';
import type { DecisionEntry } from '../../core/decisions';
import type { TrashEntry, TrashKind } from '../../core/trash';

export type HandlerFn = (params: never) => unknown;
export type HandlerTable = Record<string, HandlerFn>;

/** Gestionnaires typés d'un ensemble de méthodes de l'API. */
export type Handlers<M extends ApiMethod> = {
  [K in M]: (params: ApiParsedParams<K>) => ApiResult<K> | Promise<ApiResult<K>>;
};

export interface BeforeMigrateInput {
  /** Dossier de l'espace. */
  directory: string;
  /** Connexion ouverte sur la base, avant migration (lecture ou `VACUUM INTO` uniquement). */
  db: Db;
  /** Identifiants des migrations qui vont être appliquées. */
  pending: string[];
  appVersion: string;
  /** Fichiers conservés absents ou modifiés, laissés de côté à la demande de la personne (D-619) : la sauvegarde ne les exige pas. */
  leftOut?: readonly FileProblem[];
  /** Progression à afficher pendant l'ouverture (EC-25) ; facultatif pour le crochet. */
  progress?: (step: BeforeMigrateStep) => void;
  /** Annulation demandée par l'utilisateur : un crochet asynchrone s'arrête et lève `CANCELLED` (EC-25). */
  signal?: AbortSignal;
  /**
   * Coffre à mots de passe du poste, **vue limitée au module** (même vue que `ModuleContext.secrets`,
   * clés `<id>/…`) : SEC-01 l'utilise pour la clé des sauvegardes automatiques. Absent quand le
   * lanceur n'a pas branché le coffre (le crochet applique alors son repli documenté).
   */
  secrets?: SecretStore;
  /**
   * État du coffre chiffré du poste (CH-87, SEC-01), calculé par l'application au moment de l'appel :
   * - `usable` — un coffre chiffré est prêt (trousseau OS ou applicatif déverrouillé) : la clé d'espace
   *   y est gardée (comportement CH-85) ;
   * - `locked` — un coffre applicatif est déclaré mais verrouillé : le crochet rend l'erreur dédiée
   *   « verrouillé » (`details.vaultLocked`) pour le déverrouillage paresseux, **jamais** le repli en clair.
   * Sans `usable` ni `locked`, ou absent (appelant n'ayant pas branché l'état du coffre) avec un coffre
   * indisponible : échec explicite (`details.vaultRequired`) ; jamais d'écriture en clair (D-325).
   */
  vault?: BeforeMigrateVault;
}

/** État du coffre du poste fourni au crochet `beforeMigrate` (voir `BeforeMigrateInput.vault`). */
export interface BeforeMigrateVault {
  usable: boolean;
  locked: boolean;
}

/** Étape d'un crochet `beforeMigrate`, telle qu'affichée à l'ouverture. */
export type BeforeMigrateStep = Pick<WorkspaceOpening, 'phase' | 'detail' | 'doneBytes' | 'totalBytes' | 'currentEntry'>;

/**
 * Garde d'un appel d'API : lève une erreur pour refuser, ne rend rien pour accepter. Lecture seule et rapide.
 * Appelée après la validation des paramètres, avant le gestionnaire, appels imbriqués (`ctx.app.call`) compris.
 */
export type ApiGuard = (call: { method: string; params: unknown }) => void | Promise<void>;

export interface ModuleContext {
  app: BackendApp;
  /** Session de l'espace ouvert ; lève WORKSPACE_NOT_OPEN sinon. */
  requireSession(): WorkspaceSession;
  /**
   * Coffre à mots de passe du poste, **vue propre au module** : seules les clés `<id du module>/…` sont lisibles ou
   * modifiables (`FORBIDDEN` sinon). Le coffre complet n'est exposé par aucune API.
   */
  secrets: SecretStore;
  /**
   * Accès de l'interface au micro : **seul le module `recordings`** peut l'armer (`FORBIDDEN` sinon), pour une capture
   * précise et une durée bornée. Le processus principal n'accorde le micro que pendant ce temps (`app/media-gate.ts`).
   */
  media: MediaGate;
  /**
   * Magasin des contenus de l'espace ouvert au moment de l'appel ; `WORKSPACE_NOT_OPEN` sinon, y compris dans
   * `onSessionOpen`, appelé avant le rattachement de la session.
   */
  files: FilesPort;
  /**
   * Impression en PDF d'un document HTML autonome : **seul le module `documents`** peut imprimer (`FORBIDDEN` sinon) ;
   * `UNSUPPORTED` hors de l'application de bureau. Entrées contrôlées dans `app/print-gate.ts`.
   */
  print: PrintPort;
}

/**
 * Ce que deviennent les données d'un module dans un **fichier de projet** (`projectfile`), à la corbeille et dans le
 * magasin des contenus. Les noms viennent de l'ancienne synchronisation entre postes, retirée (D-313, D-428).
 */
export interface ReplicationDeclaration {
  replicatedTables?: readonly string[];
  reproducedTables?: readonly string[];
  /** Tables propres au poste : jamais dans un fichier de projet. */
  stationTables?: readonly string[];
  /** Dossiers de `files/` propres au poste (nom du premier niveau, par exemple `recordings`) : jamais dans un fichier de projet. */
  stationFileDirs?: readonly string[];
  /**
   * Colonnes propres au poste d'une table qui voyage : mises à NULL dans le fichier de projet, car leur valeur désigne
   * un fichier d'un dossier `stationFileDirs`. Colonne qui accepte NULL ; identifiants SQL simples.
   */
  stationColumns?: readonly { table: string; column: string }[];
  /** Tables à portée `project` directe que seul le fichier de projet reprend. Jamais aussi dans une autre liste. */
  unservedTables?: readonly string[];
  /** N'est plus lu par le produit : reste le temps que le module `projectfolder` cesse de le poser. */
  uncapturedMethods?: readonly string[];
  /** Genres d'entité (`events.entity_kind`, jamais `events.action`) dont l'historique reste sur ce poste. */
  stationEventKinds?: readonly string[];
  /** Fichiers gérés désignés par les lignes d'une table : pris dans le fichier de projet, vérifiés à la lecture. */
  managedFiles?: readonly ManagedFilesDeclaration[];
  /** Tables dont ce poste complète ou suit les lignes écrites par l'échange d'une équipe (D-538). */
  received?: Readonly<Record<string, ReceivedRows>>;
}

export type ReceivedRow = Readonly<Record<string, unknown>>;
export interface ReceivedRows {
  /** Colonnes propres à ce poste, jamais échangées, et leur valeur dans une ligne neuve. */
  own?: Readonly<Record<string, (row: ReceivedRow) => string>>;
  /** Ligne écrite par l'échange, dans la même transaction. `isMadeHere` : aucun autre ordinateur ne l'a créée. */
  written?(db: Db, row: ReceivedRow, isMadeHere: () => boolean): void;
}

/* ------------------------------------------------------------------ Portées des tables */

/**
 * Chemin d'une ligne vers son projet : valeur de `column`, puis, pour chaque étape de `via`, valeur de `column` dans la
 * ligne de `table` dont `key` vaut la valeur courante. Colonne propre nulle : la ligne est de portée espace.
 */
export interface ProjectPath {
  column: string;
  via?: readonly ProjectPathStep[];
}
export interface ProjectPathStep {
  table: string;
  key: string;
  column: string;
}

/**
 * Portée d'une table : `workspace` (tout l'espace), `project` (suit un projet), `link` (relie deux projets, un par bout),
 * `account` (préférence de la personne, jamais dans un fichier de projet).
 */
export type TableScope =
  | { kind: 'workspace' }
  | { kind: 'project'; project: ProjectPath }
  | { kind: 'link'; ends: readonly [ProjectPath, ProjectPath] }
  | { kind: 'account'; column: string };

/** Portées déclarées par un module, par nom de table (`BackendModule.tableScopes`). */
export type TableScopes = Readonly<Record<string, TableScope>>;

/**
 * Dossier de fichiers qui **suit une ligne** : chaque entrée de premier niveau de `files/<dir>/` porte la valeur de
 * `idColumn` d'une ligne de `table`. L'effacement définitif d'un projet s'en sert pour retirer ses fichiers.
 */
export interface ObjectFileDirDeclaration {
  table: string;
  idColumn: string;
  dir: string;
}

/* ------------------------------------------------------------------ Contenus : fichiers gérés */

/** Fichiers gérés d'une table ; noms de table et de colonnes : identifiants SQL simples. */
export interface ManagedFilesDeclaration {
  /** Table du module (dans `replicatedTables`) : une ligne = un fichier géré. */
  table: string;
  /**
   * Colonne du chemin relatif au dossier de l'espace (`files/…`, séparateurs `/`), jamais sous `CONTENTS_DIR` ni sous un
   * dossier `stationFileDirs`.
   */
  pathColumn: string;
  /** Colonne de l'empreinte SHA-256 du contenu (hexadécimal minuscule). */
  sha256Column: string;
  /** Colonne de la taille en octets. */
  sizeColumn: string;
  /** Colonne du projet (`projects.id`). Absente : le fichier est de portée espace. */
  projectColumn?: string;
  /**
   * Chemin absolu du fichier d'une ligne sur ce poste, quand il peut être rangé hors de l'espace (« Dossier des
   * documents ») ; absent : `join(dossier de l'espace, chemin)`. Dérivé d'un chemin relatif déjà validé. `null` : présent, mais le
   * contenu est gardé par l'application, sans fichier à montrer (`workspace/kept-contents.ts`).
   */
  locate?: (session: WorkspaceSession, relativePath: string, sha256: string, id: string) => string | null;
  /** Place du fichier dans le dossier commun de l'entreprise réglé sur ce poste, même quand l'application en garde aussi le contenu ; `null` : pas de dossier commun. */
  sharedPlace?: (session: WorkspaceSession, relativePath: string) => string | null;
}

/**
 * Magasin des contenus de l'espace : chiffrés sous `CONTENTS_DIR` (`src/backend/workspace/layout.ts`), adressés par
 * empreinte. Erreurs : codes du contrat (`VALIDATION`, `NOT_FOUND`), message exact en français.
 */
export interface FilesPort {
  /**
   * Copie le fichier `absolutePath` dans le magasin et rend sa référence ; sans effet si le contenu y est déjà.
   * `VALIDATION` au-delà de `maxBytes` (rien n'est copié) ; `NOT_FOUND` si le fichier, l'espace ou le magasin manque.
   * `onAdded` : le contenu n'y était pas (l'appelant refusé ensuite le retire, `dropRefused`).
   */
  stage(absolutePath: string, opts?: { maxBytes?: number; onAdded?: () => void }): Promise<FileRef>;
  /**
   * Vrai si le contenu de `ref` est présent (empreinte et taille) ; faux si l'espace ou le magasin est absent.
   * `VALIDATION` si le magasin est refusé (lien ou fichier à sa place) ; `WORKSPACE_NOT_OPEN` sans espace ouvert.
   */
  has(ref: FileRef): boolean;
  /**
   * Écrit le contenu de `ref` à `relativePath` (sous `files/`, jamais sous `CONTENTS_DIR` ni un dossier propre au poste),
   * copie atomique, empreinte vérifiée. `ref.fileName` n'est **jamais** un segment de chemin : le module choisit
   * `relativePath` (noms portables). Contenu absent du magasin : `NOT_FOUND`.
   */
  materialize(ref: FileRef, relativePath: string, opts?: { readOnly?: boolean }): Promise<void>;
  /**
   * Copie en clair du contenu, sur le disque du poste, le temps de `use` : pour un programme ou un geste qui veut un fichier. `NOT_FOUND` si
   * le contenu est absent, `WORKSPACE_INVALID` s'il est abîmé, `VALIDATION` si le magasin est refusé.
   */
  lend<T>(ref: FileRef, use: (path: string) => Promise<T>): Promise<T>;
}

export interface BackendModule {
  /** Identifiant du module : préfixe des migrations et des méthodes d'API. */
  id: string;
  migrations: Migration[];
  createHandlers?(ctx: ModuleContext): HandlerTable;
  /** Appelé avant tous les `onSessionOpen` : le mode équipe relève aussi ce que les modules écrivent à l'ouverture (D-532). */
  onSessionStart?(session: WorkspaceSession, modules: readonly BackendModule[]): void;
  /** Appelé après ouverture ou création d'un espace (installation de données par défaut…). */
  onSessionOpen?(session: WorkspaceSession): void;
  /**
   * Appelé une fois l'espace rattaché à l'application, avec le contexte du module (celui de `createHandlers`) : pour un travail de fond qui a
   * besoin du coffre du poste ou de la liste des modules (dépôt des copies de projet, D-485).
   */
  onWorkspaceReady?(session: WorkspaceSession, ctx: ModuleContext): void;
  /**
   * Avant une fermeture voulue de l'espace, clé encore en mémoire. Attendu : le module borne lui-même son travail, à quelques secondes, et
   * abandonne le reste. `hurry` : verrouillage ou mise en veille, le système n'attend pas. Ne lève jamais.
   */
  beforeClose?(session: WorkspaceSession, hurry: boolean): Promise<void>;
  /**
   * Appelé à l'ouverture d'un espace existant, AVANT l'application de migrations en attente
   * (ex. sauvegarde automatique). Une exception annule l'ouverture sans rien modifier.
   * Synchrone ou asynchrone (EC-25, réponse A-9) : une promesse est attendue avant les migrations ; un crochet long
   * la préfère, rend compte de sa progression (`progress`) et respecte `signal`. Une annulation n'interrompt que le
   * crochet en cours : ce qu'un crochet déjà terminé a produit reste en place (revue NOUVEAU-C-8 : une sauvegarde de
   * sécurité complète demeure si l'annulation survient pendant un crochet suivant). Un crochet ne modifie donc jamais
   * l'espace lui-même, et ce qu'il produit doit rester sans effet si les migrations n'ont pas lieu.
   */
  beforeMigrate?(input: BeforeMigrateInput): void | Promise<void>;
  /**
   * Contrôle du bloc `modules.<id>` d'une définition de méthode (écart EC-15, réponse G-1) : appelé par
   * `methods.publish` (bloquant : une version publiée est immuable), `methods.validate` (problèmes affichés) et
   * `methods.importDefinition` (bloquant depuis la barre unique SM-04 : un fichier de méthode au bloc faux est refusé ; seul
   * le relais d'un fichier de projet l'accepte, `core/methods.ts`). Retourne les problèmes ; sans ce crochet,
   * le noyau ne contrôle pas le bloc.
   */
  validateMethodBlock?(block: unknown, definition: MethodDefinition): Issue[];
  /**
   * Vrai si le module a des données pour ce projet (écart EC-21, réponse D-8) : l'interface peut alors afficher
   * l'onglet du module même si la méthode du projet ne le configure plus (ex. documents d'un type qui a perdu le
   * trait `document`). Lecture seule et peu coûteuse (une requête).
   */
  hasProjectData?(session: WorkspaceSession, projectId: string): boolean;
  /**
   * Registre unique des décisions (audit du 2026-12-11, FUN-07, D-317) : les décisions que le module garde pour les projets donnés,
   * sous la forme commune du registre (`src/core/decisions`). Lecture seule, sans écriture ni événement ; le module lit ses propres
   * tables. Une décision qui touche plusieurs projets (ou aucun) est rendue une fois, avec tous ses projets dans `projectIds` ; elle
   * entre dans le registre d'un projet dès qu'elle le cite. `projectIds` ne contient que des projets vivants, hors copies partielles.
   * Le module `decisions` réunit les lignes de tous les modules qui ont ce crochet (`decisions.register`).
   */
  readDecisions?(session: WorkspaceSession, scope: { projectIds: readonly string[]; wholeWorkspace: boolean }): DecisionEntry[];
  /**
   * Corbeille commune (audit du 2026-12-11, DATA-03, DATA-05 ; D-326) : genres d'objets que le module met en corbeille (suppression
   * logique, `deleted_at`). Le module `trash` réunit leurs lignes (`trash.list`), les restaure (`trash.restore`) et les supprime
   * définitivement (`trash.purge`, `trash.empty`) sans importer le module.
   */
  trashSources?: readonly TrashSource[];
  /**
   * Suppression définitive d'éléments (D-326) : le module efface **ses** lignes rattachées aux éléments donnés (déjà en corbeille,
   * contrôlé par `trash`), y compris dans ses tables en ajout seul (protections levées le temps de la purge, dans sa transaction).
   * Appelé dans la transaction de la purge, avant l'effacement des éléments eux-mêmes. Rend ce qu'il faut encore effacer.
   */
  purgeItemData?(session: WorkspaceSession, scope: { projectId: string; itemIds: readonly string[] }): PurgeOwned;
  /** Une suppression définitive, quel qu'en soit le genre, a lieu dans ce projet qui reste : appelé une fois, dans sa transaction. */
  onTrashPurged?(session: WorkspaceSession, projectId: string): void;
  /**
   * Effacement définitif d'un projet supprimé (D-379) : le module retire ce qui cite le projet dans **ses tables de l'espace**
   * (lignes gardées, référence au projet retirée), dans la transaction de l'effacement, protections levées. Les lignes du
   * projet lui-même sont effacées par la classification du fichier de projet. Rend le nombre de lignes touchées.
   */
  purgeProjectData?(session: WorkspaceSession, projectId: string): number;
  /**
   * L'espace de ce dossier vient d'être remis depuis une sauvegarde : ce poste oublie les annonces d'effacement montrées pour celui d'avant
   * (D-469, D-1441), et tout leur délai recommence.
   */
  onRestored?(settingsDir: string, space: { id: string; directory: string }): void;
  /**
   * Vrai tant que le module a un travail en cours que fermer l'espace couperait (enregistrement d'une réunion, en pause compris) :
   * l'espace ne se verrouille pas tout seul pendant ce temps (FDP-04, D-465). Lecture seule, sans attente.
   */
  keepsWorkspaceOpen?(session: WorkspaceSession): boolean;
  /**
   * Valeurs d'une colonne calculée par le module (`<id>.<colonne>`) pour les objets d'un projet (écarts EC-09,
   * EC-16) : même règle que l'écran du module, lecture seule. Colonne inconnue du module : `{}`.
   */
  viewColumnValues?(session: WorkspaceSession, project: Project, definition: MethodDefinition, column: string): Record<string, ModuleCell>;
  /**
   * Crochet après `items.transition` (fiche SCR-A2b) : appelé dans la transaction de la transition, après `record`.
   * Une erreur levée annule la transition : le module qui ne doit pas la bloquer rattrape ses échecs dans un sous-`tx`.
   */
  afterItemTransition?(session: WorkspaceSession, e: { item: Item; before: Item; from: string | null; to: string; undo?: boolean }): void;
  /** Ce que ce module ajoute à l'événement d'un changement de statut, dans sa transaction : ce que la personne avait alors sous les yeux. */
  itemTransitionFacts?(session: WorkspaceSession, item: Item): Record<string, unknown> | null;
  /** Crochets après `items.create` et `items.update` (D-603), dans la transaction de l'écriture ; mêmes règles que `afterItemTransition`. */
  afterItemCreate?(session: WorkspaceSession, e: { item: Item }): void;
  afterItemUpdate?(session: WorkspaceSession, e: { item: Item; before: Item; undo?: boolean }): void;
  /** Crochet après un changement des heures d'une réunion (D-821), dans sa transaction ; `null` : sans heures. Un simple changement de fuseau n'appelle pas. */
  afterMeetingHours?(session: WorkspaceSession, e: { meeting: Item; before: MeetingHours | null; after: MeetingHours | null }): void;
  /** Crochet après la case « Terminé » d'une carte sans statuts (D-66), cochée ou décochée ; mêmes règles. */
  afterItemMarked?(session: WorkspaceSession, e: { item: Item; done: boolean }): void;
  /**
   * Crochet avant l'annulation d'un geste, dans sa transaction : le module défait ce qu'il avait fait à cause de lui. `to` : où
   * l'annulation ramène. Une erreur levée refuse l'annulation entière.
   */
  beforeItemUndo?(session: WorkspaceSession, e: { item: Item; to: UndoTarget }): void;
  /**
   * Gestes sur un élément ou un projet que ce module prête aux automatismes (D-603), par nom : un module n'en importe pas un autre. `text` : ce qu'il faut
   * écrire. Dans la transaction de l'appelant ; une erreur annule l'automatisme.
   */
  itemGestures?: Readonly<Record<string, ItemGesture>>;
  /**
   * Crochet après `projects.create` (fiche P1a) : appelé dans la transaction de la création, après l'inscription au
   * journal. Une erreur levée annule la création du projet.
   */
  afterProjectCreate?(session: WorkspaceSession, e: { project: Project }): void;
  /**
   * Crochets du changement de version de la méthode d'un projet (UC-14, studio-1), dans sa transaction. `afterProjectMigrate` : appelé quand les
   * éléments et le projet sont passés, avant l'événement « migré » ; ce qu'il rend est gardé avec l'instantané (`undefined` : rien changé) et
   * redonné à `afterProjectMigrationRevert` (`saved`), qui remet l'état d'avant sans effacer ce qui a été fait depuis.
   */
  afterProjectMigrate?(session: WorkspaceSession, e: ProjectMigrated): unknown;
  afterProjectMigrationRevert?(session: WorkspaceSession, e: { projectId: string; migrationId: string; now: string; saved: unknown }): void;
  /**
   * Garde d'un projet donné (F3B, D-87 (2)) : appelée par le noyau avant chaque écriture dans un projet (`assertWritable` et
   * les écritures de statut), **après** le refus d'un projet supprimé, clôturé ou archivé. Lève `FORBIDDEN` quand la personne
   * doit confirmer ; ne fait rien sinon. Le noyau n'importe aucun module : seule cette fonction de rappel facultative les relie.
   */
  lentWriteGate?(session: WorkspaceSession, projectId: string): void;
  /**
   * Copies **rendues** de ce poste (F3D) : pour un projet, ou pour tous sans identifiant, celles dont la ligne de relais la
   * plus récente est un prêt tenu puis rendu. Fourni par `projectfile`, que les autres modules ne peuvent pas importer.
   */
  handedBackOf?(session: WorkspaceSession, projectId?: string): Map<string, HandedBackInfo>;
  /**
   * Droits de la personne de cet ordinateur dans un projet partagé avec son équipe (D-535) ; `null` : projet non partagé, rien n'est limité. Fourni par
   * `team`. Le noyau refuse d'après lui toute écriture à une personne en Lecture ; le détail par rubrique se juge à la validation.
   */
  teamRightsOf?(session: WorkspaceSession, projectId: string): ProjectTeamRights | null;
  /** L'équipe dont cet Espace de travail fait partie ; `null` : aucune. Fourni par `team`. */
  teamIdOf?(session: WorkspaceSession): string | null;
  /** Identité stable de la personne de cet ordinateur dans l'équipe (identifiant de membre, le même sur tous les ordinateurs) ; `null` hors équipe. Fourni par `team`. */
  teamMemberIdOf?(session: WorkspaceSession): string | null;
  /** Qui est qui dans un projet partagé, comme les droits le jugent (D-535) ; `null` : projet non partagé. Fourni par `team`. */
  teamNamesOf?(session: WorkspaceSession, projectId: string): ProjectTeamNames | null;
  /**
   * Garde fournie par le module, appelée pour chaque appel d'API de tous les modules (les réunions s'en servent pour
   * refuser la clôture d'une réunion par un autre chemin que le leur).
   */
  guardApi?(ctx: ModuleContext): ApiGuard;
  /** Ce que deviennent les données du module dans un fichier de projet ; sans elle, aucune table n'est déclarée. */
  replication?: ReplicationDeclaration;
  /** Portées des tables du module (voir `TableScope`). */
  tableScopes?: TableScopes;
  /** Dossiers de `files/` qui suivent les lignes d'une table (voir `ObjectFileDirDeclaration`). */
  objectFileDirs?: readonly ObjectFileDirDeclaration[];
}

/** Contrôleurs des blocs de modules d'une définition de méthode, par identifiant de module. */
export type MethodBlockValidators = ReadonlyMap<string, (block: unknown, definition: MethodDefinition) => Issue[]>;

/** Indicateurs « le module a des données pour ce projet », par identifiant de module (EC-21). */
export type ProjectDataProbes = ReadonlyMap<string, (session: WorkspaceSession, projectId: string) => boolean>;

/** Crochets après création d'un projet, par module (P1a). */
export type ProjectCreateHooks = ReadonlyMap<string, (session: WorkspaceSession, e: { project: Project }) => void>;
/** Changement de version de la méthode d'un projet (studio-1) : la méthode d'avant, celle d'après, et le passage qui les relie. */
export interface ProjectMigrated {
  projectId: string;
  from: MethodDefinition;
  to: MethodDefinition;
  toVersion: string;
  migrationId: string;
  now: string;
}
/** Crochets du changement de version, par module. */
export type ProjectMigrationHooks = ReadonlyMap<string, Pick<BackendModule, 'afterProjectMigrate' | 'afterProjectMigrationRevert'>>;
/** Crochets « après transition d'un objet » par module (fiche SCR-A2b) ; appelés dans la transaction de `items.transition`. */
export type ItemTransitionHooks = ReadonlyMap<string, NonNullable<BackendModule['afterItemTransition']>>;

/** Crochets et gestes des modules autour d'un élément (D-603), réunis à l'ouverture de l'espace. */
export interface ItemHooks {
  created: readonly NonNullable<BackendModule['afterItemCreate']>[];
  updated: readonly NonNullable<BackendModule['afterItemUpdate']>[];
  hours: readonly NonNullable<BackendModule['afterMeetingHours']>[];
  marked: readonly NonNullable<BackendModule['afterItemMarked']>[];
  undoing: readonly NonNullable<BackendModule['beforeItemUndo']>[];
  gestures: ReadonlyMap<string, ItemGesture>;
}

/** Où ramène une annulation : des champs, un statut, ou `null`, avant le dernier changement de statut, champs compris. */
export type UndoTarget = { fields: FieldValues } | { state: string } | null;

export interface ItemGesture {
  /** Rend l'identifiant de ce qui est écrit. `itemId` `null` : pour le projet, sans élément. `title` et `subject` : pour un message (D-707). */
  run(session: WorkspaceSession, e: { projectId: string; itemId: string | null; text: string; title?: string; subject?: string }): string;
  /** Retire ce que `run` a écrit ; sans effet s'il n'y est plus. */
  undo(session: WorkspaceSession, id: string): void;
}

/** Garde d'un projet donné (F3B) : lève `FORBIDDEN` quand la personne doit confirmer. */
export type LentWriteGate = (session: WorkspaceSession, projectId: string) => void;
/** Droits d'équipe d'un projet (D-535) ; `null` : rien n'est limité. */
export type TeamRightsOf = (session: WorkspaceSession, projectId: string) => ProjectTeamRights | null;
export interface ProjectTeamNames {
  /** Nom de la personne de cet ordinateur dans l'équipe. */
  mine: string;
  /** Tous ses noms, d'hier et d'aujourd'hui, par `memberNameKey`. */
  own: ReadonlySet<string>;
  /** Noms des autres membres de l'équipe, par `memberNameKey`. */
  others: ReadonlySet<string>;
  /** Autres écritures de ce nom : celles données, et les noms qu'a portés cette personne dans l'équipe, sauf ceux d'une autre (D-549). */
  spellings(name: string, more: readonly string[]): string[];
  /** Noms des membres qui peuvent donner leur visa (Modification des Documents), à proposer. */
  members: string[];
}
export type TeamNamesOf = (session: WorkspaceSession, projectId: string) => ProjectTeamNames | null;
/** Une copie rendue (F3D) : à qui (nom nettoyé), quand, et si le fichier de retour est écrit. */
export interface HandedBackInfo {
  to: string | null;
  at: string;
  fileWritten: boolean;
}
export type HandedBackOf = (session: WorkspaceSession, projectId?: string) => Map<string, HandedBackInfo>;

/** Calcul des colonnes de vue par module, par identifiant de module (EC-09, EC-16). */
export type ViewColumnProviders = ReadonlyMap<
  string,
  (session: WorkspaceSession, project: Project, definition: MethodDefinition, column: string) => Record<string, ModuleCell>
>;

/* ------------------------------------------------------------------ Corbeille commune (D-326) */

/** Ce qu'une suppression définitive laisse à effacer hors des tables du module. */
export interface PurgeOwned {
  /** Identifiants d'entités effacées (commentaire, pièce, liste…) dont les événements du journal perdent leur contenu. */
  entityIds?: readonly string[];
  /** Fichiers à retirer, chemins relatifs au dossier de l'espace (`files/…`), après la validation de la transaction. */
  files?: readonly string[];
  /** Empreintes des contenus effacés : le contenu rangé (`files/.contents/<sha256>`) est retiré s'il n'est plus cité. */
  contents?: readonly string[];
}

/** Genre d'objet mis en corbeille par un module (crochet `trashSources`). */
export interface TrashSource {
  kind: TrashKind;
  /** Objets du genre en corbeille dans le projet (lecture seule). */
  list(session: WorkspaceSession, projectId: string): TrashEntry[];
  /** Remet un objet en corbeille ; contrôles et événement à la charge du module. Absent : restauration par une méthode propre. */
  restore?(session: WorkspaceSession, id: string): TrashEntry;
  /**
   * Efface définitivement des objets du genre, déjà en corbeille dans le projet (contrôlé avant l'appel), et tout ce qui leur
   * appartient dans le module. Appelé dans la transaction de la purge, protections d'ajout seul levées.
   */
  purge(session: WorkspaceSession, projectId: string, ids: readonly string[]): PurgeOwned;
}
