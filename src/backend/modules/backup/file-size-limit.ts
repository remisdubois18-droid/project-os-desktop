/**
 * Support qui n'accepte pas de fichier de 4 Go ou plus (clé USB au format FAT32) : constat FSE-12 de l'audit du 21/12/2026.
 *
 * Deux moments :
 * - avant d'écrire (`refuseTooBigForSupport`), seulement quand il est certain que la sauvegarde dépassera la limite : les
 *   fichiers déjà compressés (PDF, images, documents Office) y sont copiés tels quels, leur total est donc un minimum. Une
 *   sauvegarde qui tiendrait une fois compressée n'est jamais refusée ;
 * - à l'échec d'une écriture (`stoppedAtSizeLimit`) : Windows rend « disque plein » quand un fichier atteint la limite du
 *   FAT32, alors qu'il reste de la place. La taille atteinte et la place libre font la différence.
 */
import { closeSync, ftruncateSync, openSync, readSync, rmSync, statfsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { FILE_TOO_BIG_FOR_SUPPORT } from '../../../core/backup/errors';
import { CHUNK, storedWithoutCompression } from './stream-zip';

/** Plus grande taille d'un fichier sur un support FAT32 (4 Gio moins un octet). */
export const FAT32_MAX_FILE_BYTES = 2 ** 32 - 1;
/** Écart toléré sous la limite : la dernière écriture refusée peut porter un bloc chiffré entier. */
const NEAR_LIMIT_BYTES = 64 * 1024 * 1024;
/** `f_type` d'un support FAT sous Linux (`MSDOS_SUPER_MAGIC`) ; Windows rend toujours 0. */
const LINUX_FAT_TYPE = 0x4d44;

/** Accès au système, remplacé par les essais. */
export interface SupportProbe {
  platform: NodeJS.Platform;
  statfs: (dir: string) => { type: number; free: number };
  /** Réserve un fichier de `size` octets sans l'écrire ; lève l'erreur du système si le support refuse cette taille. */
  reserve: (dir: string, size: number) => void;
}

const SYSTEM: SupportProbe = {
  platform: process.platform,
  statfs: (dir) => {
    const s = statfsSync(dir);
    return { type: Number(s.type), free: Number(s.bavail) * Number(s.bsize) };
  },
  reserve: (dir, size) => {
    const path = join(dir, 'taille-maximale');
    const fd = openSync(path, 'wx');
    try {
      ftruncateSync(fd, size);
    } finally {
      closeSync(fd);
      rmSync(path, { force: true });
    }
  },
};

/** Vrai si le support du dossier refuse un fichier de plus de 4 Go ; dans le doute, faux (l'écriture est tentée). */
export function supportLimitedTo4Go(dir: string, probe: SupportProbe = SYSTEM): boolean {
  try {
    const { type, free } = probe.statfs(dir);
    if (probe.platform !== 'win32') return type === LINUX_FAT_TYPE;
    // Pas la place pour l'essai : un refus ne dirait rien du format.
    if (free <= FAT32_MAX_FILE_BYTES + 1 + NEAR_LIMIT_BYTES) return false;
    try {
      probe.reserve(dir, FAT32_MAX_FILE_BYTES + 1);
      return false;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      return code === 'EFBIG' || code === 'ENOSPC';
    }
  } catch {
    return false;
  }
}

/** Le premier bloc du fichier dit s'il sera copié tel quel dans la sauvegarde (même règle que l'écriture). */
function copiedAsIs(path: string): boolean {
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.allocUnsafe(CHUNK);
    return storedWithoutCompression(buf.subarray(0, readSync(fd, buf, 0, buf.length, 0)));
  } finally {
    closeSync(fd);
  }
}

/**
 * Refuse la sauvegarde avant d'écrire quand elle dépassera à coup sûr ce que le support accepte. `dir` : dossier de travail, sur ce
 * support. Le support est interrogé d'abord : sur un disque ordinaire, aucun fichier n'est lu. Sinon les plus gros fichiers sont lus
 * en premier, la main est rendue après chacun, et la lecture s'arrête dès que la réponse est connue.
 */
export function* refuseTooBigForSupport(dir: string, files: readonly { abs: string; size: number }[], probe: SupportProbe = SYSTEM): Generator<void, void, void> {
  let possible = files.reduce((n, f) => n + f.size, 0);
  if (possible <= FAT32_MAX_FILE_BYTES || !supportLimitedTo4Go(dir, probe)) return;
  let certain = 0;
  for (const f of [...files].sort((x, y) => y.size - x.size)) {
    if (copiedAsIs(f.abs)) certain += f.size;
    else possible -= f.size;
    if (certain > FAT32_MAX_FILE_BYTES) {
      throw new PosError('VALIDATION', `La sauvegarde n’a pas été commencée. ${FILE_TOO_BIG_FOR_SUPPORT}`, { code: 'EFBIG', atLeast: certain });
    }
    if (possible <= FAT32_MAX_FILE_BYTES) return;
    yield;
  }
}

/** Écriture arrêtée par la taille maximale d'un fichier, et non par un disque plein. `path` : fichier en cours d'écriture. */
export function stoppedAtSizeLimit(e: unknown, path: string, statfs: SupportProbe['statfs'] = SYSTEM.statfs, sizeOf: (path: string) => number = (p) => statSync(p).size): boolean {
  const code = (e as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'EFBIG') return true;
  if (code !== 'ENOSPC' && code !== 'UNKNOWN') return false;
  try {
    const size = sizeOf(path);
    return size <= FAT32_MAX_FILE_BYTES && size >= FAT32_MAX_FILE_BYTES - NEAR_LIMIT_BYTES && statfs(path).free > NEAR_LIMIT_BYTES;
  } catch {
    return false;
  }
}
