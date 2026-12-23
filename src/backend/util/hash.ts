import { createHash } from 'node:crypto';
import { read } from 'node:fs';
import { open } from 'node:fs/promises';
import { promisify } from 'node:util';
import { canonicalJson } from '../../core/domain/canonical';

export function sha256(text: string | Uint8Array): string {
  return createHash('sha256').update(text).digest('hex');
}

export function checksumOf(value: unknown): string {
  return sha256(canonicalJson(value));
}

/** Taille des morceaux lus par `sha256Fd`. */
const HASH_CHUNK = 1024 * 1024;
const readAt = promisify(read);

/**
 * Empreinte SHA-256 d'un **descripteur** déjà ouvert, lu **en flux** par morceaux (A2b-M-1 : jamais tenu en mémoire), par
 * `read` asynchrone à des positions explicites **depuis 0** : une lecture déjà faite sur ce descripteur ne décale rien. Le
 * descripteur n'est **jamais fermé** ici : l'appelant l'a ouvert et contrôlé, il le ferme (D234-CHANGEMENT-DOSSIER : empreinte
 * du nœud vérifié, sans rouvrir le chemin). Seule boucle d'empreinte en flux de ce module (`sha256File` l'appelle). `progress` : appelé à chaque morceau lu.
 */
export async function sha256Fd(fd: number, progress?: () => void): Promise<string> {
  const hash = createHash('sha256');
  const buf = Buffer.allocUnsafe(HASH_CHUNK);
  for (let position = 0; ; ) {
    const { bytesRead } = await readAt(fd, buf, 0, buf.length, position);
    progress?.();
    if (bytesRead === 0) break;
    hash.update(buf.subarray(0, bytesRead));
    position += bytesRead;
  }
  return hash.digest('hex');
}

/** Empreinte SHA-256 d'un fichier lu **en flux** (A2b-M-1 : fichiers volumineux, jamais tenus en mémoire) : ouvert, lu par `sha256Fd`, fermé. */
export async function sha256File(path: string): Promise<string> {
  const file = await open(path, 'r');
  try {
    return await sha256Fd(file.fd);
  } finally {
    await file.close();
  }
}
