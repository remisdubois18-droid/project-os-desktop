/**
 * Contrat des modules backend : chaque module apporte ses migrations (espace de noms
 * `<module>.`) et ses gestionnaires d'API (méthodes préfixées par son identifiant).
 */
import type { ApiMethod, ApiParsedParams, ApiResult } from '../../core/contracts/api';
import type { Issue } from '../../core/contracts/errors';
import type { MethodDefinition } from '../../core/contracts/method';
import type { Migration } from '../db/migrations';
import type { Db } from '../db/sqlite';
import type { BackendApp } from '../app/backend-app';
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
}

export interface ModuleContext {
  app: BackendApp;
  /** Session de l'espace ouvert ; lève WORKSPACE_NOT_OPEN sinon. */
  requireSession(): WorkspaceSession;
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
   */
  beforeMigrate?(input: BeforeMigrateInput): void;
  /**
   * Contrôle du bloc `modules.<id>` d'une définition de méthode (écart EC-15, réponse G-1) : appelé par
   * `methods.publish` (bloquant : une version publiée est immuable), `methods.validate` (problèmes affichés) et
   * `methods.importDefinition` (avertissements seulement : un pack venu d'ailleurs reste importable). Retourne les
   * problèmes ; sans ce crochet, le noyau ne contrôle pas le bloc.
   */
  validateMethodBlock?(block: unknown, definition: MethodDefinition): Issue[];
}

/** Contrôleurs des blocs de modules d'une définition de méthode, par identifiant de module. */
export type MethodBlockValidators = ReadonlyMap<string, (block: unknown, definition: MethodDefinition) => Issue[]>;
