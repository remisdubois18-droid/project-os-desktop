/**
 * Écriture atomique d'un fichier (C-J-2, CH-11) : temporaire exclusif `<cible>.part`, écrit puis synchronisé sur le
 * disque (`fsync`), puis renommé sur la cible ; en cas d'échec, le temporaire est retiré et rien n'est remplacé.
 * `readOnly` : version figée, mise en lecture seule, jamais écrite par-dessus une version existante.
 */
import { chmodSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PosError } from '../../core/contracts/errors';

export function writeFileAtomic(target: string, content: Uint8Array | string, opts: { readOnly?: boolean; failure: string }): void {
  mkdirSync(dirname(target), { recursive: true });
  const temp = `${target}.part`;
  try {
    if (existsSync(temp)) unlinkSync(temp);
    // Écriture exclusive du temporaire : un autre fichier du même nom n'est jamais réutilisé.
    const fd = openSync(temp, 'wx');
    try {
      writeFileSync(fd, content);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    if (opts.readOnly && existsSync(target)) throw new PosError('CONFLICT', 'Un fichier de version existe déjà à cet emplacement : rien n’a été remplacé.', { target });
    if (existsSync(target)) makeWritable(target);
    renameSync(temp, target);
    if (opts.readOnly) chmodSync(target, 0o444);
  } catch (e) {
    if (existsSync(temp)) unlinkSync(temp);
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', opts.failure, { message: e instanceof Error ? e.message : String(e) });
  }
}

/** Rend un fichier modifiable (avant remplacement ou suppression) ; sans effet si c'est impossible. */
export function makeWritable(path: string): void {
  try {
    chmodSync(path, 0o644);
  } catch {
    /* sans effet */
  }
}
