/**
 * Contrat des modules backend : chaque module apporte ses migrations (espace de noms
 * `<module>.`) et ses gestionnaires d'API (méthodes préfixées par son identifiant).
 */
import type { ApiMethod, ApiParsedParams, ApiResponse, ApiResult } from '../../core/contracts/api';
import type { UncapturedReason } from '../../core/contracts/capture';
import type { Actor, FieldValues, ModuleCell, Project, WorkspaceOpening } from '../../core/contracts/entities';
import type { Issue, PosErrorData } from '../../core/contracts/errors';
import type { MethodDefinition } from '../../core/contracts/method';
import type { Migration } from '../db/migrations';
import type { Db } from '../db/sqlite';
import type { BackendApp } from '../app/backend-app';
import type { SecretStore } from '../app/secrets';
import type { MediaGate } from '../app/media-gate';
import type { ServiceOperation } from '../workspace/call-context';
import type { WorkspaceSession } from '../workspace/session';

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
  /** Progression à afficher pendant l'ouverture (EC-25) ; facultatif pour le crochet. */
  progress?: (step: BeforeMigrateStep) => void;
  /** Annulation demandée par l'utilisateur : un crochet asynchrone s'arrête et lève `CANCELLED` (EC-25). */
  signal?: AbortSignal;
}

/** Étape d'un crochet `beforeMigrate`, telle qu'affichée à l'ouverture. */
export type BeforeMigrateStep = Pick<WorkspaceOpening, 'phase' | 'detail' | 'doneBytes' | 'totalBytes' | 'currentEntry'>;

/**
 * Contrôle d'accès d'un appel d'API (décision R-21, pré-câblage du chantier K) : lève une erreur (`FORBIDDEN` avec
 * un message qui dit quelle permission manque) pour refuser ; ne rend rien pour accepter. Appelé après la validation
 * des paramètres, avant le gestionnaire. Doit être rapide (lecture seule).
 */
export type ApiGuard = (call: { method: string; params: unknown }) => void | Promise<void>;

/**
 * Filtrage d'un résultat selon les droits (demande K-4) : reçoit l'appel (paramètres validés) et le résultat du
 * gestionnaire, rend le résultat à renvoyer (éventuellement réduit). Une erreur refuse l'appel, comme un contrôle.
 */
export type ApiResultFilter = (call: { method: string; params: unknown }, result: unknown) => unknown | Promise<unknown>;

/**
 * Cible d'un appel (demande K-3) : projet concerné (`null` : hors projet, l'espace) et, s'il est connu, objet du noyau.
 */
export interface AccessTarget {
  projectId: string | null;
  objectId?: string;
}
// Les appels imbriqués d'un module vers l'API (`ctx.app.call`) passent aussi par ces contrôles, sans marque
// « interne » : un module qui agit pour le compte courant n'obtient pas plus de droits que lui (revue NOUVEAU-KLMN-11).

export interface ModuleContext {
  app: BackendApp;
  /** Session de l'espace ouvert ; lève WORKSPACE_NOT_OPEN sinon. */
  requireSession(): WorkspaceSession;
  /**
   * Coffre des secrets du poste, **vue propre au module** : seules les clés `<id du module>/…` sont lisibles ou
   * modifiables (`FORBIDDEN` sinon). Chaque module reçoit son propre contexte ; le coffre complet n'est exposé par
   * aucune API (revue du moment A du 2026-09-28, NOUVEAU-KLMN-10).
   */
  secrets: SecretStore;
  /**
   * Accès de l'interface au micro (R-31, D2-3 ; pré-câblage P3-3) : **seul le module `recordings`** peut l'armer, pour
   * une capture précise et une durée bornée ; tout autre module reçoit `FORBIDDEN`. Le processus principal n'accorde le
   * micro (audio seul) que pendant un armement en cours (`src/backend/app/media-gate.ts`).
   */
  media: MediaGate;
  /**
   * Capture et rejeu des opérations (pré-câblage P3-1, D3-2) : **seul le module `sync`** peut installer le crochet de
   * capture et rejouer une opération ; tout autre module reçoit `FORBIDDEN`.
   */
  capture: CapturePort;
  /**
   * Décision d'accès des écritures faites au nom d'une opération de service (pré-câblage P3-2, D3-3, EC-44) : **seul le
   * module `access`** peut installer la décision ; tout autre module reçoit `FORBIDDEN`. Sans décision installée, tout
   * est permis (mode individuel, comportement actuel).
   */
  writes: WriteAuthorizerPort;
}

/* ------------------------------------------------------------------ Capture et rejeu (P3-1, D3-2) */

/**
 * Transaction d'une opération, signalée au crochet **dans la transaction même**, avant sa validation (le crochet peut
 * écrire son journal dans la même transaction ; une erreur du crochet annule la transaction). Signalée si la transaction
 * a écrit au moins un événement d'historique **ou** modifié des lignes (`changes`). Un appel de premier niveau peut
 * comporter plusieurs transactions (appels imbriqués, connecteurs, import) : `txIndex` les numérote à partir de 0.
 * Les écritures faites pendant les contrôles d'accès (trace d'un refus), après la fin de l'appel ou par
 * `session.outsideOperation` sont signalées `outside-call`, hors de toute opération.
 */
export interface CaptureTransaction {
  /** Identifiant de l'opération (UUID v7), `null` hors d'un appel d'API (`uncaptured: 'outside-call'`). */
  operationId: string | null;
  /** Méthode et paramètres validés de l'appel de premier niveau (`null` hors d'un appel). */
  method: string | null;
  /** Paramètres validés ; **jamais transmis** (`null`) pour un secret ou des octets (`PARAMS_WITHHELD`). */
  params: unknown;
  /** `null` : l'opération peut être rejouée ; sinon la raison pour laquelle elle ne le sera jamais. */
  uncaptured: UncapturedReason | null;
  /** Vrai si la transaction appartient à un rejeu (`CapturePort.replay`). */
  replayed: boolean;
  txIndex: number;
  /** Identifiants créés dans cette transaction, dans l'ordre. */
  createdIds: string[];
  /** Auteur des écritures (compte actif du poste, ou compte auteur au rejeu). */
  actor: Actor;
  /** Nombre d'événements d'historique écrits dans cette transaction. */
  events: number;
  /** Nombre de lignes modifiées dans cette transaction (SQLite `total_changes()`), historique compris. */
  changes: number;
  /** Événements d'historique de la transaction (genre, identifiant, action), pour les distinguer. */
  notices: { entityKind: string; entityId: string; action: string }[];
  /** Heure de l'écriture (`session.now()`) : celle de l'opération d'origine dans le gestionnaire d'un rejeu, sinon l'heure du poste. */
  at: string;
  session: WorkspaceSession;
}

/** Fin d'un appel de premier niveau qui a eu au moins une transaction signalée (hors de toute transaction). */
export interface CaptureCallEnd {
  operationId: string;
  method: string;
  /** Paramètres validés ; `null` pour un secret ou des octets. */
  params: unknown;
  /** Raison **finale** (un appel imbriqué non capturable rend l'opération non capturable). */
  uncaptured: UncapturedReason | null;
  replayed: boolean;
  /** Vrai si l'appel a réussi ; faux s'il a échoué **après** au moins une transaction validée (appel interrompu). */
  ok: boolean;
  /** Erreur rendue par l'appel (refus, validation, conflit…), sinon `null`. */
  error: PosErrorData | null;
  transactions: number;
  createdIds: string[];
  actor: Actor;
  session: WorkspaceSession;
}

/** Crochet de capture installé par le module `sync`. Sans crochet : aucune capture (comportement actuel). */
export interface CaptureHook {
  onTransaction(tx: CaptureTransaction): void;
  /** Appelé après l'appel de premier niveau ; une erreur est journalisée et ne change pas le résultat de l'appel. */
  onCallEnd?(end: CaptureCallEnd): void;
}

/** Opération à rejouer (forme reçue du point ou d'un autre poste). */
export interface ReplayRequest {
  id: string;
  method: string;
  params: unknown;
  createdIds: readonly string[];
  /**
   * Compte auteur (un rejeu n'existe qu'en mode équipe : toujours un compte) : ses droits décident du rejeu
   * (`session.actor`), et il est l'auteur inscrit à l'historique sauf si `actorId` est fourni.
   */
  accountId: string;
  accountName: string;
  /** Heure de l'opération d'origine, rendue par `session.now()` pendant le rejeu ; sinon l'heure du poste. */
  at?: string;
  /**
   * Auteur inscrit à l'historique (table `events`) **à la place** du compte auteur (EC-56, K-16) : réalignement d'un
   * poste sur le point sans droit d'écriture (« garder celle du point »), où le contrôle d'accès est fait pour `accountId`
   * mais l'historique nomme le compte qui arbitre. Les deux champs vont ensemble, en texte non blanc, bornés comme le fil
   * (identifiant ≤ 64, nom ≤ 200) ; sinon le rejeu est refusé (`VALIDATION`, rien n'est écrit). Absents : historique au
   * nom du compte auteur (comportement inchangé). Aucun droit n'est jamais décidé pour `actorId` ; les colonnes d'auteur
   * du contenu (`created_by`, `updated_by`…) restent celles du compte auteur (`session.actor`). Toute écriture
   * d'historique faite dans le contexte du rejeu est au nom de l'auteur distinct : appels imbriqués, et trace d'un refus
   * pendant les contrôles, où le compte contrôlé reste dans `data.accountId` (EC56-3). L'option `recordedAs` de
   * `session.record()` reste prioritaire. Jamais repris d'une opération reçue : posé par `sync` pour ce poste
   * (contrôle statique : `tests/unit/rejeu-auteur-reserve.test.ts`).
   */
  actorId?: string;
  actorName?: string;
}

/** Accès du module `sync` à la capture et au rejeu. */
export interface CapturePort {
  /** Installe (ou retire, `null`) le crochet de capture ; un seul crochet. */
  setHook(hook: CaptureHook | null): void;
  /**
   * Rejoue une opération : paramètres revalidés, contrôles d'accès appliqués **au compte auteur**, historique écrit à son
   * nom (ou à celui de `actorId`/`actorName`, EC-56), identifiants imposés dans l'ordre jusqu'aux services qui créent des
   * entités (`session.newEntityId()`). Refusé pour une méthode non capturable. Divergence : plus d'identifiants demandés
   * qu'imposés → `CONFLICT` dans la transaction (annulée) ; moins → `CONFLICT` rendu à la fin de l'appel (les
   * transactions déjà validées restent : à présenter par `sync`, jamais à ignorer).
   */
  replay(op: ReplayRequest): Promise<ApiResponse>;
}

/**
 * Déclarations de réplication d'un module (D3-2 ; noms fixés au pré-câblage P3-1). **La capture est sur déclaration
 * explicite** : les méthodes d'un module sans déclaration ne sont jamais captées (`undeclared`, revue P31-2). Tables :
 * répliquées (contenu de l'espace), reproduites par le rejeu (historique : jamais copiées ni envoyées), propres au poste
 * (jamais captées, marquées du nœud). Méthodes : jamais captées (`declared`) ; à effet hors de l'espace ou non
 * déterministe (`external` : assistant, service distant, code d'extension ; jamais rejouées). Règles communes en plus :
 * méthodes du poste, secrets, chemins locaux, octets (`src/core/contracts/capture.ts`). Motifs : nom exact, `<espace>.*`
 * ou `*.<nom>`.
 *
 * Données propres au poste (EC-52, REP-20260929-1545-K-12, choix réversible de la coordination) : les tables
 * `stationTables` et les dossiers `stationFileDirs` (sous `files/`), **de tous les modules**, ne quittent jamais le poste
 * par la synchronisation : `sync` les retire de l'état initial du point et après `sync.join`. Un module qui ne déclare
 * que des données propres au poste liste aussi ses méthodes dans `uncapturedMethods` (sinon elles seraient captées).
 */
export interface ReplicationDeclaration {
  replicatedTables?: readonly string[];
  reproducedTables?: readonly string[];
  stationTables?: readonly string[];
  /** Dossiers de `files/` propres au poste (nom du premier niveau, par exemple `recordings`), jamais synchronisés. */
  stationFileDirs?: readonly string[];
  uncapturedMethods?: readonly string[];
  externalMethods?: readonly string[];
}

/* ------------------------------------------------------------------ Écritures des services (P3-2, D3-3) */

/** Action d'écriture d'un service du noyau, pour la décision d'accès (méthode équivalente entre parenthèses). */
export type ServiceWriteAction =
  | 'create' // items.create, projects.create
  | 'update' // items.update, projects.update
  | 'transition' // items.transition
  | 'delete' // items.delete, links.delete
  | 'restore' // items.restore
  | 'link' // links.create
  | 'propose' // proposals.create
  // Écritures de pilotage du noyau couvertes à la revue P31-13 (la méthode distingue les cas) :
  | 'plan' // phases.plan
  | 'decide' // phases.decide, projects.close, proposals.accept, proposals.reject
  | 'status' // projects.reopen, projects.archive, projects.unarchive
  | 'capture' // baselines.capture
  | 'migrate'; // projects.migrate, projects.revertMigration

/** Cible résolue par le noyau (objet existant, ou objet à créer avec son type et ses valeurs). */
export interface ServiceWriteTarget {
  /** Projet concerné ; `null` pour la création d'un projet. */
  projectId: string | null;
  typeKey?: string;
  /**
   * Objet existant : objet modifié, transité ou supprimé ; lien : objet de départ ; proposition de création : objet source
   * (s'il y en a un) ; proposition de modification ou de transition, acceptation et rejet d'une proposition : objet visé
   * (s'il y en a un). Absent pour une écriture qui porte sur le projet (phases, clôture, références, migration).
   */
  objectId?: string;
  /**
   * Objet après l'écriture, quand il est connu (titre, état, valeurs). Proposition : objet tel qu'il serait si elle
   * était acceptée (création : valeurs proposées ; modification : état actuel et toutes les valeurs après modification ;
   * transition : état visé et valeurs actuelles ; revue P3-6, P36-4).
   */
  subject?: { title: string; state: string | null; fields: FieldValues };
  /** Nature de la proposition (`proposals.*`) : distingue l'objet source d'une création de l'objet visé (P36-4). */
  proposalKind?: 'create' | 'update' | 'transition';
}

export interface ServiceWriteInput {
  operation: ServiceOperation;
  action: ServiceWriteAction;
  /** Méthode d'API équivalente (même décision que pour un appel direct : `items.create`…). */
  method: string;
  target: ServiceWriteTarget;
}

export type ServiceWriteDecision = { allowed: true } | { allowed: false; message: string; details?: unknown };

/**
 * Décision d'accès d'une écriture de service (écrite par K dans `src/core/access/**`). Lecture seule, rapide, sans
 * écriture ; appelée dans la transaction de l'écriture, et à blanc pendant l'analyse (`session.checkServiceWrite`).
 */
export type WriteAuthorizer = (input: ServiceWriteInput, session: WorkspaceSession) => ServiceWriteDecision;

/** Accès du module `access` à la décision des écritures de service. */
export interface WriteAuthorizerPort {
  /** Installe (ou retire, `null`) la décision ; une seule. */
  setAuthorizer(authorizer: WriteAuthorizer | null): void;
}

export interface BackendModule {
  /** Identifiant du module : préfixe des migrations et des méthodes d'API. */
  id: string;
  migrations: Migration[];
  createHandlers?(ctx: ModuleContext): HandlerTable;
  /** Appelé après ouverture ou création d'un espace (installation de données par défaut…). */
  onSessionOpen?(session: WorkspaceSession): void;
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
   * `methods.importDefinition` (avertissements seulement : un pack venu d'ailleurs reste importable). Retourne les
   * problèmes ; sans ce crochet, le noyau ne contrôle pas le bloc.
   */
  validateMethodBlock?(block: unknown, definition: MethodDefinition): Issue[];
  /**
   * Vrai si le module a des données pour ce projet (écart EC-21, réponse D-8) : l'interface peut alors afficher
   * l'onglet du module même si la méthode du projet ne le configure plus (ex. documents d'un type qui a perdu le
   * trait `document`). Lecture seule et peu coûteuse (une requête).
   */
  hasProjectData?(session: WorkspaceSession, projectId: string): boolean;
  /**
   * Valeurs d'une colonne calculée par le module (`<id>.<colonne>`) pour les objets d'un projet (écarts EC-09,
   * EC-16) : même règle que l'écran du module, lecture seule. Colonne inconnue du module : `{}`.
   */
  viewColumnValues?(session: WorkspaceSession, project: Project, definition: MethodDefinition, column: string): Record<string, ModuleCell>;
  /**
   * Contrôle d'accès fourni par le module (pré-câblage du 2026-09-28 pour le chantier K, décision R-21) : appelé pour
   * chaque appel d'API de tous les modules. Sans module qui en fournit, tout est permis (état actuel : usage
   * individuel, aucun compte).
   */
  guardApi?(ctx: ModuleContext): ApiGuard;
  /**
   * Filtrage des résultats selon les droits (demande K-4) : appelé par le dispatcher après le gestionnaire, pour tout
   * appel ; rend le résultat à renvoyer. Sans module qui en fournit, les résultats sont inchangés.
   */
  filterApiResult?(ctx: ModuleContext): ApiResultFilter;
  /**
   * Cible d'un appel dont un paramètre est un identifiant propre à ce module (point d'ordre du jour, participant,
   * pièce jointe, version ou modèle de document…), pour le contrôle d'accès (demande K-3) : rend le projet et, s'il est
   * connu, l'objet concernés ; `undefined` si l'appel ne concerne pas ce module ou si l'identifiant est inconnu. Lecture
   * seule et rapide. Sans ce crochet, la cible d'un tel appel reste l'espace (refus prudent du contrôle d'accès).
   */
  resolveAccessTarget?(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined;
  /** Déclarations de réplication (pré-câblage P3-1, D3-2) ; sans elles, aucune table du module n'est déclarée. */
  replication?: ReplicationDeclaration;
}

/** Contrôleurs des blocs de modules d'une définition de méthode, par identifiant de module. */
export type MethodBlockValidators = ReadonlyMap<string, (block: unknown, definition: MethodDefinition) => Issue[]>;

/** Indicateurs « le module a des données pour ce projet », par identifiant de module (EC-21). */
export type ProjectDataProbes = ReadonlyMap<string, (session: WorkspaceSession, projectId: string) => boolean>;

/** Calcul des colonnes de vue par module, par identifiant de module (EC-09, EC-16). */
export type ViewColumnProviders = ReadonlyMap<
  string,
  (session: WorkspaceSession, project: Project, definition: MethodDefinition, column: string) => Record<string, ModuleCell>
>;
