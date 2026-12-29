/** Nom lisible d'une pièce conservée (document, modèle, enregistrement, import, extension, pièce jointe), d'après la base. */
import type { FileToCheck, FileToCheckKind } from '../../../core/contracts/api/backup';
import type { Db } from '../../db/sqlite';
import type { FileProblem } from '../../workspace/integrity';

export const KIND_OF_TABLE: Readonly<Record<string, FileToCheckKind>> = {
  document_versions: 'document',
  document_template_versions: 'template',
  recordings: 'recording',
  import_batches: 'import',
  extension_versions: 'extension',
  card_files: 'card',
  meeting_attachments: 'meeting',
};

export type Label = Pick<FileToCheck, 'title' | 'project' | 'reference' | 'version' | 'date'>;

/** Requête de libellé tolérante : une table ou une colonne absente (base ancienne) ne donne aucun libellé, jamais un échec. */
function rows<T>(db: Db, sql: string, ...args: unknown[]): T[] {
  try {
    return db.all<T>(sql, ...args);
  } catch {
    return [];
  }
}

/** Libellé lisible d'une pièce : nom du document, du modèle, de l'élément ou du fichier ; projet ; version ; date. */
export function labelOf(db: Db, p: FileProblem): Label {
  type Row = { title: string | null; project: string | null; reference: string | null; version: number | string | null; date: string | null };
  const queries: Record<string, string> = {
    document_versions: `SELECT i.title AS title, pr.name AS project, i.ref AS reference, v.version AS version, v.created_at AS date
      FROM document_versions v LEFT JOIN items i ON i.id = v.document_id LEFT JOIN projects pr ON pr.id = i.project_id WHERE v.relative_path = ?`,
    document_template_versions: `SELECT t.name AS title, NULL AS project, NULL AS reference, v.version AS version, v.created_at AS date
      FROM document_template_versions v LEFT JOIN document_templates t ON t.id = v.template_id WHERE v.relative_path = ?`,
    recordings: `SELECT r.file_name AS title, pr.name AS project, NULL AS reference, NULL AS version, r.created_at AS date
      FROM recordings r LEFT JOIN projects pr ON pr.id = r.project_id WHERE r.file_path = ?`,
    import_batches: `SELECT b.file_name AS title, pr.name AS project, NULL AS reference, NULL AS version, b.created_at AS date
      FROM import_batches b LEFT JOIN projects pr ON pr.id = b.project_id WHERE b.stored_path = ?`,
    extension_versions: `SELECT e.extension_id AS title, NULL AS project, NULL AS reference, e.version AS version, e.installed_at AS date
      FROM extension_versions e WHERE 'files/' || e.stored_path = ?`,
    card_files: `SELECT c.file_name AS title, pr.name AS project, i.ref AS reference, NULL AS version, c.added_at AS date
      FROM card_files c LEFT JOIN items i ON i.id = c.item_id LEFT JOIN projects pr ON pr.id = c.project_id
      WHERE 'files/cards/' || c.item_id || '/' || c.id || '-' || c.file_name = ?`,
    meeting_attachments: `SELECT a.file_name AS title, pr.name AS project, i.ref AS reference, NULL AS version, a.added_at AS date
      FROM meeting_attachments a LEFT JOIN items i ON i.id = a.meeting_id LEFT JOIN projects pr ON pr.id = i.project_id WHERE a.relative_path = ?`,
  };
  const sql = queries[p.table];
  const r = sql ? rows<Row>(db, sql, p.path)[0] : undefined;
  const fallback = p.path.split('/').pop() ?? p.path;
  return {
    title: r?.title ?? fallback,
    project: r?.project ?? null,
    reference: r?.reference ?? null,
    version: r?.version === null || r?.version === undefined ? null : String(r.version),
    date: r?.date ?? null,
  };
}

/** Nom d'une pièce dans un message : genre, référence, titre, version, projet (comme l'écran « Fichiers à vérifier »). */
export function pieceLabel(label: Label, p: Pick<FileProblem, 'table'>): string {
  const kind: Record<FileToCheckKind, string> = {
    document: 'document', template: 'modèle de document', recording: 'enregistrement', import: 'fichier importé', extension: 'extension',
    card: 'pièce jointe d’une carte', meeting: 'pièce jointe d’une réunion', other: 'fichier',
  };
  const ref = label.reference ? `${label.reference} ` : '';
  return `${kind[KIND_OF_TABLE[p.table] ?? 'other']} ${ref}« ${label.title} »${label.version ? `, version ${label.version}` : ''}${label.project ? ` (projet « ${label.project} »)` : ''}`;
}
