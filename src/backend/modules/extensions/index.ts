/**
 * Module backend « extensions » — responsable : Chantier I — Extensions déclaratives (UC-38).
 * Migrations : identifiants `extensions.NNNN_nom`. Méthodes d'API : `extensions.*` (contrat : src/core/contracts/api/extensions.ts).
 */
import type { ExtensionsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const extensionsModule: BackendModule = {
  id: 'extensions',
  migrations: [],
  createHandlers: (): Handlers<keyof ExtensionsApi & string> => ({}),
};
