/**
 * Module backend « risks » — responsable : Chantier E — Risques (UC-17).
 * Migrations : identifiants `risks.NNNN_nom`. Méthodes d'API : `risks.*` (contrat : src/core/contracts/api/risks.ts).
 */
import type { RisksApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const risksModule: BackendModule = {
  id: 'risks',
  migrations: [],
  createHandlers: (): Handlers<keyof RisksApi & string> => ({}),
};
