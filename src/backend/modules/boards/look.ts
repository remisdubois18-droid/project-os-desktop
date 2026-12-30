/**
 * Présentation du tableau Kanban enregistrée dans le projet (D-551, D-552) et mesures relues au Journal (D-553). Des repères du tableau (D-66) :
 * aucune carte, aucune étape, aucun nombre du projet n'en dépend. Écritures en valeur absolue, une ligne au Journal par geste ; une
 * valeur identique n'écrit rien. À la lecture, une ligne dont la colonne, la carte ou la pièce n'existe plus est écartée.
 */
import type { ApiParams } from '../../../core/contracts/api';
import type { BoardCover, BoardFlowState, BoardImages, BoardLookState, BoardSavedView, BoardViewConfig } from '../../../core/contracts/api/boards';
import { boardParams } from '../../../core/contracts/api/boards';
import { PosError } from '../../../core/contracts/errors';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import type { FlowStep } from '../../../core/domain/board-flow';
import { filterCites, mapFilterPeople } from '../../../core/domain/filter-rules';
import { limitProblem } from '../../../core/domain/board-limits';
import {
  COLUMN_NOTE_MAX,
  COVER_IMAGE_MAX_BYTES,
  COVER_TOO_BIG,
  NOTE_PROBLEM,
  VIEWS_PER_BOARD_MAX,
  columnLookSummary,
  coverClearedSummary,
  coverSetSummary,
  isCoverImage,
  minOverLimit,
  validateViewName,
  viewDefaultSummary,
  viewRemovedSummary,
  viewSavedSummary,
} from '../../../core/domain/board-look';
import { isLabelColor, displayColor } from '../../../core/domain/labels';
import { sameName } from '../../../core/domain/workcal-resolve';
import type { PersonNameHolder, ProjectFilter } from '../../../core/people/fields';
import { hasInvisibleChar } from '../../../core/domain/text';
import { withoutUndoneMoves } from '../../../core/domain/undone-moves';
import { parseJson } from '../../util/json';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';

interface ViewRow {
  id: string;
  name: string;
  config: string;
  is_default: number;
}

const UNKNOWN_VIEW = 'Cet affichage n’existe plus : rouvrez la fenêtre et recommencez.';

/** Contenu relu : un affichage illisible (forgé, ou d'une version plus récente) n'est pas rendu. */
function parseConfig(text: string): BoardViewConfig | null {
  try {
    const parsed = boardParams['board.saveView'].shape.config.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Consigne relue : bornée et sans caractère invisible, même dans un projet reçu d'un tiers. */
const readNote = (text: string): string => (hasInvisibleChar(text, { lineBreaks: true }) ? '' : text.slice(0, COLUMN_NOTE_MAX));

export class BoardLookService {
  constructor(private readonly s: WorkspaceSession) {}

  private board(projectId: string, viewKey: string, write: boolean): { project: Project; def: MethodDefinition; view: ViewDef } {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : son tableau ne se règle pas.');
    const def = this.s.projects.boardMethodOf(project);
    const view = def.views.find((v) => v.key === viewKey && v.kind === 'kanban');
    if (!view) throw new PosError('NOT_FOUND', 'Ce tableau n’existe pas dans la méthode du projet.', { viewKey });
    if (write) this.s.projects.assertWritable(project);
    return { project, def, view };
  }

  private record(projectId: string, action: string, summary: string, entityId = projectId): void {
    this.s.record({ projectId, entityKind: 'board', entityId, action: `board.${action}`, data: { summary } });
  }

  getLook(projectId: string, viewKey: string): BoardLookState {
    const { project, view } = this.board(projectId, viewKey, false);
    const columns = this.s.db
      .all<{ column_id: string; color: string | null; note: string; min_cards: number | null }>(
        `SELECT l.column_id, l.color, l.note, l.min_cards FROM board_column_looks l JOIN board_columns c ON c.id = l.column_id AND c.project_id = l.project_id
         WHERE l.project_id = ? AND l.view_key = ? ORDER BY l.column_id`,
        project.id, view.key,
      )
      .map((r) => ({ columnId: r.column_id, color: r.color === null ? null : displayColor(r.color), note: readNote(r.note), minCards: r.min_cards === null ? null : Number(r.min_cards) }));
    return { projectId: project.id, viewKey: view.key, columns, covers: this.covers(project.id), views: this.views(project.id, view.key) };
  }

  /** Galerie (D-734) : l'image de chaque élément, sa couverture si c'est une image, sinon la première image jointe qui se montre. */
  getImages(projectId: string): BoardImages {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses images ne sont pas rendues.');
    const images: Record<string, string> = {};
    const files = this.s.db.all<{ id: string; item_id: string; file_name: string }>('SELECT id, item_id, file_name FROM card_files WHERE project_id = ? AND size <= ? ORDER BY added_at, id', project.id, COVER_IMAGE_MAX_BYTES);
    const pictures = files.filter((f) => isCoverImage(f.file_name));
    for (const f of pictures) images[f.item_id] ??= f.id;
    for (const c of this.covers(project.id)) if ('fileId' in c) images[c.itemId] = c.fileId;
    return { projectId: project.id, images, shown: pictures.map((f) => f.id) };
  }

  private covers(projectId: string, itemId?: string): BoardCover[] {
    return this.s.db
      .all<{ item_id: string; color: string | null; file_id: string | null; file_name: string | null }>(
        `SELECT c.item_id, c.color, f.id AS file_id, f.file_name FROM board_card_covers c JOIN items i ON i.id = c.item_id AND i.project_id = c.project_id
         LEFT JOIN card_files f ON f.id = c.file_id AND f.item_id = c.item_id
         WHERE c.project_id = ? ${itemId === undefined ? '' : 'AND c.item_id = ?'} ORDER BY c.item_id`,
        ...(itemId === undefined ? [projectId] : [projectId, itemId]),
      )
      .flatMap((r): BoardCover[] => {
        if (r.color !== null) return isLabelColor(r.color) ? [{ itemId: r.item_id, color: r.color }] : [];
        return r.file_id !== null && r.file_name !== null && isCoverImage(r.file_name) ? [{ itemId: r.item_id, fileId: r.file_id, fileName: r.file_name }] : [];
      });
  }

  private viewRows(projectId: string, viewKey: string): ViewRow[] {
    return this.s.db.all<ViewRow>('SELECT id, name, config, is_default FROM board_views WHERE project_id = ? AND view_key = ? ORDER BY created_at, id', projectId, viewKey);
  }

  private views(projectId: string, viewKey: string): BoardSavedView[] {
    let opened = false;
    return this.viewRows(projectId, viewKey).flatMap((r) => {
      const config = parseConfig(r.config);
      if (!config || !validateViewName(r.name, []).ok) return [];
      // Deux postes ont pu choisir chacun le leur : un seul s'applique, le plus ancien.
      const isDefault = Number(r.is_default) === 1 && !opened;
      opened ||= isDefault;
      return [{ id: r.id, name: r.name, config, isDefault }];
    });
  }

  setColumnLook(p: ApiParams<'board.setColumnLook'>): BoardLookState {
    return this.s.tx(() => {
      const { project, view } = this.board(p.projectId, p.viewKey, true);
      const column = this.s.db.get<{ id: string; label: string }>('SELECT id, label FROM board_columns WHERE id = ? AND project_id = ? AND view_key = ?', p.columnId, project.id, view.key);
      if (!column) throw new PosError('NOT_FOUND', 'Cette colonne n’existe plus : rouvrez la fenêtre et recommencez.', { id: p.columnId });
      const note = p.note.trim();
      if (hasInvisibleChar(note, { lineBreaks: true })) throw new PosError('VALIDATION', NOTE_PROBLEM);
      if (p.minCards !== null) {
        const problem = limitProblem(p.minCards);
        if (problem) throw new PosError('VALIDATION', problem);
        const limit = this.s.db.get<{ max_cards: number }>('SELECT max_cards FROM board_limits WHERE project_id = ? AND view_key = ? AND column_key = ?', project.id, view.key, column.id);
        if (limit && p.minCards > Number(limit.max_cards)) throw new PosError('VALIDATION', minOverLimit(Number(limit.max_cards)));
      }
      const row = this.s.db.get<{ color: string | null; note: string; min_cards: number | null }>('SELECT color, note, min_cards FROM board_column_looks WHERE column_id = ? AND project_id = ?', column.id, project.id);
      const min = row?.min_cards ?? null;
      if ((row?.color ?? null) === p.color && (row?.note ?? '') === note && (min === null ? null : Number(min)) === p.minCards) return this.getLook(project.id, view.key);
      if (p.color === null && note === '' && p.minCards === null) this.s.db.run('DELETE FROM board_column_looks WHERE column_id = ? AND project_id = ?', column.id, project.id);
      else {
        this.s.db.run(
          `INSERT INTO board_column_looks (column_id, project_id, view_key, color, note, min_cards, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (column_id) DO UPDATE SET color = excluded.color, note = excluded.note, min_cards = excluded.min_cards, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          column.id, project.id, view.key, p.color, note, p.minCards, this.s.now(), this.s.actor.name,
        );
      }
      this.record(project.id, 'columnLookSet', columnLookSummary(column.label));
      return this.getLook(project.id, view.key);
    });
  }

  setCover({ itemId, cover }: ApiParams<'board.setCover'>): { itemId: string; cover: BoardCover | null } {
    return this.s.tx(() => {
      const item = this.s.items.get(itemId);
      if (item.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément est supprimé.');
      const project = this.s.projects.get(item.projectId);
      if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses couvertures ne se modifient pas.');
      this.s.projects.assertWritable(project);
      const color = cover && 'color' in cover ? cover.color : null;
      const fileId = cover && 'fileId' in cover ? cover.fileId : null;
      if (fileId !== null) {
        const file = this.s.db.get<{ file_name: string; size: number }>('SELECT file_name, size FROM card_files WHERE id = ? AND item_id = ?', fileId, item.id);
        if (!file) throw new PosError('NOT_FOUND', 'Cette pièce jointe n’est plus sur la carte.');
        if (!isCoverImage(file.file_name)) throw new PosError('VALIDATION', 'Une couverture est une image : PNG, JPEG, GIF ou WebP.');
        if (Number(file.size) > COVER_IMAGE_MAX_BYTES) throw new PosError('VALIDATION', COVER_TOO_BIG);
      }
      const row = this.s.db.get<{ color: string | null; file_id: string | null }>('SELECT color, file_id FROM board_card_covers WHERE item_id = ?', item.id);
      if ((row?.color ?? null) !== color || (row?.file_id ?? null) !== fileId) {
        if (cover === null) this.s.db.run('DELETE FROM board_card_covers WHERE item_id = ?', item.id);
        else {
          this.s.db.run(
            `INSERT INTO board_card_covers (item_id, project_id, color, file_id, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT (item_id) DO UPDATE SET color = excluded.color, file_id = excluded.file_id, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
            item.id, project.id, color, fileId, this.s.now(), this.s.actor.name,
          );
        }
        this.record(project.id, cover === null ? 'coverCleared' : 'coverSet', cover === null ? coverClearedSummary(item.ref) : coverSetSummary(item.ref), item.id);
      }
      return { itemId: item.id, cover: this.covers(project.id, item.id)[0] ?? null };
    });
  }

  saveView(p: ApiParams<'board.saveView'>): BoardSavedView {
    return this.s.tx(() => {
      const { project, view } = this.board(p.projectId, p.viewKey, true);
      const rows = this.viewRows(project.id, view.key);
      const current = p.id === undefined ? null : rows.find((r) => r.id === p.id);
      if (current === undefined) throw new PosError('NOT_FOUND', UNKNOWN_VIEW);
      const check = validateViewName(p.name, rows.filter((r) => r.id !== current?.id));
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      if (!current && rows.length >= VIEWS_PER_BOARD_MAX) throw new PosError('VALIDATION', `Un tableau garde ${VIEWS_PER_BOARD_MAX} affichages au plus : supprimez-en un d’abord.`);
      const config = JSON.stringify(p.config);
      const now = this.s.now();
      const who = this.s.actor.name;
      const id = current?.id ?? this.s.newEntityId();
      if (!current) {
        this.s.db.run(
          'INSERT INTO board_views (id, project_id, view_key, name, config, is_default, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)',
          id, project.id, view.key, check.name, config, now, who, now, who,
        );
      } else if (current.name !== check.name || current.config !== config) {
        this.s.db.run('UPDATE board_views SET name = ?, config = ?, updated_at = ?, updated_by = ? WHERE id = ?', check.name, config, now, who, id);
      } else return { id, name: check.name, config: p.config, isDefault: Number(current.is_default) === 1 };
      this.record(project.id, 'viewSaved', viewSavedSummary(check.name));
      return { id, name: check.name, config: p.config, isDefault: Number(current?.is_default ?? 0) === 1 };
    });
  }

  removeView(p: ApiParams<'board.removeView'>): null {
    return this.s.tx(() => {
      const { project, view } = this.board(p.projectId, p.viewKey, true);
      const row = this.viewRows(project.id, view.key).find((r) => r.id === p.id);
      if (!row) throw new PosError('NOT_FOUND', UNKNOWN_VIEW);
      this.s.db.run('DELETE FROM board_views WHERE id = ?', row.id);
      this.record(project.id, 'viewRemoved', viewRemovedSummary(row.name));
      return null;
    });
  }

  setDefaultView(p: ApiParams<'board.setDefaultView'>): null {
    return this.s.tx(() => {
      const { project, view } = this.board(p.projectId, p.viewKey, true);
      const rows = this.viewRows(project.id, view.key);
      const chosen = p.id === null ? null : rows.find((r) => r.id === p.id);
      if (chosen === undefined) throw new PosError('NOT_FOUND', UNKNOWN_VIEW);
      const wrong = rows.filter((r) => (Number(r.is_default) === 1) !== (r.id === chosen?.id));
      if (wrong.length === 0) return null;
      const now = this.s.now();
      for (const r of wrong) this.s.db.run('UPDATE board_views SET is_default = ?, updated_at = ?, updated_by = ? WHERE id = ?', r.id === chosen?.id ? 1 : 0, now, this.s.actor.name, r.id);
      this.record(project.id, 'viewDefaultSet', viewDefaultSummary(chosen?.name ?? null));
      return null;
    });
  }

  /** Changements de statut des cartes du tableau, archivées comprises, sans les cartes supprimées ni les passages annulés (D-605). */
  getFlow(projectId: string, viewKey: string): BoardFlowState {
    const { project, view } = this.board(projectId, viewKey, false);
    const holds = this.s.projects.boardHolds(project.id, view);
    const items = this.s.db
      .all<{ id: string; type_key: string; state: string | null; created_at: string }>('SELECT id, type_key, state, created_at FROM items WHERE project_id = ? AND deleted_at IS NULL ORDER BY id', project.id)
      .filter((i) => holds({ id: i.id, typeKey: i.type_key }) && !Number.isNaN(Date.parse(i.created_at)));
    const steps = new Map<string, FlowStep[]>(items.map((i) => [i.id, []]));
    const events = this.s.db.all<{ seq: number; entity_id: string; action: string; at: string; changes: string; data: string | null }>(
      `SELECT seq, entity_id, action, at, changes, data FROM events WHERE project_id = ? AND entity_kind = 'item' AND changes LIKE '%"state"%' AND ${liveEvent(this.s.db, 'events')} ORDER BY seq`,
      project.id,
    );
    for (const e of withoutUndoneMoves(events.map((r) => ({ ...r, seq: Number(r.seq), entityId: r.entity_id, data: parseJson<unknown>(r.data ?? 'null', null) })))) {
      const own = steps.get(e.entityId);
      const change = own && stateChange(e.changes);
      if (own && change) own.push({ at: e.at, ...change, ...(e.action === 'migrated' || e.action === 'migration_reverted' ? { renamed: true } : {}) });
    }
    return { projectId: project.id, viewKey: view.key, cards: items.map((i) => ({ itemId: i.id, createdAt: i.created_at, state: i.state, steps: steps.get(i.id)! })) };
  }
}

function stateChange(changes: string): { from: string | null; to: string | null } | null {
  const list: unknown = JSON.parse(changes);
  const change = Array.isArray(list) ? (list as { field?: unknown; before?: unknown; after?: unknown }[]).find((c) => c?.field === 'state') : undefined;
  if (!change) return null;
  const key = (v: unknown) => (typeof v === 'string' ? v : null);
  return { from: key(change.before), to: key(change.after) };
}

/** D-328 : personnes du filtre des affichages gardés, réécrites au renommage et à la fusion (un événement par affichage touché). */
export class ViewPersonNames implements PersonNameHolder {
  readonly what = ['affichage gardé de tableau', 'affichages gardés de tableau'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  private rows(name: string): { id: string; projectId: string; name: string; config: BoardViewConfig }[] {
    return this.s.db.all<{ id: string; project_id: string; name: string; config: string }>('SELECT id, project_id, name, config FROM board_views ORDER BY project_id, id').flatMap((r) => {
      const config = parseConfig(r.config);
      return config?.filter && filterCites(config.filter, (p) => sameName(p, name)) ? [{ id: r.id, projectId: r.project_id, name: r.name, config }] : [];
    });
  }

  usage(name: string): number {
    return this.rows(name).filter((r) => !this.s.handedBack(r.projectId)).length;
  }

  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): number {
    let n = 0;
    for (const r of this.rows(from)) {
      const filter = r.config.filter!;
      const next = mapFilterPeople(filter, (p) => (sameName(p, from) ? to : p));
      if (next === filter || this.s.handedBack(r.projectId) || within?.(r.projectId) === false) continue;
      this.s.projects.assertLentConfirmed({ id: r.projectId });
      this.s.db.run('UPDATE board_views SET config = ?, updated_at = ?, updated_by = ? WHERE id = ?', JSON.stringify({ ...r.config, filter: next }), this.s.now(), this.s.actor.name, r.id);
      this.s.record({ projectId: r.projectId, entityKind: 'board', entityId: r.projectId, action: 'board.viewSaved', data: { summary: `Affichage « ${r.name} » : « ${from} » devient « ${to} »` }, correlationId });
      n += 1;
    }
    return n;
  }
}
