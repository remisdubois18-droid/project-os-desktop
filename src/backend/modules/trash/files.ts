/**
 * Pièces jointes retirées (D-1031), dans la corbeille de ce poste. Les remettre, c'est les ajouter de nouveau par la méthode de leur module
 * (`cardfile.add`, `meetings.addAttachment`), avec toutes ses règles : élément à la corbeille, projet clos, nombre de pièces. La pièce remise a un
 * nouvel identifiant : dans un projet partagé, l'ancien est retiré pour tous. Son image de couverture se choisit de nouveau.
 */
import { PosError } from '../../../core/contracts/errors';
import type { TrashEntry } from '../../../core/trash';
import { newId, UUID_PATTERN } from '../../../core/domain/ids';
import { cardFileName } from '../../../core/domain/card-notes';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import type { RemovedFrom } from '../../workspace/removed-files';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, ModuleContext, TrashSource } from '../types';
import { notePendingFiles, removePendingFiles } from './pending-files';

interface Row {
  id: string;
  source: RemovedFrom;
  project_id: string;
  item_id: string;
  file_name: string;
  size: number;
  sha256: string;
  deleted_at: string;
  deleted_by: string;
  ref: string | null;
  title: string | null;
}

/** Une pièce revenue sous son identifiant (retrait refusé par l'équipe) n'est plus à restaurer. */
const LISTED = `SELECT f.*, i.ref, i.title FROM trash_files f LEFT JOIN items i ON i.id = f.item_id
  WHERE NOT EXISTS (SELECT 1 FROM card_files c WHERE c.id = f.id) AND NOT EXISTS (SELECT 1 FROM meeting_attachments m WHERE m.id = f.id)`;

const entryOf = (r: Row): TrashEntry => ({
  kind: 'file',
  id: r.id,
  projectId: r.project_id,
  ref: null,
  title: r.file_name,
  typeLabel: r.ref === null ? 'Pièce jointe' : `Pièce jointe de ${r.ref} ${r.title}`,
  deletedAt: r.deleted_at,
  deletedBy: r.deleted_by,
});

export const removedFilesSource: TrashSource = {
  kind: 'file',
  list: (s, projectId) => s.db.all<Row>(`${LISTED} AND f.project_id = ?`, projectId).map(entryOf),
  purge: (s, _projectId, ids) => owned(deleteRowsWhere(s.db, 'trash_files', 'id', ids, { sha256Columns: ['sha256'] })),
};

/** Fichiers en clair qu'un autre logiciel retenait peut-être au retrait : chemins refaits d'après les identifiants, jamais lus d'une ligne. */
export function leftOnDisk(s: WorkspaceSession, ids: readonly string[]): { id: string; path: string }[] {
  return ids.flatMap((id) => {
    const r = s.db.get<Row>('SELECT * FROM trash_files WHERE id = ?', id);
    if (!r || !UUID_PATTERN.test(r.id) || !UUID_PATTERN.test(r.item_id) || cardFileName(r.file_name) !== r.file_name) return [];
    return [{ id, path: `files/${r.source === 'card_files' ? 'cards' : 'meetings'}/${r.item_id}/${r.id}-${r.file_name}` }];
  });
}

export const purgeRemovedFilesOf: NonNullable<BackendModule['purgeItemData']> = (s, { itemIds }) => {
  const ids = itemIds.flatMap((item) => s.db.all<{ id: string }>('SELECT id FROM trash_files WHERE item_id = ?', item).map((r) => r.id));
  const files = leftOnDisk(s, ids).map((f) => f.path);
  const rows = owned(deleteRowsWhere(s.db, 'trash_files', 'item_id', itemIds, { sha256Columns: ['sha256'] }));
  return { ...rows, files: [...rows.files, ...files] };
};

/**
 * Identifiants qu'une pièce a portés avant d'être restaurée puis retirée de nouveau : le Journal y cite aussi son nom. Une pièce de même nom,
 * encore jointe ou encore dans la corbeille, garde les siens.
 */
export function formerIds(s: WorkspaceSession, ids: readonly string[]): string[] {
  return ids.flatMap((id) => {
    const r = s.db.get<Row>('SELECT * FROM trash_files WHERE id = ?', id);
    if (!r) return [];
    return s.db
      .all<{ id: string | null }>(
        `SELECT DISTINCT COALESCE(json_extract(data, '$.cardFileId'), json_extract(data, '$.attachmentId')) AS id FROM events
         WHERE entity_id = ? AND json_valid(data) AND json_extract(data, '$.fileName') = ?`,
        r.item_id, r.file_name,
      )
      .flatMap((e) => (typeof e.id === 'string' && UUID_PATTERN.test(e.id) && e.id !== id ? [e.id] : []))
      .filter((other) => !s.db.get('SELECT 1 AS x FROM card_files WHERE id = ?1 UNION SELECT 1 FROM meeting_attachments WHERE id = ?1 UNION SELECT 1 FROM trash_files WHERE id = ?1', other));
  });
}

/** Restaurations en cours : une seconde demande ajouterait la pièce deux fois. */
const restoring = new Set<string>();

export async function restoreRemovedFile(ctx: ModuleContext, id: string): Promise<TrashEntry> {
  if (restoring.has(id)) throw new PosError('CONFLICT', 'Cette pièce jointe est déjà en cours de restauration.');
  restoring.add(id);
  try {
    return await restoreOnce(ctx, id);
  } finally {
    restoring.delete(id);
  }
}

async function restoreOnce(ctx: ModuleContext, id: string): Promise<TrashEntry> {
  const s = ctx.requireSession();
  const r = s.db.get<Row>(`${LISTED} AND f.id = ?`, id);
  if (!r) throw new PosError('NOT_FOUND', 'Cette pièce jointe n’est plus dans la corbeille : elle a déjà été restaurée ou effacée.');
  const fileRef = { sha256: r.sha256, size: Number(r.size), fileName: r.file_name };
  if (r.source === 'card_files') await ctx.app.call('cardfile.add', { itemId: r.item_id, fileRef, projectId: r.project_id });
  else await ctx.app.call('meetings.addAttachment', { meetingId: r.item_id, fileRef, projectId: r.project_id });
  // La pièce remise cite déjà le contenu : un arrêt ici la laisserait aussi dans la corbeille, sans rien perdre.
  // Son ancien fichier, qu'un autre logiciel retenait peut-être, n'appartient plus à aucune ligne.
  const gestureId = newId();
  s.tx(() => {
    for (const { path } of leftOnDisk(s, [id])) notePendingFiles(s, gestureId, id, [{ kind: 'file', path }]);
    s.db.run('DELETE FROM trash_files WHERE id = ?', id);
  });
  removePendingFiles(s, gestureId);
  return entryOf(r);
}
