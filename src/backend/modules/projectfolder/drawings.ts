/**
 * Dessins des schémas et des tableaux blancs dans le dossier de leur projet (D-658) : un fichier SVG à côté de chaque « .posschema », pour
 * qui n'a pas Project OS. Un seul par document, celui de sa dernière version. Il est refait à chaque version ; retouché à la main, il est
 * gardé et le nouveau prend un nom libre. Effacé à la main, il ne revient qu'à la version suivante.
 *
 * Chaque dessin finit par une marque : son document, et l'empreinte de ce qui la précède. Elle seule fait reconnaître un dessin déjà là
 * (dossier repris, retrouvé, tenu avant par un collègue) ; un SVG exporté par la personne, au même contenu, ne la porte pas.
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
  /** Faux : à la corbeille ou archivé. Rien n'est écrit ; un dessin déjà là est seulement noté, pour partir avec le document. */
  living: boolean;
  versionId: string;
  wanted: string;
}
interface Written {
  name: string;
  sha256: string;
}

/** Un dessin qui ne se produit pas (contenu pas encore arrivé, schéma illisible) n'est pas redemandé à chaque changement. */
const RETRY_MS = 60_000;
/** Plus gros fichier relu pour y chercher la marque d'un dessin. */
const READ_MAX = 64 * 1024 * 1024;
/** Version notée quand le dessin est à refaire dès que le document redevient vivant. */
const NO_VERSION = '';

const digest = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const MARK = /\n<!-- project-os:dessin ([\w-]+) ([0-9a-f]{64}) -->\n$/;
const marked = (bytes: Uint8Array, documentId: string): Uint8Array => Buffer.concat([bytes, Buffer.from(`\n<!-- project-os:dessin ${documentId} ${digest(bytes)} -->\n`)]);
/** Vrai si ce fichier est un dessin de ce document, tel que l'application l'a écrit. */
function isOwn(bytes: Uint8Array, documentId: string): boolean {
  const mark = MARK.exec(Buffer.from(bytes.subarray(-300)).toString('latin1'));
  return mark !== null && mark[1] === documentId && mark[2] === digest(bytes.subarray(0, bytes.byteLength - mark[0].length));
}
const codeOf = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

export class FolderDrawings {
  private readonly failed = new Map<string, number>();
  private readonly refused = new Map<string, number>();

  constructor(private readonly access: FolderAccess) {}

  /** Le dossier vient de refuser une écriture : un changement du projet ne la redemande pas aussitôt. */
  refusedNow(projectId: string, refused: boolean): void {
    if (refused) this.refused.set(projectId, Date.now());
    else this.refused.delete(projectId);
  }
  mayTry(projectId: string): boolean {
    return Date.now() - (this.refused.get(projectId) ?? -Infinity) >= RETRY_MS;
  }

  /** Schémas vivants dont le dessin de la dernière version n'est pas encore dans le dossier, et les autres dont on ne sait pas s'il y est. */
  due(projectId: string): Due[] {
    if (folderSourcesOf(this.access.s.db).drawing === undefined || this.access.together(projectId)?.keeper === false) return [];
    return this.access.s.db
      .all<{ documentId: string; versionId: string; name: string; living: number }>(
        `SELECT d.document_id AS documentId, v.id AS versionId, f.file_name AS name, (i.deleted_at IS NULL AND d.archived_at IS NULL) AS living
         FROM document_details d JOIN items i ON i.id = d.document_id JOIN project_folder_files f ON f.rel = d.working_path
         JOIN document_versions v ON v.document_id = d.document_id AND v.version = (SELECT max(version) FROM document_versions WHERE document_id = d.document_id)
         LEFT JOIN project_folder_drawings w ON w.document_id = d.document_id
         WHERE d.project_id = ? AND lower(d.working_path) LIKE ?
           AND CASE WHEN i.deleted_at IS NULL AND d.archived_at IS NULL THEN w.version_id IS NOT v.id ELSE w.document_id IS NULL END
         ORDER BY i.ref`,
        projectId,
        `%${DIAGRAM_FILE_EXTENSION}`,
      )
      .filter((d) => Date.now() - (this.failed.get(d.versionId) ?? -Infinity) >= RETRY_MS)
      .map((d) => ({ documentId: d.documentId, living: d.living === 1, versionId: d.versionId, wanted: `${basename(d.name).replace(/\.posschema$/i, '')}${DIAGRAM_DRAWING_EXTENSION}` }));
  }

  /** Écrit les dessins attendus. L'appelant a contrôlé le dossier, essai d'écriture compris. */
  async write(row: FolderRow): Promise<void> {
    const directory = temporaryFolder('project-os-dessin-');
    try {
      for (const d of this.due(row.project_id)) {
        try {
          if (!d.living) {
            await this.noteOnly(row, d);
            continue;
          }
          const bytes = this.drawing(d.documentId, d.versionId);
          if (bytes === null) {
            this.failed.set(d.versionId, Date.now());
            continue;
          }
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
      const svg = folderSourcesOf(this.access.s.db).drawing!(documentId, versionId);
      return svg === null ? null : marked(svg, documentId);
    } catch {
      return null;
    }
  }

  private async names(row: FolderRow, root: string): Promise<{ present: string[]; ours: Set<string> }> {
    const present = (await this.access.ask(row, 'names', { dir: root })) ?? [];
    const tracked = this.access.s.db.all<{ name: string }>("SELECT file_name AS name FROM project_folder_files WHERE project_id = ? AND dir = 'documents' UNION SELECT file_name FROM project_folder_drawings WHERE project_id = ?", row.project_id, row.project_id);
    return { present, ours: new Set(tracked.map((f) => nameKey(f.name))) };
  }

  private async noteOnly(row: FolderRow, d: Due): Promise<void> {
    const root = join(row.folder, PROJECT_FOLDER_DIRS.documents);
    const { present, ours } = await this.names(row, root);
    const found = await this.recognised(row, root, d, present.filter((n) => !ours.has(nameKey(n))));
    await this.access.write(() => {
      if (this.access.row(row.project_id)?.folder === row.folder) this.note(row.project_id, d.documentId, NO_VERSION, found?.name ?? '', found?.sha256 ?? '');
    });
  }

  /** `name` vide : aucun dessin de ce document dans le dossier. */
  private note(projectId: string, documentId: string, versionId: string, name: string, sha256: string): void {
    const { db } = this.access.s;
    if (db.get('SELECT 1 AS x FROM document_details WHERE document_id = ?', documentId) === undefined) return;
    db.run('INSERT OR REPLACE INTO project_folder_drawings (document_id, project_id, version_id, file_name, sha256) VALUES (?, ?, ?, ?, ?)', documentId, projectId, versionId, name, sha256);
  }

  private async put(row: FolderRow, d: Due, bytes: Uint8Array, source: string): Promise<void> {
    const { db } = this.access.s;
    const root = join(row.folder, PROJECT_FOLDER_DIRS.documents);
    const sha256 = digest(bytes);
    const { present, ours } = await this.names(row, root);
    const before = this.written(d.documentId) ?? (await this.recognised(row, root, d, present.filter((n) => !ours.has(nameKey(n)))));
    const taken = new Set([...present.map(nameKey), ...ours]);
    let name = before?.name ?? d.wanted;
    const file = { root, name };
    const now = before === null ? null : await this.access.ask(row, 'content', file);
    if (now === null || now.sha256 !== sha256) {
      if (before !== null) {
        this.access.requireOwned();
        // Celui que l'application a noté, ou celui qu'un collègue a écrit depuis sous ce nom.
        const own = now !== null && (now.sha256 === before.sha256 || (await this.hasMark(row, root, name, d.documentId)));
        const gone = now === null || (own && (await this.access.ask(row, 'remove', { file, stamp: now.stamp })) !== 'edited');
        if (gone) taken.delete(nameKey(name));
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
      if (kept) this.note(row.project_id, d.documentId, d.versionId, name, sha256);
    });
    if (!kept) await this.access.ask(row, 'remove', { file: { root, name }, stamp: null }).catch(() => undefined);
  }

  private written(documentId: string): Written | null {
    return this.access.s.db.get<Written>("SELECT file_name AS name, sha256 FROM project_folder_drawings WHERE document_id = ? AND file_name <> ''", documentId) ?? null;
  }

  /** Dessin de ce document déjà là sans être noté, quelle que soit la version ou la personne qui l'a écrit. */
  private async recognised(row: FolderRow, root: string, d: Due, free: string[]): Promise<Written | null> {
    const among = free.filter((n) => isVariant(n, d.wanted)).sort((a, b) => Number(nameKey(b) === nameKey(d.wanted)) - Number(nameKey(a) === nameKey(d.wanted)));
    for (const name of among) {
      if (!(await this.hasMark(row, root, name, d.documentId))) continue;
      const now = await this.access.ask(row, 'content', { root, name });
      if (now !== null) return { name, sha256: now.sha256 };
    }
    return null;
  }

  private async hasMark(row: FolderRow, root: string, name: string, documentId: string): Promise<boolean> {
    const read = await this.access.ask(row, 'readStart', { dir: root, name, max: READ_MAX });
    return read !== null && read.size === read.bytes.byteLength && isOwn(read.bytes, documentId);
  }

  /** Dossier changé : ceux qui y sont déjà seront reconnus, les autres écrits. */
  forget(projectId: string): void {
    this.access.s.db.run('DELETE FROM project_folder_drawings WHERE project_id = ?', projectId);
  }

  /** Dessins écrits, à retirer du dossier s'ils n'ont pas été retouchés. */
  placed(projectId: string): PlacedFile[] {
    return this.access.s.db
      .all<{ file_name: string; sha256: string }>('SELECT file_name, sha256 FROM project_folder_drawings WHERE project_id = ? AND file_name <> \'\'', projectId)
      .map((f) => ({ dir: 'documents' as const, ...f, made: true as const }));
  }
}
