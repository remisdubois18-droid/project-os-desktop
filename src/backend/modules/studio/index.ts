/**
 * Module backend « studio » — responsable : Chantier B — Studio de méthodes (UC-07 à UC-13).
 * Migrations : identifiants `studio.NNNN_nom`. Méthodes d'API : `studio.*` (contrat : src/core/contracts/api/studio.ts).
 */
import type { StudioApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const studioModule: BackendModule = {
  id: 'studio',
  migrations: [],
  createHandlers: (): Handlers<keyof StudioApi & string> => ({}),
};
