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
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { sha256File } from './hash';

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

const conflict = (target: string) => new PosError('CONFLICT', 'Un fichier existe déjà à cet emplacement : rien n’a été remplacé.', { target });

/**
 * Copie atomique **en flux** d'un fichier choisi vers un **nouveau** fichier (A2b-M-1 : fichiers volumineux, audio de
 * réunion) : lecture et écriture par morceaux, sans jamais tenir le fichier entier en mémoire ni bloquer le processus ;
 * empreinte SHA-256 et taille calculées pendant la copie. Temporaire **propre à chaque appel**
 * (`<cible>.<aléa>.project-os-tmp`), synchronisé sur le disque, puis publié sans jamais remplacer une cible existante
 * (lien physique, `CONFLICT` si la cible existe ou apparaît pendant la copie) : deux copies simultanées vers la même
 * cible ne se mélangent pas (vérification de levée des missions 2, A2c-1). `maxBytes` : copie abandonnée dès que la
 * taille lue le dépasse (`VALIDATION`, `details.maxBytes`). En cas d'échec, aucun fichier n'est créé.
 */
export async function copyFileAtomic(
  source: string,
  target: string,
  opts: { failure: string; maxBytes?: number; readOnly?: boolean },
): Promise<{ size: number; sha256: string }> {
  if (opts.maxBytes !== undefined && !(Number.isFinite(opts.maxBytes) && opts.maxBytes >= 0)) {
    throw new PosError('INTERNAL', 'Taille maximale de copie invalide.', { maxBytes: opts.maxBytes });
  }
  mkdirSync(dirname(target), { recursive: true });
  const temp = `${target}.${randomUUID()}${TEMP_SUFFIX}`;
  let created = false;
  try {
    if (existsSync(target)) throw conflict(target);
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
    if (opts.readOnly) chmodSync(temp, 0o444);
    publishWithoutReplace(temp, target);
    return { size, sha256: hash.digest('hex') };
  } catch (e) {
    if (created) removeQuietly(temp);
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', opts.failure, { message: e instanceof Error ? e.message : String(e) });
  }
}

/** Suffixe d'un fichier en cours d'écriture en flux (capture audio, P3-3) : conservé après un incident. */
export const PARTIAL_SUFFIX = '.project-os-partial';

/** Écriture en flux d'un nouveau fichier (capture) : voir `createAppendWriter`. */
export interface AppendWriter {
  /** Fichier partiel en cours d'écriture (conservé après un incident, pour reprise par le module). */
  readonly partialPath: string;
  /** Octets déjà écrits et synchronisés sur le disque. */
  readonly size: number;
  /** Ajoute un morceau, puis synchronise le disque ; refusé au-delà de `maxBytes` (rien de ce morceau n'est écrit). */
  append(chunk: Uint8Array): Promise<void>;
  /** Termine : publie le fichier sous la cible sans jamais remplacer un fichier existant ; rend taille et empreinte. */
  finish(): Promise<{ size: number; sha256: string }>;
  /** Abandonne : ferme et retire le fichier partiel, sauf `keepPartial` (conservé pour reprise). */
  abort(opts?: { keepPartial?: boolean }): Promise<void>;
}

/**
 * Écriture **en flux** d'un **nouveau** fichier, morceau par morceau (pré-câblage P3-3 : capture du micro, chantier M) :
 * fichier partiel exclusif `<cible>.project-os-partial`, chaque morceau synchronisé sur le disque (`fsync`) avant de
 * rendre la main, taille bornée (`maxBytes`), empreinte SHA-256 calculée pendant l'écriture ; `finish` publie sans
 * jamais remplacer une cible existante (`CONFLICT`) ; après un arrêt brutal, le fichier partiel reste avec tout ce qui
 * a été synchronisé (reprise : `publishPartialFile`). Une cible ou un fichier partiel déjà présents : `CONFLICT`.
 */
export async function createAppendWriter(target: string, opts: { failure: string; maxBytes: number; readOnly?: boolean }): Promise<AppendWriter> {
  if (!(Number.isFinite(opts.maxBytes) && opts.maxBytes > 0)) throw new PosError('INTERNAL', 'Taille maximale d’écriture invalide.', { maxBytes: opts.maxBytes });
  mkdirSync(dirname(target), { recursive: true });
  const partialPath = `${target}${PARTIAL_SUFFIX}`;
  if (existsSync(target)) throw conflict(target);
  let handle: Awaited<ReturnType<typeof open>>;
  try {
    handle = await open(partialPath, 'wx');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new PosError('CONFLICT', 'Un fichier partiel existe déjà pour cette cible (capture interrompue) : reprenez-le ou retirez-le d’abord.', { partialPath });
    }
    throw new PosError('INTERNAL', opts.failure, { message: e instanceof Error ? e.message : String(e) });
  }
  const hash = createHash('sha256');
  let size = 0;
  let closed = false;
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const next = queue.then(task, task);
    queue = next.catch(() => undefined);
    return next;
  };
  const fail = (e: unknown): never => {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', opts.failure, { message: e instanceof Error ? e.message : String(e) });
  };
  const closeHandle = async () => {
    if (closed) return;
    closed = true;
    await handle.close();
  };
  return {
    partialPath,
    get size() {
      return size;
    },
    append: (chunk) =>
      serial(async () => {
        if (closed) throw new PosError('CONFLICT', 'Écriture déjà terminée ou abandonnée.');
        if (size + chunk.byteLength > opts.maxBytes) {
          throw new PosError('VALIDATION', `Taille maximale atteinte (${opts.maxBytes} octets) : ce morceau n’a pas été écrit.`, { maxBytes: opts.maxBytes, size });
        }
        try {
          let written = 0;
          while (written < chunk.byteLength) written += (await handle.write(chunk, written, chunk.byteLength - written)).bytesWritten;
          await handle.sync();
        } catch (e) {
          fail(e);
        }
        hash.update(chunk);
        size += chunk.byteLength;
      }),
    finish: () =>
      serial(async () => {
        if (closed) throw new PosError('CONFLICT', 'Écriture déjà terminée ou abandonnée.');
        try {
          await handle.sync();
          await closeHandle();
          if (opts.readOnly) chmodSync(partialPath, 0o444);
          publishWithoutReplace(partialPath, target);
        } catch (e) {
          fail(e);
        }
        return { size, sha256: hash.digest('hex') };
      }),
    abort: (o) =>
      serial(async () => {
        try {
          await closeHandle();
        } finally {
          if (!o?.keepPartial) removeQuietly(partialPath);
        }
      }),
  };
}

/**
 * Reprise d'un fichier partiel laissé par une écriture en flux interrompue : publié sous la cible sans jamais la
 * remplacer (`CONFLICT`), avec sa taille et son empreinte. `NOT_FOUND` s'il n'y a pas de fichier partiel.
 */
export async function publishPartialFile(target: string, opts: { failure: string; readOnly?: boolean }): Promise<{ size: number; sha256: string }> {
  const partialPath = `${target}${PARTIAL_SUFFIX}`;
  if (!existsSync(partialPath)) throw new PosError('NOT_FOUND', 'Aucun fichier partiel à reprendre.', { partialPath });
  if (existsSync(target)) throw conflict(target);
  try {
    const sha256 = await sha256File(partialPath);
    const size = statSync(partialPath).size;
    if (opts.readOnly) chmodSync(partialPath, 0o444);
    publishWithoutReplace(partialPath, target);
    return { size, sha256 };
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', opts.failure, { message: e instanceof Error ? e.message : String(e) });
  }
}

/**
 * Publie `temp` sous le nom `target` sans jamais remplacer un fichier existant : lien physique (échoue si la cible
 * existe), puis retrait du temporaire. Système de fichiers sans liens physiques (certains partages réseau, FAT) :
 * contrôle puis renommage — il reste alors une fenêtre de concurrence, limitée par le verrou de l'espace.
 * Exportée pour les écritures qui ne doivent jamais remplacer un fichier apparu entre-temps (demande R-7).
 */
export function publishWithoutReplace(temp: string, target: string): void {
  try {
    linkSync(temp, target);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') throw conflict(target);
    if (code !== 'EPERM' && code !== 'ENOTSUP' && code !== 'EOPNOTSUPP' && code !== 'ENOSYS' && code !== 'EXDEV') throw e;
    if (existsSync(target)) throw conflict(target);
    renameSync(temp, target);
    return;
  }
  removeQuietly(temp);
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
