/**
 * Module backend « imports » — responsable : Chantier H — Import d'un projet déjà commencé (UC-06).
 * Migrations : identifiants `imports.NNNN_nom`. Méthodes d'API : `imports.*` (contrat : src/core/contracts/api/imports.ts).
 */
import type { ImportsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const importsModule: BackendModule = {
  id: 'imports',
  migrations: [],
  createHandlers: (): Handlers<keyof ImportsApi & string> => ({}),
};
