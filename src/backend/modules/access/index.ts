/**
 * Module backend « access » — responsable : Chantier K — Collaboration (UC-36, préparation d'UC-42).
 * Migrations : identifiants `access.NNNN_nom`. Méthodes d'API : `access.*` (contrat : src/core/contracts/api/access.ts).
 * Point d'application des permissions : crochet `guardApi` (src/backend/modules/types.ts), appelé pour tout appel d'API.
 */
import type { AccessApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const accessModule: BackendModule = {
  id: 'access',
  migrations: [],
  createHandlers: (): Handlers<keyof AccessApi & string> => ({}),
};
