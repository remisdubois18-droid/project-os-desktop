/**
 * Trier et copier une colonne du tableau Kanban (T6b, T6c ; UC-16, UC-37, UC-42). Deux méthodes d'écriture, chacune une transaction, une
 * ligne de Journal du tableau (genre `board`, rattachée au **projet** : le nom de colonne n'est jamais montré à un compte qui ne lit pas
 * le tableau ; ni titre de carte, ni nombre de cartes).
 *
 * - `sortColumn` : l'écran calcule l'ordre (`board-sort.ts`) et envoie des **rangs absolus** ; le service ne trie jamais, il applique
 *   `items.reorder` carte par carte dans la même transaction (ni `rev`, ni `updated_*` de la carte ne changent). Une liste qui contient une
 *   seule carte invalide est refusée **en entier**, avec une phrase unique qui ne dit pas si la carte existe ailleurs. Le droit d'écrire
 *   chaque carte est décidé à blanc, à l'origine seulement : un poste qui rejoue une opération reçue ne le refait pas.
 * - Règles de rejeu : les gardes de **règle** (projet modifiable, colonne non archivée, carte non supprimée ni archivée, carte dans la
 *   colonne) ne valent qu'à l'origine ; au rejeu restent l'identité et la forme (projet, tableau, type de la carte).
 */
import { PosError } from '../../../core/contracts/errors';
import type { ChangedIds } from '../../../core/contracts/api/boards';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { boardMode, validateColumnLabel } from '../../../core/domain/board';
import { columnCopiedSummary, copyColumnProblem } from '../../../core/domain/board-arrange';
import { COLUMN_ARCHIVED_MESSAGE, COLUMN_UNKNOWN_MESSAGE, intakeColumnId, validateArchiveCards } from '../../../core/domain/board-archive';
import { columnSortedSummary, type SortCriterion } from '../../../core/domain/board-sort';
import type { WorkspaceSession } from '../../workspace/session';
import { decidedForCaller, designatedObject } from '../core/proposals';
import { effectivePlacement } from '../../../core/domain/board-status';
import { statusLayout } from './status-choice';

interface ColumnRow {
  id: string;
  label: string;
  rank: string;
}
interface CardRow {
  id: string;
  project_id: string;
  type_key: string;
  ref: string;
  rank: string | null;
  deleted_at: string | null;
}

/** Phrase unique d'une liste de cartes refusée : elle ne dit pas si la carte existe ailleurs (autre projet, autre colonne, supprimée, archivée). */
export const SORT_STALE_MESSAGE = 'Une carte de la liste n’est plus dans cette colonne : rouvrez le tableau, rien n’a été trié.';
const NOT_WRITABLE_SORT = 'Vous ne pouvez pas modifier toutes les cartes de la colonne : rien n’a été trié.';
const MIXED_MESSAGE = 'Ce tableau mélange des cartes avec et sans statuts : il ne peut pas s’afficher. Corrigez la méthode (menu Méthodes).';

interface Board {
  project: Project;
  def: MethodDefinition;
  view: ViewDef;
}

export class BoardSortCopyService {
  constructor(private readonly s: WorkspaceSession) {}

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  /** Le point (ou l'origine) décide des droits ; un poste qui rejoue une opération reçue ne les refait pas. */
  private get decidesRights(): boolean {
    const info = this.s.callInfo();
    return !(info.replayed && info.replaySource === 'received');
  }

  private board(projectId: string, viewKey: string): Board {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses colonnes ne se trient pas.');
    const def = this.s.projects.methodOf(project);
    const view = def.views.find((v) => v.key === viewKey && v.kind === 'kanban');
    if (!view) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey });
    if (!this.replayed) {
      // Garde de prêt (F3B) et projet modifiable : à l'origine seulement, jamais au rejeu.
      this.s.projects.assertWritable(project);
      if (boardMode(def, view).mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
    }
    return { project, def, view };
  }

  private columns(b: Board): ColumnRow[] {
    return this.s.db.all<ColumnRow>('SELECT id, label, rank FROM board_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key);
  }

  private archivedColumns(b: Board): Set<string> {
    return new Set(this.s.db.all<{ column_id: string }>('SELECT column_id FROM board_archived_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((r) => r.column_id));
  }

  private existsElsewhere(id: string): boolean {
    return this.s.db.get('SELECT 1 AS x FROM board_columns WHERE id = ?', id) !== undefined;
  }

  /** Cartes que le tableau affiche dans la colonne : types de la vue, non supprimées, non archivées, rangées ici ou (sans rangement) dans la colonne des cartes nouvelles. */
  private shownIn(b: Board, columnId: string): Set<string> {
    const columns = this.columns(b);
    const known = new Set(columns.map((c) => c.id));
    const chosen = this.s.db.get<{ column_id: string }>('SELECT column_id FROM board_intake WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key)?.column_id ?? null;
    const intake = intakeColumnId(columns, this.archivedColumns(b), chosen);
    const placed = new Map(this.s.db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((r) => [r.item_id, r.column_id]));
    const gone = new Set(this.s.db.all<{ item_id: string }>('SELECT item_id FROM board_archived_cards WHERE project_id = ?', b.project.id).map((r) => r.item_id));
    // l3-6 (D-293) : en mode « Oui », la colonne affichée suit la règle unique du noyau (la même que l'écran) ; sinon le rangement brut.
    const layout = statusLayout(this.s, b.project, b.view, b.def);
    const out = new Set<string>();
    for (const i of this.s.db.all<{ id: string; type_key: string; state: string | null }>('SELECT id, type_key, state FROM items WHERE project_id = ? AND deleted_at IS NULL', b.project.id)) {
      if (!b.view.typeKeys.includes(i.type_key) || gone.has(i.id)) continue;
      const at = effectivePlacement({ ...layout, raw: placed.get(i.id), state: i.state });
      if ((at !== undefined && known.has(at) ? at : intake) === columnId) out.add(i.id);
    }
    return out;
  }

  /**
   * Trie une colonne : applique les rangs absolus reçus. Rend `{ changedIds }` (les cartes dont le rang a réellement changé), jamais un
   * état du projet. Aucun rang changé : aucune écriture, aucun événement, aucune ligne de Journal.
   */
  sortColumn(p: { projectId: string; viewKey: string; columnId: string; criterion: SortCriterion; cards: { itemId: string; rank: string }[] }): ChangedIds {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey);
      const column = this.columns(b).find((c) => c.id === p.columnId);
      if (!column) {
        // Au rejeu, une colonne déjà retirée par un poste ancien n'est jamais un échec ; une colonne d'un autre projet ou tableau est forgée.
        if (this.replayed && !this.existsElsewhere(p.columnId)) return { changedIds: [] };
        throw new PosError('NOT_FOUND', COLUMN_UNKNOWN_MESSAGE);
      }
      if (!this.replayed && this.archivedColumns(b).has(column.id)) throw new PosError('IMMUTABLE', COLUMN_ARCHIVED_MESSAGE);
      const ids = p.cards.map((c) => c.itemId);
      const problem = validateArchiveCards(ids, 'Aucune carte à trier.');
      if (problem) throw new PosError('VALIDATION', problem);
      const rows = ids.map((id) => this.s.db.get<CardRow>('SELECT id, project_id, type_key, ref, rank, deleted_at FROM items WHERE id = ?', id));
      // Identité et forme (origine et rejeu) : du projet annoncé, de la vue. Une seule carte invalide refuse la liste entière, même phrase.
      if (rows.some((r) => r === undefined || r.project_id !== b.project.id || !b.view.typeKeys.includes(r.type_key))) throw new PosError('VALIDATION', SORT_STALE_MESSAGE);
      const cards = rows as CardRow[];
      if (!this.replayed) {
        const shown = this.shownIn(b, column.id);
        if (cards.some((c) => c.deleted_at !== null || !shown.has(c.id))) throw new PosError('VALIDATION', SORT_STALE_MESSAGE);
      }
      if (this.decidesRights) {
        for (const card of cards) {
          const { target } = designatedObject(this.s, card.id);
          if (!decidedForCaller(this.s, 'update', 'items.reorder', target, 'sort')) throw new PosError('FORBIDDEN', NOT_WRITABLE_SORT);
        }
      }
      const changedIds: string[] = [];
      p.cards.forEach((c, i) => {
        const card = cards[i]!;
        if ((card.rank ?? '') === c.rank) return;
        // Carte supprimée entre l'origine et le rejeu : `items.reorder` la refuse ; le rang est posé quand même, en valeur absolue (convergence).
        if (card.deleted_at !== null) this.s.db.run('UPDATE items SET rank = ? WHERE id = ?', c.rank, card.id);
        else this.s.items.reorder({ id: card.id, rank: c.rank });
        changedIds.push(card.id);
      });
      if (changedIds.length > 0) {
        this.s.record({ projectId: b.project.id, entityKind: 'board', entityId: b.project.id, action: 'board.columnSorted', data: { summary: columnSortedSummary(column.label, p.criterion) } });
      }
      return { changedIds };
    });
  }
  /**
   * Copie une colonne : la colonne **seule** (nom, rang, limite de cartes). Identifiant créé par `newEntityId()` (imposé au rejeu). À
   * l'origine : source du projet et du tableau annoncés, non archivée, plafond de 30 colonnes (archivées comprises), nom valide. La copie n'est
   * ni archivée ni la colonne des cartes nouvelles. Au rejeu : une source d'un autre projet ou tableau est forgée (refusée en entier) ; une
   * source disparue n'empêche pas la colonne de naître (sans limite). Rend `{ id }`, jamais un état du projet.
   */
  copyColumn(p: { projectId: string; viewKey: string; sourceId: string; label: string; rank: string }): { id: string } {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey);
      const columns = this.columns(b);
      const source = columns.find((c) => c.id === p.sourceId);
      if (!source && (!this.replayed || this.existsElsewhere(p.sourceId))) throw new PosError('NOT_FOUND', COLUMN_UNKNOWN_MESSAGE);
      const check = validateColumnLabel(p.label);
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      if (!this.replayed) {
        if (this.archivedColumns(b).has(p.sourceId)) throw new PosError('IMMUTABLE', COLUMN_ARCHIVED_MESSAGE);
        const message = copyColumnProblem(columns.length);
        if (message) throw new PosError('VALIDATION', this.archivedColumns(b).size > 0 && message.includes('au plus') ? `${message} Les colonnes archivées comptent.` : message);
      }
      const now = this.s.now();
      const who = this.s.actor.name;
      const id = this.s.newEntityId();
      this.s.db.run(
        `INSERT INTO board_columns (id, project_id, view_key, label, rank, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, b.project.id, b.view.key, check.label, p.rank, now, who, now, who,
      );
      const limit = source ? this.s.db.get<{ max_cards: number }>('SELECT max_cards FROM board_limits WHERE project_id = ? AND view_key = ? AND column_key = ?', b.project.id, b.view.key, source.id) : undefined;
      if (limit) {
        this.s.db.run(
          `INSERT INTO board_limits (project_id, view_key, column_key, max_cards, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          b.project.id, b.view.key, id, Number(limit.max_cards), now, who, now, who,
        );
      }
      this.s.record({ projectId: b.project.id, entityKind: 'board', entityId: b.project.id, action: 'board.columnCopied', data: { summary: columnCopiedSummary(source?.label ?? check.label, check.label) } });
      return { id };
    });
  }
}
