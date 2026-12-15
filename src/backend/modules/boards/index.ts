/**
 * Module backend « boards » — responsable : chantier D1B (colonnes du tableau Kanban ; UC-16, UC-37, UC-42), puis K-LIBRE
 * (colonnes libres sur tous les projets, colonnes de départ à la création d'un projet, migration `boards.0004_free_columns`).
 * Migrations : identifiants `boards.NNNN_nom`. Méthodes d'API : `board.*` (contrat : src/core/contracts/api/boards.ts).
 */
import type { BoardApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { BoardArchiveService } from './archive';
import { boardsMigrations } from './migrations';
import { BoardService } from './service';
import { BoardTemplateService } from './templates';
import { BoardSortCopyService } from './sort-copy';
import { BoardStatusChoiceService } from './status-choice';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

function createBoardHandlers(ctx: ModuleContext): Handlers<keyof BoardApi & string> {
  const b = () => ctx.requireSession().service('boards', (s) => new BoardService(s));
  const a = () => ctx.requireSession().service('boards.archive', (s) => new BoardArchiveService(s));
  const t = () => ctx.requireSession().service('boards.templates', (s) => new BoardTemplateService(s));
  const sc = () => ctx.requireSession().service('boards.sortcopy', (s) => new BoardSortCopyService(s));
  const sf = () => ctx.requireSession().service('boards.statuschoice', (s) => new BoardStatusChoiceService(s));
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
    'board.getArchive': (p) => a().getArchive(p.projectId, p.viewKey),
    'board.archiveCards': (p) => a().archiveCards(p),
    'board.restoreCards': (p) => a().restoreCards(p),
    'board.archiveColumn': (p) => a().archiveColumn(p),
    'board.restoreColumn': (p) => a().restoreColumn(p),
    'board.archiveColumnCards': (p) => a().archiveColumnCards(p),
    'board.moveAllCards': (p) => a().moveAllCards(p),
    'board.setIntakeColumn': (p) => a().setIntakeColumn(p),
    'board.moveCards': (p) => a().moveCards(p),
    'board.sortColumn': (p) => sc().sortColumn(p),
    'board.copyColumn': (p) => sc().copyColumn(p),
    'board.getTemplates': (p) => t().getTemplates(p.projectId),
    'board.saveTemplate': (p) => t().saveTemplate(p),
    'board.archiveTemplate': (p) => t().archiveTemplate(p),
    'board.restoreTemplate': (p) => t().restoreTemplate(p),
    'board.setStatusChoice': (p) => sf().set(p),
  };
}

export const boardsModule: BackendModule = {
  id: 'boards',
  /** Suppression définitive (D-326) : place, état « terminée » et archivage de la carte d'un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(...['board_placements', 'board_done', 'board_archived_cards'].map((t) => deleteRowsWhere(session.db, t, 'item_id', itemIds))),
  migrations: boardsMigrations,
  createHandlers: createBoardHandlers,
  /**
   * Colonnes de départ d'un projet neuf (K-LIBRE, Q2 A) : une par étape de chaque vue Kanban à étapes, aux noms de la méthode.
   * Dans la transaction de la création : captées et rejouées avec elle ; leurs identifiants passent par `newEntityId()`.
   */
  afterProjectCreate: (session, e) => session.service('boards', (s) => new BoardService(s)).createStartColumns(e.project),
  /**
   * Réplication : les tables sont répliquées, de portée projet (colonne `project_id` de la ligne, comme les listes à
   * cocher). Les écritures sont captées et rejouées ; l'identifiant d'une colonne libre est créé par
   * `session.newEntityId()` (imposé au rejeu) ; rang, colonne, nom, masquage et limite sont posés en valeur absolue, jamais
   * incrémentés. Aucun fichier géré, aucune méthode non captée. `board_limits` (D2a) : limite de cartes d'une colonne.
   * `board_archived_cards` (T4a) : carte archivée, clé = la carte, portée = le projet ; posée en valeur absolue, aucun identifiant créé.
   * `board_archived_columns` (T4b) : colonne archivée, clé = la colonne, portée = le projet, tableau = la vue ; posée en valeur absolue.
   * `board_intake` (T4b) : colonne qui reçoit les cartes nouvelles, clé = (projet, tableau) ; posée en valeur absolue, aucun identifiant créé.
   * `board_card_templates`, `board_card_template_labels`, `board_card_template_entries` (T5b) : modèles de carte du projet, ses étiquettes par nom et ses cases ;
   * identifiants créés par `session.newEntityId()` (imposés au rejeu), valeurs absolues.
   * `board_done` (D3) : case « Terminé » d'une carte, clé = la carte (existante : aucun identifiant créé), posée en valeur absolue.
   * `board_status_choice` (l3-6, D-293) : choix « déplacer une carte change son statut », clé = le projet, posé en valeur absolue.
   */
  replication: { replicatedTables: ['board_columns', 'board_placements', 'board_display', 'board_limits', 'board_done', 'board_archived_cards', 'board_archived_columns', 'board_intake', 'board_card_templates', 'board_card_template_labels', 'board_card_template_entries', 'board_status_choice'] },
  tableScopes: {
    board_columns: { kind: 'project', project: { column: 'project_id' } },
    board_placements: { kind: 'project', project: { column: 'project_id' } },
    board_display: { kind: 'project', project: { column: 'project_id' } },
    board_limits: { kind: 'project', project: { column: 'project_id' } },
    board_done: { kind: 'project', project: { column: 'project_id' } },
    board_archived_cards: { kind: 'project', project: { column: 'project_id' } },
    board_archived_columns: { kind: 'project', project: { column: 'project_id' } },
    board_intake: { kind: 'project', project: { column: 'project_id' } },
    board_card_templates: { kind: 'project', project: { column: 'project_id' } },
    board_card_template_labels: { kind: 'project', project: { column: 'project_id' } },
    board_card_template_entries: { kind: 'project', project: { column: 'project_id' } },
    board_status_choice: { kind: 'project', project: { column: 'project_id' } },
  },
};
