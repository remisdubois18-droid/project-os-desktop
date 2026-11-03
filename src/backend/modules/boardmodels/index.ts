/**
 * Module backend « boardmodels » — responsable : chantier T9 (lot T9b : modèles de tableau, UC-04, UC-05 en partie, UC-37).
 * Migrations : identifiants `boardmodels.NNNN_nom`. Méthodes d'API : `boardmodel.*` (contrat : src/core/contracts/api/boardmodels.ts).
 * **Propre au poste** : la table `board_models` n'est ni répliquée ni dans le fichier d'un projet (un modèle sert à créer un projet, il n'est
 * la donnée d'aucun projet) et aucune méthode n'est captée ni rejouée ; aucun événement. Voir la fiche T9, choix 6.
 */
import type { BoardModelApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { boardModelsMigrations } from './migrations';
import { BoardModelService } from './service';

function createBoardModelHandlers(ctx: ModuleContext): Handlers<keyof BoardModelApi & string> {
  const svc = () => new BoardModelService(ctx);
  return {
    'boardmodel.list': () => svc().list(),
    'boardmodel.save': (p) => svc().save(p),
    'boardmodel.archive': (p) => svc().archive(p.id),
    'boardmodel.restore': (p) => svc().restore(p.id),
  };
}

export const boardModelsModule: BackendModule = {
  id: 'boardmodels',
  migrations: boardModelsMigrations,
  createHandlers: createBoardModelHandlers,
  replication: { stationTables: ['board_models'], uncapturedMethods: ['boardmodel.*'] },
};
