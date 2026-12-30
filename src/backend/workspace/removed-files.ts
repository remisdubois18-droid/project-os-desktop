/**
 * Pièces jointes retirées, gardées dans la corbeille de ce poste (D-1031). La ligne quitte `card_files` ou `meeting_attachments` comme avant,
 * pour toute l'équipe ; `trash_files` retient de quoi la remettre, et son contenu reste dans le magasin chiffré de l'Espace de travail
 * (déclencheurs de citation). Table du module `trash` ; écrite ici parce qu'un module n'en importe pas un autre.
 */
import { dirname } from 'node:path';
import type { FileRef } from '../../core/contracts/capture';
import { PosError } from '../../core/contracts/errors';
import type { FilesPort } from '../modules/types';
import { existsSync, lstatSync } from '../util/fs';
import type { WorkspaceSession } from './session';
import { onShares, shareRootOf, withShareScope } from './share-run';
import { dropRefused, isWhole, keptContentsOf, removeUnusedContent } from './kept-contents';

export type RemovedFrom = 'card_files' | 'meeting_attachments';

export interface RemovedFile {
  id: string;
  source: RemovedFrom;
  projectId: string;
  itemId: string;
  fileName: string;
  size: number;
  sha256: string;
  addedAt: string;
  addedBy: string;
}

/** À appeler dans la transaction qui retire la pièce. */
export function keepRemovedFile(s: WorkspaceSession, f: RemovedFile): void {
  s.db.run(
    `INSERT OR REPLACE INTO trash_files (id, source, project_id, item_id, file_name, size, sha256, added_at, added_by, deleted_at, deleted_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    f.id, f.source, f.projectId, f.itemId, f.fileName, f.size, f.sha256, f.addedAt, f.addedBy, s.now(), s.actor.name,
  );
}

/**
 * Un fichier ordinaire de cette taille est là ; `false` : absence ou autre contenu, prouvés. Toute autre erreur se lève. `folder` : la pièce est
 * dans le dossier d'un projet ; ce dossier parti tout entier ne prouve rien.
 */
function holds(path: string, size: number, folder: boolean): boolean {
  try {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (folder && st === undefined && !existsSync(dirname(path)))
      throw new PosError('NOT_FOUND', 'Le dossier de ce projet est introuvable pour le moment : la pièce n’est pas retirée, sa seule copie y est peut-être.');
    return st !== undefined && st.isFile() && st.size === size;
  } catch (e) {
    if ((e as { code?: string }).code === 'ENOTDIR') return false;
    throw e;
  }
}

/**
 * Retire une pièce en gardant son contenu : `act(true)` si le magasin l'a, ou s'il a pu être repris du fichier de la pièce (`pathOf`),
 * relu en entier ; `act(false)` si ce contenu n'existe plus nulle part ici : il n'y aurait rien à restaurer. L'absence se prouve : un disque
 * qui ne répond pas, un fichier retenu ou un magasin qui refuse la copie refusent le retrait. La pièce ne part pas sans copie.
 */
export async function removeKeeping<T>(s: WorkspaceSession, files: FilesPort | null, ref: FileRef, pathOf: () => string | null | Promise<string | null>, act: (kept: boolean) => T): Promise<T> {
  if (files === null) return act(false);
  // Relu en entier : un contenu abîmé dans le magasin ne vaut pas le fichier en clair, qui part avec la ligne.
  const contents = keptContentsOf(s.db);
  if (files.has(ref) && (contents === null || (await isWhole(contents, ref.sha256)))) return act(true);
  const path = await pathOf();
  if (path === null) return act(false);
  let added = false;
  const stage = (from: string) => files.stage(from, { maxBytes: ref.size, onAdded: () => (added = true) });
  // Dossier de projet sur un partage (D-490) : le programme à part apporte le fichier sur le poste, il est lu là.
  const staged =
    shareRootOf(s, path) === null
      ? holds(path, ref.size, false) ? await stage(path) : null
      : await withShareScope(s, async () => {
          const local = await onShares(s, () => (holds(path, ref.size, true) ? path : null), (found, bring) => found && bring(found));
          return local === null ? null : stage(local);
        });
  if (staged === null) return act(false);
  // Un autre contenu que celui enregistré n'est pas la pièce : il ne reste pas dans le magasin.
  const same = staged.sha256 === ref.sha256;
  const done = await dropRefused(s.db, { sha256: staged.sha256, added }, async () => act(same));
  if (added && !same) removeUnusedContent(s.db, staged.sha256);
  return done;
}
