/**
 * Module backend « boards » — responsable : chantier D1B (colonnes du tableau Kanban ; UC-16, UC-37, UC-42), puis K-LIBRE
 * (colonnes libres sur tous les projets, colonnes de départ à la création d'un projet, migration `boards.0004_free_columns`).
 * Migrations : identifiants `boards.NNNN_nom`. Méthodes d'API : `board.*` (contrat : src/core/contracts/api/boards.ts).
 */
import type { BoardApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { HIDDEN_CARDS_SERVICE, type HiddenCards } from '../../../core/domain/board-archive';
import { BoardArchiveService } from './archive';
import { followMethodVersion, undoMethodVersion } from './method-version';
import { boardsMigrations } from './migrations';
import { BoardService } from './service';
import { BoardTemplateService, TemplatePersonNames } from './templates';
import { BoardSortCopyService } from './sort-copy';
import { BoardStatusChoiceService } from './status-choice';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import { ProjectBoardService } from './extra';
import { BoardLookService, ViewPersonNames } from './look';
import { cardFileFollowers } from '../../util/card-file-removed';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

function createBoardHandlers(ctx: ModuleContext): Handlers<keyof BoardApi & string> {
  const b = () => ctx.requireSession().service('boards', (s) => new BoardService(s));
  const a = () => ctx.requireSession().service('boards.archive', (s) => new BoardArchiveService(s));
  const t = () => ctx.requireSession().service('boards.templates', (s) => new BoardTemplateService(s));
  const sc = () => ctx.requireSession().service('boards.sortcopy', (s) => new BoardSortCopyService(s));
  const sf = () => ctx.requireSession().service('boards.statuschoice', (s) => new BoardStatusChoiceService(s));
  const l = () => ctx.requireSession().service('boards.look', (s) => new BoardLookService(s));
  const x = () => ctx.requireSession().service('boards.extra', (s) => new ProjectBoardService(s));
  return {
    'board.get': (p) => b().get(p.projectId, p.viewKey),
    'board.createColumn': (p) => b().createColumn(p),
    'board.createColumns': (p) => b().createColumns(p),
    'board.addStatusColumns': (p) => b().createStatusColumns(p),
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
    'board.getLook': (p) => l().getLook(p.projectId, p.viewKey),
    'board.setColumnLook': (p) => l().setColumnLook(p),
    'board.setCover': (p) => l().setCover(p),
    'board.saveView': (p) => l().saveView(p),
    'board.removeView': (p) => l().removeView(p),
    'board.setDefaultView': (p) => l().setDefaultView(p),
    'board.getFlow': (p) => l().getFlow(p.projectId, p.viewKey),
    'board.getImages': (p) => l().getImages(p.projectId),
    'board.addBoard': (p) => x().add(p),
    'board.updateBoard': (p) => x().update(p),
    'board.retireBoard': (p) => x().retire(p.projectId, p.id),
    'board.restoreBoard': (p) => x().restore(p.projectId, p.id),
  };
}

export const boardsModule: BackendModule = {
  id: 'boards',
  /** D-328 : les personnes du filtre d'un affichage gardé suivent leur fiche (renommage, fusion, retrait). */
  onSessionOpen(session) {
    const holders = session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders());
    holders.add('boards.views', new ViewPersonNames(session));
    holders.add('boards.templates', new TemplatePersonNames(session));
    session.service<HiddenCards>(HIDDEN_CARDS_SERVICE, () => (projectId) => session.service('boards.archive', (s) => new BoardArchiveService(s)).hiddenCards(projectId));
    // Une carte n'a plus de couverture quand l'image qui en servait est retirée.
    cardFileFollowers(session).set('boards', (fileId) => session.db.run('DELETE FROM board_card_covers WHERE file_id = ?', fileId));
  },
  /** Une carte partie avec la colonne archivée de son statut en sort quand son statut change (D-606). */
  afterItemTransition: (session, e) => session.service('boards.archive', (s) => new BoardArchiveService(s)).leaveArchivedStatus(e.item, [e.from, e.to]),
  /** Suppression définitive (D-326) : place, état « terminée », archivage et couverture de la carte d'un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(...['board_placements', 'board_done', 'board_archived_cards', 'board_card_covers'].map((t) => deleteRowsWhere(session.db, t, 'item_id', itemIds))),
  migrations: boardsMigrations,
  createHandlers: createBoardHandlers,
  /**
   * Colonnes de départ d'un projet neuf (K-LIBRE, Q2 A) : une par étape de chaque vue Kanban à étapes, aux noms de la méthode.
   * Dans la transaction de la création : captées et rejouées avec elle ; leurs identifiants passent par `newEntityId()`.
   */
  afterProjectCreate: (session, e) => session.service('boards', (s) => new BoardService(s)).createStartColumns(e.project),
  /** Studio-1 : les tableaux suivent la nouvelle version de la méthode, et reviennent avec elle. */
  afterProjectMigrate: (session, e) => followMethodVersion(session, e),
  afterProjectMigrationRevert: (session, e) => undoMethodVersion(session, e),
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
   * `board_column_looks`, `board_card_covers`, `board_views` (D-551, D-552) : présentation des colonnes, couvertures et affichages gardés ;
   * posés en valeur absolue, l'identifiant d'un affichage est créé par `session.newEntityId()`.
   * `board_extra` (D-606) : tableaux ajoutés au projet ; identifiant créé par `session.newEntityId()`, clé de vue tirée de lui.
   */
  replication: { replicatedTables: ['board_columns', 'board_placements', 'board_display', 'board_limits', 'board_done', 'board_archived_cards', 'board_archived_columns', 'board_intake', 'board_card_templates', 'board_card_template_labels', 'board_card_template_entries', 'board_status_choice', 'board_column_looks', 'board_card_covers', 'board_views', 'board_extra'] },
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
    board_column_looks: { kind: 'project', project: { column: 'project_id' } },
    board_card_covers: { kind: 'project', project: { column: 'project_id' } },
    board_views: { kind: 'project', project: { column: 'project_id' } },
    board_extra: { kind: 'project', project: { column: 'project_id' } },
  },
};
