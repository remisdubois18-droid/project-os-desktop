/**
 * Copies de sécurité d'avant mise à jour (`files/backup/auto/`, écrites par le crochet `beforeMigrate`) : conservation et
 * suppression (audit du 21/12/2026, RCD-09 et FSE-11 ; une seule règle pour les deux constats).
 *
 * - **Conservation** : après une mise à jour **réussie** de l'espace (ouverture menée à terme, migrations de la copie
 *   inscrites dans la base), seules les `BEFORE_UPDATE_KEEP` copies les plus récentes sont gardées, celle qui vient d'être
 *   écrite comprise ; les plus anciennes sont effacées. Rien n'est effacé si la copie qui vient d'être écrite n'est pas là.
 * - **Suppression d'une copie** à la demande de la personne (geste « Supprimer… » de la page Sauvegarde, confirmé).
 *
 * Seuls les fichiers que l'application a écrits sont effacés par la conservation : nom `avant-migration-<date>.posbackup`,
 * fichier ordinaire (jamais un lien ni un dossier), dans un dossier des copies qui est vraiment sous l'espace (chemins réels),
 * qui n'est pas en lecture seule (une copie protégée par la personne
 * reste, comme pour la sauvegarde programmée, D-30). L'ordre suit la date du nom, jamais celle du système de fichiers ; la
 * copie qui vient d'être écrite est toujours gardée, même si l'horloge du poste a reculé. Un effacement qui échoue (fichier
 * retenu, droits) laisse la copie : elle sera retirée après la mise à jour suivante. Le contrôle complet des copies à
 * l'affichage (`backup.listAutomatic`, audit ARCH-001) n'est pas allégé : la conservation en borne le nombre.
 */
import { lstatSync, readdirSync, unlinkSync } from 'node:fs';
import { basename, join } from 'node:path';
import { AUTO_BACKUP_DIR, BACKUP_EXTENSION } from '../../../core/backup/format';
import { PosError } from '../../../core/contracts/errors';
import { isWithinDirectory } from '../../util/paths';
import { stampOf } from './erased-copies';

/** Nombre de copies de sécurité d'avant mise à jour gardées après une mise à jour réussie (consigne de l'audit du 21/12). */
export const BEFORE_UPDATE_KEEP = 3;

const autoDir = (directory: string) => join(directory, ...AUTO_BACKUP_DIR.split('/'));

/**
 * Dossier des copies vraiment dans l'espace (chemins réels) : un `files`, `backup` ou `auto` remplacé par un lien ou une
 * jonction vers un dossier extérieur (commun à plusieurs espaces, par exemple) n'est jamais nettoyé.
 */
const insideWorkspace = (directory: string) => isWithinDirectory(directory, autoDir(directory), { strict: true });

/** Fichier ordinaire, inscriptible : une copie que la conservation peut effacer. Lien, dossier, lecture seule : jamais. */
function erasable(path: string): { size: number } | null {
  const st = lstatSync(path);
  if (!st.isFile() || (st.mode & 0o200) === 0) return null;
  return { size: st.size };
}

/**
 * Efface les copies d'avant mise à jour en trop, après une mise à jour réussie qui vient d'écrire `justWritten` (nom du
 * fichier). Rend les noms effacés (les plus anciens d'abord). Jamais d'exception pour un fichier : il reste en place.
 */
export function pruneBeforeUpdateCopies(directory: string, justWritten: string, keep: number = BEFORE_UPDATE_KEEP): string[] {
  const dir = autoDir(directory);
  if (!insideWorkspace(directory)) return [];
  // La copie de cette mise à jour doit être là, non vide : sinon rien n'est effacé (aucune copie récente ne remplacerait les autres).
  try {
    const st = lstatSync(join(dir, justWritten));
    if (!st.isFile() || st.size === 0) return [];
  } catch {
    return [];
  }
  const others = readdirSync(dir)
    .filter((name) => name !== justWritten && name.endsWith(`.${BACKUP_EXTENSION}`))
    .flatMap((name) => {
      const at = stampOf(name);
      return at === null ? [] : [{ name, at }];
    })
    // Plus récentes d'abord ; à date égale, ordre du nom (stable d'un poste à l'autre).
    .sort((a, b) => b.at.localeCompare(a.at) || b.name.localeCompare(a.name));
  const deleted: string[] = [];
  for (const f of others.slice(Math.max(keep - 1, 0)).reverse()) {
    const path = join(dir, f.name);
    try {
      if (!erasable(path)) continue;
      unlinkSync(path);
      deleted.push(f.name);
    } catch {
      /* retenue ou refusée : laissée, retirée après la mise à jour suivante */
    }
  }
  return deleted;
}

/**
 * Supprime une copie de sécurité d'avant mise à jour, à la demande de la personne. `fileName` : nom d'un fichier
 * `.posbackup` du dossier des copies, tel que la liste l'a rendu (jamais un chemin). Refus expliqué : nom qui n'est pas
 * celui d'une copie de ce dossier, copie absente, lien, copie en lecture seule, effacement refusé par le système.
 */
export function deleteBeforeUpdateCopy(directory: string, fileName: string): { fileName: string; size: number } {
  if (basename(fileName) !== fileName || fileName.startsWith('.') || !fileName.toLowerCase().endsWith(`.${BACKUP_EXTENSION}`)) {
    throw new PosError('VALIDATION', 'Ce fichier n’est pas une sauvegarde de sécurité de cet espace : rien n’a été supprimé.', { fileName });
  }
  if (!insideWorkspace(directory)) {
    throw new PosError('VALIDATION', 'Le dossier des sauvegardes de sécurité mène hors de l’espace (lien ou jonction) : rien n’a été supprimé.', { fileName });
  }
  const path = join(autoDir(directory), fileName);
  let file: { size: number } | null;
  try {
    file = erasable(path);
  } catch {
    throw new PosError('NOT_FOUND', 'Cette sauvegarde de sécurité n’existe plus : la liste va être relue.', { fileName });
  }
  if (!file) {
    throw new PosError('VALIDATION', 'Cette sauvegarde de sécurité est protégée (lecture seule) ou n’est pas un fichier ordinaire : rien n’a été supprimé. Retirez la protection dans l’explorateur de fichiers si vous voulez vraiment la supprimer.', { fileName });
  }
  try {
    unlinkSync(path);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') throw new PosError('NOT_FOUND', 'Cette sauvegarde de sécurité n’existe plus : la liste va être relue.', { fileName });
    throw new PosError('VALIDATION', 'Le système a refusé de supprimer cette sauvegarde de sécurité (fichier ouvert par un autre logiciel, droits insuffisants) : rien n’a été supprimé. Fermez le logiciel qui l’utilise puis réessayez.', { fileName, ...(code ? { code } : {}) });
  }
  return { fileName, size: file.size };
}
