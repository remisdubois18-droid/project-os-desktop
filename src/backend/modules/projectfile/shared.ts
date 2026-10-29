/**
 * Dossier réservé aux fichiers du projet dans le dossier partagé (F2, UC-42 partiel) : `projets-partages`, à la racine du
 * Dossier des documents de ce poste. Le chemin est **toujours dérivé** du réglage du poste (jamais saisi, jamais construit par
 * un écran) ; le dossier réservé n'est jamais un lien ni un fichier. Aucune écriture ici pour l'état : `inspectReserved` lit.
 */
import { lstat, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { PROJECT_FILES_DIR } from '../../../core/contracts/project-file';
import type { Db } from '../../db/sqlite';
import { documentsFolderOf } from '../../workspace/integrity';

export const reservedPathOf = (folder: string): string => join(folder, PROJECT_FILES_DIR);

export type ReservedState =
  /** Aucun Dossier des documents réglé sur ce poste. */
  | { kind: 'none' }
  /** Le dossier partagé ou son dossier réservé ne peut pas être lu (introuvable, pas un dossier, lien, droits). */
  | { kind: 'unreachable'; folder: string; path: string; message: string }
  /** Dossier partagé joignable, dossier réservé pas encore créé. */
  | { kind: 'absent'; folder: string; path: string }
  | { kind: 'ready'; folder: string; path: string };

const down = (folder: string, why: string): string => `Le dossier partagé « ${folder} » est injoignable : ${why}`;

/** Relève l'état du dossier partagé et du dossier réservé sans rien écrire (ni témoin, ni dossier). */
export async function inspectReserved(db: Db): Promise<ReservedState> {
  const folder = documentsFolderOf(db);
  if (folder === null) return { kind: 'none' };
  const path = reservedPathOf(folder);
  try {
    if (!(await stat(folder)).isDirectory()) return { kind: 'unreachable', folder, path, message: down(folder, 'ce n’est pas un dossier.') };
  } catch {
    return { kind: 'unreachable', folder, path, message: down(folder, 'il est introuvable (lecteur réseau déconnecté, dossier déplacé ou supprimé ?).') };
  }
  let st;
  try {
    st = await lstat(path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { kind: 'absent', folder, path };
    return { kind: 'unreachable', folder, path, message: down(folder, `le dossier « ${PROJECT_FILES_DIR} » n’est pas lisible avec vos droits.`) };
  }
  if (!st.isDirectory()) {
    // Un lien (même vers un dossier) ou un fichier à cette place n'est jamais suivi.
    return { kind: 'unreachable', folder, path, message: down(folder, `« ${PROJECT_FILES_DIR} » n’est pas un dossier ordinaire (c’est un lien ou un fichier) : il n’est pas lu.`) };
  }
  return { kind: 'ready', folder, path };
}
