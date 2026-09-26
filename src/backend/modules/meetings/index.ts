/**
 * Module backend « meetings » — responsable : Chantier C — Réunions et décisions (UC-29 à UC-35).
 * Migrations : identifiants `meetings.NNNN_nom`. Méthodes d'API : `meetings.*` (contrat : src/core/contracts/api/meetings.ts).
 */
import type { MeetingsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const meetingsModule: BackendModule = {
  id: 'meetings',
  migrations: [],
  createHandlers: (): Handlers<keyof MeetingsApi & string> => ({}),
};
