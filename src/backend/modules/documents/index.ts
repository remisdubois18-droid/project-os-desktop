/**
 * Module backend « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Migrations : identifiants `documents.NNNN_nom`. Méthodes d'API : `documents.*` (contrat : src/core/contracts/api/documents.ts).
 */
import type { DocumentsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const documentsModule: BackendModule = {
  id: 'documents',
  migrations: [],
  createHandlers: (): Handlers<keyof DocumentsApi & string> => ({}),
};
