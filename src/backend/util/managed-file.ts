/**
 * Fichier géré d'un module sur ce poste (pièces jointes des réunions, D2B : pièces jointes des cartes) : état relevé sur le
 * disque, cause lisible d'un échec de pose, forme d'un identifiant qui bâtit un chemin. Extrait de `meetings/service.ts` sans
 * changer une valeur ni une phrase : une seule fonction pour tous les modules (CTRL-5).
 */
import { lstatSync } from 'node:fs';
import { PosError } from '../../core/contracts/errors';
import { UUID_PATTERN } from '../../core/domain/ids';

export type ManagedFileState = 'available' | 'modified' | 'missing' | 'inaccessible';

export const ioCode = (e: unknown): string | null => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : null);

/** Cause lisible d'un échec de pose du fichier dans le dossier de l'espace (message d'avant C5, inchangé). */
export function copyFailureReason(e: unknown): string {
  // Refus motivé du magasin (FilesPort) : sa cause est déjà lisible ; un parent occupé garde le libellé d'origine.
  if (PosError.is(e)) {
    if (/occupe ce chemin/.test(e.message)) return 'le dossier des pièces jointes est occupé par un fichier';
    return e.message;
  }
  switch (ioCode(e)) {
    case 'ENOSPC':
      return 'espace disque insuffisant';
    case 'EACCES':
    case 'EPERM':
      return 'accès refusé au dossier de l’espace';
    case 'EROFS':
      return 'dossier de l’espace en lecture seule';
    case 'EEXIST':
    case 'ENOTDIR':
      return 'le dossier des pièces jointes est occupé par un fichier';
    default:
      return 'erreur d’écriture sur le disque';
  }
}

/**
 * Un identifiant imposé par une opération rejouée (`createdIds`) ou porté par un objet reçu d'un autre poste bâtit le chemin de
 * ses fichiers : il n'a d'autre forme que celle d'un identifiant créé par l'application (SEC-REPLAY-IDENTIFIANTS). Refus avant
 * toute écriture, au point comme au récepteur. `message` : la phrase du module appelant.
 */
export function assertPathId(id: string, message: string): void {
  if (!UUID_PATTERN.test(id)) throw new PosError('VALIDATION', message);
}

/**
 * État du fichier au chemin donné, relevé par `lstatSync` **sans suivre de lien** (REP-20261009-2130) : rien (`ENOENT`/`ENOTDIR`)
 * → `missing` ; lien → `inaccessible` (les liens ne sont jamais ouverts) ; autre chose qu'un fichier ordinaire → `inaccessible` ;
 * taille différente de `size` → `modified` ; sinon `available`. Relevé à chaque lecture, jamais stocké. `detail` est technique :
 * un écran ne le montre pas.
 */
export function fileStateOf(size: number, absolutePath: string): { state: ManagedFileState; detail: string | null } {
  let state: ManagedFileState;
  let detail: string | null = null;
  try {
    const st = lstatSync(absolutePath);
    if (st.isSymbolicLink()) {
      state = 'inaccessible';
      detail = 'lien : jamais ouvert par Project OS';
    } else if (!st.isFile()) {
      state = 'inaccessible';
      detail = 'n’est pas un fichier ordinaire';
    } else if (st.size !== size) {
      state = 'modified';
    } else {
      state = 'available';
    }
  } catch (e) {
    const code = ioCode(e);
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      state = 'missing';
    } else {
      state = 'inaccessible';
      detail = `accès refusé ou fichier verrouillé (${code ?? 'erreur inconnue'})`;
    }
  }
  return { state, detail };
}
