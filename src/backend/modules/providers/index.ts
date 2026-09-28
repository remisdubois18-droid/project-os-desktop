/**
 * Module backend « providers » — responsable : Chantier M — Fournisseurs (UC-39 outils, UC-40, UC-41).
 * Migrations : identifiants `providers.NNNN_nom`. Méthodes d'API : `providers.*` (contrat :
 * src/core/contracts/api/providers.ts). Secrets : vue du coffre du poste `ctx.secrets`, clés `providers/<nom>`.
 */
import type { ProvidersApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const providersModule: BackendModule = {
  id: 'providers',
  migrations: [],
  createHandlers: (): Handlers<keyof ProvidersApi & string> => ({}),
};
