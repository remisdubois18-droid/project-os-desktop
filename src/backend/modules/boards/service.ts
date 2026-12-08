/**
 * Service des colonnes du tableau Kanban (D1B, UC-16, UC-37, UC-42). Toute écriture : transaction, une ligne au Journal par
 * geste (genre `board`, résumé en français dans `data.summary`, aucun champ technique), identifiants de colonne créés par
 * `session.newEntityId()` (imposés au rejeu).
 *
 * Règles de rejeu : les gardes de **règle** (mode du tableau, bornes, première colonne, projet modifiable, étape connue) ne
 * s'appliquent qu'à l'origine ; une opération reçue déjà acceptée n'est jamais refusée pour une règle. Au rejeu, ne restent
 * que les gardes d'existence qui protègent les données (colonne introuvable pour un placement ou un renommage). Rien n'est
 * calculé d'après l'état du poste qui rejoue : rang, colonne, nom et masquage sont des valeurs absolues reçues.
 */
import { PosError } from '../../../core/contracts/errors';
import type { BoardColumnRecord, BoardDisplayRecord, BoardDoneState, BoardLimitRecord, BoardPlacementRecord, BoardState } from '../../../core/contracts/api/boards';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import {
  boardMode,
  compareFreeColumns,
  startColumns,
  validateColumnLabel,
  validateNewColumns,
  type BoardModeInfo,
  type DisplaySetting,
  type FreeColumn,
} from '../../../core/domain/board';
import { limitClearedSummary, limitProblem, limitSetSummary } from '../../../core/domain/board-limits';
import { cardHasDoneBox, DONE_DELETED, DONE_NOT_ON_BOARD, DONE_ON_STEPS, doneSummary } from '../../../core/domain/board-done';
import { findType } from '../../../core/domain/method-model';
import type { WorkspaceSession } from '../../workspace/session';
import { startColumnId } from './migrations';
import { statusLayout } from './status-choice';

/** Date et auteur des colonnes de départ : copie des constantes de la migration `boards.0004` (figée, non modifiée), pour que le crochet et la migration écrivent les mêmes lignes. */
const START_AT = '2026-10-29T00:00:00.000Z';
const START_BY = 'système';

interface ColumnRow {
  id: string;
  project_id: string;
  view_key: string;
  label: string;
  rank: string;
}
interface PlacementRow {
  item_id: string;
  column_id: string;
}
interface DisplayRow {
  state_key: string;
  label: string | null;
  hidden: number;
  rank: string | null;
  merged_into: string | null;
}

interface LimitRow {
  column_key: string;
  max_cards: number;
}

interface Board {
  project: Project;
  def: MethodDefinition;
  view: ViewDef;
  info: BoardModeInfo;
}

const MIXED_MESSAGE = 'Ce tableau mélange des cartes avec et sans statuts : il ne peut pas s’afficher. Corrigez la méthode (menu Méthodes).';
const DISPLAY_GONE = 'Les colonnes de ce tableau sont à vous : masquer et regrouper n’existent plus, retirez ou déplacez la colonne.';
const UNKNOWN_COLUMN = 'Cette colonne n’existe plus : rouvrez la fenêtre et recommencez.';
const REMOVE_GONE = 'Retirer une colonne n’existe plus : archivez-la depuis le menu de la colonne, vous pourrez la restaurer.';
const COLUMN_ARCHIVED = 'Cette colonne est archivée : restaurez-la d’abord.';
const PROVISIONAL_LIMIT = 'Créez d’abord une colonne : une limite se règle sur une colonne du tableau.';

/** « « A » », « « A » et « B » », « « A », « B » et « C » ». */
const quoted = (labels: readonly string[]): string => {
  const q = labels.map((l) => `« ${l} »`);
  return q.length <= 1 ? (q[0] ?? '') : `${q.slice(0, -1).join(', ')} et ${q[q.length - 1]}`;
};

const toFree = (r: ColumnRow): FreeColumn => ({ id: r.id, label: r.label, rank: r.rank });
const toSetting = (r: DisplayRow): DisplaySetting => ({ stateKey: r.state_key, label: r.label, hidden: Number(r.hidden) === 1, rank: r.rank, mergedInto: r.merged_into });

export class BoardService {
  constructor(private readonly s: WorkspaceSession) {}

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  /** Tableau (projet, vue Kanban) et son mode, lus dans la méthode épinglée du projet. `write` : projet modifiable (à l'origine). */
  private board(projectId: string, viewKey: string, write: boolean): Board {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses colonnes ne se règlent pas.');
    const def = this.s.projects.methodOf(project);
    const view = def.views.find((v) => v.key === viewKey && v.kind === 'kanban');
    if (!view) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey });
    if (write && !this.replayed) this.s.projects.assertWritable(project);
    return { project, def, view, info: boardMode(def, view) };
  }

  private columnRows(projectId: string, viewKey: string): ColumnRow[] {
    return this.s.db.all<ColumnRow>('SELECT id, project_id, view_key, label, rank FROM board_columns WHERE project_id = ? AND view_key = ?', projectId, viewKey);
  }

  private settings(projectId: string, viewKey: string): DisplaySetting[] {
    return this.s.db.all<DisplayRow>('SELECT state_key, label, hidden, rank, merged_into FROM board_display WHERE project_id = ? AND view_key = ? ORDER BY state_key', projectId, viewKey).map(toSetting);
  }

  /** Colonne du projet annoncé : un identifiant d'un autre projet est introuvable (rien n'est écrit). */
  private column(projectId: string, id: string): ColumnRow {
    const row = this.s.db.get<ColumnRow>('SELECT id, project_id, view_key, label, rank FROM board_columns WHERE id = ? AND project_id = ?', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN, { id });
    return row;
  }

  /**
   * État à jour d'un tableau. K-LIBRE : les colonnes sont libres sur tous les projets ; `mode` est toujours `free` et `display`
   * toujours vide (les réglages d'affichage de l'ancien mode fixe restent stockés, sans effet). Un tableau qui mélange des
   * cartes avec et sans statuts n'a pas de colonnes (refus pour tous).
   */
  private state(b: Board): BoardState {
    const base = { projectId: b.project.id, viewKey: b.view.key };
    if (b.info.mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
    const columns: BoardColumnRecord[] = this.columnRows(b.project.id, b.view.key).map(toFree).sort(compareFreeColumns);
    const placements: BoardPlacementRecord[] = this.s.db
      .all<PlacementRow>('SELECT item_id, column_id FROM board_placements WHERE project_id = ? AND view_key = ? ORDER BY item_id', b.project.id, b.view.key)
      .map((r) => ({ itemId: r.item_id, columnId: r.column_id }));
    // l3-6 (D-293) : choix du projet et colonnes-statuts, seulement pour un tableau à statuts communs.
    const status = b.info.mode === 'fixed' ? statusLayout(this.s, b.project, b.view, b.def) : null;
    const follow = status ? { statusChoice: status.choice, statusColumns: status.all } : {};
    return { ...base, mode: 'free', columns, placements, display: [], limits: this.limits(b, columns.map((c) => c.id)), ...follow };
  }

  /** Limites des colonnes du tableau seulement : celles des anciennes clés d'étape restent stockées, ignorées. `keys` : les colonnes. */
  private limits(b: Board, keys: readonly string[]): BoardLimitRecord[] {
    return this.s.db
      .all<LimitRow>('SELECT column_key, max_cards FROM board_limits WHERE project_id = ? AND view_key = ? ORDER BY column_key', b.project.id, b.view.key)
      .filter((r) => keys.includes(r.column_key))
      .map((r) => ({ columnKey: r.column_key, limit: Number(r.max_cards) }));
  }

  /** T4b : une colonne archivée ne se renomme, ne se déplace, ne reçoit ni carte ni limite (restaurez-la d'abord) ; à l'origine seulement. */
  private assertNotArchived(columnId: string): void {
    if (!this.replayed && this.s.db.get('SELECT 1 AS x FROM board_archived_columns WHERE column_id = ?', columnId)) throw new PosError('IMMUTABLE', COLUMN_ARCHIVED);
  }

  /** Un tableau qui mélange des cartes avec et sans statuts n'a pas de colonnes (refus pour tous) ; tous les autres sont libres. */
  private requireBoard(b: Board): void {
    if (b.info.mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
  }

  private record(b: Board, entityId: string, action: string, summary: string, extra: Record<string, unknown> = {}): void {
    this.s.record({ projectId: b.project.id, entityKind: 'board', entityId, action: `board.${action}`, data: { summary, ...extra } });
  }

  /* ------------------------------------------------------------------------------------------------ Lecture */

  get(projectId: string, viewKey: string): BoardState {
    return this.state(this.board(projectId, viewKey, false));
  }

  /* --------------------------------------------------------------------------------------- Colonnes libres */

  private insertColumn(b: Pick<Board, 'project' | 'view'>, label: string, rank: string, now: string, who: string, fixedId?: string): string {
    const id = fixedId ?? this.s.newEntityId();
    this.s.db.run(
      `INSERT INTO board_columns (id, project_id, view_key, label, rank, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, b.project.id, b.view.key, label, rank, now, who, now, who,
    );
    return id;
  }

  /**
   * Colonnes de départ d'un projet neuf (K-LIBRE, crochet de création de projet) : pour chaque vue Kanban dont tous les types
   * ont le même flux non vide, une colonne par étape, aux noms de la méthode. Ni placement, ni événement : les cartes sans
   * ligne sont dans la première colonne. **Identifiants calculés** (`startColumnId`, ceux de la migration `boards.0004`), jamais
   * tirés : un poste pas encore à jour, migré ensuite, retrouve les mêmes lignes, et l'opération `projects.create` ne consomme
   * aucun identifiant de plus (décision A d'ORCH sur la demande 11).
   */
  createStartColumns(project: Project): void {
    const def = this.s.projects.methodOf(project);
    // Mêmes date et auteur constants que la migration `boards.0004` : le crochet tourne aussi au rejeu, et chaque poste qui
    // rejoue la même création de projet doit écrire exactement les mêmes lignes (empreinte de réplication), à l'identique
    // d'un poste migré séparément.
    const now = START_AT;
    const who = START_BY;
    for (const view of def.views) {
      if (view.kind !== 'kanban') continue;
      const info = boardMode(def, view);
      if (info.mode !== 'fixed') continue;
      for (const column of startColumns(info.workflow, [])) this.insertColumn({ project, view }, column.label, column.rank, now, who, startColumnId(project.id, view.key, column.key));
    }
  }

  createColumn(p: { projectId: string; viewKey: string; label: string; rank: string }): BoardState {
    return this.createColumns({ projectId: p.projectId, viewKey: p.viewKey, columns: [{ label: p.label, rank: p.rank }] });
  }

  /** Une seule transaction, une seule ligne au Journal : tout ou rien. */
  createColumns(p: { projectId: string; viewKey: string; columns: { label: string; rank: string }[] }): BoardState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      const labels: string[] = [];
      for (const c of p.columns) {
        const check = validateColumnLabel(c.label);
        if (!check.ok) throw new PosError('VALIDATION', check.message);
        labels.push(check.label);
      }
      if (!this.replayed) {
        this.requireBoard(b);
        const message = validateNewColumns(this.columnRows(b.project.id, b.view.key).length, p.columns.length);
        if (message) {
          // Les colonnes archivées comptent dans le plafond : la phrase le dit quand il y en a.
          const archived = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_archived_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key)?.n ?? 0;
          throw new PosError('VALIDATION', archived > 0 && message.includes('au plus') ? `${message} Les colonnes archivées comptent.` : message);
        }
      }
      const now = this.s.now();
      const who = this.s.actor.name;
      p.columns.forEach((c, i) => this.insertColumn(b, labels[i]!, c.rank, now, who));
      this.record(b, b.project.id, p.columns.length === 1 ? 'columnAdded' : 'columnsAdded', `${p.columns.length === 1 ? 'Colonne' : 'Colonnes'} ${quoted(labels)} ${p.columns.length === 1 ? 'ajoutée' : 'ajoutées'}`);
      return this.state(b);
    });
  }

  updateColumn(p: { projectId: string; id: string; label?: string | undefined; rank?: string | undefined }): BoardState {
    return this.s.tx(() => {
      const row = this.column(p.projectId, p.id);
      const b = this.board(row.project_id, row.view_key, true);
      this.assertNotArchived(row.id);
      let label = row.label;
      if (p.label !== undefined) {
        const check = validateColumnLabel(p.label);
        if (!check.ok) throw new PosError('VALIDATION', check.message);
        label = check.label;
      }
      const rank = p.rank ?? row.rank;
      const renamed = label !== row.label;
      const moved = rank !== row.rank;
      if (!renamed && !moved) return this.state(b);
      this.s.db.run('UPDATE board_columns SET label = ?, rank = ?, updated_at = ?, updated_by = ? WHERE id = ?', label, rank, this.s.now(), this.s.actor.name, row.id);
      const summary = renamed ? `Colonne « ${row.label} » renommée « ${label} »${moved ? ' et déplacée' : ''}` : `Colonne « ${label} » déplacée`;
      this.record(b, b.project.id, renamed ? 'columnRenamed' : 'columnMoved', summary);
      return this.state(b);
    });
  }

  /**
   * Retire une colonne libre — **refusé à l'origine** depuis T4b (D-87 : plus aucune suppression définitive ; « Archiver la colonne »
   * la remplace, restaurable), sur le précédent de `board.setDisplay`. L'opération reste au contrat **pour le rejeu d'un poste
   * ancien** : la liste reçue est appliquée telle quelle, la colonne est supprimée si elle existe encore, et toute ligne de
   * placement du tableau dont la colonne n'existe plus est supprimée (aucune ligne orpheline : la carte se lit dans la première
   * colonne). Sa limite, sa ligne d'archive de colonne disparaissent avec elle (sinon le fichier que le projet fabrique serait refusé).
   */
  removeColumn(p: { projectId: string; viewKey: string; id: string; destinationId?: string | undefined; cardIds: string[] }): BoardState {
    return this.s.tx(() => {
      const replayed = this.replayed;
      if (!replayed) throw new PosError('VALIDATION', REMOVE_GONE);
      const b = this.board(p.projectId, p.viewKey, true);
      // Colonne du projet et du tableau annoncés : l'identifiant d'un autre projet est introuvable (rien n'est écrit).
      const existing = this.s.db.get<ColumnRow>('SELECT id, project_id, view_key, label, rank FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', p.id, p.projectId, p.viewKey);
      const destination = p.destinationId ?? null;
      const now = this.s.now();
      const who = this.s.actor.name;
      // L'opération vient d'un autre poste : seules les cartes de ce projet vont dans une colonne de ce tableau
      // (les autres sont ignorées, jamais déplacées ni placées au nom de ce projet).
      const cardIds = this.ownCards(b.project.id, p.cardIds);
      const target = destination !== null && this.columnRows(b.project.id, b.view.key).some((c) => c.id === destination) ? destination : null;
      if (target !== null) {
        for (const itemId of cardIds) this.upsertPlacement(b.project.id, b.view.key, itemId, target, now, who);
      }
      if (existing) this.s.db.run('DELETE FROM board_columns WHERE id = ?', existing.id);
      // La limite et l'archive d'une colonne retirée disparaissent avec elle (par l'identifiant de la colonne retirée).
      this.s.db.run('DELETE FROM board_limits WHERE project_id = ? AND view_key = ? AND column_key = ?', b.project.id, b.view.key, p.id);
      this.s.db.run('DELETE FROM board_archived_columns WHERE project_id = ? AND view_key = ? AND column_id = ?', b.project.id, b.view.key, p.id);
      this.s.db.run('DELETE FROM board_intake WHERE project_id = ? AND view_key = ? AND column_id = ?', b.project.id, b.view.key, p.id);
      this.s.db.run(
        `DELETE FROM board_placements WHERE project_id = ? AND view_key = ? AND column_id NOT IN (SELECT id FROM board_columns WHERE project_id = ? AND view_key = ?)`,
        b.project.id, b.view.key, b.project.id, b.view.key,
      );
      if (existing) {
        const targetLabel = target === null ? null : this.s.db.get<{ label: string }>('SELECT label FROM board_columns WHERE id = ?', target)?.label ?? null;
        const moved = cardIds.length > 0 && targetLabel !== null ? `${cardIds.length === 1 ? ' ; sa carte est' : ' ; ses cartes sont'} dans « ${targetLabel} »` : '';
        this.record(b, b.project.id, 'columnRemoved', `Colonne « ${existing.label} » retirée${moved}`);
      }
      return this.state(b);
    });
  }

  /** Cartes (supprimées comprises) de ce projet parmi les identifiants reçus. */
  private ownCards(projectId: string, ids: readonly string[]): string[] {
    return [...new Set(ids)].filter((id) => this.s.db.get<{ id: string }>('SELECT id FROM items WHERE id = ? AND project_id = ?', id, projectId) !== undefined);
  }

  private upsertPlacement(projectId: string, viewKey: string, itemId: string, columnId: string, now: string, who: string): void {
    this.s.db.run(
      `INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (item_id, view_key) DO UPDATE SET project_id = excluded.project_id, column_id = excluded.column_id, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      itemId, viewKey, projectId, columnId, now, who, now, who,
    );
  }

  /* ----------------------------------------------------------------------------------- Ranger une carte */

  /**
   * Place une carte dans une colonne du tableau, et à `rank` si l'écran en envoie un (appel du service de D1A dans la même
   * transaction : ni `rev`, ni `updated_*` de la carte ne changent). **Ne touche jamais `state`** (D-66) : une carte d'un type à
   * étapes peut être rangée dans n'importe quelle colonne, son étape se change par `items.transition` et ses règles, jamais ici.
   */
  placeCard(p: { itemId: string; viewKey: string; columnId: string; rank?: string | undefined }): BoardState {
    return this.s.tx(() => {
      const item = this.s.items.get(p.itemId);
      const b = this.board(item.projectId, p.viewKey, true);
      if (!this.replayed) {
        if (item.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé : restaurez-le avant de le placer.');
        this.requireBoard(b);
        if (!b.view.typeKeys.includes(item.typeKey)) throw new PosError('VALIDATION', 'Cette carte n’est pas dans ce tableau.');
        // T4a : une carte archivée ne se range plus (restaurez-la d'abord). Au rejeu l'opération est appliquée : le rang et le
        // rangement sont écrits, la carte reste archivée (la ligne d'archive n'est pas touchée).
        if (this.s.db.get('SELECT 1 AS x FROM board_archived_cards WHERE item_id = ?', item.id)) throw new PosError('IMMUTABLE', 'Cette carte est archivée : restaurez-la d’abord.');
      }
      const column = this.s.db.get<ColumnRow>('SELECT id, project_id, view_key, label, rank FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', p.columnId, item.projectId, p.viewKey);
      if (!column) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN, { id: p.columnId });
      this.assertNotArchived(column.id);
      const placed = this.s.db.get<PlacementRow>('SELECT item_id, column_id FROM board_placements WHERE item_id = ? AND view_key = ?', item.id, p.viewKey);
      if (placed?.column_id !== column.id) {
        this.upsertPlacement(item.projectId, p.viewKey, item.id, column.id, this.s.now(), this.s.actor.name);
        this.record(b, item.id, 'cardPlaced', `${item.ref} placée dans « ${column.label} »`, { ref: item.ref, title: item.title });
      }
      if (p.rank !== undefined) this.s.items.reorder({ id: item.id, rank: p.rank });
      return this.state(b);
    });
  }

  /* ---------------------------------------------------- Réglage d'affichage (ancien mode fixe : sans effet, K-LIBRE) */

  setDisplay(p: { projectId: string; viewKey: string; stateKey: string; label?: string | null | undefined; hidden?: boolean | undefined; rank?: string | null | undefined; mergedInto?: string | null | undefined }): BoardState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      if (b.info.mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
      // K-LIBRE : masquer et regrouper n'existent plus. À l'origine, refus ; au rejeu (un poste ancien peut encore l'envoyer), la
      // ligne est stockée sans effet et aucune ligne n'est écrite au Journal.
      if (!this.replayed) throw new PosError('VALIDATION', DISPLAY_GONE);
      const all = this.settings(b.project.id, b.view.key);
      const cur: DisplaySetting = all.find((x) => x.stateKey === p.stateKey) ?? { stateKey: p.stateKey, label: null, hidden: false, rank: null, mergedInto: null };
      const typed = p.label === undefined ? undefined : p.label === null ? '' : p.label.trim();
      const next: DisplaySetting = {
        stateKey: p.stateKey,
        label: typed === undefined ? cur.label : typed === '' ? null : typed,
        hidden: p.hidden ?? cur.hidden,
        rank: p.rank === undefined ? cur.rank : p.rank,
        mergedInto: p.mergedInto === undefined ? cur.mergedInto : p.mergedInto,
      };
      if (next.label !== null) {
        const check = validateColumnLabel(next.label);
        if (!check.ok) throw new PosError('VALIDATION', check.message);
      }
      if (next.label === cur.label && next.hidden === cur.hidden && next.rank === cur.rank && next.mergedInto === cur.mergedInto) return this.state(b);
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO board_display (project_id, view_key, state_key, label, hidden, rank, merged_into, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (project_id, view_key, state_key) DO UPDATE SET label = excluded.label, hidden = excluded.hidden, rank = excluded.rank, merged_into = excluded.merged_into, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        b.project.id, b.view.key, p.stateKey, next.label, next.hidden ? 1 : 0, next.rank, next.mergedInto, now, who, now, who,
      );
      return this.state(b);
    });
  }

  /** Au rejeu seulement : retire les réglages stockés de ce tableau (ceux des autres tableaux et projets restent). */
  resetDisplay(p: { projectId: string; viewKey: string }): BoardState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      if (b.info.mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
      if (!this.replayed) throw new PosError('VALIDATION', DISPLAY_GONE);
      this.s.db.run('DELETE FROM board_display WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key);
      return this.state(b);
    });
  }

  /* ---------------------------------------------------------------------------------------- Limite de cartes (D2a) */

  /**
   * Règle (`limit`) ou retire (`null`) la limite de cartes d'une colonne. Une limite signale, elle ne bloque jamais : aucun
   * autre service ne la lit. **À l'origine** : identifiant d'une colonne du tableau, projet modifiable, valeur de 1 à 999.
   * **Au rejeu** : la colonne doit exister pour qu'une limite naisse (aucune ligne orpheline). Même valeur : aucune écriture,
   * aucun événement. L'ancienne et la nouvelle valeur sont écrites dans la phrase du Journal.
   */
  setLimit(p: { projectId: string; viewKey: string; columnKey: string; limit: number | null }): BoardState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      if (b.info.mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
      const origin = !this.replayed;
      if (p.limit !== null) {
        const problem = limitProblem(p.limit);
        if (problem) throw new PosError('VALIDATION', problem);
      }
      // K-LIBRE : une colonne du tableau se désigne par son identifiant, sur tous les tableaux (la clé d'une étape de la méthode n'est
      // plus une colonne). Une limite ne naît jamais sur une colonne introuvable (à l'origine comme au rejeu : aucune ligne
      // orpheline, la colonne a pu être retirée) ; à l'origine, une colonne inconnue est toujours refusée ; au rejeu, retirer la
      // limite d'une colonne déjà retirée reste sans effet.
      const column = this.s.db.get<ColumnRow>('SELECT id, project_id, view_key, label, rank FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', p.columnKey, b.project.id, b.view.key);
      if (!column) {
        if (origin && p.columnKey === '') throw new PosError('VALIDATION', PROVISIONAL_LIMIT);
        if (origin || p.limit !== null) throw new PosError('NOT_FOUND', UNKNOWN_COLUMN, { id: p.columnKey });
      }
      if (column) this.assertNotArchived(column.id);
      const name = column?.label ?? p.columnKey;
      const current = this.s.db.get<LimitRow>('SELECT column_key, max_cards FROM board_limits WHERE project_id = ? AND view_key = ? AND column_key = ?', b.project.id, b.view.key, p.columnKey);
      const before = current ? Number(current.max_cards) : null;
      if (before === p.limit) return this.state(b);
      if (p.limit === null) {
        this.s.db.run('DELETE FROM board_limits WHERE project_id = ? AND view_key = ? AND column_key = ?', b.project.id, b.view.key, p.columnKey);
        this.record(b, b.project.id, 'limitCleared', limitClearedSummary(name, before!));
      } else {
        const now = this.s.now();
        const who = this.s.actor.name;
        this.s.db.run(
          `INSERT INTO board_limits (project_id, view_key, column_key, max_cards, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (project_id, view_key, column_key) DO UPDATE SET max_cards = excluded.max_cards, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          b.project.id, b.view.key, p.columnKey, p.limit, now, who, now, who,
        );
        this.record(b, b.project.id, 'limitSet', limitSetSummary(name, before, p.limit));
      }
      return this.state(b);
    });
  }

  /* ------------------------------------------------------------------------------- Case « Terminé » (D3, D-66) */

  /** Cartes cochées du projet, jointes à `items` : une ligne forgée (carte inconnue ou d'un autre projet) n'est jamais rendue. */
  getDone(projectId: string): BoardDoneState {
    const project = this.s.projects.get(projectId);
    const done = this.s.db
      .all<{ item_id: string; created_at: string }>(
        `SELECT d.item_id, d.created_at FROM board_done d JOIN items i ON i.id = d.item_id WHERE d.project_id = ? AND i.project_id = ? ORDER BY d.item_id`,
        project.id, project.id,
      )
      .map((r) => ({ itemId: r.item_id, doneAt: r.created_at }));
    return { projectId: project.id, done };
  }

  /**
   * Coche (`done`) ou décoche la case « Terminé » d'une carte : un repère du tableau, **valeur absolue**, qui ne touche ni la
   * carte (ni `rev`, ni `updated_*`), ni son étape, ni aucun calcul du projet. La ligne porte le projet **de la carte**, jamais un
   * paramètre. Même valeur : aucune écriture, aucun événement. **À l'origine** : copie partielle refusée, projet modifiable, carte
   * non supprimée, type sans étapes présent dans une vue Kanban. **Au rejeu** (règles à l'origine seulement, en-tête) ne restent
   * que la copie partielle et l'existence de la carte.
   */
  setDone(p: { itemId: string; done: boolean }): BoardDoneState {
    return this.s.tx(() => {
      const item = this.s.items.get(p.itemId);
      const project = this.s.projects.get(item.projectId);
      if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses cartes ne se marquent pas.');
      if (!this.replayed) {
        this.s.projects.assertWritable(project);
        if (item.deletedAt) throw new PosError('IMMUTABLE', DONE_DELETED);
        const def = this.s.projects.methodOf(project);
        if (findType(def, item.typeKey)?.workflow) throw new PosError('VALIDATION', DONE_ON_STEPS);
        if (!cardHasDoneBox(def, item.typeKey)) throw new PosError('VALIDATION', DONE_NOT_ON_BOARD);
      }
      const current = this.s.db.get<{ item_id: string }>('SELECT item_id FROM board_done WHERE item_id = ?', item.id);
      if ((current !== undefined) !== p.done) {
        if (p.done) {
          this.s.db.run('INSERT INTO board_done (item_id, project_id, created_at, created_by) VALUES (?, ?, ?, ?)', item.id, item.projectId, this.s.now(), this.s.actor.name);
        } else {
          this.s.db.run('DELETE FROM board_done WHERE item_id = ?', item.id);
        }
        this.s.record({ projectId: item.projectId, entityKind: 'board', entityId: item.id, action: p.done ? 'board.doneChecked' : 'board.doneUnchecked', data: { summary: doneSummary(item.ref, p.done), ref: item.ref } });
      }
      return this.getDone(item.projectId);
    });
  }
}
