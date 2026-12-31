/**
 * Service des colonnes du tableau Kanban (D1B, UC-16, UC-37, UC-42). Toute écriture : transaction, une ligne au Journal par
 * geste (genre `board`, résumé en français dans `data.summary`, aucun champ technique), identifiants de colonne créés par
 * `session.newEntityId()`. Gardes : mode du tableau, bornes, première colonne, projet modifiable, étape connue, colonne existante.
 */
import { PosError } from '../../../core/contracts/errors';
import type { BoardColumnRecord, BoardDoneState, BoardLimitRecord, BoardPlacementRecord, BoardState } from '../../../core/contracts/api/boards';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import {
  boardMode,
  compareFreeColumns,
  missingStatusColumns,
  validateColumnLabel,
  BOARD_MAX_COLUMNS,
  validateNewColumns,
  type BoardModeInfo,
  type FreeColumn,
} from '../../../core/domain/board';
import { intakeColumnId } from '../../../core/domain/board-archive';
import { followsStatusOf } from '../../../core/domain/board-status';
import { limitUnderMin } from '../../../core/domain/board-look';
import { limitClearedSummary, limitProblem, limitSetSummary } from '../../../core/domain/board-limits';
import { cardHasDoneBox, DONE_DELETED, DONE_NOT_ON_BOARD, DONE_ON_STEPS, doneSummary } from '../../../core/domain/board-done';
import { findType } from '../../../core/domain/method-model';
import { rankBetween } from '../../../core/domain/rank';
import { foldText } from '../../../core/domain/text';
import type { WorkspaceSession } from '../../workspace/session';
import { startColumnId } from './migrations';
import { readStatusChoice, statusLayout } from './status-choice';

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
const NO_SHARED_STATUS = 'Les cartes de ce tableau n’ont pas de statuts communs : ajoutez vos colonnes une à une.';
const DISPLAY_GONE = 'Les colonnes de ce tableau sont à vous : masquer et regrouper n’existent plus, retirez ou déplacez la colonne.';
const UNKNOWN_COLUMN = 'Cette colonne n’existe plus : rouvrez la fenêtre et recommencez.';
const REMOVE_GONE = 'Retirer une colonne n’existe plus : archivez-la depuis le menu de la colonne, vous pourrez la restaurer.';
const COLUMN_ARCHIVED = 'Cette colonne est archivée : restaurez-la d’abord.';
const PROVISIONAL_LIMIT = 'Créez d’abord une colonne : une limite se règle sur une colonne du tableau.';

/** « « A » », « « A » et « B » », « « A », « B » et « C » ». */
export const quoted = (labels: readonly string[]): string => {
  const q = labels.map((l) => `« ${l} »`);
  return q.length <= 1 ? (q[0] ?? '') : `${q.slice(0, -1).join(', ')} et ${q[q.length - 1]}`;
};

const toFree = (r: ColumnRow): FreeColumn => ({ id: r.id, label: r.label, rank: r.rank });

export class BoardService {
  constructor(private readonly s: WorkspaceSession) {}

  /** Tableau (projet, vue Kanban) et son mode, lus dans la méthode épinglée du projet. `write` : projet modifiable. */
  private board(projectId: string, viewKey: string, write: boolean): Board {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses colonnes ne se règlent pas.');
    const def = this.s.projects.boardMethodOf(project);
    const view = def.views.find((v) => v.key === viewKey && v.kind === 'kanban');
    if (!view) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey });
    if (write) this.s.projects.assertWritable(project);
    return { project, def, view, info: boardMode(def, view) };
  }

  private columnRows(projectId: string, viewKey: string): ColumnRow[] {
    return this.s.db.all<ColumnRow>('SELECT id, project_id, view_key, label, rank FROM board_columns WHERE project_id = ? AND view_key = ?', projectId, viewKey);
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
    return { ...base, mode: 'free', columns, placements, display: [], limits: this.limits(b, columns.map((c) => c.id), status?.all ?? []), ...follow };
  }

  /**
   * Limites des colonnes du tableau seulement : celles des anciennes clés d'étape restent stockées, ignorées. `keys` : les colonnes. La colonne
   * d'un statut qui prend sa limite dans la fiche du projet (D-1497) la montre tant qu'aucune n'est écrite sur la colonne.
   */
  private limits(b: Board, keys: readonly string[], statusColumns: readonly { columnId: string; stateKey: string }[]): BoardLimitRecord[] {
    const own: BoardLimitRecord[] = this.s.db
      .all<LimitRow>('SELECT column_key, max_cards FROM board_limits WHERE project_id = ? AND view_key = ? ORDER BY column_key', b.project.id, b.view.key)
      .filter((r) => keys.includes(r.column_key))
      .map((r) => ({ columnKey: r.column_key, limit: Number(r.max_cards) }));
    const states = b.info.mode === 'fixed' ? b.info.workflow.states : [];
    const fromSheet = statusColumns.flatMap(({ columnId, stateKey }): BoardLimitRecord[] => {
      const field = b.def.projectFields.find((f) => f.key === states.find((s) => s.key === stateKey)?.limitField);
      const limit = field && b.project.fields[field.key];
      return field && keys.includes(columnId) && limitProblem(limit) === null && !own.some((l) => l.columnKey === columnId) ? [{ columnKey: columnId, limit: limit as number, fromProject: field.label }] : [];
    });
    return [...own, ...fromSheet].sort((x, y) => (x.columnKey < y.columnKey ? -1 : 1));
  }

  /** T4b : une colonne archivée ne se renomme, ne se déplace, ne reçoit ni carte ni limite (restaurez-la d'abord). */
  private assertNotArchived(columnId: string): void {
    if (this.s.db.get('SELECT 1 AS x FROM board_archived_columns WHERE column_id = ?', columnId)) throw new PosError('IMMUTABLE', COLUMN_ARCHIVED);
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
    for (const view of def.views) if (view.kind === 'kanban') this.addStatusColumns(project, def, view, now, who);
  }

  /** Colonnes liées aux statuts communs du tableau : ajoute celles qui manquent et les rend ; rien pour un tableau sans statuts communs. */
  addStatusColumns(project: Project, def: MethodDefinition, view: ViewDef, now: string, who: string): FreeColumn[] {
    const info = boardMode(def, view);
    if (info.mode !== 'fixed') return [];
    const existing = this.columnRows(project.id, view.key).map(toFree);
    const added = missingStatusColumns(info.workflow, existing, (k) => startColumnId(project.id, view.key, k), this.receivesUnplaced(project.id, view.key, existing));
    for (const column of added) this.insertColumn({ project, view }, column.label, column.rank, now, who, column.id);
    return added;
  }

  /** En « Non », sans colonne choisie, la première colonne montre les cartes sans rangement : aucune ne doit se mettre devant. */
  private receivesUnplaced(projectId: string, viewKey: string, columns: readonly FreeColumn[]): string | null {
    if (columns.length === 0 || followsStatusOf(readStatusChoice(this.s, projectId))) return null;
    const archived = this.s.db.all<{ column_id: string }>('SELECT column_id FROM board_archived_columns WHERE project_id = ? AND view_key = ?', projectId, viewKey);
    return intakeColumnId(columns, new Set(archived.map((r) => r.column_id)), null);
  }

  /** « Commencer avec les statuts de la méthode » (studio-1) : des colonnes liées aux statuts, jamais des colonnes libres. */
  createStatusColumns(p: { projectId: string; viewKey: string }): BoardState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      if (b.info.mode !== 'fixed') throw new PosError('VALIDATION', NO_SHARED_STATUS);
      const labels = this.addStatusColumns(b.project, b.def, b.view, this.s.now(), this.s.actor.name).map((c) => c.label);
      if (labels.length > 0) this.recordAdded(b, labels);
      return this.state(b);
    });
  }

  private recordAdded(b: Board, labels: readonly string[]): void {
    this.record(b, b.project.id, labels.length === 1 ? 'columnAdded' : 'columnsAdded', `${labels.length === 1 ? 'Colonne' : 'Colonnes'} ${quoted(labels)} ${labels.length === 1 ? 'ajoutée' : 'ajoutées'}`);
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
      this.requireBoard(b);
      const message = validateNewColumns(this.columnRows(b.project.id, b.view.key).length, p.columns.length);
      if (message) {
        // Les colonnes archivées comptent dans le plafond : la phrase le dit quand il y en a.
        const archived = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_archived_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key)?.n ?? 0;
        throw new PosError('VALIDATION', archived > 0 && message.includes('au plus') ? `${message} Les colonnes archivées comptent.` : message);
      }
      const now = this.s.now();
      const who = this.s.actor.name;
      p.columns.forEach((c, i) => this.insertColumn(b, labels[i]!, c.rank, now, who));
      this.recordAdded(b, labels);
      return this.state(b);
    });
  }

  /** Noms des colonnes en service, dans l'ordre, et colonnes que le tableau peut encore recevoir (les archivées comptent). */
  columnRoom(projectId: string, viewKey: string): { names: string[]; free: number } {
    const rows = this.s.db.all<{ label: string; archived: number }>(
      `SELECT c.label, EXISTS (SELECT 1 FROM board_archived_columns a WHERE a.project_id = c.project_id AND a.view_key = c.view_key AND a.column_id = c.id) AS archived
       FROM board_columns c WHERE c.project_id = ? AND c.view_key = ? ORDER BY c.rank, c.id`, projectId, viewKey);
    return { names: rows.filter((r) => !Number(r.archived)).map((r) => r.label), free: Math.max(0, BOARD_MAX_COLUMNS - rows.length) };
  }

  /**
   * Colonnes d'un tableau repris d'un autre outil (D-1530), aux noms d'origine et dans l'ordre ; une colonne du même nom est reprise. Avec `stateKey`, la
   * colonne est celle de ce statut : y déplacer une carte change son statut. Rend la colonne de chaque entrée.
   */
  takeColumns(p: { projectId: string; viewKey: string; columns: readonly { label: string; stateKey: string | null }[] }): string[] {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      this.requireBoard(b);
      const known = this.columnRows(b.project.id, b.view.key).sort((x, y) => compareFreeColumns(toFree(x), toFree(y)));
      const archived = new Set(this.s.db.all<{ column_id: string }>('SELECT column_id FROM board_archived_columns WHERE project_id = ? AND view_key = ?', b.project.id, b.view.key).map((r) => r.column_id));
      const before = known.filter((k) => !archived.has(k.id));
      const now = this.s.now();
      const who = this.s.actor.name;
      const added: string[] = [];
      let last = known.at(-1)?.rank ?? null;
      const ids = p.columns.map((c) => {
        const check = validateColumnLabel(c.label);
        if (!check.ok) throw new PosError('VALIDATION', check.message);
        const same = before.find((k) => foldText(k.label) === foldText(check.label));
        if (same) return same.id;
        const message = validateNewColumns(known.length, 1);
        if (message) throw new PosError('VALIDATION', message);
        const statusId = b.info.mode === 'fixed' && c.stateKey !== null ? startColumnId(b.project.id, b.view.key, c.stateKey) : null;
        last = rankBetween(last, null);
        const id = this.insertColumn(b, check.label, last, now, who, statusId !== null && !known.some((k) => k.id === statusId) ? statusId : undefined);
        known.push({ id, project_id: b.project.id, view_key: b.view.key, label: check.label, rank: last });
        added.push(check.label);
        return id;
      });
      if (added.length) this.recordAdded(b, added);
      return ids;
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
   * Retire une colonne libre — **refusé** depuis T4b (D-87 : plus aucune suppression définitive ; « Archiver la colonne » la
   * remplace, restaurable). L'opération reste au contrat (elle servait au rejeu d'un poste ancien, retiré par D-428).
   */
  removeColumn(_p: { projectId: string; viewKey: string; id: string; destinationId?: string | undefined; cardIds: string[] }): BoardState {
    throw new PosError('VALIDATION', REMOVE_GONE);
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
      if (item.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé : restaurez-le avant de le placer.');
      this.requireBoard(b);
      if (!b.view.typeKeys.includes(item.typeKey)) throw new PosError('VALIDATION', 'Cette carte n’est pas dans ce tableau.');
      // T4a : une carte archivée ne se range plus (restaurez-la d'abord).
      if (this.s.db.get('SELECT 1 AS x FROM board_archived_cards WHERE item_id = ?', item.id)) throw new PosError('IMMUTABLE', 'Cette carte est archivée : restaurez-la d’abord.');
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
      // K-LIBRE : masquer et regrouper n'existent plus : refus (l'opération reste au contrat).
      throw new PosError('VALIDATION', DISPLAY_GONE);
    });
  }

  /** Refusé (K-LIBRE) : l'opération reste au contrat ; elle servait au rejeu d'un poste ancien, retiré par D-428. */
  resetDisplay(p: { projectId: string; viewKey: string }): BoardState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      if (b.info.mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
      throw new PosError('VALIDATION', DISPLAY_GONE);
    });
  }

  /* ---------------------------------------------------------------------------------------- Limite de cartes (D2a) */

  /**
   * Règle (`limit`) ou retire (`null`) la limite de cartes d'une colonne. Une limite signale, elle ne bloque jamais : aucun
   * autre service ne la lit. Identifiant d'une colonne du tableau, projet modifiable, valeur de 1 à 999. Même valeur : aucune
   * écriture, aucun événement. L'ancienne et la nouvelle valeur sont écrites dans la phrase du Journal.
   */
  setLimit(p: { projectId: string; viewKey: string; columnKey: string; limit: number | null }): BoardState {
    return this.s.tx(() => {
      const b = this.board(p.projectId, p.viewKey, true);
      if (b.info.mode === 'mixed') throw new PosError('VALIDATION', MIXED_MESSAGE);
      if (p.limit !== null) {
        const problem = limitProblem(p.limit);
        if (problem) throw new PosError('VALIDATION', problem);
      }
      // K-LIBRE : une colonne du tableau se désigne par son identifiant, sur tous les tableaux (la clé d'une étape de la méthode n'est
      // plus une colonne). Une colonne inconnue est refusée.
      const column = this.s.db.get<ColumnRow>('SELECT id, project_id, view_key, label, rank FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', p.columnKey, b.project.id, b.view.key);
      if (!column) {
        if (p.columnKey === '') throw new PosError('VALIDATION', PROVISIONAL_LIMIT);
        throw new PosError('NOT_FOUND', UNKNOWN_COLUMN, { id: p.columnKey });
      }
      this.assertNotArchived(column.id);
      const name = column.label;
      const current = this.s.db.get<LimitRow>('SELECT column_key, max_cards FROM board_limits WHERE project_id = ? AND view_key = ? AND column_key = ?', b.project.id, b.view.key, p.columnKey);
      const before = current ? Number(current.max_cards) : null;
      if (before === p.limit) return this.state(b);
      const least = this.s.db.get<{ min_cards: number | null }>('SELECT min_cards FROM board_column_looks WHERE column_id = ? AND project_id = ?', column.id, b.project.id)?.min_cards ?? null;
      if (p.limit !== null && least !== null && p.limit < Number(least)) throw new PosError('VALIDATION', limitUnderMin(Number(least)));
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
   * paramètre. Même valeur : aucune écriture, aucun événement. Copie partielle refusée, projet modifiable, carte non supprimée, type
   * sans étapes présent dans une vue Kanban.
   */
  setDone(p: { itemId: string; done: boolean }): BoardDoneState {
    return this.s.tx(() => {
      const item = this.s.items.get(p.itemId);
      const project = this.s.projects.get(item.projectId);
      if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses cartes ne se marquent pas.');
      this.s.projects.assertWritable(project);
      if (item.deletedAt) throw new PosError('IMMUTABLE', DONE_DELETED);
      const def = this.s.projects.methodOf(project);
      if (findType(def, item.typeKey)?.workflow) throw new PosError('VALIDATION', DONE_ON_STEPS);
      if (!cardHasDoneBox(def, item.typeKey)) throw new PosError('VALIDATION', DONE_NOT_ON_BOARD);
      const current = this.s.db.get<{ item_id: string }>('SELECT item_id FROM board_done WHERE item_id = ?', item.id);
      if ((current !== undefined) !== p.done) {
        if (p.done) {
          this.s.db.run('INSERT INTO board_done (item_id, project_id, created_at, created_by) VALUES (?, ?, ?, ?)', item.id, item.projectId, this.s.now(), this.s.actor.name);
        } else {
          this.s.db.run('DELETE FROM board_done WHERE item_id = ?', item.id);
        }
        this.s.record({ projectId: item.projectId, entityKind: 'board', entityId: item.id, action: p.done ? 'board.doneChecked' : 'board.doneUnchecked', data: { summary: doneSummary(item.ref, p.done), ref: item.ref } });
        for (const hook of this.s.itemHooks.marked) hook(this.s, { item, done: p.done });
      }
      return this.getDone(item.projectId);
    });
  }
}
