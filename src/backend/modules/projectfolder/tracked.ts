/** Fichiers d'un projet qui vivent dans son dossier quand il en a un, et où est leur contenu si la copie de travail manque. */
import { basename } from 'node:path';
import type { Citer } from '../../workspace/awaited-contents';
import { keptName } from '../../workspace/kept-contents';
import { folderFileName, folderSourcesOf, type ProjectFilesDir } from '../../workspace/project-folders';
import type { WorkspaceSession } from '../../workspace/session';
import { INTERNET_ZONE } from '../../util/zone-mark';

export interface TrackedFile {
  /** Chemin du fichier dans l'Espace de travail (« files/… »), son nom partout ailleurs. */
  rel: string;
  dir: ProjectFilesDir;
  /** Nom lisible voulu dans le dossier. */
  wanted: string;
  /** Comment le nommer à la personne. */
  label: string;
  of: 'document' | 'attachment';
  /** Identifiant du document ou de la pièce jointe. */
  id: string;
  /** Zone de Windows à poser sur le fichier (D-377) : 3 et plus, venu d'Internet. */
  zone: number;
  /** Élément supprimé ou archivé : son fichier peut manquer sans rien bloquer. */
  dormant: boolean;
  /**
   * Contenus gardés dans l'Espace de travail, du plus ancien au plus récent : le dernier remplace un fichier absent. Versions d'un
   * document ; contenu d'origine d'une pièce jointe, rangé par empreinte.
   */
  versions: { rel: string; sha256: string; version: number; by: Citer }[];
}

/** Documents gérés et pièces jointes du projet. */
export const trackedFiles = (s: Pick<WorkspaceSession, 'db'>, projectId: string): TrackedFile[] => [...trackedDocuments(s, projectId), ...trackedAttachments(s, projectId)];

interface AttachmentRow {
  id: string;
  itemId: string;
  rel: string;
  fileName: string;
  sha256: string;
  source: 'card_files' | 'meeting_attachments';
  ref: string;
  title: string;
  dormant: number;
}

/** Pièces jointes des éléments et des réunions. Jamais produites par Project OS : toutes portent la marque « venu d'Internet ». */
function trackedAttachments(s: Pick<WorkspaceSession, 'db'>, projectId: string): TrackedFile[] {
  const select = (table: string, owner: string) =>
    `SELECT a.id AS id, i.id AS itemId, a.relative_path AS rel, a.file_name AS fileName, a.sha256, '${table}' AS source, i.ref, i.title, i.deleted_at IS NOT NULL AS dormant, a.added_at AS addedAt FROM ${table} a JOIN items i ON i.id = a.${owner} WHERE i.project_id = ?`;
  return s.db
    .all<AttachmentRow>(`${select('card_files', 'item_id')} UNION ALL ${select('meeting_attachments', 'meeting_id')} ORDER BY ref, addedAt, id`, projectId, projectId)
    .filter(isManagedAttachment)
    .map((a) => ({
      rel: a.rel,
      dir: 'attachments' as const,
      wanted: folderFileName(a, a.fileName),
      label: `« ${a.fileName} » (${a.ref} ${a.title})`,
      of: 'attachment' as const,
      id: a.id,
      zone: INTERNET_ZONE,
      dormant: a.dormant === 1,
      versions: [{ rel: keptName(a.sha256), sha256: a.sha256, version: 1, by: { source: a.source, owner: a.id } }],
    }));
}

/** Chemin tel que l'application l'écrit, pour cette ligne-là ; une autre forme, ou la place d'une autre pièce, n'est jamais suivie. */
const isManagedAttachment = ({ rel, source, itemId, id }: AttachmentRow): boolean =>
  /^files\/(cards|meetings)\/[0-9a-f-]{36}\/[^/\\:\0]+$/i.test(rel) && rel.startsWith(`files/${source === 'card_files' ? 'cards' : 'meetings'}/${itemId}/${id}-`);

/** Documents gérés du projet qui ont au moins une version. Le nom de la copie de travail (référence et titre) est déjà lisible. */
function trackedDocuments(s: Pick<WorkspaceSession, 'db'>, projectId: string): TrackedFile[] {
  const versions = new Map<string, TrackedFile['versions']>();
  for (const v of s.db.all<{ id: string; owner: string; rel: string; sha256: string; version: number }>(
    `SELECT v.document_id AS id, v.id AS owner, v.relative_path AS rel, v.sha256, v.version FROM document_versions v JOIN document_details d ON d.document_id = v.document_id
     WHERE d.project_id = ? ORDER BY v.document_id, v.version`,
    projectId,
  )) {
    const list = versions.get(v.id) ?? [];
    list.push({ rel: v.rel, sha256: v.sha256, version: Number(v.version), by: { source: 'document_versions', owner: v.owner } });
    versions.set(v.id, list);
  }
  const zoneOf = folderSourcesOf(s.db).documentZone ?? (() => 0);
  return s.db
    .all<{ id: string; rel: string; ref: string; title: string; dormant: number }>(
      'SELECT d.document_id AS id, d.working_path AS rel, i.ref, i.title, (i.deleted_at IS NOT NULL OR d.archived_at IS NOT NULL) AS dormant FROM document_details d JOIN items i ON i.id = d.document_id WHERE d.project_id = ? ORDER BY i.ref, d.document_id',
      projectId,
    )
    .filter((d) => versions.has(d.id))
    .map((d) => ({ rel: d.rel, dir: 'documents' as const, wanted: basename(d.rel), label: `${d.ref} « ${d.title} »`, of: 'document' as const, id: d.id, zone: zoneOf(d.id), dormant: d.dormant === 1, versions: versions.get(d.id)! }));
}
