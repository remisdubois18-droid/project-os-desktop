/** Fichiers d'un projet qui vivent dans son dossier quand il en a un, et où est leur contenu si la copie de travail manque. */
import { basename } from 'node:path';
import type { ProjectFilesDir } from '../../workspace/project-folders';
import type { WorkspaceSession } from '../../workspace/session';

export interface TrackedFile {
  /** Chemin du fichier dans l'Espace de travail (« files/… »), son nom partout ailleurs. */
  rel: string;
  dir: ProjectFilesDir;
  /** Nom lisible voulu dans le dossier. */
  wanted: string;
  /** Comment le nommer à la personne. */
  label: string;
  documentId: string;
  /** Versions enregistrées, de la plus ancienne à la plus récente : la dernière remplace une copie de travail absente. */
  versions: { rel: string; sha256: string; version: number }[];
}

/** Documents gérés du projet qui ont au moins une version. Le nom de la copie de travail (référence et titre) est déjà lisible. */
export function trackedFiles(s: WorkspaceSession, projectId: string): TrackedFile[] {
  const versions = new Map<string, TrackedFile['versions']>();
  for (const v of s.db.all<{ id: string; rel: string; sha256: string; version: number }>(
    `SELECT v.document_id AS id, v.relative_path AS rel, v.sha256, v.version FROM document_versions v JOIN document_details d ON d.document_id = v.document_id
     WHERE d.project_id = ? ORDER BY v.document_id, v.version`,
    projectId,
  )) {
    const list = versions.get(v.id) ?? [];
    list.push({ rel: v.rel, sha256: v.sha256, version: Number(v.version) });
    versions.set(v.id, list);
  }
  return s.db
    .all<{ id: string; rel: string; ref: string; title: string }>(
      'SELECT d.document_id AS id, d.working_path AS rel, i.ref, i.title FROM document_details d JOIN items i ON i.id = d.document_id WHERE d.project_id = ? ORDER BY i.ref, d.document_id',
      projectId,
    )
    .filter((d) => versions.has(d.id))
    .map((d) => ({ rel: d.rel, dir: 'documents' as const, wanted: basename(d.rel), label: `${d.ref} « ${d.title} »`, documentId: d.id, versions: versions.get(d.id)! }));
}
