/**
 * Tableaux Kanban d'un projet qui passe à une autre version de sa méthode, et retour à l'ancienne (studio-1, UC-14, UC-16).
 *
 * Au passage, chaque tableau à statuts communs reçoit la colonne liée à chaque statut qui n'en a pas. Une colonne prend le nouveau nom de son
 * statut si elle portait encore l'ancien. La colonne d'un statut retiré n'est jamais supprimée : quand le statut suit la colonne, ses cartes
 * vont dans la colonne de leur nouveau statut ; restée vide, à son nom d'origine et citée par aucun automatisme, elle est archivée (« Restaurer » la remet), sinon elle reste.
 * En « Non », aucune carte ne bouge. Un tableau dont aucune colonne ne suivait un statut est à la personne : rien n'y change.
 *
 * Tout ce qui est changé est gardé avec l'instantané du passage. Le retour le défait, sauf ce que la personne a changé depuis.
 */
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { boardMode, startColumns } from '../../../core/domain/board';
import { followsStatusOf } from '../../../core/domain/board-status';
import { ownBoardOf, withProjectBoards } from '../../../core/domain/project-boards';
import { plural } from '../../../core/domain/text';
import type { WorkspaceSession } from '../../workspace/session';
import type { ProjectMigrated } from '../types';
import { startColumnId } from './migrations';
import { BoardService, quoted } from './service';
import { readStatusChoice } from './status-choice';

/** Ce qui a changé dans un tableau. Une place porte `itemId` : l'effacement définitif d'une carte la retire de l'instantané. */
interface BoardChanges {
  viewKey: string;
  label: string;
  added: { id: string; label: string; rank: string }[];
  renamed: { id: string; before: string; after: string }[];
  archived: string[];
  restored: { columnId: string; archivedAt: string; archivedBy: string }[];
  moved: { itemId: string; from: string; to: string }[];
}
interface SavedBoards {
  at: string;
  boards: BoardChanges[];
}

/** Statuts communs d'un tableau : leur clé et le nom de leur colonne de départ ; vide sans tableau ou sans statuts communs. */
function statuses(def: MethodDefinition, viewKey: string): Map<string, string> {
  const view = def.views.find((v) => v.key === viewKey && v.kind === 'kanban');
  const info = view ? boardMode(def, view) : null;
  return new Map(info?.mode === 'fixed' ? startColumns(info.workflow, []).map((c) => [c.key, c.label]) : []);
}

export function followMethodVersion(s: WorkspaceSession, e: ProjectMigrated): SavedBoards | undefined {
  // Un tableau retiré du menu suit aussi : il peut y revenir.
  const own = s.projects.boards(e.projectId).map((b) => ({ ...b, retiredAt: null }));
  const [from, to] = [withProjectBoards(e.from, own), withProjectBoards(e.to, own)];
  const boards = to.views.flatMap((view) => (view.kind === 'kanban' ? (followBoard(s, e, from, to, view) ?? []) : []));
  return boards.length > 0 ? { at: e.now, boards } : undefined;
}

function followBoard(s: WorkspaceSession, e: ProjectMigrated, from: MethodDefinition, to: MethodDefinition, view: ViewDef): BoardChanges | null {
  const [before, after] = [statuses(from, view.key), statuses(to, view.key)];
  const at = [e.projectId, view.key];
  const who = s.actor.name;
  const columns = new Map(s.db.all<{ id: string; label: string }>('SELECT id, label FROM board_columns WHERE project_id = ? AND view_key = ?', ...at).map((c) => [c.id, c.label]));
  const idOf = (state: string): string => startColumnId(e.projectId, view.key, state);
  const linked = [...before.keys(), ...after.keys()].some((k) => columns.has(idOf(k)));
  if (after.size === 0 || (!linked && (columns.size > 0 || ownBoardOf(view)))) return null;
  const out: BoardChanges = { viewKey: view.key, label: view.label, added: [], renamed: [], archived: [], restored: [], moved: [] };

  out.added = s.service('boards', (x) => new BoardService(x)).addStatusColumns(s.projects.get(e.projectId), to, view, e.now, who);
  for (const [key, label] of after) {
    const old = before.get(key);
    if (old === undefined || old === label || columns.get(idOf(key)) !== old) continue;
    s.db.run('UPDATE board_columns SET label = ?, updated_at = ?, updated_by = ? WHERE id = ?', label, e.now, who, idOf(key));
    out.renamed.push({ id: idOf(key), before: old, after: label });
  }
  if (followsStatusOf(readStatusChoice(s, e.projectId))) followStatuses(s, e, view, out, { before, after, columns, idOf });

  const said = [
    phrase(out.added.map((c) => c.label), 'ajoutée'),
    ...(out.renamed.length > 3 ? [`${out.renamed.length} colonnes renommées`] : out.renamed.map((c) => `Colonne « ${c.before} » renommée « ${c.after} »`)),
    phrase(out.restored.map((c) => columns.get(c.columnId)!), 'restaurée'),
    out.archived.length > 0 ? `${phrase(out.archived.map((id) => columns.get(id)!), 'archivée')} : ${out.archived.length > 1 ? 'ces statuts n’existent' : 'ce statut n’existe'} plus` : '',
    out.moved.length > 0 && out.archived.length === 0 ? `${plural(out.moved.length, 'carte rangée', 'cartes rangées')} dans la colonne de ${out.moved.length > 1 ? 'leur' : 'son'} statut` : '',
  ].filter((x) => x !== '');
  if (said.length === 0) return null;
  record(s, e, 'methodFollowed', `Tableau « ${view.label} », version ${e.toVersion}. ${said.join('. ')}.`);
  return out;
}

/** « Le statut suit la colonne » : colonnes des statuts revenus et des statuts retirés. */
function followStatuses(
  s: WorkspaceSession,
  e: ProjectMigrated,
  view: ViewDef,
  out: BoardChanges,
  { before, after, columns, idOf }: { before: Map<string, string>; after: Map<string, string>; columns: Map<string, string>; idOf: (state: string) => string },
): void {
  const archive = new Map(
    s.db.all<{ column_id: string; archived_at: string; archived_by: string }>('SELECT column_id, archived_at, archived_by FROM board_archived_columns WHERE project_id = ? AND view_key = ?', e.projectId, view.key).map((r) => [r.column_id, r]),
  );
  for (const key of after.keys()) {
    const row = archive.get(idOf(key));
    if (before.has(key) || !row) continue;
    s.db.run('DELETE FROM board_archived_columns WHERE column_id = ? AND project_id = ?', row.column_id, e.projectId);
    archive.delete(row.column_id);
    out.restored.push({ columnId: row.column_id, archivedAt: row.archived_at, archivedBy: row.archived_by });
    // Archivée par un passage, elle portait le nom de son statut : elle prend le nom qu'il a aujourd'hui, sauf si la personne l'a renommée.
    const [old, label] = [columns.get(row.column_id)!, after.get(key)!];
    const byPassage = s.db.get('SELECT 1 AS x FROM project_migrations m JOIN board_columns c ON c.id = ? WHERE m.project_id = ? AND m.at = ? AND c.updated_at <= m.at', row.column_id, e.projectId, row.archived_at);
    if (old === label || !byPassage) continue;
    s.db.run('UPDATE board_columns SET label = ?, updated_at = ?, updated_by = ? WHERE id = ?', label, e.now, s.actor.name, row.column_id);
    out.renamed.push({ id: row.column_id, before: old, after: label });
  }
  const chosen = s.db.get<{ column_id: string }>('SELECT column_id FROM board_intake WHERE project_id = ? AND view_key = ?', e.projectId, view.key)?.column_id;
  for (const [key, label] of before) {
    const id = idOf(key);
    if (after.has(key) || !columns.has(id) || archive.has(id)) continue;
    let left = 0;
    // Sans statut, cette colonne retiendrait les cartes qui y ont été rangées un jour : chacune suit son statut d'aujourd'hui.
    for (const card of s.db.all<{ item_id: string; state: string | null }>('SELECT p.item_id, i.state FROM board_placements p JOIN items i ON i.id = p.item_id WHERE p.project_id = ? AND p.view_key = ? AND p.column_id = ? ORDER BY p.item_id', e.projectId, view.key, id)) {
      const target = card.state !== null && after.has(card.state) ? idOf(card.state) : null;
      if (target === null || archive.has(target)) {
        left++;
        continue;
      }
      place(s, e, view.key, card.item_id, target);
      out.moved.push({ itemId: card.item_id, from: id, to: target });
    }
    const others = [...columns.keys(), ...out.added.map((c) => c.id)].some((c) => c !== id && !archive.has(c));
    if (left > 0 || columns.get(id) !== label || chosen === id || !others || citedByAutomation(s, e.projectId, id)) continue;
    const row = { column_id: id, archived_at: e.now, archived_by: s.actor.name };
    s.db.run('INSERT INTO board_archived_columns (column_id, project_id, view_key, archived_at, archived_by) VALUES (?, ?, ?, ?, ?)', id, e.projectId, view.key, row.archived_at, row.archived_by);
    archive.set(id, row);
    out.archived.push(id);
  }
}

/** Une règle, un bouton ou une carte qui se répète, en service, cite cette colonne : l'archiver l'arrêterait sans le dire. */
function citedByAutomation(s: WorkspaceSession, projectId: string, columnId: string): boolean {
  return !!s.db.get(
    `SELECT 1 AS x FROM automation_rules WHERE project_id = ? AND archived_at IS NULL AND instr(spec, ?) > 0
     UNION ALL SELECT 1 FROM automation_buttons WHERE project_id = ? AND archived_at IS NULL AND instr(steps, ?) > 0
     UNION ALL SELECT 1 FROM automation_card_repeats WHERE project_id = ? AND archived_at IS NULL AND target_column = ?`,
    projectId, columnId, projectId, columnId, projectId, columnId,
  );
}

export function undoMethodVersion(s: WorkspaceSession, e: { projectId: string; migrationId: string; now: string; saved: unknown }): void {
  const saved = e.saved as Partial<SavedBoards> | null;
  for (const b of Array.isArray(saved?.boards) ? saved.boards : []) {
    for (const m of b.moved) {
      if (s.db.get('SELECT 1 AS x FROM board_placements WHERE item_id = ? AND view_key = ? AND project_id = ? AND column_id = ?', m.itemId, b.viewKey, e.projectId, m.to)) place(s, e, b.viewKey, m.itemId, m.from);
    }
    for (const id of b.archived) s.db.run('DELETE FROM board_archived_columns WHERE column_id = ? AND project_id = ? AND archived_at = ?', id, e.projectId, saved!.at!);
    for (const r of b.restored) {
      s.db.run(
        'INSERT INTO board_archived_columns (column_id, project_id, view_key, archived_at, archived_by) SELECT id, project_id, view_key, ?, ? FROM board_columns WHERE id = ? AND project_id = ? ON CONFLICT (column_id) DO NOTHING',
        r.archivedAt, r.archivedBy, r.columnId, e.projectId,
      );
    }
    for (const r of b.renamed) s.db.run('UPDATE board_columns SET label = ?, updated_at = ?, updated_by = ? WHERE id = ? AND project_id = ? AND label = ?', r.before, e.now, s.actor.name, r.id, e.projectId, r.after);
    for (const c of b.added) {
      // Renommée, déplacée, remplie ou réglée depuis : la colonne est à la personne, elle reste.
      s.db.run(
        `DELETE FROM board_columns WHERE id = ? AND project_id = ? AND label = ? AND rank = ?${['board_placements.column_id', 'board_archived_columns.column_id', 'board_intake.column_id', 'board_limits.column_key', 'board_column_looks.column_id']
          .map((ref) => ref.split('.') as [string, string])
          .map(([table, column]) => ` AND NOT EXISTS (SELECT 1 FROM ${table} WHERE ${table}.${column} = board_columns.id)`)
          .join('')}`,
        c.id, e.projectId, c.label, c.rank,
      );
    }
    record(s, e, 'methodFollowUndone', `Tableau « ${b.label} » : colonnes remises comme avant le changement de version`);
  }
}

function place(s: WorkspaceSession, e: { projectId: string; now: string }, viewKey: string, itemId: string, columnId: string): void {
  s.db.run('UPDATE board_placements SET column_id = ?, updated_at = ?, updated_by = ? WHERE item_id = ? AND view_key = ? AND project_id = ?', columnId, e.now, s.actor.name, itemId, viewKey, e.projectId);
}

function record(s: WorkspaceSession, e: { projectId: string; migrationId: string }, action: string, summary: string): void {
  s.record({ projectId: e.projectId, entityKind: 'board', entityId: e.projectId, action: `board.${action}`, data: { summary }, correlationId: e.migrationId });
}

/** « Colonne « A » ajoutée », « Colonnes « A » et « B » ajoutées », « 5 colonnes ajoutées » ; vide sans colonne. */
function phrase(labels: readonly string[], done: string): string {
  if (labels.length === 0) return '';
  if (labels.length > 3) return `${labels.length} colonnes ${done}s`;
  return `${labels.length > 1 ? 'Colonnes' : 'Colonne'} ${quoted(labels)} ${done}${labels.length > 1 ? 's' : ''}`;
}
