/**
 * Module backend « ui » — responsable : Chantier U — Ergonomie (décisions R-50, R-51).
 * Migrations : identifiants `ui.NNNN_nom`. Méthodes d'API : `ui.*` (contrat : src/core/contracts/api/ui.ts).
 * Préférences d'interface rattachées au compte, stockées dans l'espace ; jamais d'écriture dans les tables ni les
 * fichiers d'un autre module. Déclarations de capture et de réplication : après la relecture de l'ADR-U1 par la
 * coordination et le chantier K.
 */
import type { UiApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const uiModule: BackendModule = {
  id: 'ui',
  migrations: [],
  createHandlers: (): Handlers<keyof UiApi & string> => ({}),
};
