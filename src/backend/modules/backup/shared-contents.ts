/**
 * Contenus présents à plusieurs places de l'espace (FSE-10), pour qu'une sauvegarde ne les écrive qu'une fois (format 2,
 * `src/core/backup/format.ts`). Mesuré le 22/12/2026 : un document est gardé en copie de travail et en version ; une pièce jointe l'est à
 * chaque place où elle est jointe, et dans `files/.contents`. 300 Mio de fichiers, dont 135 différents, donnaient 303 Mio de sauvegarde.
 */
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { BackupEntry } from '../../../core/backup/format';
import { CONTENTS_DIR } from '../../workspace/layout';
import { CHUNK } from './stream-zip';

export interface ManagedFile {
  /** Chemin dans l'espace (« files/… »). */
  path: string;
  abs: string;
  size: number;
}

/**
 * Pour chaque fichier dont le contenu est déjà celui d'un fichier précédent de la liste : lequel, et l'empreinte lue. Seuls les fichiers de
 * même taille qu'un autre sont lus. Un pas par bloc : l'appelant rend la main et peut annuler.
 */
export function* sharedContents(files: readonly ManagedFile[], onFile: (path: string) => void): Generator<void, Map<string, { path: string; sha256: string }>> {
  const bySize = new Map<number, ManagedFile[]>();
  for (const f of files) {
    if (f.size === 0) continue;
    const same = bySize.get(f.size);
    if (same) same.push(f);
    else bySize.set(f.size, [f]);
  }
  const shared = new Map<string, { path: string; sha256: string }>();
  for (const same of bySize.values()) {
    if (same.length < 2) continue;
    const first = new Map<string, string>();
    for (const f of same) {
      onFile(f.path);
      const sha256 = yield* hashOf(f.abs);
      const known = first.get(sha256);
      if (known === undefined) first.set(sha256, f.path);
      else shared.set(f.path, { path: known, sha256 });
    }
  }
  return shared;
}

function* hashOf(path: string): Generator<void, string> {
  const hash = createHash('sha256');
  const buffer = Buffer.allocUnsafe(CHUNK);
  const fd = openSync(path, 'r');
  try {
    for (;;) {
      const n = readSync(fd, buffer, 0, CHUNK, null);
      if (n === 0) return hash.digest('hex');
      hash.update(buffer.subarray(0, n));
      yield;
    }
  } finally {
    closeSync(fd);
  }
}

/** Recopie, dans un espace en cours de restauration, un contenu déjà extrait vers une autre de ses places ; rend ce qui a été copié. */
export async function copyShared(root: string, from: string, to: string, onBytes: (bytes: number) => void): Promise<BackupEntry> {
  const target = join(root, ...to.split('/'));
  // Mêmes droits que les entrées extraites de l'archive : magasin des contenus fermé et en lecture seule.
  const inStore = to.startsWith(`${CONTENTS_DIR}/`);
  mkdirSync(dirname(target), inStore ? { recursive: true, mode: 0o700 } : { recursive: true });
  const source = await open(join(root, ...from.split('/')), 'r');
  try {
    const copy = await open(target, 'wx', inStore ? 0o400 : 0o666);
    try {
      const hash = createHash('sha256');
      const buffer = Buffer.allocUnsafe(CHUNK);
      let size = 0;
      for (;;) {
        const { bytesRead } = await source.read(buffer, 0, CHUNK, null);
        if (bytesRead === 0) break;
        const chunk = buffer.subarray(0, bytesRead);
        hash.update(chunk);
        await copy.writeFile(chunk);
        size += bytesRead;
        onBytes(bytesRead);
      }
      await copy.sync();
      return { path: to, size, sha256: hash.digest('hex') };
    } finally {
      await copy.close();
    }
  } finally {
    await source.close();
  }
}
