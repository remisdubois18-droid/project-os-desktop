/**
 * Service de l'archive des cartes du tableau Kanban (T4a, UC-16, UC-37, UC-42). Une carte archivée est une ligne de
 * `board_archived_cards` (clé = la carte, portée = le projet) : `Item`, `items.*`, le rang, le rangement, la limite, les étiquettes
 * et la marque « Terminé » ne bougent pas (D-66) ; restaurer supprime la ligne. Une ligne de Journal par carte, de genre `board`,
 * rattachée à la carte (l'historique d'une carte qu'un compte ne lit pas ne lui est pas montré) ; le résumé cite la référence,
 * jamais un titre ni un nombre de cartes.
 *
 * Contrôles : une liste qui contient **une seule** carte d'un autre projet, absente ou de forme hostile est refusée **en entier**
 * (rien n'est écrit) — sans l'indulgence de `removeColumn` (`ownCards`), voulue ; projet modifiable, carte non supprimée, type de
 * la carte dans la vue.
 */
import { PosError } from '../../../core/contracts/errors';
import type { BoardArchiveState, BoardArchivedCardRecord, BoardArchivedColumnRecord } from '../../../core/contracts/api/boards';
import type { Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { boardMode, cutColumnName, type FreeColumn } from '../../../core/domain/board';
import {
  cardArchivedSummary,
  cardMovedSummary,
  cardRestoredSummary,
  columnArchivedSummary,
  columnRestoredSummary,
  hiddenIds,
  COLUMN_ARCHIVED_MESSAGE,
  COLUMN_UNKNOWN_MESSAGE,
  INTAKE_TOO_MANY_MESSAGE,
  intakeColumnId,
  intakeSetSummary,
  MOVE_ALL_STALE_MESSAGE,
  RESTORE_EMPTY_MESSAGE,
  validateArchiveCards,
  validateArchiveColumn,
  validateMoveAll,
  validateSetIntake,
} from '../../../core/domain/board-archive';
import { validateSelection } from '../../../core/domain/board-selection';
import type { WorkspaceSession } from '../../workspace/session';
import { effectivePlacement, followsStatusOf, needsIntake, stateOfColumn } from '../../../core/domain/board-status';
import { ownBoardOf } from '../../../core/domain/project-boards';
import { startColumnId } from './migrations';
import { readStatusChoice, statusLayout } from './status-choice';

interface CardRow {
  id: string;
  project_id: string;
  type_key: string;
  ref: string;
  deleted_at: string | null;
}
interface ArchiveRow {
  item_id: string;
  archived_at: string;
  archived_by: string;
  type_key: string;
}

const UNKNOWN_CARD = 'Une carte de la liste n’existe pas dans ce projet : rouvrez le tableau et recommencez.';
const NOT_IN_BOARD = 'Une carte de la liste n’est pas dans ce tableau.';
const DELETED_CARD = 'Une carte de la liste est supprimée : restaurez-la d’abord depuis les éléments supprimés.';
const UNKNOWN_COLUMN = COLUMN_UNKNOWN_MESSAGE;
const ARCHIVE_MAX = 500;
const ARCHIVED_CARD = 'Une carte de la liste est archivée : restaurez-la d’abord.';
const MIXED_MESSAGE = 'Ce tableau mélange des cartes avec et sans statuts : il ne peut pas s’afficher. Corrigez la méthode (menu Méthodes).';

const columnLabel = (columns: readonly FreeColumn[], id: string): string => columns.find((c) => c.id === id)?.label ?? '';

interface Board {
  project: Project;
  def: MethodDefinition;
  view: ViewDef;
}

export class BoardArchiveService {
  constructor(private readonly s: WorkspaceSession) {}

  private board(projectId: string, viewKey: string, write: boolean): Board {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses cartes ne s’archivent pas.');
    const def = this.s.projects.boardMethodOf(project);
    const view = def.views.find((v) => v.key === viewKey && v.kind === 'kanban');
    if (!view) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey });
    if (write) {
      this.s.projects.assertWritable(project);
      if (boardMode(def, view).mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
    }
    return { project, def, view };
  }

  /** Cartes de la liste, **toutes** du projet annoncé : une seule absente ou d'un autre projet refuse la liste entière (rien n'est écrit). */
  private cards(projectId: string, ids: readonly string[]): CardRow[] {
    const rows = ids.map((id) => this.s.db.get<CardRow>('SELECT id, project_id, type_key, ref, deleted_at FROM items WHERE id = ?', id));
    if (rows.some((r) => r === undefined || r.project_id !== projectId)) throw new PosError('NOT_FOUND', UNKNOWN_CARD);
    return rows as CardRow[];
  }

  /** Cartes archivées du projet (non supprimées), dans l'ordre de l'archivage ; avec `view`, celles dont le type est dans ce tableau. */
  state(project: Project, view: ViewDef | null, def: MethodDefinition): BoardArchiveState {
    const rows = this.s.db.all<ArchiveRow>(
      `SELECT a.item_id, a.archived_at, a.archived_by, i.type_key FROM board_archived_cards a JOIN items i ON i.id = a.item_id
       WHERE a.project_id = ? AND i.project_id = ? AND i.deleted_at IS NULL ORDER BY a.archived_at, a.item_id`,
      project.id, project.id,
    );
    // Un projet sans vue Kanban ne masque rien (aucun chemin de restauration n'y existe).
    const noBoard = !def.views.some((v) => v.kind === 'kanban');
    const placed = new Map<string, string>();
    const holds = view ? this.s.projects.boardHolds(project.id, view) : () => true;
    if (view) {
      for (const r of this.s.db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements WHERE project_id = ? AND view_key = ?', project.id, view.key)) placed.set(r.item_id, r.column_id);
    }
    const cards: BoardArchivedCardRecord[] = noBoard
      ? []
      : rows
          .filter((r) => holds({ id: r.item_id, typeKey: r.type_key }))
          .map((r) => ({ itemId: r.item_id, archivedAt: r.archived_at, archivedBy: r.archived_by, columnId: placed.get(r.item_id) ?? null }));
    return { projectId: project.id, viewKey: view?.key ?? null, cards, columns: noBoard ? [] : this.archivedColumns(project, view, def), intakeColumnId: noBoard || !view ? null : this.chosenIntake(project.id, view.key) };
  }

  /**
   * Colonnes archivées (jointes à `board_columns` : une ligne forgée n'est jamais rendue) avec les cartes masquées avec elles, par la règle
   * du tableau (`columnByCard`). Une carte supprimée ou archivée une à une n'est pas comptée. Avec `view` : ce tableau ; sans : les
   * tableaux de la méthode. Une colonne archivée d'un tableau ajouté au projet ne masque ses cartes que dans ce tableau (D-606).
   */
  private archivedColumns(project: Project, view: ViewDef | null, def: MethodDefinition): BoardArchivedColumnRecord[] {
    const rows = this.s.db.all<{ column_id: string; view_key: string; archived_at: string; archived_by: string }>(
      `SELECT a.column_id, a.view_key, a.archived_at, a.archived_by FROM board_archived_columns a
       JOIN board_columns c ON c.id = a.column_id AND c.project_id = a.project_id AND c.view_key = a.view_key
       WHERE a.project_id = ?${view ? ' AND a.view_key = ?' : ''} ORDER BY a.archived_at, a.column_id`,
      ...(view ? [project.id, view.key] : [project.id]),
    );
    const views = view ? [view] : def.views.filter((v) => v.kind === 'kanban' && ownBoardOf(v) === null);
    const cardsOf = new Map<string, string[]>();
    for (const v of views) {
      if (!rows.some((r) => r.view_key === v.key)) continue;
      for (const [itemId, columnId] of this.columnByCard({ project, def, view: v })) if (columnId !== null) (cardsOf.get(columnId) ?? cardsOf.set(columnId, []).get(columnId)!).push(itemId);
    }
    return rows
      .filter((r) => views.some((v) => v.key === r.view_key))
      .map((r) => ({ columnId: r.column_id, archivedAt: r.archived_at, archivedBy: r.archived_by, cardIds: cardsOf.get(r.column_id) ?? [] }));
  }

  /** Cartes que les vues du projet, la recherche et les rappels masquent : archivées une à une, ou masquées avec leur colonne. */
  hiddenCards(projectId: string): ReadonlySet<string> {
    const project = this.s.projects.get(projectId);
    const state = this.state(project, null, this.s.projects.boardMethodOf(project));
    return hiddenIds(state.cards, state.columns);
  }

  getArchive(projectId: string, viewKey?: string): BoardArchiveState {
    if (viewKey !== undefined) {
      const b = this.board(projectId, viewKey, false);
      return this.state(b.project, b.view, b.def);
    }
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses cartes ne s’archivent pas.');
    return this.state(project, null, this.s.projects.boardMethodOf(project));
  }

  private isArchived(itemId: string): boolean {
    return this.s.db.get('SELECT 1 AS x FROM board_archived_cards WHERE item_id = ?', itemId) !== undefined;
  }

  archiveCards(p: { projectId: string; viewKey: string; itemIds: string[] }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      this.archiveRows(b, p.itemIds);
      return this.state(b.project, b.view, b.def);
    });
  }

  /** Archive une liste de cartes du tableau : tout ou rien (liste validée, cartes du projet et de la vue, droit sur chacune). */
  private archiveRows(b: Board, itemIds: readonly string[]): void {
    const problem = validateArchiveCards(itemIds);
    if (problem) throw new PosError('VALIDATION', problem);
    const cards = this.cards(b.project.id, itemIds);
    if (cards.some((c) => !b.view.typeKeys.includes(c.type_key))) throw new PosError('VALIDATION', NOT_IN_BOARD);
    if (cards.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
    const now = this.s.now();
    const who = this.s.actor.name;
    for (const card of cards) {
      if (this.isArchived(card.id)) continue;
      this.s.db.run('INSERT INTO board_archived_cards (item_id, project_id, archived_at, archived_by) VALUES (?, ?, ?, ?)', card.id, b.project.id, now, who);
      this.record(b, card, 'cardArchived', cardArchivedSummary(card.ref));
    }
  }

  restoreCards(p: { projectId: string; viewKey: string; cards: { itemId: string; columnId: string | null }[] }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const problem = validateArchiveCards(p.cards.map((c) => c.itemId), RESTORE_EMPTY_MESSAGE);
      if (problem) throw new PosError('VALIDATION', problem);
      const rows = this.cards(b.project.id, p.cards.map((c) => c.itemId));
      if (rows.some((c) => !b.view.typeKeys.includes(c.type_key))) throw new PosError('VALIDATION', NOT_IN_BOARD);
      if (rows.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
      const columns = new Set(this.s.db.all<{ id: string }>('SELECT id FROM board_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((c) => c.id));
      // Colonne d'arrivée : du projet et du tableau annoncés ; toute autre est refusée en entier.
      if (p.cards.some((c) => c.columnId !== null && !columns.has(c.columnId))) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      const now = this.s.now();
      const who = this.s.actor.name;
      p.cards.forEach((c, i) => {
        const card = rows[i]!;
        if (!this.isArchived(card.id)) return;
        this.s.db.run('DELETE FROM board_archived_cards WHERE item_id = ?', card.id);
        if (c.columnId !== null && columns.has(c.columnId)) this.upsertPlacement(b.project.id, b.view.key, card.id, c.columnId, now, who);
        this.record(b, card, 'cardRestored', cardRestoredSummary(card.ref));
      });
      return this.state(b.project, b.view, b.def);
    });
  }

  /* ------------------------------------------------------------------------------------------------ Colonnes (T4b) */

  private columnRows(b: Board): (FreeColumn & { id: string })[] {
    return this.s.db.all<FreeColumn>('SELECT id, label, rank FROM board_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key);
  }

  /** Colonne choisie pour recevoir les cartes nouvelles (jointe à `board_columns` : une ligne forgée ou orpheline n'est jamais rendue), ou `null`. */
  private chosenIntake(projectId: string, viewKey: string): string | null {
    return (
      this.s.db.get<{ column_id: string }>(
        `SELECT i.column_id FROM board_intake i JOIN board_columns c ON c.id = i.column_id AND c.project_id = i.project_id AND c.view_key = i.view_key
         WHERE i.project_id = ? AND i.view_key = ?`,
        projectId, viewKey,
      )?.column_id ?? null
    );
  }

  private archivedColumnIds(b: Board): Set<string> {
    return new Set(this.s.db.all<{ column_id: string }>('SELECT column_id FROM board_archived_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((r) => r.column_id));
  }

  /** Une colonne annoncée qui existe ailleurs (autre projet ou autre tableau) est une opération forgée : refusée en entier. */
  private existsElsewhere(id: string): boolean {
    return this.s.db.get('SELECT 1 AS x FROM board_columns WHERE id = ?', id) !== undefined;
  }

  /**
   * Colonne de chaque carte du tableau, archivée ou non (`null` : aucune colonne) : types de la vue, non supprimées, non archivées une à
   * une ; sans rangement, ou rangées dans une colonne disparue, dans la colonne des cartes nouvelles. Triées par identifiant.
   */
  private columnByCard(b: Board): Map<string, string | null> {
    const columns = this.columnRows(b);
    const ids = new Set(columns.map((c) => c.id));
    const archived = this.archivedColumnIds(b);
    const intake = intakeColumnId(columns, archived, this.chosenIntake(b.project.id, b.view.key));
    const placed = new Map(this.s.db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((r) => [r.item_id, r.column_id]));
    const gone = new Set(this.s.db.all<{ item_id: string }>('SELECT item_id FROM board_archived_cards WHERE project_id = ?', b.project.id).map((r) => r.item_id));
    // l3-6 (D-293) : en mode « Oui », la colonne suit la règle unique du noyau (la même que l'écran) ; sinon le rangement brut.
    const layout = statusLayout(this.s, b.project, b.view, b.def);
    const holds = this.s.projects.boardHolds(b.project.id, b.view);
    const out = new Map<string, string | null>();
    for (const i of this.s.db.all<{ id: string; type_key: string; state: string | null }>('SELECT id, type_key, state FROM items WHERE project_id = ? AND deleted_at IS NULL ORDER BY id', b.project.id)) {
      if (!holds({ id: i.id, typeKey: i.type_key }) || gone.has(i.id)) continue;
      const at = effectivePlacement({ ...layout, raw: placed.get(i.id), state: i.state });
      out.set(i.id, at !== undefined && ids.has(at) ? at : intake);
    }
    return out;
  }

  private shownCards(b: Board, columnId: string): string[] {
    return [...this.columnByCard(b)].flatMap(([itemId, at]) => (at === columnId ? [itemId] : []));
  }

  /** Cartes du tableau sans rangement, ou rangées dans une colonne disparue : celles que la colonne des cartes nouvelles reçoit sans écriture. */
  private unplacedCards(b: Board): string[] {
    const placed = new Map(this.s.db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((r) => [r.item_id, r.column_id]));
    const gone = new Set(this.s.db.all<{ item_id: string }>('SELECT item_id FROM board_archived_cards WHERE project_id = ?', b.project.id).map((r) => r.item_id));
    // l3-6 (D-293) : en mode « Oui », une carte qui a une colonne visible pour son statut n'est pas « sans colonne » (`needsIntake`, règle du noyau).
    const layout = statusLayout(this.s, b.project, b.view, b.def);
    const holds = this.s.projects.boardHolds(b.project.id, b.view);
    const out: string[] = [];
    for (const i of this.s.db.all<{ id: string; type_key: string; state: string | null }>('SELECT id, type_key, state FROM items WHERE project_id = ? AND deleted_at IS NULL', b.project.id)) {
      if (!holds({ id: i.id, typeKey: i.type_key }) || gone.has(i.id)) continue;
      if (needsIntake({ ...layout, raw: placed.get(i.id), state: i.state })) out.push(i.id);
    }
    return out.sort();
  }

  /**
   * Choisit la colonne qui reçoit les cartes nouvelles. Les cartes sans rangement sont rangées, par la même opération, dans l'ancienne
   * colonne d'accueil (`previousId`, valeur absolue envoyée avec l'opération) : aucune carte ne change de place à l'écran. La colonne
   * est du tableau et non archivée, `previousId` est la colonne d'accueil réelle, la liste est exactement celle des cartes sans
   * rangement (plafond de 500).
   */
  setIntakeColumn(p: { projectId: string; viewKey: string; columnId: string; previousId: string | null; cardIds: string[] }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const columns = this.columnRows(b);
      const archived = this.archivedColumnIds(b);
      const known = (id: string) => columns.some((c) => c.id === id);
      const column = columns.find((c) => c.id === p.columnId);
      if (!column) {
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      if (p.previousId !== null && !known(p.previousId) && this.existsElsewhere(p.previousId)) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      if (p.cardIds.length > 0) {
        const problem = validateArchiveCards(p.cardIds);
        if (problem) throw new PosError('VALIDATION', problem);
      }
      const refused = validateSetIntake(columns, archived, p.columnId);
      if (refused) throw new PosError('VALIDATION', refused);
      const current = intakeColumnId(columns, archived, this.chosenIntake(b.project.id, b.view.key));
      if (current === p.columnId) return this.state(b.project, b.view, b.def);
      if (p.previousId !== current) throw new PosError('VALIDATION', MOVE_ALL_STALE_MESSAGE);
      const actual = this.unplacedCards(b);
      if (actual.length > ARCHIVE_MAX) throw new PosError('VALIDATION', INTAKE_TOO_MANY_MESSAGE);
      const list = [...p.cardIds].sort();
      if (list.length !== actual.length || list.some((id, i) => id !== actual[i])) throw new PosError('VALIDATION', MOVE_ALL_STALE_MESSAGE);
      const cards = p.cardIds.length === 0 ? [] : this.cards(b.project.id, p.cardIds);
      if (cards.some((c) => !b.view.typeKeys.includes(c.type_key))) throw new PosError('VALIDATION', NOT_IN_BOARD);
      const now = this.s.now();
      const who = this.s.actor.name;
      if (p.previousId !== null && known(p.previousId)) for (const card of cards) this.upsertPlacement(b.project.id, b.view.key, card.id, p.previousId, now, who);
      this.s.db.run(
        `INSERT INTO board_intake (project_id, view_key, column_id, set_at, set_by) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (project_id, view_key) DO UPDATE SET column_id = excluded.column_id, set_at = excluded.set_at, set_by = excluded.set_by`,
        b.project.id, b.view.key, p.columnId, now, who,
      );
      this.s.record({ projectId: b.project.id, entityKind: 'board', entityId: b.project.id, action: 'board.intakeSet', data: { summary: intakeSetSummary(cutColumnName(column.label)) } });
      return this.state(b.project, b.view, b.def);
    });
  }

  /** La liste reçue est exactement l'ensemble des cartes affichées de la colonne. */
  private assertSameList(b: Board, columnId: string, sent: readonly string[]): void {
    const actual = this.shownCards(b, columnId);
    const list = [...sent].sort();
    if (list.length !== actual.length || list.some((id, i) => id !== actual[i])) throw new PosError('VALIDATION', MOVE_ALL_STALE_MESSAGE);
  }

  archiveColumn(p: { projectId: string; viewKey: string; id: string }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const columns = this.columnRows(b);
      const column = columns.find((c) => c.id === p.id);
      if (!column) {
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      const archived = this.archivedColumnIds(b);
      if (archived.has(p.id)) return this.state(b.project, b.view, b.def);
      const problem = validateArchiveColumn(columns, archived, this.chosenIntake(b.project.id, b.view.key), p.id);
      if (problem) throw new PosError('VALIDATION', problem);
      // Colonne d'un statut : les cartes qu'elle montre y sont rangées pour partir avec elle ; une carte qui y était rangée mais paraît ailleurs
      // en sort. Celles qui prendront ce statut resteront visibles.
      const layout = statusLayout(this.s, b.project, b.view, b.def);
      if (layout.follows && stateOfColumn(layout, p.id) !== null) {
        const now = this.s.now();
        for (const [itemId, at] of this.columnByCard(b)) {
          if (at === p.id) this.upsertPlacement(b.project.id, b.view.key, itemId, p.id, now, this.s.actor.name);
          else this.s.db.run('DELETE FROM board_placements WHERE item_id = ? AND view_key = ? AND column_id = ?', itemId, b.view.key, p.id);
        }
      }
      this.s.db.run('INSERT INTO board_archived_columns (column_id, project_id, view_key, archived_at, archived_by) VALUES (?, ?, ?, ?, ?)', p.id, b.project.id, b.view.key, this.s.now(), this.s.actor.name);
      this.s.record({ projectId: b.project.id, entityKind: 'board', entityId: b.project.id, action: 'board.columnArchived', data: { summary: columnArchivedSummary(cutColumnName(column.label)) } });
      return this.state(b.project, b.view, b.def);
    });
  }

  /**
   * Une carte qui change de statut quitte la colonne archivée d'un statut où elle était rangée : si elle retrouve ce statut plus tard, elle
   * reste visible (une carte bloquée ne disparaît jamais). Dans la transaction du changement ; le choix « Non » garde le rangement.
   */
  leaveArchivedStatus(item: Pick<Item, 'id' | 'projectId'>, states: readonly (string | null)[]): void {
    const filed = this.s.db
      .all<{ view_key: string; column_id: string }>(
        'SELECT p.view_key, p.column_id FROM board_placements p JOIN board_archived_columns a ON a.column_id = p.column_id WHERE p.item_id = ? ORDER BY p.view_key',
        item.id,
      )
      // Colonne d'un statut, y compris sur un tableau retiré du projet : il peut y être remis.
      .filter((f) => states.some((state) => state !== null && startColumnId(item.projectId, f.view_key, state) === f.column_id));
    if (filed.length === 0 || !followsStatusOf(readStatusChoice(this.s, item.projectId))) return;
    for (const f of filed) this.s.db.run('DELETE FROM board_placements WHERE item_id = ? AND view_key = ?', item.id, f.view_key);
    this.s.notify({ entityKind: 'board', entityId: item.projectId, projectId: item.projectId, action: 'board.cardPlaced' });
  }

  restoreColumn(p: { projectId: string; viewKey: string; id: string }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const column = this.columnRows(b).find((c) => c.id === p.id);
      if (!column) {
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      if (!this.archivedColumnIds(b).has(p.id)) return this.state(b.project, b.view, b.def);
      this.s.db.run('DELETE FROM board_archived_columns WHERE column_id = ?', p.id);
      this.s.record({ projectId: b.project.id, entityKind: 'board', entityId: b.project.id, action: 'board.columnRestored', data: { summary: columnRestoredSummary(cutColumnName(column.label)) } });
      return this.state(b.project, b.view, b.def);
    });
  }

  /** Archive toutes les cartes affichées d'une colonne : une seule opération, une ligne de Journal par carte, liste comparée à l'état réel. */
  archiveColumnCards(p: { projectId: string; viewKey: string; columnId: string; itemIds: string[] }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      if (!this.columnRows(b).some((c) => c.id === p.columnId)) {
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      const problem = validateArchiveCards(p.itemIds);
      if (problem) throw new PosError('VALIDATION', problem);
      if (this.archivedColumnIds(b).has(p.columnId)) throw new PosError('VALIDATION', COLUMN_ARCHIVED_MESSAGE);
      this.assertSameList(b, p.columnId, p.itemIds);
      this.archiveRows(b, p.itemIds);
      return this.state(b.project, b.view, b.def);
    });
  }

  /** Déplace toutes les cartes affichées d'une colonne vers une autre : rangs absolus reçus, une ligne de Journal par carte, aucune étape touchée. */
  moveAllCards(p: { projectId: string; viewKey: string; fromId: string; toId: string; cards: { itemId: string; rank: string }[] }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const columns = this.columnRows(b);
      const from = columns.find((c) => c.id === p.fromId);
      const to = columns.find((c) => c.id === p.toId);
      if (!from || !to) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      const ids = p.cards.map((c) => c.itemId);
      const problem = validateArchiveCards(ids, 'Aucune carte à déplacer.');
      if (problem) throw new PosError('VALIDATION', problem);
      const refused = validateMoveAll(columns, this.archivedColumnIds(b), p.fromId, p.toId);
      if (refused) throw new PosError('VALIDATION', refused);
      this.assertSameList(b, p.fromId, ids);
      const cards = this.cards(b.project.id, ids);
      if (cards.some((c) => !b.view.typeKeys.includes(c.type_key))) throw new PosError('VALIDATION', NOT_IN_BOARD);
      if (cards.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
      const now = this.s.now();
      const who = this.s.actor.name;
      p.cards.forEach((c, i) => {
        const card = cards[i]!;
        this.upsertPlacement(b.project.id, b.view.key, card.id, to.id, now, who);
        this.s.items.reorder({ id: card.id, rank: c.rank });
        this.record(b, card, 'cardMoved', cardMovedSummary(card.ref, cutColumnName(to.label)));
      });
      return this.state(b.project, b.view, b.def);
    });
  }

  /**
   * T5a : déplace des cartes choisies, chacune vers **sa** colonne à **son** rang absolus (tout ou rien). Garde d'identité et de forme
   * (refus en entier) : liste valide, cartes du projet, colonnes du tableau annoncé, type dans la vue, colonne non archivée, carte ni
   * archivée ni supprimée.
   * Une ligne de Journal par carte qui change réellement, sans titre. Rend les identifiants envoyés qui ont changé.
   */
  moveCards(p: { projectId: string; viewKey: string; cards: { itemId: string; columnId: string; rank: string }[] }): { changedIds: string[] } {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const ids = p.cards.map((c) => c.itemId);
      const problem = validateSelection(ids);
      if (problem) throw new PosError('VALIDATION', problem);
      const known = new Set(this.columnRows(b).map((c) => c.id));
      const archivedColumns = this.archivedColumnIds(b);
      for (const columnId of new Set(p.cards.map((c) => c.columnId))) {
        if (!known.has(columnId)) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
        if (archivedColumns.has(columnId)) throw new PosError('VALIDATION', COLUMN_ARCHIVED_MESSAGE);
      }
      const cards = this.cards(b.project.id, ids);
      if (cards.some((c) => !b.view.typeKeys.includes(c.type_key))) throw new PosError('VALIDATION', NOT_IN_BOARD);
      if (cards.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
      if (cards.some((c) => this.isArchived(c.id))) throw new PosError('VALIDATION', ARCHIVED_CARD);
      const now = this.s.now();
      const who = this.s.actor.name;
      const changedIds: string[] = [];
      p.cards.forEach((c, i) => {
        const card = cards[i]!;
        const placed = this.s.db.get<{ column_id: string }>('SELECT column_id FROM board_placements WHERE item_id = ? AND view_key = ?', card.id, b.view.key);
        const current = this.s.db.get<{ rank: string | null }>('SELECT rank FROM items WHERE id = ?', card.id);
        if (placed?.column_id === c.columnId && current?.rank === c.rank) return;
        this.upsertPlacement(b.project.id, b.view.key, card.id, c.columnId, now, who);
        this.s.items.reorder({ id: card.id, rank: c.rank });
        this.record(b, card, 'cardMoved', cardMovedSummary(card.ref, cutColumnName(columnLabel(this.columnRows(b), c.columnId))));
        changedIds.push(card.id);
      });
      return { changedIds };
    });
  }

  private upsertPlacement(projectId: string, viewKey: string, itemId: string, columnId: string, now: string, who: string): void {
    this.s.db.run(
      `INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (item_id, view_key) DO UPDATE SET project_id = excluded.project_id, column_id = excluded.column_id, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      itemId, viewKey, projectId, columnId, now, who, now, who,
    );
  }

  private record(b: Board, card: CardRow, action: string, summary: string): void {
    this.s.record({ projectId: b.project.id, entityKind: 'board', entityId: card.id, action: `board.${action}`, data: { summary, ref: card.ref } });
  }
}
