/** Nom d'une sauvegarde qui ne prend jamais la place d'un fichier. */
import { closeSync, openSync, rmSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { renameWithRetrySync } from '../../util/files';

/** Propositions numérotées essayées au plus pour un nom réservé. */
export const RESERVED_NAME_TRIES = 100;

/** `<base> (n)<extension>` : numéro inséré avant l'extension (`Espace (2).posbackup`). */
export const numbered = (destination: string, n: number) => {
  const ext = extname(destination);
  return n === 1 ? destination : `${destination.slice(0, destination.length - ext.length)} (${n})${ext}`;
};

/**
 * Publie `archive` sans jamais remplacer un fichier (sauvegarde programmée, SAV-3) et sans dépendre des liens physiques
 * (refusés par FAT, exFAT et bien des partages) : le nom est **réservé par création exclusive** (`wx`, fichier vide) — nom
 * pris : « (2) », « (3) »… au moment de la publication seulement —, puis l'archive est renommée **sur notre réservation**
 * (reprises contre l'antivirus). `onReserve` reçoit le nom réservé avant le renommage (l'appelant le note dans son état :
 * une réservation vide laissée par un arrêt brutal est retirée au passage suivant). Échec du renommage, ou `onReserve` qui
 * lève : la réservation, encore vide, est retirée et l'archive reste en place. Rend le chemin final.
 *
 * Limites écrites : un arrêt brutal entre la réservation et l'écriture de l'état par `onReserve` laisse un fichier vide au
 * nom final, jamais retiré (il n'est pas dans l'état, et rien n'est effacé sans preuve qu'il nous appartient, R-14) ; le
 * renommage sur une réservation existante (Windows `MoveFileExW`), un antivirus qui la retient, OneDrive qui téléverse la
 * réservation vide et les partages SMB sont à vérifier à la recette Windows.
 */
export function publishOnReservedName(archive: string, destination: string, onReserve?: (path: string) => void): string {
  let reserved: string | null = null;
  let lastError: unknown = null;
  for (let n = 1; n <= RESERVED_NAME_TRIES && reserved === null; n++) {
    const candidate = numbered(destination, n);
    try {
      closeSync(openSync(candidate, 'wx', 0o600));
      reserved = candidate;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      // Nom pris, ou fichier en attente de suppression sous Windows (EPERM, EACCES, EBUSY) : nom suivant.
      if (code !== 'EEXIST' && code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY') throw e;
      lastError = e;
    }
  }
  if (reserved === null) {
    if (lastError && (lastError as NodeJS.ErrnoException).code !== 'EEXIST') throw lastError;
    throw new PosError('CONFLICT', `Aucun nom libre pour la sauvegarde dans le dossier choisi (${RESERVED_NAME_TRIES} essais) : rien n’a été remplacé.`, { destination });
  }
  try {
    onReserve?.(reserved);
    renameWithRetrySync(archive, reserved);
  } catch (e) {
    try {
      if (statSync(reserved).size === 0) rmSync(reserved, { force: true });
    } catch {
      /* réservation déjà absente */
    }
    throw e;
  }
  return reserved;
}
