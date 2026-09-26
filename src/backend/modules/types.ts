/**
 * Contrat des modules backend : chaque module apporte ses migrations (espace de noms
 * `<module>.`) et ses gestionnaires d'API (méthodes préfixées par son identifiant).
 */
import type { ApiMethod, ApiParsedParams, ApiResult } from '../../core/contracts/api';
import type { Migration } from '../db/migrations';
import type { BackendApp } from '../app/backend-app';
import type { WorkspaceSession } from '../workspace/session';

export type HandlerFn = (params: never) => unknown;
export type HandlerTable = Record<string, HandlerFn>;

/** Gestionnaires typés d'un ensemble de méthodes de l'API. */
export type Handlers<M extends ApiMethod> = {
  [K in M]: (params: ApiParsedParams<K>) => ApiResult<K> | Promise<ApiResult<K>>;
};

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
}
