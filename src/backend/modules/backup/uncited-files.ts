/**
 * Fichiers du magasin chiffré que la base ne cite plus (D-500) : geste coupé par un arrêt brutal, base remise à un état plus ancien hors de l'application,
 * fichier retenu au moment d'un effacement. Montrés, et supprimés seulement par la personne. Un contenu qu'une autre colonne de la base cite
 * encore est gardé : un oubli de la table des contenus ne doit rien faire perdre.
 */
import type { UncitedFiles } from '../../../core/contracts/api/backup';
import { formatSize } from '../../../core/domain/text';
import { keptContentsOf, type UncitedFile } from '../../workspace/kept-contents';
import { ORPHAN_MIN_AGE_MS } from '../../workspace/orphan-files';
import type { WorkspaceSession } from '../../workspace/session';
import { knownContents } from '../../workspace/stored-contents';

/** Depuis un jour au moins : un fichier plus récent peut attendre la ligne qui le citera. */
const uncitedOf = (s: WorkspaceSession): UncitedFile[] => keptContentsOf(s.db)?.uncited(knownContents(s.db), Date.parse(s.now()) - ORPHAN_MIN_AGE_MS) ?? [];
const total = (files: readonly UncitedFile[]) => ({ files: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0) });

export function uncitedFiles(s: WorkspaceSession): UncitedFiles | null {
  const all = uncitedOf(s);
  return all.length === 0 ? null : { ...total(all.filter((f) => !f.disputed)), kept: total(all.filter((f) => f.disputed)) };
}

export function removeUncitedFiles(s: WorkspaceSession): { removed: number; bytes: number; left: number } {
  const contents = keptContentsOf(s.db);
  const free = uncitedOf(s).filter((f) => !f.disputed);
  const gone = total(free.filter((f) => contents!.removeFile(f.name)));
  const left = free.length - gone.files;
  if (gone.files > 0) {
    const many = gone.files > 1 ? 's' : '';
    const summary = `${gone.files} fichier${many} gardé${many} sans usage (${formatSize(gone.bytes)}) supprimé${many} définitivement à la demande de la personne.${left > 0 ? ` ${left} retenu${left > 1 ? 's' : ''} par un autre programme.` : ''}`;
    s.tx(() => s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'uncited_files_removed', data: { count: gone.files, bytes: gone.bytes, left, summary } }));
  }
  return { removed: gone.files, bytes: gone.bytes, left };
}
