/**
 * Écriture atomique d'un fichier (C-J-2, CH-11) : temporaire exclusif `<cible>.project-os-tmp`, écrit puis synchronisé
 * sur le disque (`fsync`), puis renommé sur la cible ; en cas d'échec, le temporaire est retiré et rien n'est remplacé.
 * Le temporaire porte un suffixe propre au logiciel : un fichier de l'utilisateur voisin de la cible (`.part`, `.tmp`…)
 * n'est jamais touché ; seul un temporaire laissé par une écriture interrompue du logiciel est remplacé (revue de la
 * relance 3 de J). Les droits de la cible ne changent que sur demande (`replaceReadOnly`, fichiers de l'espace) : un
 * fichier de l'utilisateur protégé en écriture n'est pas remplacé ; un fichier remplacé garde les droits de la cible
 * (un fichier privé reste privé : revue des relances 3 et 4 de J, NOUVEAU-J4-3). Un échec rend toujours le message
 * demandé, même si le temporaire ne peut pas être retiré (NOUVEAU-J4-2).
 * `readOnly` : version figée, mise en lecture seule, jamais écrite par-dessus une version existante.
 */
import { createHash } from 'node:crypto';
import { chmodSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname } from 'node:path';
import { PosError } from '../../core/contracts/errors';

/** Suffixe du temporaire d'une écriture atomique (`CONTRACTS.md` §3 : fichier temporaire du logiciel, supprimé après usage). */
export const TEMP_SUFFIX = '.project-os-tmp';

export function writeFileAtomic(target: string, content: Uint8Array | string, opts: { readOnly?: boolean; replaceReadOnly?: boolean; failure: string }): void {
  mkdirSync(dirname(target), { recursive: true });
  const temp = `${target}${TEMP_SUFFIX}`;
  let created = false;
  try {
    // Reste d'une écriture interrompue du logiciel : remplacé ; autre chose que ce fichier (un dossier) : échec expliqué.
    if (existsSync(temp) && statSync(temp).isFile()) unlinkSync(temp);
    // Écriture exclusive du temporaire : un autre fichier du même nom n'est jamais réutilisé.
    const fd = openSync(temp, 'wx');
    created = true;
    try {
      writeFileSync(fd, content);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    if (opts.readOnly && existsSync(target)) throw new PosError('CONFLICT', 'Un fichier de version existe déjà à cet emplacement : rien n’a été remplacé.', { target });
    if (!opts.replaceReadOnly && existsSync(target) && (statSync(target).mode & 0o200) === 0) {
      throw new PosError('CONFLICT', 'Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez.', { target });
    }
    if (opts.replaceReadOnly && existsSync(target)) makeWritable(target);
    if (!opts.readOnly && existsSync(target)) keepMode(target, temp);
    renameSync(temp, target);
    if (opts.readOnly) chmodSync(target, 0o444);
  } catch (e) {
    if (created) removeQuietly(temp);
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', opts.failure, { message: e instanceof Error ? e.message : String(e) });
  }
}

/** Taille des morceaux lus et écrits par `copyFileAtomic`. */
const COPY_CHUNK = 1024 * 1024;

/**
 * Copie atomique **en flux** d'un fichier choisi vers un **nouveau** fichier (A2b-M-1 : fichiers volumineux, audio de
 * réunion) : lecture et écriture par morceaux, sans jamais tenir le fichier entier en mémoire ni bloquer le processus ;
 * empreinte SHA-256 et taille calculées pendant la copie ; même temporaire que `writeFileAtomic`, synchronisé puis
 * renommé. Une cible existante n'est jamais remplacée (`CONFLICT`). `maxBytes` : copie abandonnée dès que la taille lue
 * le dépasse (`VALIDATION`, `details.maxBytes`). En cas d'échec, rien n'est créé.
 */
export async function copyFileAtomic(
  source: string,
  target: string,
  opts: { failure: string; maxBytes?: number; readOnly?: boolean },
): Promise<{ size: number; sha256: string }> {
  mkdirSync(dirname(target), { recursive: true });
  const temp = `${target}${TEMP_SUFFIX}`;
  let created = false;
  try {
    if (existsSync(target)) throw new PosError('CONFLICT', 'Un fichier existe déjà à cet emplacement : rien n’a été remplacé.', { target });
    if (existsSync(temp) && statSync(temp).isFile()) unlinkSync(temp);
    const hash = createHash('sha256');
    let size = 0;
    const input = await open(source, 'r');
    try {
      const output = await open(temp, 'wx');
      created = true;
      try {
        const buf = Buffer.allocUnsafe(COPY_CHUNK);
        for (;;) {
          const { bytesRead } = await input.read(buf, 0, buf.length, null);
          if (bytesRead === 0) break;
          size += bytesRead;
          if (opts.maxBytes !== undefined && size > opts.maxBytes) {
            throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale (${opts.maxBytes} octets) : rien n’a été copié.`, { maxBytes: opts.maxBytes });
          }
          hash.update(buf.subarray(0, bytesRead));
          let written = 0;
          while (written < bytesRead) written += (await output.write(buf, written, bytesRead - written)).bytesWritten;
        }
        await output.sync();
      } finally {
        await output.close();
      }
    } finally {
      await input.close();
    }
    // La cible a pu apparaître pendant la copie : elle n'est pas remplacée.
    if (existsSync(target)) throw new PosError('CONFLICT', 'Un fichier existe déjà à cet emplacement : rien n’a été remplacé.', { target });
    renameSync(temp, target);
    if (opts.readOnly) chmodSync(target, 0o444);
    return { size, sha256: hash.digest('hex') };
  } catch (e) {
    if (created) removeQuietly(temp);
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', opts.failure, { message: e instanceof Error ? e.message : String(e) });
  }
}

/** Reporte les droits de la cible sur le temporaire avant le renommage ; sans effet si c'est impossible. */
function keepMode(target: string, temp: string): void {
  try {
    chmodSync(temp, statSync(target).mode & 0o7777);
  } catch {
    /* droits par défaut */
  }
}

function removeQuietly(path: string): void {
  try {
    unlinkSync(path);
  } catch {
    /* le message d'échec demandé prime */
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
