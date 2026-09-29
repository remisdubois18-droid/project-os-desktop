/**
 * Module backend « packs » — responsable : Chantier G — Studio (mission 2, UC-13, écart EC-39).
 * Migrations : identifiants `packs.NNNN_nom`. Méthodes d'API : `packs.*` (contrat : src/core/contracts/api/packs.ts).
 * Modèles documentaires : références seulement (clé et empreinte dans la bibliothèque générique, lue par `documents.*`
 * via le dispatcher) ; jamais d'écriture dans les tables ni les fichiers d'un autre module.
 */
import type { PacksApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';

export const packsModule: BackendModule = {
  id: 'packs',
  migrations: [],
  createHandlers: (): Handlers<keyof PacksApi & string> => ({}),
};
