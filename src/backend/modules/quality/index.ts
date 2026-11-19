/**
 * Module backend « quality » — responsable : chantier BAO-14 — Recette et qualité (UC-16, UC-11 et UC-20 en partie).
 * Aucune méthode d'API, aucune table, aucune migration : campagnes, exécutions, anomalies et réserves sont des éléments du
 * noyau, écrits par `items.create`, `items.delete` et `links.create` existants ; compteurs et matrice se calculent à la
 * lecture (`src/core/quality/**`). Le module contrôle seulement le bloc `modules.quality` d'une méthode, appelé par
 * `methods.validate`, `methods.publish` et `methods.importDefinition`.
 */
import { validateQualityConfig } from '../../../core/quality/config';
import type { BackendModule } from '../types';

export const qualityModule: BackendModule = {
  id: 'quality',
  migrations: [],
  validateMethodBlock: (block, definition) => validateQualityConfig(block, definition).issues,
};
