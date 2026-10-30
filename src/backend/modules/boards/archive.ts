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
import type { BoardArchiveState, BoardArchivedCardRecord } from '../../../core/contracts/api/boards';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { boardMode } from '../../../core/domain/board';
import { cardArchivedSummary, cardRestoredSummary, RESTORE_EMPTY_MESSAGE, validateArchiveCards } from '../../../core/domain/board-archive';
import type { WorkspaceSession } from '../../workspace/session';
import { decidedForCaller, designatedObject } from '../core/proposals';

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
const UNKNOWN_COLUMN = 'Cette colonne n’existe plus : rouvrez le tableau et recommencez.';
const NOT_WRITABLE = 'Vous ne pouvez pas modifier toutes les cartes de la liste : aucune n’a été archivée.';
const NOT_WRITABLE_RESTORE = 'Vous ne pouvez pas modifier toutes les cartes de la liste : aucune n’a été restaurée.';
const MIXED_MESSAGE = 'Ce tableau mélange des cartes avec et sans étapes : il ne peut pas s’afficher. Corrigez la méthode (menu Méthodes).';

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
    return { projectId: project.id, viewKey: view?.key ?? null, cards };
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
      const problem = validateArchiveCards(p.itemIds);
      if (problem) throw new PosError('VALIDATION', problem);
      const cards = this.cards(b.project.id, p.itemIds);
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
      return this.state(b.project, b.view, b.def);
    });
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
