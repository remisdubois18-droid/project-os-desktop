/**
 * Pièces jointes retirées (D-1031), dans la corbeille de ce poste. Les remettre, c'est les ajouter de nouveau par la méthode de leur module
 * (`cardfile.add`, `meetings.addAttachment`), avec toutes ses règles : élément à la corbeille, projet clos, nombre de pièces. La pièce remise a un
 * nouvel identifiant : dans un projet partagé, l'ancien est retiré pour tous. Son image de couverture se choisit de nouveau.
 */
import { PosError } from '../../../core/contracts/errors';
import type { TrashEntry } from '../../../core/trash';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { cardFileName } from '../../../core/domain/card-notes';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import type { RemovedFrom } from '../../workspace/removed-files';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext, TrashSource } from '../types';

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

export async function restoreRemovedFile(ctx: ModuleContext, id: string): Promise<TrashEntry> {
  const s = ctx.requireSession();
  const r = s.db.get<Row>(`${LISTED} AND f.id = ?`, id);
  if (!r) throw new PosError('NOT_FOUND', 'Cette pièce jointe n’est plus dans la corbeille : elle a déjà été restaurée ou effacée.');
  const fileRef = { sha256: r.sha256, size: Number(r.size), fileName: r.file_name };
  if (r.source === 'card_files') await ctx.app.call('cardfile.add', { itemId: r.item_id, fileRef, projectId: r.project_id });
  else await ctx.app.call('meetings.addAttachment', { meetingId: r.item_id, fileRef, projectId: r.project_id });
  // La pièce remise cite déjà le contenu : un arrêt ici la laisserait aussi dans la corbeille, sans rien perdre.
  s.tx(() => s.db.run('DELETE FROM trash_files WHERE id = ?', id));
  return entryOf(r);
}
