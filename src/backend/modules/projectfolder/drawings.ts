/**
 * Dessins des schémas et des tableaux blancs dans le dossier de leur projet (D-658) : un fichier SVG à côté de chaque « .posschema », pour
 * qui n'a pas Project OS. Un seul par document, celui de sa dernière version. Il est refait à chaque version ; retouché à la main, il est
 * gardé et le nouveau prend un nom libre. Effacé à la main, il ne revient qu'à la version suivante.
 */
import { createHash, randomUUID } from 'node:crypto';
import { basename, join } from 'node:path';
import { PROJECT_FOLDER_DIRS } from '../../../core/contracts/project-folder';
import { DIAGRAM_DRAWING_EXTENSION, DIAGRAM_FILE_EXTENSION } from '../../../core/diagrams';
import { folderSourcesOf } from '../../workspace/project-folders';
import { rmSync, writeFileSync } from '../../util/fs';
import { temporaryFolder } from '../../util/private-dir';
import type { FolderAccess, FolderRow } from './access';
import { freeName, isVariant, nameKey } from './names';
import type { PlacedFile } from './removal';

interface Due {
  documentId: string;
  versionId: string;
  wanted: string;
}
interface Written {
  versionId: string;
  name: string;
  sha256: string;
}

/** Un dessin qui ne se produit pas (contenu pas encore arrivé, schéma illisible) n'est pas redemandé à chaque changement. */
const RETRY_MS = 60_000;
/** Versions relues au plus pour reconnaître un dessin déjà là (dossier repris, ou tenu avant par un collègue). */
const OLDER_MAX = 10;

const digest = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const codeOf = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

export class FolderDrawings {
  private readonly failed = new Map<string, number>();

  constructor(private readonly access: FolderAccess) {}

  /** Schémas vivants du projet dont le dessin de la dernière version n'est pas encore dans le dossier. */
  due(projectId: string): Due[] {
    if (folderSourcesOf(this.access.s.db).drawing === undefined || this.access.together(projectId)?.keeper === false) return [];
    return this.access.s.db
      .all<{ documentId: string; versionId: string; name: string }>(
        `SELECT d.document_id AS documentId, v.id AS versionId, f.file_name AS name
         FROM document_details d JOIN items i ON i.id = d.document_id JOIN project_folder_files f ON f.rel = d.working_path
         JOIN document_versions v ON v.document_id = d.document_id AND v.version = (SELECT max(version) FROM document_versions WHERE document_id = d.document_id)
         LEFT JOIN project_folder_drawings w ON w.document_id = d.document_id
         WHERE d.project_id = ? AND i.deleted_at IS NULL AND d.archived_at IS NULL AND lower(d.working_path) LIKE ? AND w.version_id IS NOT v.id
         ORDER BY i.ref`,
        projectId,
        `%${DIAGRAM_FILE_EXTENSION}`,
      )
      .filter((d) => Date.now() - (this.failed.get(d.versionId) ?? -Infinity) >= RETRY_MS)
      .map((d) => ({ documentId: d.documentId, versionId: d.versionId, wanted: `${basename(d.name).replace(/\.posschema$/i, '')}${DIAGRAM_DRAWING_EXTENSION}` }));
  }

  /** Écrit les dessins attendus. L'appelant a contrôlé le dossier, essai d'écriture compris. */
  async write(row: FolderRow): Promise<void> {
    const directory = temporaryFolder('project-os-dessin-');
    try {
      for (const d of this.due(row.project_id)) {
        const bytes = this.drawing(d.documentId, d.versionId);
        if (bytes === null) {
          this.failed.set(d.versionId, Date.now());
          continue;
        }
        try {
          await this.put(row, d, bytes, join(directory, randomUUID()));
        } catch (e) {
          // Tenu par un autre logiciel, par exemple : les suivants n'ont pas à l'attendre.
          this.failed.set(d.versionId, Date.now());
          if (this.access.s.isClosed) throw e;
        }
      }
    } finally {
      try {
        rmSync(directory, { recursive: true, force: true });
      } catch {
        // Dossier provisoire du poste : retiré à un prochain démarrage.
      }
    }
  }

  private drawing(documentId: string, versionId: string): Uint8Array | null {
    try {
      return folderSourcesOf(this.access.s.db).drawing!(documentId, versionId);
    } catch {
      return null;
    }
  }

  private async put(row: FolderRow, d: Due, bytes: Uint8Array, source: string): Promise<void> {
    const { db } = this.access.s;
    const root = join(row.folder, PROJECT_FOLDER_DIRS.documents);
    const sha256 = digest(bytes);
    const present = (await this.access.ask(row, 'names', { dir: root })) ?? [];
    const ours = new Set(
      db.all<{ name: string }>("SELECT file_name AS name FROM project_folder_files WHERE project_id = ? AND dir = 'documents' UNION SELECT file_name FROM project_folder_drawings WHERE project_id = ?", row.project_id, row.project_id).map((f) => nameKey(f.name)),
    );
    const before = this.written(d.documentId) ?? (await this.recognised(row, root, d, sha256, present.filter((n) => !ours.has(nameKey(n)))));
    const taken = new Set([...present.map(nameKey), ...ours]);
    let name = before?.name ?? d.wanted;
    if (before === null || before.sha256 !== sha256) {
      if (before !== null) {
        const file = { root, name: before.name };
        const now = await this.access.ask(row, 'content', file);
        this.access.requireOwned();
        const gone = now === null || (now.sha256 === before.sha256 && (await this.access.ask(row, 'remove', { file, stamp: now.stamp })) !== 'edited');
        if (gone) taken.delete(nameKey(before.name));
        else name = d.wanted;
      }
      writeFileSync(source, bytes, { mode: 0o600 });
      for (;;) {
        name = freeName(name, taken);
        taken.add(nameKey(name));
        this.access.requireOwned();
        try {
          await this.access.ask(row, 'copyIn', { source, folder: row.folder, to: { root, name }, zone: 0 });
          break;
        } catch (e) {
          if (codeOf(e) !== 'EEXIST') throw e;
          name = d.wanted;
        }
      }
    }
    let kept = true;
    await this.access.write(() => {
      // Schéma effacé, ou dossier changé, pendant l'écriture : ce fichier n'a plus de raison d'être.
      kept = this.access.row(row.project_id)?.folder === row.folder && db.get('SELECT 1 AS x FROM document_details WHERE document_id = ?', d.documentId) !== undefined;
      if (kept) db.run('INSERT OR REPLACE INTO project_folder_drawings (document_id, project_id, version_id, file_name, sha256) VALUES (?, ?, ?, ?, ?)', d.documentId, row.project_id, d.versionId, name, sha256);
    });
    if (!kept) await this.access.ask(row, 'remove', { file: { root, name }, stamp: null }).catch(() => undefined);
  }

  private written(documentId: string): Written | null {
    return this.access.s.db.get<Written>('SELECT version_id AS versionId, file_name AS name, sha256 FROM project_folder_drawings WHERE document_id = ?', documentId) ?? null;
  }

  /** Dessin déjà là sans être noté : celui de cette version, ou d'une version d'avant. */
  private async recognised(row: FolderRow, root: string, d: Due, sha256: string, free: string[]): Promise<Written | null> {
    const among = free.filter((n) => isVariant(n, d.wanted));
    if (among.length === 0) return null;
    const same = await this.access.ask(row, 'sameContent', { root, among, sha256 });
    if (same !== null) return { versionId: d.versionId, name: same, sha256 };
    const older = this.access.s.db.all<{ id: string }>('SELECT id FROM document_versions WHERE document_id = ? AND id <> ? ORDER BY version DESC LIMIT ?', d.documentId, d.versionId, OLDER_MAX);
    for (const v of older) {
      const bytes = this.drawing(d.documentId, v.id);
      if (bytes === null) continue;
      const was = digest(bytes);
      const name = await this.access.ask(row, 'sameContent', { root, among, sha256: was });
      if (name !== null) return { versionId: v.id, name, sha256: was };
    }
    return null;
  }

  /** Dossier changé : ceux qui y sont déjà seront reconnus, les autres écrits. */
  forget(projectId: string): void {
    this.access.s.db.run('DELETE FROM project_folder_drawings WHERE project_id = ?', projectId);
  }

  /** Dessins écrits, à retirer du dossier s'ils n'ont pas été retouchés. */
  placed(projectId: string): PlacedFile[] {
    return this.access.s.db
      .all<{ file_name: string; sha256: string }>('SELECT file_name, sha256 FROM project_folder_drawings WHERE project_id = ?', projectId)
      .map((f) => ({ dir: 'documents' as const, ...f, made: true as const }));
  }
}
