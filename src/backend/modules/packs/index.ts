/**
 * Module backend « packs » — responsable : Chantier G — Studio (mission 2, UC-13, écart EC-39 ; ADR G-2).
 * Migrations : identifiants `packs.NNNN_nom`. Méthodes d'API : `packs.*` (contrat : src/core/contracts/api/packs.ts).
 * Modèles documentaires : références seulement (empreinte de version, lue par `documents.*` via le dispatcher) ;
 * jamais d'écriture dans les tables ni les fichiers d'un autre module.
 */
import type { PacksApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';
import { packsMigrations } from './migrations';
import { PacksService } from './service';

export const packsModule: BackendModule = {
  id: 'packs',
  migrations: packsMigrations,
  createHandlers: (ctx): Handlers<keyof PacksApi & string> => {
    const svc = () => new PacksService(ctx.requireSession(), ctx.app);
    return {
      'packs.list': () => svc().list(),
      'packs.get': (p) => svc().get(p.key, p.version),
      'packs.create': (p) => svc().create(p),
      'packs.export': (p) => svc().export(p),
      'packs.read': (p) => svc().read(p.path),
      'packs.import': (p) => svc().import(p),
      'packs.resolveTemplates': (p) => svc().resolveTemplates(p.key, p.version),
    };
  },
  /**
   * Déclaration de réplication (DOC-3, UC-13, UC-42), lue par le fichier du projet et la corbeille. `packs_versions` est immuable.
   */
  replication: {
    replicatedTables: ['packs_versions'],
  },
  // Portée (R-48, lot L0 de K) : la bibliothèque est celle de l'espace.
  tableScopes: { packs_versions: { kind: 'workspace' } },
};
