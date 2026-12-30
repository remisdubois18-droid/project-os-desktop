/** Place libre d'un disque : ce qu'une opération demande vraiment, et comment le dire. */
import { statfsSync } from 'node:fs';
import { formatSize } from '../../../core/domain/text';

/** Marge de place libre exigée en plus des octets à écrire (restauration ; relecture d'un dossier, s36a2). */
export const FREE_SPACE_MARGIN_BYTES = 16 * 1024 * 1024;

/** Espace libre (octets) sur le volume d'un dossier, ou `null` si le système ne le fournit pas. */
export function freeSpace(dir: string): number | null {
  try {
    const s = statfsSync(dir);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return null;
  }
}

/** Le chiffre dit est celui qui est exigé, marge comprise (D-1283) : « il faut 4,5 Mo, il reste 8,6 Mo » ne disait pas quoi libérer. */
export const roomPhrase = (bytes: number, free: number): string => `il faut ${formatSize(bytes + FREE_SPACE_MARGIN_BYTES)}, il reste ${formatSize(free)}`;
