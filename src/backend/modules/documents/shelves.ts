/**
 * Classement des documents d'un projet (D-591) : dossiers (`document_folders`) et place de chaque document (`document_shelves`).
 * Chaque geste tient dans une transaction et laisse une ligne au Journal. Aucun fichier n'est touché.
 */
import { newId } from '../../../core/domain/ids';
import { PosError } from '../../../core/contracts/errors';
import { FOLDER_DEPTH_MAX, FOLDER_NAME_MAX, type DocumentFolder, type DocumentShelves, type DocumentsFoldersApi } from '../../../core/contracts/api/documents-folders';
import { findType } from '../../../core/domain/method-model';
import { findFolder, folderTree, heightOf, withInside } from '../../../core/documents/shelves';
import type { WorkspaceSession } from '../../workspace/session';
import type { Handlers } from '../types';

interface FolderRow { id: string; project_id: string; parent_id: string | null; name: string }
const toFolder = (r: FolderRow): DocumentFolder => ({ id: r.id, projectId: r.project_id, parentId: r.parent_id, name: r.name });
const sameName = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;

const freeName = (name: string, taken: readonly string[]): string => {
  for (let n = 1; ; n++) {
    const end = n === 1 ? '' : ` (${n})`;
    const tried = name.slice(0, FOLDER_NAME_MAX - end.length) + end;
    if (!taken.some((x) => sameName(x, tried))) return tried;
  }
};

export class DocumentShelving {
  constructor(private readonly s: WorkspaceSession) {}

  read(projectId: string): DocumentShelves {
    this.s.projects.get(projectId);
    const folders = this.folders(projectId);
    const known = new Set(folders.map((f) => f.id));
    const rows = this.s.db.all<{ document_id: string; folder_id: string }>('SELECT document_id, folder_id FROM document_shelves WHERE project_id = ?', projectId);
    return { folders, places: Object.fromEntries(rows.filter((r) => known.has(r.folder_id)).map((r) => [r.document_id, r.folder_id])) };
  }

  create(p: { projectId: string; name: string; parentId: string | null }): DocumentFolder {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(p.projectId));
      const id = newId();
      this.check(p.projectId, { id, name: p.name, parentId: p.parentId, height: 1 });
      const at = this.s.now();
      const by = this.s.actor.name;
      this.s.db.run('INSERT INTO document_folders (id, project_id, parent_id, name, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, p.projectId, p.parentId, p.name, at, by, at, by);
      this.record(p.projectId, id, 'created', `Dossier « ${p.name} » créé`);
      return { id, projectId: p.projectId, parentId: p.parentId, name: p.name };
    });
  }

  update(p: { folderId: string; name?: string; parentId?: string | null }): DocumentFolder {
    return this.s.tx(() => {
      const before = this.folder(p.folderId);
      this.s.projects.assertWritable(this.s.projects.get(before.projectId));
      const after: DocumentFolder = { ...before, name: p.name ?? before.name, parentId: p.parentId === undefined ? before.parentId : p.parentId };
      const moved = after.parentId !== before.parentId;
      if (after.name === before.name && !moved) return before;
      const node = findFolder(folderTree(this.folders(before.projectId)), before.id)!;
      if (moved && after.parentId !== null && withInside(node).includes(after.parentId)) throw new PosError('VALIDATION', 'Un dossier ne se range pas dans lui-même ni dans l’un des siens.');
      this.check(before.projectId, { id: before.id, name: after.name, parentId: after.parentId, height: heightOf(node) });
      this.s.db.run('UPDATE document_folders SET name = ?, parent_id = ?, updated_at = ?, updated_by = ? WHERE id = ?', after.name, after.parentId, this.s.now(), this.s.actor.name, before.id);
      this.record(before.projectId, before.id, moved ? 'moved' : 'renamed', moved ? `Dossier « ${after.name} » déplacé` : `Dossier « ${before.name} » renommé « ${after.name} »`);
      return after;
    });
  }

  remove(folderId: string): { moved: number } {
    return this.s.tx(() => {
      const f = this.folder(folderId);
      this.s.projects.assertWritable(this.s.projects.get(f.projectId));
      // Le dossier du dessus, tel que l'écran le montre (jamais lui-même).
      const parentId = findFolder(folderTree(this.folders(f.projectId)), f.id)!.parentId;
      // Un dossier remonté à côté d'un homonyme prend un numéro : deux « Plans » côte à côte ne se distingueraient pas.
      const all = this.folders(f.projectId).filter((x) => x.id !== f.id);
      const beside = all.filter((x) => x.parentId === parentId).map((x) => x.name);
      const children = all.filter((x) => x.parentId === f.id);
      for (const child of children) {
        const name = freeName(child.name, beside);
        beside.push(name);
        this.s.db.run('UPDATE document_folders SET parent_id = ?, name = ?, updated_at = ?, updated_by = ? WHERE id = ?', parentId, name, this.s.now(), this.s.actor.name, child.id);
      }
      const documents = parentId === null
        ? this.s.db.run('DELETE FROM document_shelves WHERE folder_id = ?', f.id).changes
        : this.s.db.run('UPDATE document_shelves SET folder_id = ?, placed_at = ?, placed_by = ? WHERE folder_id = ?', parentId, this.s.now(), this.s.actor.name, f.id).changes;
      this.s.db.run('DELETE FROM document_folders WHERE id = ?', f.id);
      this.record(f.projectId, f.id, 'removed', `Dossier « ${f.name} » supprimé, son contenu est remonté`);
      return { moved: children.length + Number(documents) };
    });
  }

  shelve(documentId: string, folderId: string | null): { folderId: string | null } {
    return this.s.tx(() => {
      const item = this.s.items.get(documentId);
      const project = this.s.projects.get(item.projectId);
      this.s.projects.assertWritable(project);
      const type = findType(this.s.projects.methodOf(project), item.typeKey);
      if (!type?.traits.includes('document') && !this.s.db.get('SELECT 1 FROM document_details WHERE document_id = ?', documentId)) throw new PosError('VALIDATION', 'Seul un document se range dans un dossier.');
      if (item.deletedAt) throw new PosError('VALIDATION', 'Ce document est à la corbeille : restaurez-le avant de le ranger.');
      const folder = folderId === null ? null : this.folder(folderId);
      if (folder && folder.projectId !== item.projectId) throw new PosError('VALIDATION', 'Ce dossier appartient à un autre projet.');
      const now = this.s.db.get<{ folder_id: string }>('SELECT folder_id FROM document_shelves WHERE document_id = ?', documentId)?.folder_id ?? null;
      if (now === folderId) return { folderId };
      if (folder) {
        this.s.db.run(
          `INSERT INTO document_shelves (document_id, project_id, folder_id, placed_at, placed_by) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (document_id) DO UPDATE SET folder_id = excluded.folder_id, placed_at = excluded.placed_at, placed_by = excluded.placed_by`,
          documentId, item.projectId, folder.id, this.s.now(), this.s.actor.name,
        );
      } else this.s.db.run('DELETE FROM document_shelves WHERE document_id = ?', documentId);
      this.s.record({ projectId: item.projectId, entityKind: 'document', entityId: documentId, action: 'documents.shelved', data: { summary: folder ? `Document rangé dans « ${folder.name} »` : 'Document sorti de son dossier', ref: item.ref } });
      return { folderId };
    });
  }

  private folders(projectId: string): DocumentFolder[] {
    return this.s.db.all<FolderRow>('SELECT id, project_id, parent_id, name FROM document_folders WHERE project_id = ?', projectId).map(toFolder);
  }

  private folder(id: string): DocumentFolder {
    const row = this.s.db.get<FolderRow>('SELECT id, project_id, parent_id, name FROM document_folders WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce dossier n’existe plus : il a été supprimé entre-temps.');
    return toFolder(row);
  }

  /** Parent du même projet, nom libre à cette place, profondeur tenue. */
  private check(projectId: string, f: { id: string; name: string; parentId: string | null; height: number }): void {
    const all = this.folders(projectId);
    const parent = f.parentId === null ? null : findFolder(folderTree(all), f.parentId);
    if (f.parentId !== null && !parent) throw new PosError('NOT_FOUND', 'Le dossier du dessus n’existe plus dans ce projet.');
    if ((parent ? parent.depth + 1 : 0) + f.height > FOLDER_DEPTH_MAX) throw new PosError('VALIDATION', `Les dossiers s’emboîtent sur ${FOLDER_DEPTH_MAX} niveaux au plus.`);
    if (all.some((x) => x.id !== f.id && x.parentId === f.parentId && sameName(x.name, f.name))) throw new PosError('VALIDATION', `Un dossier « ${f.name} » existe déjà à cet endroit.`);
  }

  private record(projectId: string, folderId: string, what: string, summary: string): void {
    this.s.record({ projectId, entityKind: 'document_folder', entityId: folderId, action: `documents.shelf_${what}`, data: { summary } });
  }
}

export function documentsShelvesHandlers(session: () => WorkspaceSession): Handlers<keyof DocumentsFoldersApi & string> {
  const shelving = () => session().service('documents-shelves', (s) => new DocumentShelving(s));
  return {
    'documents.shelves': (p) => shelving().read(p.projectId),
    'documents.createShelf': (p) => shelving().create(p),
    'documents.updateShelf': (p) => shelving().update(p),
    'documents.removeShelf': (p) => shelving().remove(p.folderId),
    'documents.shelve': (p) => shelving().shelve(p.documentId, p.folderId),
  };
}
