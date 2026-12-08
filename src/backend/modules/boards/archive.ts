/**
 * Service de l'archive des cartes du tableau Kanban (T4a, UC-16, UC-37, UC-42). Une carte archivée est une ligne de
 * `board_archived_cards` (clé = la carte, portée = le projet) : `Item`, `items.*`, le rang, le rangement, la limite, les étiquettes
 * et la marque « Terminé » ne bougent pas (D-66) ; restaurer supprime la ligne. Une ligne de Journal par carte, de genre `board`,
 * rattachée à la carte (l'historique d'une carte qu'un compte ne lit pas ne lui est pas montré) ; le résumé cite la référence,
 * jamais un titre ni un nombre de cartes.
 *
 * Règles de rejeu : une liste qui contient **une seule** carte d'un autre projet, absente ou de forme hostile est refusée **en
 * entier**, à l'origine comme au rejeu (rien n'est écrit) — sans l'indulgence de `removeColumn` (`ownCards`), voulue. Les gardes de
 * règle (projet modifiable, carte non supprimée) ne valent qu'à l'origine ; le type de la carte dans la vue vaut aussi au rejeu
 * (un type ne change jamais). Le droit d'écrire sur **chaque** carte est contrôlé carte par carte, à l'origine et au point ; un
 * poste qui rejoue une opération reçue ne le refait pas (le point l'a décidé). Rien n'est calculé d'après l'état du poste qui rejoue.
 */
import { PosError } from '../../../core/contracts/errors';
import type { BoardArchiveState, BoardArchivedCardRecord, BoardArchivedColumnRecord } from '../../../core/contracts/api/boards';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { boardMode, cutColumnName, type FreeColumn } from '../../../core/domain/board';
import {
  cardArchivedSummary,
  cardMovedSummary,
  cardRestoredSummary,
  columnArchivedSummary,
  columnRestoredSummary,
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
import { decidedForCaller, designatedObject } from '../core/proposals';
import { effectivePlacement, needsIntake } from '../../../core/domain/board-status';
import { statusLayout } from './status-choice';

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
const NOT_WRITABLE = 'Vous ne pouvez pas modifier toutes les cartes de la liste : aucune n’a été archivée.';
const NOT_WRITABLE_RESTORE = 'Vous ne pouvez pas modifier toutes les cartes de la liste : aucune n’a été restaurée.';
const NOT_WRITABLE_INTAKE = 'Vous ne pouvez pas modifier toutes les cartes sans colonne : la colonne des cartes nouvelles n’a pas été changée.';
const ARCHIVE_MAX = 500;
const NOT_WRITABLE_MOVE = 'Vous ne pouvez pas modifier toutes les cartes de la liste : aucune n’a été déplacée.';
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

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  /** Le point (ou l'origine) décide des droits ; un poste qui rejoue une opération reçue ne les refait pas. */
  private get decidesRights(): boolean {
    const info = this.s.callInfo();
    return !(info.replayed && info.replaySource === 'received');
  }

  private board(projectId: string, viewKey: string, write: boolean): Board {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses cartes ne s’archivent pas.');
    const def = this.s.projects.methodOf(project);
    const view = def.views.find((v) => v.key === viewKey && v.kind === 'kanban');
    if (!view) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey });
    if (write && !this.replayed) {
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

  /** Droit d'écrire sur **chaque** carte (type et objet) : une seule carte refusée refuse la liste entière. */
  private assertMayWrite(cards: readonly CardRow[], message: string): void {
    if (!this.decidesRights) return;
    for (const card of cards) {
      const { target } = designatedObject(this.s, card.id);
      if (!decidedForCaller(this.s, 'update', 'board.placeCard', target, 'archive')) throw new PosError('FORBIDDEN', message);
    }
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
    if (view) {
      for (const r of this.s.db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements WHERE project_id = ? AND view_key = ?', project.id, view.key)) placed.set(r.item_id, r.column_id);
    }
    const cards: BoardArchivedCardRecord[] = noBoard
      ? []
      : rows
          .filter((r) => !view || view.typeKeys.includes(r.type_key))
          .map((r) => ({ itemId: r.item_id, archivedAt: r.archived_at, archivedBy: r.archived_by, columnId: placed.get(r.item_id) ?? null }));
    return { projectId: project.id, viewKey: view?.key ?? null, cards, columns: noBoard ? [] : this.archivedColumns(project, view, def), intakeColumnId: noBoard || !view ? null : this.chosenIntake(project.id, view.key) };
  }

  /**
   * Colonnes archivées (jointes à `board_columns` : une ligne forgée n'est jamais rendue) avec les cartes qui y sont rangées. Une carte
   * supprimée ou archivée une à une n'est pas comptée ; une carte sans rangement n'est jamais dans une colonne archivée (la colonne des
   * cartes nouvelles ne s'archive pas). Avec `view` : ce tableau ; sans : tous les tableaux Kanban du projet.
   */
  private archivedColumns(project: Project, view: ViewDef | null, def: MethodDefinition): BoardArchivedColumnRecord[] {
    const rows = this.s.db.all<{ column_id: string; view_key: string; archived_at: string; archived_by: string }>(
      `SELECT a.column_id, a.view_key, a.archived_at, a.archived_by FROM board_archived_columns a
       JOIN board_columns c ON c.id = a.column_id AND c.project_id = a.project_id AND c.view_key = a.view_key
       WHERE a.project_id = ?${view ? ' AND a.view_key = ?' : ''} ORDER BY a.archived_at, a.column_id`,
      ...(view ? [project.id, view.key] : [project.id]),
    );
    const out: BoardArchivedColumnRecord[] = [];
    for (const r of rows) {
      const v = def.views.find((x) => x.kind === 'kanban' && x.key === r.view_key);
      if (!v) continue;
      const cardIds = this.s.db
        .all<{ item_id: string; type_key: string }>(
          `SELECT p.item_id, i.type_key FROM board_placements p JOIN items i ON i.id = p.item_id
           WHERE p.project_id = ? AND p.view_key = ? AND p.column_id = ? AND i.project_id = ? AND i.deleted_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM board_archived_cards a WHERE a.item_id = p.item_id) ORDER BY p.item_id`,
          project.id, r.view_key, r.column_id, project.id,
        )
        .filter((c) => v.typeKeys.includes(c.type_key))
        .map((c) => c.item_id);
      out.push({ columnId: r.column_id, archivedAt: r.archived_at, archivedBy: r.archived_by, cardIds });
    }
    return out;
  }

  getArchive(projectId: string, viewKey?: string): BoardArchiveState {
    if (viewKey !== undefined) {
      const b = this.board(projectId, viewKey, false);
      return this.state(b.project, b.view, b.def);
    }
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses cartes ne s’archivent pas.');
    return this.state(project, null, this.s.projects.methodOf(project));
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
    if (!this.replayed && cards.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
    this.assertMayWrite(cards, NOT_WRITABLE);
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
      if (!this.replayed && rows.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
      const columns = new Set(this.s.db.all<{ id: string }>('SELECT id FROM board_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((c) => c.id));
      // Colonne d'arrivée : du projet et du tableau annoncés (à l'origine, toute autre est refusée en entier ; au rejeu, une colonne
      // retirée entre-temps n'est jamais recréée ni rangée : aucune ligne orpheline).
      // Au rejeu, une colonne qui existe ailleurs (autre projet ou autre tableau) est une opération forgée : refusée en entier.
      const foreign = (id: string) => !columns.has(id) && this.s.db.get('SELECT 1 AS x FROM board_columns WHERE id = ?', id) !== undefined;
      if (p.cards.some((c) => c.columnId !== null && (this.replayed ? foreign(c.columnId) : !columns.has(c.columnId)))) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      this.assertMayWrite(rows, NOT_WRITABLE_RESTORE);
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
   * Cartes que le tableau affiche dans la colonne `columnId` : types de la vue, non supprimées, non archivées une à une, rangées dans
   * cette colonne ou — sans rangement, ou rangées dans une colonne disparue — dans la colonne des cartes nouvelles.
   */
  private shownCards(b: Board, columnId: string): string[] {
    const columns = this.columnRows(b);
    const ids = new Set(columns.map((c) => c.id));
    const archived = this.archivedColumnIds(b);
    const intake = intakeColumnId(columns, archived, this.chosenIntake(b.project.id, b.view.key));
    const placed = new Map(this.s.db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((r) => [r.item_id, r.column_id]));
    const gone = new Set(this.s.db.all<{ item_id: string }>('SELECT item_id FROM board_archived_cards WHERE project_id = ?', b.project.id).map((r) => r.item_id));
    // l3-6 (D-293) : en mode « Oui », la colonne affichée suit la règle unique du noyau (la même que l'écran) ; sinon le rangement brut.
    const layout = statusLayout(this.s, b.project, b.view, b.def);
    const out: string[] = [];
    for (const i of this.s.db.all<{ id: string; type_key: string; state: string | null }>('SELECT id, type_key, state FROM items WHERE project_id = ? AND deleted_at IS NULL', b.project.id)) {
      if (!b.view.typeKeys.includes(i.type_key) || gone.has(i.id)) continue;
      const at = effectivePlacement({ ...layout, raw: placed.get(i.id), state: i.state });
      if ((at !== undefined && ids.has(at) ? at : intake) === columnId) out.push(i.id);
    }
    return out.sort();
  }

  /** Cartes du tableau sans rangement, ou rangées dans une colonne disparue : celles que la colonne des cartes nouvelles reçoit sans écriture. */
  private unplacedCards(b: Board): string[] {
    const ids = new Set(this.columnRows(b).map((c) => c.id));
    const placed = new Map(this.s.db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((r) => [r.item_id, r.column_id]));
    const gone = new Set(this.s.db.all<{ item_id: string }>('SELECT item_id FROM board_archived_cards WHERE project_id = ?', b.project.id).map((r) => r.item_id));
    // l3-6 (D-293) : en mode « Oui », une carte qui a une colonne-statut visible n'est pas « sans colonne » (`needsIntake`, règle du noyau).
    const layout = statusLayout(this.s, b.project, b.view, b.def);
    const out: string[] = [];
    for (const i of this.s.db.all<{ id: string; type_key: string; state: string | null }>('SELECT id, type_key, state FROM items WHERE project_id = ? AND deleted_at IS NULL', b.project.id)) {
      if (!b.view.typeKeys.includes(i.type_key) || gone.has(i.id)) continue;
      if (needsIntake({ ...layout, raw: placed.get(i.id), state: i.state })) out.push(i.id);
    }
    return out.sort();
  }

  /**
   * Choisit la colonne qui reçoit les cartes nouvelles. Les cartes sans rangement sont rangées, par la même opération, dans l'ancienne
   * colonne d'accueil (`previousId`, valeur absolue envoyée avec l'opération) : aucune carte ne change de place à l'écran. **À
   * l'origine** : la colonne est du tableau et non archivée, `previousId` est la colonne d'accueil réelle, la liste est exactement
   * celle des cartes sans rangement (plafond de 500). **Au rejeu** : la liste est appliquée telle quelle ; une carte créée sans rangement
   * entre-temps n'est pas dans la liste et suit la nouvelle colonne (convergent : l'ordre d'application est celui du Journal).
   */
  setIntakeColumn(p: { projectId: string; viewKey: string; columnId: string; previousId: string | null; cardIds: string[] }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const columns = this.columnRows(b);
      const archived = this.archivedColumnIds(b);
      const known = (id: string) => columns.some((c) => c.id === id);
      const column = columns.find((c) => c.id === p.columnId);
      if (!column) {
        if (this.replayed && !this.existsElsewhere(p.columnId)) return this.state(b.project, b.view, b.def);
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      if (p.previousId !== null && !known(p.previousId) && this.existsElsewhere(p.previousId)) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      if (p.cardIds.length > 0) {
        const problem = validateArchiveCards(p.cardIds);
        if (problem) throw new PosError('VALIDATION', problem);
      }
      if (!this.replayed) {
        const refused = validateSetIntake(columns, archived, p.columnId);
        if (refused) throw new PosError('VALIDATION', refused);
        const current = intakeColumnId(columns, archived, this.chosenIntake(b.project.id, b.view.key));
        if (current === p.columnId) return this.state(b.project, b.view, b.def);
        if (p.previousId !== current) throw new PosError('VALIDATION', MOVE_ALL_STALE_MESSAGE);
        const actual = this.unplacedCards(b);
        if (actual.length > ARCHIVE_MAX) throw new PosError('VALIDATION', INTAKE_TOO_MANY_MESSAGE);
        const list = [...p.cardIds].sort();
        if (list.length !== actual.length || list.some((id, i) => id !== actual[i])) throw new PosError('VALIDATION', MOVE_ALL_STALE_MESSAGE);
      }
      const cards = p.cardIds.length === 0 ? [] : this.cards(b.project.id, p.cardIds);
      if (cards.some((c) => !b.view.typeKeys.includes(c.type_key))) throw new PosError('VALIDATION', NOT_IN_BOARD);
      this.assertMayWrite(cards, NOT_WRITABLE_INTAKE);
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

  /** La liste reçue est exactement l'ensemble des cartes affichées de la colonne (à l'origine). */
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
        // Au rejeu, une colonne déjà retirée par un poste ancien n'est jamais un échec ; une colonne d'un autre projet ou tableau est refusée.
        if (this.replayed && !this.existsElsewhere(p.id)) return this.state(b.project, b.view, b.def);
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      const archived = this.archivedColumnIds(b);
      if (archived.has(p.id)) return this.state(b.project, b.view, b.def);
      if (!this.replayed) {
        const problem = validateArchiveColumn(columns, archived, this.chosenIntake(b.project.id, b.view.key), p.id);
        if (problem) throw new PosError('VALIDATION', problem);
      }
      this.s.db.run('INSERT INTO board_archived_columns (column_id, project_id, view_key, archived_at, archived_by) VALUES (?, ?, ?, ?, ?)', p.id, b.project.id, b.view.key, this.s.now(), this.s.actor.name);
      this.s.record({ projectId: b.project.id, entityKind: 'board', entityId: b.project.id, action: 'board.columnArchived', data: { summary: columnArchivedSummary(cutColumnName(column.label)) } });
      return this.state(b.project, b.view, b.def);
    });
  }

  restoreColumn(p: { projectId: string; viewKey: string; id: string }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const column = this.columnRows(b).find((c) => c.id === p.id);
      if (!column) {
        if (this.replayed && !this.existsElsewhere(p.id)) return this.state(b.project, b.view, b.def);
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      if (!this.archivedColumnIds(b).has(p.id)) return this.state(b.project, b.view, b.def);
      this.s.db.run('DELETE FROM board_archived_columns WHERE column_id = ?', p.id);
      this.s.record({ projectId: b.project.id, entityKind: 'board', entityId: b.project.id, action: 'board.columnRestored', data: { summary: columnRestoredSummary(cutColumnName(column.label)) } });
      return this.state(b.project, b.view, b.def);
    });
  }

  /** Archive toutes les cartes affichées d'une colonne : une seule opération, une ligne de Journal par carte, liste comparée à l'état réel à l'origine. */
  archiveColumnCards(p: { projectId: string; viewKey: string; columnId: string; itemIds: string[] }): BoardArchiveState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      if (!this.columnRows(b).some((c) => c.id === p.columnId)) {
        if (this.replayed && !this.existsElsewhere(p.columnId)) return this.state(b.project, b.view, b.def);
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      if (!this.replayed) {
        const problem = validateArchiveCards(p.itemIds);
        if (problem) throw new PosError('VALIDATION', problem);
        if (this.archivedColumnIds(b).has(p.columnId)) throw new PosError('VALIDATION', COLUMN_ARCHIVED_MESSAGE);
        this.assertSameList(b, p.columnId, p.itemIds);
      }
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
      if (!from || !to) {
        const missing = [p.fromId, p.toId].filter((id) => !columns.some((c) => c.id === id));
        if (this.replayed && missing.every((id) => !this.existsElsewhere(id))) return this.state(b.project, b.view, b.def);
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      const ids = p.cards.map((c) => c.itemId);
      const problem = validateArchiveCards(ids, 'Aucune carte à déplacer.');
      if (problem) throw new PosError('VALIDATION', problem);
      if (!this.replayed) {
        const refused = validateMoveAll(columns, this.archivedColumnIds(b), p.fromId, p.toId);
        if (refused) throw new PosError('VALIDATION', refused);
        this.assertSameList(b, p.fromId, ids);
      }
      const cards = this.cards(b.project.id, ids);
      if (cards.some((c) => !b.view.typeKeys.includes(c.type_key))) throw new PosError('VALIDATION', NOT_IN_BOARD);
      if (!this.replayed && cards.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
      this.assertMayWrite(cards, NOT_WRITABLE_MOVE);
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
   * (refus en entier, à l'origine et au rejeu) : liste valide, cartes du projet, colonnes du tableau annoncé (une colonne d'un autre
   * projet ou d'un autre tableau est forgée), type dans la vue. Gardes de règle (origine seulement) : colonne archivée, carte archivée
   * ou supprimée, droit d'écrire sur chaque carte. Au rejeu, une colonne qui n'existe plus nulle part est tolérée : ses cartes ne bougent pas.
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
      const gone = new Set<string>();
      for (const columnId of new Set(p.cards.map((c) => c.columnId))) {
        if (known.has(columnId)) {
          if (!this.replayed && archivedColumns.has(columnId)) throw new PosError('VALIDATION', COLUMN_ARCHIVED_MESSAGE);
          continue;
        }
        if (this.replayed && !this.existsElsewhere(columnId)) gone.add(columnId);
        else throw new PosError('NOT_FOUND', UNKNOWN_COLUMN);
      }
      const cards = this.cards(b.project.id, ids);
      if (cards.some((c) => !b.view.typeKeys.includes(c.type_key))) throw new PosError('VALIDATION', NOT_IN_BOARD);
      if (!this.replayed) {
        if (cards.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
        if (cards.some((c) => this.isArchived(c.id))) throw new PosError('VALIDATION', ARCHIVED_CARD);
      }
      this.assertMayWrite(cards, NOT_WRITABLE_MOVE);
      const now = this.s.now();
      const who = this.s.actor.name;
      const changedIds: string[] = [];
      p.cards.forEach((c, i) => {
        if (gone.has(c.columnId)) return;
        const card = cards[i]!;
        const placed = this.s.db.get<{ column_id: string }>('SELECT column_id FROM board_placements WHERE item_id = ? AND view_key = ?', card.id, b.view.key);
        const current = this.s.db.get<{ rank: string | null }>('SELECT rank FROM items WHERE id = ?', card.id);
        if (placed?.column_id === c.columnId && current?.rank === c.rank) return;
        this.upsertPlacement(b.project.id, b.view.key, card.id, c.columnId, now, who);
        // Carte supprimée entre l'origine et le rejeu (le poste d'origine l'a déplacée vivante) : `items.reorder` la refuse ; le rang
        // est posé quand même, en valeur absolue, pour que tous les postes convergent (la carte revient à cette place de la corbeille).
        if (card.deleted_at !== null) this.s.db.run('UPDATE items SET rank = ? WHERE id = ?', c.rank, card.id);
        else this.s.items.reorder({ id: card.id, rank: c.rank });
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
