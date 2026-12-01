/**
 * Contrat des modules backend : chaque module apporte ses migrations (espace de noms
 * `<module>.`) et ses gestionnaires d'API (méthodes préfixées par son identifiant).
 */
import type { ApiMethod, ApiParsedParams, ApiResponse, ApiResult } from '../../core/contracts/api';
import type { FileRef, UncapturedReason } from '../../core/contracts/capture';
import type { Actor, FieldValues, Item, LinkEnd, ModuleCell, Project, WorkspaceOpening } from '../../core/contracts/entities';
import type { Issue, PosErrorData } from '../../core/contracts/errors';
import type { GuestMeetingDocument } from '../../core/contracts/api/meetings';
import type { MethodDefinition } from '../../core/contracts/method';
import type { PartialItemDocument, PartialProjectDocument } from '../../core/sync';
import type { Migration } from '../db/migrations';
import type { Db } from '../db/sqlite';
import type { BackendApp } from '../app/backend-app';
import type { SecretStore } from '../app/secrets';
import type { MediaGate } from '../app/media-gate';
import type { PrintPort } from '../app/print-gate';
import type { ServiceOperation } from '../workspace/call-context';
import type { WorkspaceSession } from '../workspace/session';
import type { RowScope } from '../../core/sync';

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
  /**
   * Coffre des secrets du poste, **vue limitée au module** (même vue que `ModuleContext.secrets`,
   * clés `<id>/…`) : SEC-01 l'utilise pour la clé des sauvegardes automatiques. Absent quand le
   * lanceur n'a pas branché le coffre (le crochet applique alors son repli documenté).
   */
  secrets?: SecretStore;
  /**
   * État du coffre chiffré du poste (CH-87, SEC-01), calculé par l'application au moment de l'appel :
   * - `usable` — un coffre chiffré est prêt (trousseau OS ou applicatif déverrouillé) : la clé d'espace
   *   y est gardée (comportement CH-85) ;
   * - `locked` — un coffre applicatif est déclaré mais verrouillé : le crochet rend l'erreur dédiée
   *   « verrouillé » (`details.vaultLocked`) pour le déverrouillage paresseux, **jamais** le repli en clair ;
   * - `riskAccepted` — l'utilisateur a accepté explicitement, choix tracé, de fonctionner sans coffre
   *   chiffré : le repli en clair est permis et journalisé (`security.vault.cleartext_backup`).
   * Sans `usable`, ni `locked`, ni `riskAccepted` : échec explicite (`details.vaultRequired`), aucune
   * écriture en clair silencieuse. Absent : comportement CH-85 (le coffre tranche par sa disponibilité,
   * repli en clair documenté) — seuls les appelants n'ayant pas branché l'état du coffre.
   */
  vault?: BeforeMigrateVault;
}

/** État du coffre du poste fourni au crochet `beforeMigrate` (voir `BeforeMigrateInput.vault`). */
export interface BeforeMigrateVault {
  usable: boolean;
  locked: boolean;
  riskAccepted: boolean;
}

/** Étape d'un crochet `beforeMigrate`, telle qu'affichée à l'ouverture. */
export type BeforeMigrateStep = Pick<WorkspaceOpening, 'phase' | 'detail' | 'doneBytes' | 'totalBytes' | 'currentEntry'>;

/**
 * Contrôle d'accès d'un appel d'API (décision R-21, pré-câblage du chantier K) : lève une erreur (`FORBIDDEN` avec
 * un message qui dit quelle permission manque) pour refuser ; ne rend rien pour accepter. Appelé après la validation
 * des paramètres, avant le gestionnaire. Doit être rapide (lecture seule).
 */
/**
 * `expectedAccountId` (U-16 (a)) : présent seulement sur l'appel direct d'un écran qui l'a fourni (jamais au rejeu, à
 * la revalidation ni pour un appel imbriqué) ; `null` = mode équipe sans compte choisi au moment de la lecture.
 */
export type ApiGuard = (call: { method: string; params: unknown; expectedAccountId?: string | null }) => void | Promise<void>;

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
  /**
   * Magasin des contenus de l'espace (C5 ; lot de contrat K-14 du 2026-10-02, implémentation de K, branchement K-21) :
   * port délégué fourni à chaque module par `src/backend/app/backend-app.ts` ; chaque appel agit sur le magasin de
   * l'espace ouvert au moment de l'appel (`WORKSPACE_NOT_OPEN` sinon, y compris dans `onSessionOpen`, appelé avant le
   * rattachement de la session). Les temporaires d'un arrêt brutal sont retirés à chaque ouverture.
   */
  files: FilesPort;
  /**
   * Impression en PDF d'un document HTML autonome produit par le module (demande L-17, `REP-20261006-1630-L-17.md`) :
   * **seul le module `documents`** peut imprimer ; tout autre module reçoit `FORBIDDEN` ; hors de l'application de
   * bureau, `UNSUPPORTED`. Entrées contrôlées (`src/backend/app/print-gate.ts`), rendu par le processus principal dans
   * une fenêtre cachée et isolée (`src/main/print-host.ts`).
   */
  print: PrintPort;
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
  /**
   * Source du rejeu (lot K-14, K14L-4), posée par K dans ses appels de rejeu : `'point'` (rejeu par le point, qui fait
   * foi : horloge du point) ; `'received'` (rejeu, sur un poste, d'une opération reçue du point, déjà acceptée par lui).
   * Exposée aux modules par `session.callInfo().replaySource` (`null` hors rejeu ou si elle n'est pas dite). Toute autre
   * valeur : rejeu refusé (`VALIDATION`, rien n'est écrit). Sert aux contrôles qu'un poste ne refait pas sur une opération
   * déjà acceptée par le point (échéance de `recordingShares.retire`, contrôlée à l'origine et au point seulement) ;
   * jamais un droit : le contrôle d'accès est le même quelle que soit la source.
   */
  source?: ReplaySource;
  /**
   * Portée transmise par l'opération tirée (champ `scopes` de `pulledOperationV2Schema`, R-48 lot L1 ; propagation
   * au contexte de rejeu complétée au lot L3.3, additif consigné) : les lignes qu'elle a écrites, d'après le schéma
   * de portée des tables — le point l'a déjà décidée ; sur le poste qui la reçoit, un rejeu de source `'received'`
   * dont la portée couvre la cible ne refait ni décision, ni délégation, ni existence (« le point fait foi »).
   * Transportée par l'opération, **jamais déduite du nom de la méthode** ; absente pour un rejeu local. Forme du
   * fil : un tableau de portées de ligne (`rowScopeSchema`, 1000 au plus) ; toute autre valeur refuse le rejeu
   * (`VALIDATION`, rien n'est écrit). Une portée `account` ne couvre aucune cible d'accès (donnée propre au
   * compte du poste) ; portée absente ou vide : contrôles inchangés.
   */
  scopes?: readonly RowScope[];
}

/** Sources d'un rejeu (`ReplayRequest.source`, K14L-4). */
export const REPLAY_SOURCES = ['point', 'received'] as const;
export type ReplaySource = (typeof REPLAY_SOURCES)[number];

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
  /**
   * Dossiers de `files/` propres au poste (nom du premier niveau, par exemple `recordings`), jamais synchronisés.
   * Au réalignement (R-48, §B.3), une entrée de premier niveau d'un projet perdu n'est pas reportée ; son projet est
   * résolu par une ligne propre au poste qui désigne un fichier sous elle (`file_path`), par la ligne d'une table
   * `stationTables` **du même module** portant `id` et `project_id` dont l'`id` est le nom de l'entrée
   * (`files/connectors/<connexion>/`), ou par sa réunion ; une entrée non résolue est reportée.
   */
  stationFileDirs?: readonly string[];
  /**
   * Colonnes **propres au poste** d'une table qui voyage (REP-IMP-4, I) : leur valeur désigne un fichier d'un dossier
   * `stationFileDirs`, qui ne quitte jamais le poste. `sync` les remet à NULL dans la **copie** de préparation (état
   * initial chargé par le point, espace rejoint, état réduit servi), jamais dans l'espace d'origine ; ainsi la ligne
   * voyage sans désigner un fichier absent (contrôle d'intégrité). Colonne acceptant NULL, table sans déclencheur
   * `BEFORE UPDATE` ; noms : identifiants SQL simples.
   */
  stationColumns?: readonly { table: string; column: string }[];
  /**
   * Tables **à portée déclarée** (`tableScopes`) dont les lignes ne quittent jamais le poste par la synchronisation
   * (CAL-i, condition I1 ; D-136 Q2 (1), D-60 (14), D-114). Portée exigée : `project` **directe**,
   * `{ kind: 'project', project: { column: 'project_id' } }`, sans `via` ; seule clé étrangère admise : `project_id`
   * vers `projects`. `sync` les vide, après les tables `stationTables`, dans toute copie de préparation (état initial
   * chargé par le point, état réduit servi, espace rejoint) ; au réalignement, il reporte depuis l'ancienne copie les
   * lignes dont le `project_id` est encore en portée (le report ne filtre que cette colonne). Le point n'en a donc
   * jamais une ligne. Distinctes de `stationTables` : leur portée sert au fichier du projet (F1A), qui les reprend.
   * Jamais dans `replicatedTables` ni `reproducedTables` (la concordance du poste d'origine différerait, comme pour
   * `sync_station_event_ranges`) ; jamais dans `stationTables`. Un module qui ne déclare que ces tables liste aussi ses
   * méthodes dans `uncapturedMethods`. Noms : identifiants SQL simples. Toute autre forme de portée demande une
   * décision d'ORCH et un changement du report.
   */
  unservedTables?: readonly string[];
  uncapturedMethods?: readonly string[];
  externalMethods?: readonly string[];
  /**
   * Genres d'entité — valeurs de `events.entity_kind`, **jamais** de `events.action` (les actions sont partagées avec le
   * noyau, ADK9-5) — dont l'historique est propre au poste (R-35, Q3 ; dérogation ADK9-5 retenue par la coordination le
   * 2026-10-02). `sync` retire leurs lignes de la **copie** de l'état initial (préparation par le point) et de l'espace
   * rejoint après `sync.join`, avant son ouverture, et nulle part ailleurs (sauf les deux gestes de R-48 ci-dessous) :
   * l'historique reste en ajout seul partout
   * (déclencheurs levés puis recréés dans la même transaction de la seule copie de préparation) ; l'historique du poste
   * d'origine n'est jamais modifié. Le **nombre et la plage** des numéros retirés sont gardés **sans contenu** et lus par
   * le contrôle d'intégrité du journal (`backup.auditIntegrity`), qui dit « lignes propres au poste d'origine retirées
   * (R-35, Q3) » au lieu d'une lacune. **Un seul responsable, K** (K14L-2) : ils sont gardés dans une table de K
   * **reproduite** (déclarée dans `reproducedTables`, comme `events`), cumulative, **ni répliquée** (`workspace_meta`
   * l'est : la concordance du poste d'origine différerait) **ni propre au poste** (`removeStationData` la viderait à
   * chaque `sync.join` : le poste qui rejoint perdrait le relevé du point et verrait des lacunes) ; lus par une fonction
   * exportée par K, que `src/backend/modules/backup/audit.ts` (coordination) appelle. K traite aussi ces genres comme des
   * événements propres au poste partout où l'historique est comparé (K14L-16).
   *
   * **Extension R-48 (C-6, ADR-K11 v4 §B.1, §B.2 ; lot L0, construite en L1 et L2)**, toujours dans une **copie de
   * préparation** jamais ouverte, ni dans un espace ouvert : (1) **retrait par portée** : l'état réduit d'un poste,
   * préparé par le point, ne garde de `events` que les lignes de portée espace (`project_id` nul) et celles des projets
   * en portée ; les numéros retirés sont relevés par plages (projet, nombre, premier et dernier numéro, contexte
   * `scope`), lus par le même contrôle d'intégrité ; (2) **report de l'historique propre au poste** au réalignement :
   * toutes les lignes dont `isStationHistory` est vrai (actions du poste **et** genres déclarés ici), ajoutées dans la
   * copie préparée avant son ouverture, avec leur plage relevée. L'historique d'un espace ouvert n'est jamais modifié.
   */
  stationEventKinds?: readonly string[];
  /** Contenu partagé hors du journal des opérations (ADR-K8 (b3), lot K-14) ; lu génériquement par `sync` et le point. */
  sharedContent?: SharedContentDeclaration;
  /**
   * Fichiers gérés désignés par des lignes répliquées (C5) : servent à la concordance, à l'état initial, au dépôt des
   * contenus au point et à la règle de retrait commune avec `sharedContent` (un seul magasin, voir
   * `SharedContentDeclaration`).
   */
  managedFiles?: readonly ManagedFilesDeclaration[];
  /**
   * Forme d'écriture des lignes répliquées, **par genre d'entité** (R-ECR v7, fiche `sync-documents` §2.2 ; tranche T6b,
   * critère CA-14) : clé = genre d'entité qui désigne les lignes d'une table du module (valeur de `events.entity_kind`
   * et de `UnrecordedWrite.entityKind`, par exemple `finance_capacity`), valeur = forme (`WriteForm`). Indexée par genre,
   * jamais une valeur unique pour le module : un module peut porter des tables de formes différentes, et le point ne
   * connaît d'une écriture égale que son genre d'entité (relecture du 2026-10-19). Une seule forme par genre : deux
   * modules qui déclarent deux formes différentes pour le même genre n'en ont aucune (la règle d'entité s'applique).
   *
   * Lue aujourd'hui par le seul point (`supersededEqualWrite`) : une écriture égale d'une entité dont le genre est
   * déclaré `'P'` n'est jamais refusée par la règle d'entité ; tout autre genre (non déclaré, `'A'`, `'L'`) garde la
   * règle d'entité (forme L : refus sans conflit de la saisie égale concurrente, décision I-5 A du 18 octobre 2026).
   * Ne déclarer `'P'` qu'avec le port au retour du module (tranche T0p) : sans lui, l'heure et l'auteur de la ligne
   * peuvent différer d'un poste à l'autre après une écriture égale acceptée. Aucune table réelle n'est déclarée par T6b.
   */
  writeForms?: Readonly<Record<string, WriteForm>>;
}

/**
 * Forme d'écriture d'une table répliquée (R-ECR v7, fiche `sync-documents` §2.2, R-ECR-3) ; une table suit une seule
 * forme :
 * - `'A'` (affectation seule) : ligne sans métadonnée commune (`updated_at`, `updated_by`) ni colonne mixte ;
 * - `'P'` (port au retour) : clés écrites par des opérations séparées qui partagent une métadonnée commune ou une colonne
 *   mixte ; la dernière écriture retenue par le point est rétablie sur le poste d'origine par le port du module (T0p) ;
 * - `'L'` (celle que T6 a intégrée) : chaque écriture affecte toutes les clés de valeur de la ligne (capacités) ; une
 *   écriture égale concurrente est refusée sans conflit au point (I-5 A).
 */
export type WriteForm = 'A' | 'P' | 'L';

/* ------------------------------------------------------------------ Portées des tables (R-48, ADR-K11 v4 §A, v5 §4 ; lot L0) */

/**
 * Chemin d'une ligne vers son projet : valeur de `column` dans la ligne, puis, pour chaque étape de `via`, valeur de
 * `column` dans la ligne de `table` dont `key` vaut la valeur courante. Noms : identifiants SQL simples.
 * - Valeur **nulle dans la colonne propre** de la ligne (`column`, avant toute étape) : la ligne est de portée
 *   **espace** (par exemple un événement sans projet).
 * - **Jonction absente** (aucune ligne de `table` dont `key` vaut la valeur courante) **ou valeur nulle à une étape
 *   `via`** : la ligne est de portée **« origine seule »** : gardée au point, remise à **aucun** autre poste, et relevée
 *   au journal du point comme anomalie (table, identifiant) ; jamais la portée espace (le projet est inconnu), jamais
 *   le refus de l'opération (réserve MC86-K-1 ; règle écrite par K en tête du lot L1, recopiée par la coordination).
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
 * Portée d'une table répliquée ou reproduite (R-48) : ce qu'un poste en reçoit, au tirage comme dans l'état initial
 * ou réduit, selon le **compte qui synchronise** ce poste (Q-4) :
 * - `workspace` : tous les postes de l'équipe ;
 * - `project` : les postes dont le compte lit ce projet (projet entier ; copies partielles : ADR-K11 v4 §C) ;
 * - `link` : une ligne qui relie deux projets (lien `depends_on` entre projets) a **deux** portées, une par extrémité,
 *   jamais leur union : elle n'est remise qu'aux postes qui lisent **les deux** projets (ADR-K11 v4 §A.2 ; un lecteur
 *   d'une seule extrémité la reçoit au lot L5 par l'extrémité de remplacement, Q-13) ; une extrémité « origine seule »
 *   rend la ligne entière « origine seule » (texte de K, MC87-A-3, recopié au moment C MC88) ;
 * - `account` : les postes dont le compte qui synchronise est la valeur de `column` (préférences de U, R-51) ; une valeur
 *   de `noAccountValues` (par exemple `local`, préférences d'un espace individuel) ne désigne aucun compte : la ligne
 *   n'est remise à **aucun** poste et reste gardée au point (MC71-UC-11).
 * Le point garde toujours toutes les lignes qu'il reçoit ; celles d'une table `unservedTables` ne lui parviennent jamais.
 * Une table propre au poste (`stationTables`) n'a pas de portée.
 */
export type TableScope =
  | { kind: 'workspace' }
  | { kind: 'project'; project: ProjectPath }
  | { kind: 'link'; ends: readonly [ProjectPath, ProjectPath] }
  | { kind: 'account'; column: string; noAccountValues?: readonly string[] };

/**
 * Portées déclarées par un module, par nom de table (`BackendModule.tableScopes`). **Distinct de `replication`**
 * (relectures MA48-1, MA48B-2) : déclarer la portée d'une table n'active **pas** la capture des méthodes de son module ;
 * activer la capture d'un module reste une décision distincte, demandée par son responsable. D'ici L2, une table
 * répliquée sans portée déclarée garde le comportement actuel (copiée dans l'état initial seulement si son module ne
 * déclare pas de réplication ; remise à tous sinon) ; L2 refuse une table répliquée sans portée.
 */
export type TableScopes = Readonly<Record<string, TableScope>>;

/**
 * Dossier de fichiers qui **suit une ligne** d'une table à portée déclarée (R-48 option b ; fiche de conception
 * `sync-documents` §2.10 (d), tranche T1, chantier `sync-fichiers-hors-portee`) : chaque entrée de premier niveau de
 * `files/<dir>/` porte le nom d'une valeur de `idColumn` d'une ligne de `table` (`files/documents/<document_id>/`,
 * `files/imports/<lot>/`, `files/meetings/<réunion>/`). Déclaration de **portée des fichiers seulement** : comme
 * `tableScopes`, elle n'active jamais la capture des méthodes du module (aucune `replication` ne s'en déduit) ; les
 * fichiers ne voyagent toujours que dans un état initial, réduit ou réaligné.
 *
 * Règle commune (K, `src/backend/modules/sync/`), sur une **copie** jamais ouverte, jamais sur un espace ouvert ni sur
 * le dossier du point : dans l'état initial réduit (point), dans la copie servie au réalignement et dans l'espace
 * rejoint (poste, défense en profondeur face à un point plus ancien), une entrée de `files/<dir>/` n'est gardée que si
 * une ligne de `table` **présente dans la copie** (donc remise au compte) porte son nom dans `idColumn` ; toute autre
 * entrée (ligne retirée par portée, « origine seule », ligne absente) est retirée — refus par défaut. Seule exception :
 * le premier segment d'un dossier déclaré plus profond (`documents/modeles` pour `documents`), traité par sa propre
 * déclaration. Le point garde toujours tous ses fichiers.
 *
 * Noms : `table` et `idColumn` identifiants SQL simples ; `dir` relatif à `files/`, segments en minuscules ASCII
 * (`[a-z0-9][a-z0-9_-]*`) séparés par `/`, dont le premier n'est ni le magasin des contenus ni un dossier
 * `stationFileDirs` ; `table` a une portée déclarée (`tableScopes`) et n'est pas propre au poste ; un dossier n'est
 * déclaré qu'une fois. Une déclaration incohérente refuse l'état (erreur interne), jamais un service partiel.
 */
export interface ObjectFileDirDeclaration {
  table: string;
  idColumn: string;
  dir: string;
  /**
   * Sous-dossier de `dir/<id>/` **servi** aux autres postes (DOC-0, facultatif ; absent : tout le dossier est servi, comme
   * aujourd'hui). Documents : `versions`, pour que la copie de travail d'un poste (brouillon non enregistré) ne parte plus
   * dans l'état initial ni dans l'état réduit. Lu par `sync/reduced.ts` et `sync/station.ts` (DOC-1) ; non lu tant que
   * DOC-1 n'est pas livré.
   */
  servedSubdir?: string;
}

/**
 * Ports des réunions pour R-48 (ADR-K11 v4 §A.4, §E ; lot L0 : déclarés ici, fournis par le module des réunions en
 * L4, consommés par le point et le contrôle d'accès de K en L1 et L3). Lecture seule, dans la session donnée.
 */
export interface MeetingGuestPorts {
  /**
   * Comptes **invités** d'un objet : participants reliés à un compte actif (`meeting_participants.account_id`) de la
   * réunion, si l'objet est une réunion, un objet qu'elle a produit (`produced_by`) ou une de ses pièces jointes ; vide
   * sinon. Un invité qui lit déjà le projet y figure aussi : le point choisit le mode (projet entier ou copie).
   */
  guestsOf(session: WorkspaceSession, objectId: string): readonly string[];
  /** Document de la réunion pour un invité (Q-14, Q-7, Q-21 (b)) ; `null` si l'identifiant n'est pas une réunion. */
  guestDocument(session: WorkspaceSession, meetingId: string): GuestMeetingDocument | null;
}

/**
 * Port de lecture d'une extrémité de remplacement pour le point (lot L5-2, gel L5-0 §D8 ; précédent
 * `MeetingGuestPorts` — écart borné consigné par REP-20261008-2130 point 5 : le fichier du module noyau qui la
 * fournira est attribué à COORD ; la déclaration est posée ici en additif minimal). Lecture seule, dans la
 * session donnée ; `null` : objet absent.
 */
export interface LinkEndPorts {
  /**
   * Charge D8 de l'extrémité de remplacement de `itemId` (cible `links.to_id` hors portée du poste) : référence,
   * titre, état, catégorie, suppression, `computedAt` — jamais de nom ni de statut de projet, de type ni de dates.
   */
  linkEnd(session: WorkspaceSession, itemId: string): LinkEnd | null;
}

/**
 * Port de lecture des **copies partielles** détenues par le poste (lot L5-3, REP-20261009-0930 point 2 —
 * additif minimal autorisé, précédent `MeetingGuestPorts`/`LinkEndPorts`) : fourni par le module `sync`, seul
 * lecteur de `sync_copy_documents` (table propre au poste, écrite par la synchronisation seule — lot L2-f), et
 * consulté par le noyau quand la ligne réelle est absente (`projects.get`/`list`, `items.get`/`list`). Le réel
 * prime toujours ; sans le port, comportement antérieur (`NOT_FOUND` ou liste inchangée). **Lecture seule** :
 * aucune méthode d'écriture ne vise les tables des copies ; les documents rendus sont validés par les schémas
 * du protocole 2 (fail-closed : une ligne corrompue lève `INTERNAL`, jamais une absence silencieuse).
 */
export interface StationCopiesPorts {
  /** Copie partielle d'un projet (document `project` du tirage v2) ; `null` si le poste n'en détient pas. */
  projectCopy(session: WorkspaceSession, projectId: string): PartialProjectDocument | null;
  /** Copies partielles de projets détenues par le poste (tous les documents `project`), ordre déterministe. */
  projectCopies(session: WorkspaceSession): readonly PartialProjectDocument[];
  /** Copie partielle d'un objet (document `item`) ; `null` si le poste n'en détient pas. */
  itemCopy(session: WorkspaceSession, itemId: string): PartialItemDocument | null;
  /** Objets détenus en copie partielle d'un projet donné (documents `item` dont `projectId` vaut celui demandé). */
  itemCopies(session: WorkspaceSession, projectId: string): readonly PartialItemDocument[];
}

/* ------------------------------------------------------------------ Contenus : fichiers gérés (C5) et partages (ADR-K8) */

/*
 * Règle « un seul magasin » (lot K-14 et C5, `docs/CONTRACTS.md` §9) : au point, `managedFiles` et `sharedContent`
 * passent par **le même** magasin et le même canal (`/v1/contents/<sha256>?projectId=`, clé (empreinte, projet), K) ;
 * un couple (empreinte, projet) n'est retiré du point que si **aucune** ligne `active` d'un `sharesTable` ni **aucune**
 * ligne d'une table `managedFiles` ne le désigne encore ; le balayage du point ne vise que les contenus désignés par une
 * déclaration (K14-3). Sur le poste, les deux usages restent séparés : un fichier géré a son contenu dans
 * `CONTENTS_DIR` (contenu de l'espace) ; un contenu partagé n'y est jamais rangé (table `contentTable`, propre au poste,
 * hors de l'état initial). Une même table n'est jamais à la fois `sharesTable` et une table de `managedFiles`.
 * `CONTENTS_DIR` part avec l'état initial (il est sous `files/`) : seuls des contenus désignés par une table
 * `managedFiles` y sont rangés, et la préparation de l'état initial (K) retire de la copie tout contenu non désigné
 * (K14L-13).
 */

/** Fichiers gérés d'une table répliquée (C5) ; noms de table et de colonnes : identifiants SQL simples. */
export interface ManagedFilesDeclaration {
  /** Table **répliquée** du module (dans `replicatedTables`) : une ligne = un fichier géré. */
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
  /**
   * Colonne du projet (`projects.id`). Absente : le fichier est de **portée espace** (DOC-2) : le magasin du point le range
   * comme **contenu d'espace** (`?scope=space`, clé = empreinte seule, lisible par tout compte de l'espace) et la règle de
   * retrait compte la référence pour **tout** projet (prudent : un contenu désigné par un fichier géré n'est jamais retiré du
   * point avant le délai de grâce du balayage).
   */
  projectColumn?: string;
  /**
   * Où se trouve le fichier d'une ligne sur ce poste (DOC-0, facultatif ; absent : `join(dossier de l'espace, chemin)`).
   * Un module dont les fichiers peuvent être rangés ailleurs que dans l'espace (« Dossier des documents » du poste, P4B)
   * rend le chemin absolu **à lire** (dépôt, vérification) et **à poser** (réception) : sinon la réception recréerait une
   * copie dans l'espace ou jugerait le fichier introuvable. Le chemin reste dérivé par le module d'un chemin relatif déjà
   * validé, jamais reçu d'un autre poste. Lu par `sync/contents.ts` (DOC-1) ; non lu tant que DOC-1 n'est pas livré.
   */
  locate?: (session: WorkspaceSession, relativePath: string) => string;
}

/**
 * Contenu partagé hors du journal des opérations (ADR-K8 révision 4, revue `2026-10-02-revue-ADR-K8-r4.md` et ses
 * suites). Les opérations ne portent **aucun texte** issu de l'enregistrement ni titre de réunion (K14-12) :
 * métadonnées seulement (identifiants, dates, auteur, empreinte, taille, règle de conservation et sa justification,
 * seul texte libre admis) ; le texte voyage par le canal des contenus du point (K),
 * servi au moment de la demande aux seuls comptes qui lisent le projet. Noms de tables : identifiants SQL simples.
 */
export interface SharedContentDeclaration {
  /**
   * Table **répliquée** des partages (dans `replicatedTables` du module), sans clé étrangère vers une table propre au
   * poste, écrite par le module **seulement dans ses gestionnaires captés** (jamais hors d'un appel). Colonnes imposées,
   * lues par `sync` et le point : `id`, `project_id`, `kind`, `author_account_id`, `sha256`, `size`, `state`
   * (`SHARED_CONTENT_STATES`), `state_at`, `state_by_account_id`, `retention_due_at` (ISO 8601 UTC ou `NULL`),
   * `retention_auto` (0/1). Autres colonnes au choix du module, sans texte ni titre de réunion (aucun nom de colonne
   * qui corresponde à `/title|text|excerpt|transcript|summary/`, contrôlé par le test de contrat, K14L-5).
   * Lecture de l'état (K14-1) : le poste lit d'abord l'état de la ligne répliquée, reçue avant tout `HEAD` du même
   * cycle ; le point répond `410` d'après cette table, **après** la décision de lecture (un compte qui ne lit pas le
   * projet reçoit toujours `404`), et **seulement si aucune ligne `active` ne désigne le couple (empreinte, projet)**
   * demandé (K14L-8 : la route est adressée par empreinte, pas par partage) ; code d'après l'état : `stopped` et
   * `consent_withdrawn` → `share_stopped`, `purged` et `retired` → `share_purged` (codes de K, comme
   * `SHARED_CONTENT_STATE_EFFECTS`) ; le poste décide d'abord d'après sa ligne répliquée, le code ne fait que confirmer.
   * Un `404` sur une copie détenue ne la retire que si la ligne est encore `active` **et** que le compte ne lit plus le
   * projet d'après l'état d'accès répliqué de ce poste ; s'il le lit encore, le `404` veut dire « contenu absent du
   * point » : copie gardée et signalée ; l'origine, qui contrôle elle-même la présence de ses lignes `published` au
   * point, dépose de nouveau (seul « canal » vers l'origine). Un `404` sur une copie non détenue (`pending`) est un
   * nouvel essai, sans annonce, puis annoncé après le délai fixé par K.
   */
  sharesTable: string;
  /**
   * Méthodes captées du partage, en listes (ADK9-2). `publish` → ligne `active` (une seule ligne de `sharesTable` créée
   * par appel ; identifiant créé par le gestionnaire et imposé au rejeu par `createdIds`, K14-13). `stop` → contenu
   * retiré du point, copies gardées et signalées (le retrait d'accord y est rangé : choix prudent K14-9, d'ici la réponse
   * R-46 B). `purge` → contenu retiré du point et copies supprimées partout (poste hors ligne : à la reconnexion).
   * `stop` et `purge` portent le paramètre `shareId` (identifiant d'une ligne de `sharesTable`). Retrait au point au
   * rejeu de la méthode, selon la règle « un seul magasin » ci-dessus (K14-3). Effets : `SHARED_CONTENT_STATE_EFFECTS`.
   */
  methods: { publish: readonly string[]; stop: readonly string[]; purge: readonly string[] };
  /**
   * Table **propre au poste** (dans `stationTables`) des contenus. Colonnes imposées : `share_id`, `direction`
   * (`'published'` | `'received'`), `account_id` (titulaire du jeton qui a reçu, ou auteur), `project_id`, `kind`,
   * `sha256`, `size`, `content` (octets du contenu, `NULL` tant que l'état est `pending`), `state`
   * (`SHARED_COPY_STATES`), `received_at`, `notice` (annonce présentée, ou `NULL`). **Écrivains** (K14-7) : lignes
   * `'published'` écrites par le module dans la transaction de `publish` (`account_id` = auteur, `state = 'held'`,
   * `received_at` et `notice` à `NULL` ; K14L-15), supprimées par le module (arrêt, purge, conservation de l'origine),
   * jamais modifiées par `sync`, qui les lit pour le dépôt (état du dépôt tenu par K hors de cette table) ; lignes
   * `'received'` écrites, changées et supprimées par `sync` seul, lues par le module.
   */
  contentTable: string;
  /**
   * File **propre au poste** (dans `stationTables`) des appels nés hors d'un appel (conservation à l'ouverture, retrait
   * d'accord…) : colonnes `id`, `method`, `params`, `created_at`, `account_id` (**compte attendu** pour l'exécution :
   * titulaire du jeton du poste au moment de l'ajout, K14L-3) et `account_name` (information). **Le module écrit** la
   * file (ajout dans la transaction de l'écriture locale ; retrait de l'élément dans la transaction de l'appel qui
   * l'exécute) ; **`sync` l'exécute** (K14-8) : chaque élément est un **appel de premier niveau** par le dispatcher
   * (schémas de l'API, contrôle d'accès, capture), hors de toute opération en cours, sous le compte attendu, qui doit
   * être le compte choisi et le titulaire du jeton (sinon l'élément est gardé et présenté) ; une méthode absente de
   * `outboxMethods`, un refus ou une erreur : élément gardé et présenté, jamais envoyé ni perdu ; le dernier essai et le
   * dernier refus sont tenus par K **hors de la file**, dans ses propres tables (K14L-15). Le module n'écrit jamais une
   * table répliquée hors d'un appel. Une méthode « file seulement » est refusée en appel direct : son gestionnaire, à
   * l'origine, exige un élément qui correspond (`outboxCallMatches`, compte compris) ; reste de risque : le même compte
   * qui reproduit l'élément l'exécute plus tôt, sans aucun droit nouveau.
   */
  outboxTable: string;
  /** Méthodes admises dans la file (chacune captée et déclarée dans `methods`). */
  outboxMethods: readonly string[];
  /**
   * Borne du producteur sur les octets déposés (enveloppe complète), par déclaration : défaut
   * `SHARED_CONTENT_MAX_BYTES`. Jamais au-delà de `CONTENT_MAX_BYTES` (borne de transport, imposée au point).
   * Introduite pour le partage `audio` (enveloppe v2, ~96 Mio) : chaque producteur impose la sienne, en-deçà.
   */
  maxContentBytes?: number;
}

/**
 * Magasin des contenus de l'espace (C5 ; contrat de la coordination, implémentation de K) : contenus rangés sous
 * `CONTENTS_DIR` (`src/backend/workspace/layout.ts`), adressés par empreinte. Erreurs : codes du contrat
 * (`VALIDATION`, `NOT_FOUND`), message exact en français.
 */
export interface FilesPort {
  /**
   * Copie le fichier `absolutePath` (lu sur ce poste) dans le magasin de l'espace et rend sa référence (`fileName` : nom
   * du fichier lu). Sans effet si le contenu y est déjà. `VALIDATION` au-delà de `maxBytes` (rien n'est copié) ;
   * `NOT_FOUND` si le fichier est absent, mais aussi si le dossier de l'espace est introuvable (déplacé, retiré, lien
   * sans cible) ou si le magasin disparaît pendant le dépôt : le message les distingue, rien n'est écrit (revues
   * MC52-K-3, MC54-K-5, MC54-L-9). Le dépôt n'est **pas** une opération : il précède l'appel capturable qui
   * porte la référence, jamais le chemin. Parcours (K14L-12) : **deux appels de premier niveau** (dépôt non capté, puis
   * appel capturable qui porte la référence) ou, dans un même gestionnaire, appel capturable lancé par
   * `session.outsideOperation(() => ctx.app.call(…))` ; jamais par un simple appel imbriqué, qui appartiendrait à
   * l'opération du dépôt, non captée sans le dire.
   */
  stage(absolutePath: string, opts?: { maxBytes?: number }): Promise<FileRef>;
  /**
   * Vrai si le contenu de `ref` est présent dans le magasin de ce poste (empreinte et taille) ; faux si le dossier de
   * l'espace, `files/` ou le magasin est absent, sans rien lire par le chemin donné (revue MC53-L-1). `VALIDATION` si le
   * magasin est refusé (`files/` ou `files/.contents` lien ou fichier) ; `WORKSPACE_NOT_OPEN` sans espace ouvert (revue
   * MC51-BR-3).
   */
  has(ref: FileRef): boolean;
  /**
   * Écrit le contenu de `ref` à `relativePath` (relatif au dossier de l'espace, sous `files/`, séparateurs `/`, jamais
   * sous `CONTENTS_DIR` ni sous un dossier `stationFileDirs`) par une copie atomique, empreinte vérifiée ; `readOnly` :
   * fichier en lecture seule. `ref.fileName` n'est **jamais** un segment de chemin (K14L-6) : le module choisit
   * `relativePath` (noms portables, `portableFileName`) ; K refuse un segment non portable (`isPortableSegment`) et
   * normalise avant toute décision (`isUnderContentsDir`, K14L-7). Contenu absent du magasin : `NOT_FOUND` — pendant un rejeu, `sync` en fait une réponse
   * transitoire (`retry`), jamais un échec silencieux.
   */
  materialize(ref: FileRef, relativePath: string, opts?: { readOnly?: boolean }): Promise<void>;
  /**
   * Chemin absolu du contenu dans le magasin, **en lecture seule** (jamais modifié ni déplacé) ; `NOT_FOUND` si absent,
   * y compris quand le dossier de l'espace ou le magasin manque (revue MC53-L-1) ;
   * `VALIDATION` si le magasin est refusé, comme `has` (revue MC51-BR-3).
   */
  pathOf(ref: FileRef): string;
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
  /** Décision à blanc `items.get` sur un projet : le compte lit-il **chaque élément** du projet (vivants, ou supprimés compris) ? Sans trace. */
  everyItem?: 'live' | 'withDeleted';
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
   * `methods.importDefinition` (bloquant depuis la barre unique SM-04 : un fichier de méthode au bloc faux est refusé ; seuls
   * le relais d'un fichier de projet et le rejeu l'acceptent, `core/methods.ts`). Retourne les problèmes ; sans ce crochet,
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
   * Valeurs d'une colonne calculée par le module (`<id>.<colonne>`) pour les objets d'un projet (écarts EC-09,
   * EC-16) : même règle que l'écran du module, lecture seule. Colonne inconnue du module : `{}`.
   */
  viewColumnValues?(session: WorkspaceSession, project: Project, definition: MethodDefinition, column: string): Record<string, ModuleCell>;
  /**
   * Crochet après `items.transition` (fiche SCR-A2b) : appelé dans la transaction de la transition, après `record`.
   * Ses écritures sont donc captées et rejouées avec la transition (une seule opération). Une erreur levée annule la
   * transition : le module qui ne doit pas la bloquer rattrape lui-même ses échecs, dans un sous-`tx`.
   */
  afterItemTransition?(session: WorkspaceSession, e: { item: Item; from: string | null; to: string }): void;
  /**
   * Crochet après `projects.create` (fiche P1a) : appelé dans la transaction de la création, après l'inscription au
   * journal. Ses écritures sont donc captées et rejouées avec la création (une seule opération ; les entités répliquées
   * qu'il crée passent par `newEntityId`). Une erreur levée annule la création du projet.
   */
  afterProjectCreate?(session: WorkspaceSession, e: { project: Project }): void;
  /**
   * Garde d'un projet donné (F3B, D-87 (2)) : appelée par le noyau avant chaque écriture dans un projet (`assertWritable` et
   * les écritures de statut), **après** le refus d'un projet supprimé, clôturé ou archivé. Lève `FORBIDDEN` quand la personne
   * doit confirmer ; ne fait rien sinon. Le noyau n'importe aucun module : seule cette fonction de rappel facultative les relie.
   */
  lentWriteGate?(session: WorkspaceSession, projectId: string): void;
  /**
   * Copies **rendues** de ce poste (F3D, D-132 (4) ; C4, C5) : pour un projet (ou, sans identifiant, pour tous), celles dont la
   * ligne de relais la plus récente est un prêt tenu puis rendu. Fonction de rappel facultative fournie par un module : le noyau,
   * `documents`, les réunions et la migration ne peuvent pas importer `projectfile` (frontières). Vide en espace d'équipe.
   */
  handedBackOf?(session: WorkspaceSession, projectId?: string): Map<string, HandedBackInfo>;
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
  /** Portées des tables du module (R-48, lot L0) ; n'active jamais la capture (voir `TableScopes`). */
  tableScopes?: TableScopes;
  /**
   * Dossiers de `files/` qui suivent les lignes d'une table à portée (R-48 b, tranche T1 de `sync-documents`) :
   * retirés avec elles des copies servies ; n'active jamais la capture (voir `ObjectFileDirDeclaration`).
   */
  objectFileDirs?: readonly ObjectFileDirDeclaration[];
  /** Ports des réunions pour R-48 (lot L0) ; fournis par le seul module des réunions, en L4. */
  meetingGuests?: MeetingGuestPorts;
  /** Port de l'extrémité de remplacement des liens pour le point (lot L5-2, gel §D8) ; à fournir par le module noyau. */
  linkEnds?: LinkEndPorts;
  /**
   * Port de lecture des copies partielles détenues par le poste (lot L5-3, REP-20261009-0930 point 2) ; fourni
   * par le seul module `sync`, consulté par le noyau quand la ligne réelle est absente.
   */
  stationCopies?: StationCopiesPorts;
}

/** Contrôleurs des blocs de modules d'une définition de méthode, par identifiant de module. */
export type MethodBlockValidators = ReadonlyMap<string, (block: unknown, definition: MethodDefinition) => Issue[]>;

/** Indicateurs « le module a des données pour ce projet », par identifiant de module (EC-21). */
export type ProjectDataProbes = ReadonlyMap<string, (session: WorkspaceSession, projectId: string) => boolean>;

/** Crochets « après transition d'un objet » par module (fiche SCR-A2b) ; appelés dans la transaction de `items.transition`. */
/** Crochets après création d'un projet, par module (P1a). */
export type ProjectCreateHooks = ReadonlyMap<string, (session: WorkspaceSession, e: { project: Project }) => void>;
export type ItemTransitionHooks = ReadonlyMap<string, (session: WorkspaceSession, e: { item: Item; from: string | null; to: string }) => void>;

/** Calcul des colonnes de vue par module, par identifiant de module (EC-09, EC-16). */
/** Garde d'un projet donné (F3B) : lève `FORBIDDEN` quand la personne doit confirmer. */
export type LentWriteGate = (session: WorkspaceSession, projectId: string) => void;
/** Une copie rendue (F3D) : à qui (nom nettoyé), quand, et si le fichier de retour est écrit. */
export interface HandedBackInfo {
  to: string | null;
  at: string;
  fileWritten: boolean;
}
export type HandedBackOf = (session: WorkspaceSession, projectId?: string) => Map<string, HandedBackInfo>;

export type ViewColumnProviders = ReadonlyMap<
  string,
  (session: WorkspaceSession, project: Project, definition: MethodDefinition, column: string) => Record<string, ModuleCell>
>;
