/** Photo à joindre (D-1430) : le fichier choisi, ou une copie provisoire sans le lieu de la prise de vue. Le fichier choisi n'est jamais modifié. */
import { basename, join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { photoKind, withoutPhotoPlace, type Inflate } from '../../core/documents/photo-place';
import { readBoundedFile } from './bounded-file';
import { removeWorkDirectory } from './files';
import { closeSync, openSync, readSync, writeFileSync } from './fs';
import { temporaryFolder } from './private-dir';

/** Une petite entrée peut se déplier en gigaoctets : la sortie est bornée. */
export const inflateBounded: Inflate = (packed, max) => inflateSync(packed, { maxOutputLength: max });

function headOf(path: string): Uint8Array {
  const fd = openSync(path, 'r');
  try {
    const head = Buffer.alloc(12);
    return head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
}

/** Octets sans le lieu, ou `null`. Un fichier qui ne se lit pas ici est joint tel quel : le geste qui suit dira pourquoi il ne peut pas l'être. */
function cleaned(path: string, maxBytes: number): Uint8Array | null {
  try {
    return photoKind(headOf(path)) === null ? null : withoutPhotoPlace(readBoundedFile(path, maxBytes), inflateBounded);
  } catch {
    return null;
  }
}

/** Appelle `use` avec le fichier à joindre ; `removed` : c'est une copie dont le lieu a été retiré, effacée ensuite. */
export async function withoutPlace<T>(sourcePath: string, opts: { keep: boolean; maxBytes: number }, use: (path: string, removed: boolean) => Promise<T>): Promise<T> {
  const bytes = opts.keep ? null : cleaned(sourcePath, opts.maxBytes);
  if (bytes === null) return use(sourcePath, false);
  const dir = temporaryFolder('pos-photo-');
  try {
    const copy = join(dir, basename(sourcePath));
    writeFileSync(copy, bytes, { flag: 'wx', mode: 0o600 });
    return await use(copy, true);
  } finally {
    await removeWorkDirectory(dir);
  }
}
