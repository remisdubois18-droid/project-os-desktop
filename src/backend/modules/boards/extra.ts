/** Tableaux ajoutés à un projet (D-606, UC-16) : en créer, les renommer, changer leur étiquette, les retirer du menu et les y remettre. */
import type { ApiParams } from '../../../core/contracts/api';
import type { Project, ProjectBoard } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import {
  BOARD_TYPES_GONE, boardAddedSummary, boardChangedSummary, boardRestoredSummary, boardRetiredSummary, boardTypesIssue, lacksTypes, PROJECT_BOARDS_FULL, PROJECT_BOARDS_MAX,
  validateBoardName, withProjectBoards,
} from '../../../core/domain/project-boards';
import type { WorkspaceSession } from '../../workspace/session';
import { BoardService } from './service';

const UNKNOWN_BOARD = 'Ce tableau n’existe plus dans ce projet.';
const UNKNOWN_LABEL = 'L’étiquette de ce tableau n’existe pas dans ce projet : choisissez-en une autre.';

export class ProjectBoardService {
  constructor(private readonly s: WorkspaceSession) {}

  private project(id: string): Project {
    const project = this.s.projects.get(id);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses tableaux ne se règlent pas.');
    this.s.projects.assertWritable(project);
    return project;
  }

  private one(projectId: string, id: string): ProjectBoard {
    const board = this.s.projects.boards(projectId).find((b) => b.id === id);
    if (!board) throw new PosError('NOT_FOUND', UNKNOWN_BOARD);
    return board;
  }

  /** Nom libre parmi les vues de la méthode et les tableaux en service. */
  private name(project: Project, raw: string, except?: string): string {
    const taken = [...this.s.projects.methodOf(project).views.map((v) => v.label), ...this.s.projects.boards(project.id).filter((b) => b.retiredAt === null && b.id !== except).map((b) => b.name)];
    const check = validateBoardName(raw, taken);
    if (!check.ok) throw new PosError('VALIDATION', check.message, [{ path: 'name', message: check.message }]);
    return check.name;
  }

  private label(projectId: string, labelId: string | null): void {
    if (labelId !== null && !this.s.db.get('SELECT 1 AS x FROM labels WHERE id = ? AND project_id = ?', labelId, projectId)) throw new PosError('VALIDATION', UNKNOWN_LABEL, [{ path: 'labelId', message: UNKNOWN_LABEL }]);
  }

  private room(projectId: string): void {
    if (this.s.projects.boards(projectId).filter((b) => b.retiredAt === null).length >= PROJECT_BOARDS_MAX) throw new PosError('VALIDATION', PROJECT_BOARDS_FULL);
  }

  private record(projectId: string, action: string, summary: string): void {
    this.s.record({ projectId, entityKind: 'board', entityId: projectId, action: `board.${action}`, data: { summary } });
  }

  add(p: ApiParams<'board.addBoard'>): ProjectBoard {
    return this.s.tx(() => {
      const project = this.project(p.projectId);
      const def = this.s.projects.methodOf(project);
      const typeKeys = [...new Set(p.typeKeys)];
      const issue = boardTypesIssue(def, typeKeys);
      if (issue) throw new PosError('VALIDATION', issue, [{ path: 'typeKeys', message: issue }]);
      this.label(project.id, p.labelId);
      this.room(project.id);
      const name = this.name(project, p.name);
      const now = this.s.now();
      const who = this.s.actor.name;
      const id = this.s.newEntityId();
      const viewKey = `tableau_${id.replaceAll('-', '')}`;
      this.s.db.run(
        'INSERT INTO board_extra (id, project_id, view_key, name, type_keys, label_id, retired_at, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)',
        id, project.id, viewKey, name, JSON.stringify(typeKeys), p.labelId, now, who, now, who,
      );
      const board = this.one(project.id, id);
      if (p.statusColumns) {
        const all = withProjectBoards(def, [board]);
        this.s.service('boards', (s) => new BoardService(s)).addStatusColumns(project, all, all.views.find((v) => v.key === viewKey)!, now, who);
      }
      this.record(project.id, 'boardAdded', boardAddedSummary(name));
      return board;
    });
  }

  update(p: ApiParams<'board.updateBoard'>): ProjectBoard {
    return this.s.tx(() => {
      const project = this.project(p.projectId);
      const board = this.one(project.id, p.id);
      this.label(project.id, p.labelId);
      const name = this.name(project, p.name, board.id);
      if (name === board.name && p.labelId === board.labelId) return board;
      this.s.db.run('UPDATE board_extra SET name = ?, label_id = ?, updated_at = ?, updated_by = ? WHERE id = ?', name, p.labelId, this.s.now(), this.s.actor.name, board.id);
      this.record(project.id, 'boardChanged', boardChangedSummary(board.name, name));
      return this.one(project.id, board.id);
    });
  }

  /** Retiré du menu : ses colonnes et ses places restent, ses cartes aussi. */
  retire(projectId: string, id: string): ProjectBoard {
    return this.s.tx(() => {
      const project = this.project(projectId);
      const board = this.one(project.id, id);
      if (board.retiredAt !== null) return board;
      this.setRetired(board.id, this.s.now());
      this.record(project.id, 'boardRetired', boardRetiredSummary(board.name));
      return this.one(project.id, board.id);
    });
  }

  restore(projectId: string, id: string): ProjectBoard {
    return this.s.tx(() => {
      const project = this.project(projectId);
      const board = this.one(project.id, id);
      if (board.retiredAt === null) return board;
      // Remis, il prendrait une place parmi les dix sans pouvoir s'ouvrir (studio-5).
      if (lacksTypes(this.s.projects.methodOf(project), board)) throw new PosError('VALIDATION', BOARD_TYPES_GONE);
      this.label(project.id, board.labelId);
      this.room(project.id);
      this.name(project, board.name, board.id);
      this.setRetired(board.id, null);
      this.record(project.id, 'boardRestored', boardRestoredSummary(board.name));
      return this.one(project.id, board.id);
    });
  }

  private setRetired(id: string, at: string | null): void {
    this.s.db.run('UPDATE board_extra SET retired_at = ?, updated_at = ?, updated_by = ? WHERE id = ?', at, this.s.now(), this.s.actor.name, id);
  }
}
