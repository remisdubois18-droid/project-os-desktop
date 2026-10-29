/**
 * Module backend « boards » — responsable : chantier D1B (colonnes du tableau Kanban : colonnes libres quand la méthode ne
 * fixe pas d'étapes, réglage d'affichage quand elle en fixe ; UC-16, UC-37, UC-42).
 * Migrations : identifiants `boards.NNNN_nom`. Méthodes d'API : `board.*` (contrat : src/core/contracts/api/boards.ts).
 */
import type { BoardApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { boardsMigrations } from './migrations';
import { BoardService } from './service';

function createBoardHandlers(ctx: ModuleContext): Handlers<keyof BoardApi & string> {
  const b = () => ctx.requireSession().service('boards', (s) => new BoardService(s));
  return {
    'board.get': (p) => b().get(p.projectId, p.viewKey),
    'board.createColumn': (p) => b().createColumn(p),
    'board.createColumns': (p) => b().createColumns(p),
    'board.updateColumn': (p) => b().updateColumn(p),
    'board.removeColumn': (p) => b().removeColumn(p),
    'board.placeCard': (p) => b().placeCard(p),
    'board.setDisplay': (p) => b().setDisplay(p),
    'board.resetDisplay': (p) => b().resetDisplay(p),
    'board.setLimit': (p) => b().setLimit(p),
    'board.setDone': (p) => b().setDone(p),
    'board.getDone': (p) => b().getDone(p.projectId),
  };
}

export const boardsModule: BackendModule = {
  id: 'boards',
  migrations: boardsMigrations,
  createHandlers: createBoardHandlers,
  /**
   * Réplication : les tables sont répliquées, de portée projet (colonne `project_id` de la ligne, comme les listes à
   * cocher). Les écritures sont captées et rejouées ; l'identifiant d'une colonne libre est créé par
   * `session.newEntityId()` (imposé au rejeu) ; rang, colonne, nom, masquage et limite sont posés en valeur absolue, jamais
   * incrémentés. Aucun fichier géré, aucune méthode non captée. `board_limits` (D2a) : limite de cartes d'une colonne.
   * `board_done` (D3) : case « Terminé » d'une carte, clé = la carte (existante : aucun identifiant créé), posée en valeur absolue.
   */
  replication: { replicatedTables: ['board_columns', 'board_placements', 'board_display', 'board_limits', 'board_done'] },
  tableScopes: {
    board_columns: { kind: 'project', project: { column: 'project_id' } },
    board_placements: { kind: 'project', project: { column: 'project_id' } },
    board_display: { kind: 'project', project: { column: 'project_id' } },
    board_limits: { kind: 'project', project: { column: 'project_id' } },
    board_done: { kind: 'project', project: { column: 'project_id' } },
  },
};
