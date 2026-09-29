/**
 * Contrat des modules backend : chaque module apporte ses migrations (espace de noms
 * `<module>.`) et ses gestionnaires d'API (méthodes préfixées par son identifiant).
 */
import type { ApiMethod, ApiParsedParams, ApiResult } from '../../core/contracts/api';
import type { ModuleCell, Project, WorkspaceOpening } from '../../core/contracts/entities';
import type { Issue } from '../../core/contracts/errors';
import type { MethodDefinition } from '../../core/contracts/method';
import type { Migration } from '../db/migrations';
import type { Db } from '../db/sqlite';
import type { BackendApp } from '../app/backend-app';
import type { SecretStore } from '../app/secrets';
import type { MediaGate } from '../app/media-gate';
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
