/**
 * Écriture atomique d'un fichier (C-J-2, CH-11) : temporaire exclusif et propre au poste (`temp-files.ts`), écrit puis
 * synchronisé sur le disque (`fsync`), puis renommé sur la cible ; en cas d'échec, le temporaire est retiré et rien n'est
 * remplacé. Un fichier voisin de la cible n'est jamais touché ; seul un temporaire laissé par une écriture interrompue de ce
 * poste est retiré. Les droits de la cible ne changent que sur demande (`replaceReadOnly`, fichiers de l'espace) : un
 * fichier de l'utilisateur protégé en écriture n'est pas remplacé ; un fichier remplacé garde les droits de la cible
 * (un fichier privé reste privé : revue des relances 3 et 4 de J, NOUVEAU-J4-3). Un échec rend toujours le message
 * demandé, même si le temporaire ne peut pas être retiré (NOUVEAU-J4-2).
 * `readOnly` : version figée, mise en lecture seule, jamais écrite par-dessus une version existante.
 */
import { createHash } from 'node:crypto';
import { chmodSync, closeSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readAsync, readdirSync, renameSync, rmdirSync, statSync, unlinkSync, withReadFd, writeFileSync } from './fs';
import { open, rm } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { isTransientFsError } from '../../core/backup/errors';
import { PosError } from '../../core/contracts/errors';
import { requireTrustedAncestry } from './ancestry';
import { TEMP_SUFFIX, ensureFolderOf, presentSync, removeTemporary, requireNameFits, sweepLeftovers, temporaryFor, writeRefusal } from './temp-files';

export { TEMP_SUFFIX };

const sleepSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Renommage avec nouveaux essais (RCD-07, audit du 21/12/2026 ; déplacé d'`modules/backup/archive.ts`) : sous Windows, un
 * antivirus ou l'indexation retient brièvement les fichiers neufs (EPERM, EBUSY, EACCES). Jusqu'à 8 nouveaux essais,
 * espacés de 50 ms de plus à chaque fois (1,8 s au plus) ; toute autre erreur, ou la même au-delà, est rendue telle quelle.
 */
export function renameWithRetrySync(from: string, to: string, rename: (from: string, to: string) => void = renameSync): void {
  for (let attempt = 0; ; attempt++) {
    try {
      rename(from, to);
      return;
    } catch (e) {
      if (attempt >= 8 || !isTransientFsError((e as NodeJS.ErrnoException | undefined)?.code)) throw e;
      sleepSync(50 * (attempt + 1));
    }
  }
}

/**
 * `lstat` sans suivre de lien ; `null` quand l'élément (ou un parent) est absent — un chemin dont un
 * élément manque ne cache rien : les éléments créés ensuite le seront sous le dernier dossier vérifié.
 */
function lstatIfExists(path: string): ReturnType<typeof lstatSync> | null {
  try {
    return lstatSync(path);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw e;
  }
}

const LINK_REFUSED = 'Un lien (symbolique ou jonction) occupe un élément du chemin : écriture refusée, jamais hors de la racine déclarée.';

/**
 * Confinement d'une écriture sous `within` (CH-80, constat D-6) : la cible doit être **strictement**
 * sous la racine déclarée ; la racine, chaque ancêtre existant de la cible et la cible elle-même sont
 * relevés par `lstat` — un lien (symbolique, ou jonction sous Windows) refuse l'écriture **avant tout
 * effet**, de même qu'un ancêtre existant qui n'est pas un dossier. POSIX : la marche de
 * `requireTrustedAncestry` applique en outre la politique du magasin de contenus (lien d'un autre
 * compte, dossier étranger ou inscriptible par tous) ; sous Windows, où cette marche est éteinte, le
 * relevé `lstat` de chaque élément refuse les jonctions. Appelée avant toute création : une marche
 * interrompue sur un élément absent est admise — `mkdirSync` créera les dossiers sous le dernier
 * ancêtre vérifié.
 */
export function requireConfinedPath(target: string, within: string): void {
  const root = resolve(within);
  const full = resolve(target);
  const rel = relative(root, full);
  if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new PosError('VALIDATION', 'La cible est hors de la racine déclarée : écriture refusée.', { target, within });
  }
  // Ancêtres **au-dessus** de la racine : politique du magasin (lien d'un autre compte, dossier étranger
  // ou inscriptible par tous), POSIX seulement — sous Windows : limite écrite seulement (même règle que
  // le magasin de contenus). Un fichier à la place d'un dossier y refuse aussi l'écriture.
  const above = requireTrustedAncestry(dirname(root));
  if (above?.notDir) {
    throw new PosError('VALIDATION', 'Un fichier occupe un élément du chemin : écriture refusée.', { target, within });
  }
  // **Dans** la racine (elle-même incluse) : aucun lien n'est admis, même posé par l'utilisateur — il
  // détournerait l'écriture hors de `within`. `lstat` de chaque élément, arrêt au premier absent.
  const pending = dirname(full).slice(root.length).split(sep).filter((p) => p.length > 0);
  let cur = root;
  for (;;) {
    const st = lstatIfExists(cur);
    if (!st) break;
    if (st.isSymbolicLink()) throw new PosError('VALIDATION', LINK_REFUSED, { target, within });
    if (!st.isDirectory()) throw new PosError('VALIDATION', 'Un fichier occupe un élément du chemin : écriture refusée.', { target, within });
    const part = pending.shift();
    if (part === undefined) break;
    cur = join(cur, part);
  }
  const st = lstatIfExists(full);
  if (st?.isSymbolicLink()) throw new PosError('VALIDATION', LINK_REFUSED, { target, within });
}

export function writeFileAtomic(target: string, content: Uint8Array | string, opts: { readOnly?: boolean; replaceReadOnly?: boolean; within?: string; failure: string }): void {
  if (opts.within !== undefined) requireConfinedPath(target, opts.within);
  requireNameFits(target);
  ensureFolderOf(target);
  const temp = temporaryFor(target);
  let created = false;
  let replacing = false;
  try {
    sweepLeftovers(dirname(target));
    // Écriture exclusive du temporaire : un autre fichier du même nom n'est jamais réutilisé.
    const fd = openSync(temp, 'wx');
    created = true;
    try {
      writeFileSync(fd, content);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    const present = presentSync(target);
    if (opts.readOnly && present) throw new PosError('CONFLICT', 'Un fichier de version existe déjà à cet emplacement : rien n’a été remplacé.', { target });
    if (!opts.replaceReadOnly && present && (statSync(target).mode & 0o200) === 0) {
      throw new PosError('CONFLICT', 'Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez.', { target });
    }
    if (opts.replaceReadOnly && present) makeWritable(target);
    if (!opts.readOnly && present) keepMode(target, temp);
    // Un dossier à cette place n'est pas un fichier tenu par un logiciel, même si Windows rend le même code.
    replacing = present && !statSync(target).isDirectory();
    renameWithRetrySync(temp, target);
    created = false;
    if (opts.readOnly) chmodSync(target, 0o444);
  } catch (e) {
    if (created) removeTemporary(temp);
    throw writeRefusal(e, target, opts.failure, replacing);
  }
}

/** Taille des morceaux lus et écrits par `copyFileAtomic`. */
const COPY_CHUNK = 1024 * 1024;

const conflict = (target: string) => new PosError('CONFLICT', 'Un fichier existe déjà à cet emplacement : rien n’a été remplacé.', { target });

/**
 * Copie atomique **en flux** d'un fichier choisi vers un **nouveau** fichier (A2b-M-1 : fichiers volumineux, audio de
 * réunion) : lecture et écriture par morceaux, sans jamais tenir le fichier entier en mémoire ni bloquer le processus ;
 * empreinte SHA-256 et taille calculées pendant la copie. Temporaire **propre à chaque appel**
 * (`temp-files.ts`), synchronisé sur le disque, puis publié sans jamais remplacer une cible existante
 * (lien physique, `CONFLICT` si la cible existe ou apparaît pendant la copie) : deux copies simultanées vers la même
 * cible ne se mélangent pas (vérification de levée des missions 2, A2c-1). `maxBytes` : copie abandonnée dès que la
 * taille lue le dépasse (`VALIDATION`, `details.maxBytes`). En cas d'échec, aucun fichier n'est créé.
 *
 * Options de D234-CHANGEMENT-DOSSIER (étape a ; sans elles, rien ne change) :
 * - `sourceFd` : descripteur **déjà ouvert et contrôlé** par l'appelant ; `source` n'est alors pas ouvert (il ne sert qu'aux
 *   messages) ; le descripteur est lu à des positions explicites **depuis 0** (une lecture déjà faite ne décale rien) et
 *   n'est **jamais fermé** ici : ce qui est copié est le nœud vérifié, même si le chemin a été remplacé depuis ;
 * - `beforePublish` : contrôle appelé **après** la copie dans le temporaire (synchronisé et fermé), **avant** la
 *   publication, avec la taille, l'empreinte et le chemin du temporaire ; s'il rend faux, le temporaire est retiré et rien
 *   n'est publié (résultat `null`) ; une exception y est une erreur comme une autre (temporaire retiré, erreur rendue).
 * Ordre gardé dans tous les cas : dossier de la cible → relevé de la cible → ouverture de la source
 * (sauf `sourceFd`) → temporaire exclusif (`'wx'`, droits par défaut : il devient le fichier publié) → `beforePublish` →
 * `publishWithoutReplace`.
 */
export interface CopyFileAtomicOptions {
  failure: string;
  maxBytes?: number;
  readOnly?: boolean;
  within?: string;
  /** Descripteur déjà ouvert à lire à la place de `source` (lu depuis 0, jamais fermé par `copyFileAtomic`). */
  sourceFd?: number;
  /** Contrôle avant la publication ; faux : temporaire retiré, rien publié, résultat `null`. */
  beforePublish?: (copy: { size: number; sha256: string; temp: string }) => Promise<boolean>;
  /** Appelé à chaque morceau copié ; une exception y arrête la copie. */
  progress?: () => void;
}

export function copyFileAtomic(
  source: string,
  target: string,
  opts: CopyFileAtomicOptions & { beforePublish: NonNullable<CopyFileAtomicOptions['beforePublish']> },
): Promise<{ size: number; sha256: string } | null>;
export function copyFileAtomic(source: string, target: string, opts: Omit<CopyFileAtomicOptions, 'beforePublish'> & { beforePublish?: undefined }): Promise<{ size: number; sha256: string }>;
export async function copyFileAtomic(source: string, target: string, opts: CopyFileAtomicOptions): Promise<{ size: number; sha256: string } | null> {
  if (opts.maxBytes !== undefined && !(Number.isFinite(opts.maxBytes) && opts.maxBytes >= 0)) {
    throw new PosError('INTERNAL', 'Taille maximale de copie invalide.', { maxBytes: opts.maxBytes });
  }
  if (opts.sourceFd !== undefined && !(Number.isInteger(opts.sourceFd) && opts.sourceFd >= 0)) {
    throw new PosError('INTERNAL', 'Descripteur de copie invalide.', { sourceFd: opts.sourceFd });
  }
  if (opts.within !== undefined) requireConfinedPath(target, opts.within);
  requireNameFits(target);
  ensureFolderOf(target);
  const temp = temporaryFor(target);
  let created = false;
  try {
    sweepLeftovers(dirname(target));
    if (presentSync(target)) throw conflict(target);
    const hash = createHash('sha256');
    let size = 0;
    const copyFrom = async (input: number): Promise<void> => {
      const output = await open(temp, 'wx');
      created = true;
      try {
        const buf = Buffer.allocUnsafe(COPY_CHUNK);
        for (;;) {
          const bytesRead = await readAsync(input, buf, size);
          if (bytesRead === 0) break;
          size += bytesRead;
          if (opts.maxBytes !== undefined && size > opts.maxBytes) {
            throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale (${opts.maxBytes} octets) : rien n’a été copié.`, { maxBytes: opts.maxBytes });
          }
          hash.update(buf.subarray(0, bytesRead));
          let written = 0;
          while (written < bytesRead) written += (await output.write(buf, written, bytesRead - written)).bytesWritten;
          opts.progress?.();
        }
        await output.sync();
      } finally {
        await output.close();
      }
    };
    // Source ouverte ici seulement sans `sourceFd` (et fermée ici) ; un descripteur reçu est lu depuis 0 et laissé ouvert.
    if (opts.sourceFd === undefined) await withReadFd(source, copyFrom);
    else await copyFrom(opts.sourceFd);
    const sha256 = hash.digest('hex');
    if (opts.beforePublish && !(await opts.beforePublish({ size, sha256, temp }))) {
      removeTemporary(temp);
      created = false;
      return null;
    }
    if (opts.readOnly) chmodSync(temp, 0o444);
    publishWithoutReplace(temp, target, { within: opts.within });
    return { size, sha256 };
  } catch (e) {
    if (created) removeTemporary(temp);
    throw writeRefusal(e, target, opts.failure);
  }
}

/** Suffixe d'un fichier en cours d'écriture en flux (capture audio, P3-3) : conservé après un incident. */
export const PARTIAL_SUFFIX = '.project-os-partial';

/** Écriture en flux d'un nouveau fichier (capture) : voir `createAppendWriter`. */
export interface AppendWriter {
  /** Fichier en cours d'écriture : il garde ce nom, avec tout ce qui a été synchronisé. */
  readonly partialPath: string;
  /** Octets reçus, écrits et synchronisés sur le disque. */
  readonly size: number;
  /** Ajoute un morceau, puis synchronise le disque ; refusé au-delà de `maxBytes` (rien de ce morceau n'est écrit). */
  append(chunk: Uint8Array): Promise<void>;
  /** Termine l'écriture ; le fichier reste sous son nom partiel. Rend taille et empreinte de ce qui a été reçu. */
  finish(): Promise<{ size: number; sha256: string }>;
  /** Abandonne : ferme et retire le fichier partiel, sauf `keepPartial` (conservé pour reprise). */
  abort(opts?: { keepPartial?: boolean }): Promise<void>;
}

/**
 * Écriture **en flux** d'un **nouveau** fichier, morceau par morceau (pré-câblage P3-3 : capture du micro, chantier M) :
 * fichier partiel exclusif `<cible>.project-os-partial`, chaque morceau synchronisé sur le disque (`fsync`) avant de
 * rendre la main, taille bornée (`maxBytes`), empreinte SHA-256 des morceaux reçus calculée pendant l'écriture. Après un arrêt
 * brutal, le fichier partiel reste avec tout ce qui a été synchronisé. Un fichier partiel déjà présent : `CONFLICT`.
 * `head` est écrit d'abord ; `seal` rend les octets à écrire pour un morceau.
 */
export async function createAppendWriter(target: string, opts: { failure: string; maxBytes: number; within?: string; head?: Uint8Array; seal?: (chunk: Uint8Array) => Uint8Array }): Promise<AppendWriter> {
  if (!(Number.isFinite(opts.maxBytes) && opts.maxBytes > 0)) throw new PosError('INTERNAL', 'Taille maximale d’écriture invalide.', { maxBytes: opts.maxBytes });
  if (opts.within !== undefined) requireConfinedPath(target, opts.within);
  mkdirSync(dirname(target), { recursive: true });
  const partialPath = `${target}${PARTIAL_SUFFIX}`;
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
  let written = 0;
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
  /** Tout ou rien : un morceau écrit à moitié (disque plein) est repris, sinon les suivants ne se reliraient pas. */
  const write = async (bytes: Uint8Array) => {
    try {
      for (let done = 0; done < bytes.byteLength; ) done += (await handle.write(bytes, done, bytes.byteLength - done, written + done)).bytesWritten;
      await handle.sync();
      written += bytes.byteLength;
    } catch (e) {
      await handle.truncate(written).catch(() => undefined);
      fail(e);
    }
  };
  if (opts.head) {
    try {
      await write(opts.head);
    } catch (e) {
      await closeHandle().catch(() => undefined);
      removeQuietly(partialPath);
      throw e;
    }
  }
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
        await write(opts.seal ? opts.seal(chunk) : chunk);
        hash.update(chunk);
        size += chunk.byteLength;
      }),
    finish: () =>
      serial(async () => {
        if (closed) throw new PosError('CONFLICT', 'Écriture déjà terminée ou abandonnée.');
        try {
          await handle.sync();
          await closeHandle();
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
 * Publie `temp` sous le nom `target` sans jamais remplacer un fichier existant : lien physique (échoue si la cible
 * existe), puis retrait du temporaire. Système de fichiers sans liens physiques (certains partages réseau, FAT) :
 * contrôle puis renommage — il reste alors une fenêtre de concurrence, limitée par le verrou de l'espace.
 * Exportée pour les écritures qui ne doivent jamais remplacer un fichier apparu entre-temps (demande R-7).
 */
export function publishWithoutReplace(temp: string, target: string, opts: { within?: string } = {}): void {
  if (opts.within !== undefined) requireConfinedPath(target, opts.within);
  try {
    linkSync(temp, target);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') throw conflict(target);
    if (code !== 'EPERM' && code !== 'ENOTSUP' && code !== 'EOPNOTSUPP' && code !== 'ENOSYS' && code !== 'EXDEV') throw e;
    if (presentSync(target)) throw conflict(target);
    renameWithRetrySync(temp, target);
    return;
  }
  removeTemporary(temp);
}

/** Reporte les droits de la cible sur le temporaire avant le renommage ; sans effet si c'est impossible. */
function keepMode(target: string, temp: string): void {
  try {
    chmodSync(temp, statSync(target).mode & 0o7777);
  } catch {
    /* droits par défaut */
  }
}

export function removeQuietly(path: string): void {
  try {
    unlinkSync(path);
  } catch {
    /* le message d'échec demandé prime */
  }
}

/**
 * Rend un fichier modifiable (avant remplacement ou suppression) ; sans effet si c'est impossible. Un lien (symbolique ou
 * jonction) est refusé (D229-COPIES-SANS-LIEN) : `chmod` le suivrait et lèverait la protection en écriture du fichier
 * visé ; relevé sans le suivre (`lstat`), rien n'est touché. Aucun fichier de l'espace n'est légitimement un lien.
 * Limite : un lien posé entre ce relevé et `chmod` est encore suivi (pas de `lchmod` hors macOS).
 */
export function makeWritable(path: string): void {
  let link = false;
  try {
    link = lstatSync(path).isSymbolicLink();
  } catch {
    /* absent ou non relevé : `chmod` ci-dessous, sans effet s'il échoue */
  }
  if (link) {
    throw new PosError('VALIDATION', `Un lien a pris la place du fichier « ${basename(path)} » : Project OS ne le suit pas, ne change pas les droits du fichier visé et n’a rien remplacé. Remettez à cet emplacement le fichier lui-même, puis réessayez.`, { path });
  }
  try {
    chmodSync(path, 0o644);
  } catch {
    /* sans effet */
  }
}

/**
 * Fichier privé du poste ou du point (coffre `.posvault`, `vault.json`, protections des codes, réglages, secrets,
 * jetons du point — revue du 2026-10-14 zone 1 m-5 et m-13) : temporaire `<cible>.tmp-<pid>` **recréé** (un reste
 * d'écriture interrompue est retiré, jamais réutilisé avec ses anciens droits), ouvert en exclusif avec le mode 0600,
 * contenu synchronisé sur le disque (`fsync`) avant le renommage, puis le dossier (POSIX) : une coupure ne laisse
 * jamais une cible vide ou tronquée — l'ancienne version ou la nouvelle, entière. Échec : temporaire retiré, cible
 * intacte, erreur d'origine relancée.
 */
export function writePrivateFileDurable(target: string, content: Uint8Array | string): void {
  const temp = `${target}.tmp-${process.pid}`;
  removeQuietly(temp);
  try {
    const fd = openSync(temp, 'wx', 0o600);
    try {
      writeFileSync(fd, content);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    chmodSync(temp, 0o600);
    renameWithRetrySync(temp, target);
  } catch (e) {
    removeQuietly(temp);
    throw e;
  }
  syncDirectory(dirname(target));
}

/** Synchronise l'entrée de répertoire après un renommage (POSIX) ; sans effet sous Windows ou si le système le refuse. */
export function syncDirectory(dir: string): void {
  if (process.platform === 'win32') return;
  try {
    const fd = openSync(dir, 'r');
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch {
    /* système de fichiers sans synchronisation de répertoire : le contenu, lui, est déjà sur le disque */
  }
}

/**
 * Attend que ce qui vient d'être renommé ou créé dans `dir` soit sur le disque, avant de dire une opération faite (D-1281). Windows ne
 * synchronise pas un dossier : un petit fichier y est écrit jusqu'au disque, puis retiré. NTFS inscrit ses changements dans l'ordre, le
 * renommage d'avant part donc avec lui (déduit de son fonctionnement, non essayé sur une vraie coupure). Refus : rien n'échoue, le contenu,
 * lui, est déjà sur le disque.
 */
export function settleRename(dir: string, platform: NodeJS.Platform = process.platform): void {
  if (platform !== 'win32') return syncDirectory(dir);
  const witness = temporaryFor(join(dir, '.project-os'));
  try {
    sweepLeftovers(dir);
    const fd = openSync(witness, 'wx', 0o600);
    try {
      writeFileSync(fd, 'Project OS');
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch {
    /* dossier où rien ne s'écrit : voir ci-dessus */
  }
  removeTemporary(witness);
}

/**
 * Refus passagers du retrait d'un dossier de travail (fichier tout juste écrit ouvert par l'antivirus ou l'indexation,
 * poignée d'un processus fils pas encore relâchée) : repris. Même liste que `station.ts` (`LOCKED`).
 */
const TRANSIENT_REMOVAL = new Set(['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY']);

/** Essais du retrait d'un dossier de travail, espacés de 50 ms × n : 1,4 s d'attente au plus. */
export const WORK_DIRECTORY_REMOVAL_ATTEMPTS = 8;

/** Issue du retrait d'un dossier de travail : jamais d'exception (`removeWorkDirectory`). */
export type WorkDirectoryRemoval = { removed: true } | { removed: false; code: string };

/**
 * Retrait d'un dossier de travail privé du logiciel (copie d'une source, d'un composant, résultats d'un processus fils),
 * dont les fichiers sont écrits en 0o400, soit l'attribut lecture seule sous Windows. Ne lève jamais : rend l'issue, que
 * l'appelant transforme en avertissement (`runInWorkDirectory`). Un dossier déjà absent compte comme retiré.
 *
 * `fs.promises.rm` et non `rmSync` (recette Windows du 2026-10-15, export XLSB : fenêtre restée ouverte) :
 * - lu dans les sources de Node 24.21.0 (celui d'Electron 44.7.0), non exécuté sous Windows : `rmSync` passe par
 *   `std::filesystem::remove_all` ; `rm` passe par le `rimraf` de Node, dont l'effacement (`uv_fs_unlink`, libuv 1.52)
 *   demande `FILE_DISPOSITION_IGNORE_READONLY_ATTRIBUTE` (repli sans effacement POSIX : l'attribut est d'abord retiré) ;
 *   sur EPERM, `rimraf` rend encore le fichier inscriptible (`chmod` 0o666) avant de l'effacer ;
 * - hypothèse, non exécutée sous Windows : dans le processus principal (Electron, lié à libc++), `remove_all` refuse un
 *   fichier en lecture seule (nodejs/node#64374). Electron 44.7.0 embarque le correctif nodejs/node#64453 (lu dans ses
 *   correctifs de Node), mais celui-ci ne réagit qu'à `operation_not_permitted`, alors que libc++ (sources LLVM lues)
 *   rapporte ERROR_ACCESS_DENIED comme `permission_denied` : rien ne montre qu'il couvre ce cas. `node` (STL de
 *   Microsoft) supprime ces fichiers : les essais lancés sous `node` ne le voient pas.
 * Reprises bornées sur un refus passager ; asynchrone : le processus principal n'est pas bloqué pendant l'attente.
 */
export async function removeWorkDirectory(directory: string): Promise<WorkDirectoryRemoval> {
  for (let attempt = 1; ; attempt++) {
    try {
      await rm(directory, { recursive: true, force: true });
      return { removed: true };
    } catch (e) {
      const raw = (e as { code?: unknown } | null)?.code;
      const code = typeof raw === 'string' && raw !== '' ? raw : 'UNKNOWN';
      if (attempt >= WORK_DIRECTORY_REMOVAL_ATTEMPTS || !TRANSIENT_REMOVAL.has(code)) return { removed: false, code };
      await new Promise((r) => setTimeout(r, 50 * attempt));
    }
  }
}

/**
 * Exécute `task` dans un dossier de travail privé déjà créé, puis retire ce dossier AVANT de rendre la main
 * (`removeWorkDirectory`). Garanties :
 * - un résultat obtenu n'est jamais perdu à cause du retrait : `leftover` porte alors `notice(directory)`, à montrer à
 *   la personne (le dossier peut contenir une copie de ses données) ;
 * - une erreur de `task` n'est jamais masquée : relancée telle quelle si le dossier est retiré ; sinon une `PosError`
 *   garde son code et ses détails, son message suivi de l'avertissement, et toute autre erreur devient `INTERNAL`
 *   (« Erreur interne inattendue », avertissement, code système seul en détail comme à la frontière de l'API, erreur
 *   d'origine en `cause` pour le journal du poste) ;
 * - aucun dossier n'est laissé sans avertissement.
 */
export async function runInWorkDirectory<T>(
  directory: string,
  task: (directory: string) => Promise<T>,
  notice: (directory: string) => string,
): Promise<{ value: T; leftover: string | undefined }> {
  let value: T;
  try {
    value = await task(directory);
  } catch (e) {
    if ((await removeWorkDirectory(directory)).removed) throw e;
    throw withLeftoverNotice(e, notice(directory));
  }
  return { value, leftover: (await removeWorkDirectory(directory)).removed ? undefined : notice(directory) };
}

/**
 * Refus après un travail dont le dossier est resté : une `PosError` garde son code et ses détails, son message suivi de l'avertissement ; toute autre
 * erreur devient `INTERNAL` (« Erreur interne inattendue », avertissement, code système seul en détail comme à la frontière de l'API, erreur d'origine en
 * `cause` pour le journal du poste).
 */
export function withLeftoverNotice(e: unknown, notice: string): PosError {
  if (PosError.is(e)) return new PosError(e.code, `${e.message} ${notice}`, e.details);
  const code = (e as { code?: unknown } | null)?.code;
  const error = new PosError('INTERNAL', `Erreur interne inattendue. ${notice}`, typeof code === 'string' && code !== '' ? { systemCode: code } : undefined);
  return Object.assign(error, { cause: e });
}

/** Séparateur de chemin en octets, pour les noms parcourus en `buffer` (`removeTreeSync`). */
const PATH_SEPARATOR = Buffer.from(sep);

/**
 * Retrait synchrone d'un chemin (fichier, lien ou dossier entier) **sans `rmSync`**, pour les appelants synchrones
 * (nettoyage des restes de restauration, magasin des contenus) : même
 * défaut que `removeWorkDirectory` — sous Windows, le `rmSync` du processus principal et du point (Node d'Electron, lié
 * à libc++) refuse en EPERM un fichier à l'attribut lecture seule (contenus en 0o400, versions en 0o444), et peut
 * s'arrêter à mi-chemin. Parcours ascendant par `unlinkSync` et `rmdirSync`, qui passent par libuv : son effacement
 * ignore l'attribut lecture seule (lu dans `deps/uv/src/win/fs.c` de Node 24.21.0 ; non exécuté sous Windows ici).
 * Un lien (symbolique, ou jonction vers un chemin `\??\X:\…`) est retiré lui-même, jamais suivi. Absent (ou disparu en
 * cours de route) : rien.
 * Un seul système de fichiers (relecture croisée du 2026-10-16) : un dossier dont l'appareil (`dev` de `lstat` ET de
 * `stat`) diffère de celui de la racine n'est jamais parcouru — rien n'y est lu ni effacé, ni le dossier lui-même ; le
 * retrait s'arrête sur une erreur `EXDEV` qui le nomme. Cas visés :
 * - Windows, « dossier NTFS monté » (jonction `\??\Volume{GUID}\`) : libuv ne le tient pas pour un lien — son `lstat`
 *   se replie sur un `stat` qui suit le montage et rend un dossier du volume monté, et `readdirSync` énumère la racine
 *   de ce volume (lu dans `deps/uv/src/win/fs.c` de Node 24.21.0, non exécuté sous Windows) : ses fichiers étaient
 *   effacés. Décision du parcours éprouvée par imitation des appareils (tests/unit/files-remove-tree-montage.test.ts) ;
 * - Linux, tout montage placé dans l'arbre (disque, tmpfs, FUSE), comme `rm -rf --one-file-system` : vérifié avec un vrai
 *   tmpfs monté dans un espace de noms privé (tests/integration/files-remove-tree-montage-reel.test.ts ; avant
 *   correction, ses fichiers étaient effacés puis le `rmdir` du point de montage levait EBUSY).
 * Limites : un montage lié (`bind`) d'un dossier du même système de fichiers garde le même appareil et reste parcouru ;
 * sous Windows, l'appareil est le numéro de série du volume — deux volumes clonés (copie d'un disque virtuel) peuvent
 * porter le même, et un tel montage serait parcouru (hypothèse lue, non exécutée).
 * Seuls les dossiers sont comparés : sous overlayfs, un fichier peut rendre l'appareil de sa couche d'origine (d'après la
 * documentation du noyau Linux).
 * Noms parcourus en octets (`readdirSync` en `buffer`) : un nom qui n'est pas de l'UTF-8 valide (permis sous Linux, par
 * exemple `caf\xe9` dans un dossier de l'utilisateur) est retiré tel quel, jamais remplacé par un nom voisin (vérifié sous
 * Linux, essai dédié). Lève l'erreur système du premier élément qui résiste ; ce qui précède est déjà retiré (l'appelant
 * décide des reprises).
 */
export function removeTreeSync(path: string | Buffer): void {
  removeTreeOnDevice(path, undefined);
}

/** `device` : appareil de la racine du retrait (`undefined` pour la racine elle-même) ; en `bigint`, valeur exacte. */
function removeTreeOnDevice(path: string | Buffer, device: bigint | undefined): void {
  let stats;
  try {
    stats = lstatSync(path, { bigint: true });
  } catch (e) {
    if ((e as { code?: unknown }).code === 'ENOENT') return;
    throw e;
  }
  try {
    if (stats.isDirectory()) {
      const root = device ?? stats.dev;
      // `stat` suit ce que `readdirSync` suivrait (point d'analyse ouvert sans `FILE_FLAG_OPEN_REPARSE_POINT`) : les deux
      // doivent rester sur l'appareil de la racine, sinon rien n'est lu ni effacé dans ce dossier.
      if (stats.dev !== root || statSync(path, { bigint: true }).dev !== root) throw otherFileSystem(path);
      const base = typeof path === 'string' ? Buffer.from(path) : path;
      for (const name of readdirSync(path, { encoding: 'buffer' })) removeTreeOnDevice(Buffer.concat([base, PATH_SEPARATOR, name]), root);
      rmdirSync(path);
    } else if (stats.isSymbolicLink() && process.platform === 'win32') {
      // Lien vers un dossier (jonction, lien symbolique de dossier) : `unlink` le retire sous Windows ; repli `rmdir`.
      try {
        unlinkSync(path);
      } catch {
        rmdirSync(path);
      }
    } else {
      unlinkSync(path);
    }
  } catch (e) {
    if ((e as { code?: unknown }).code === 'ENOENT') return;
    throw e;
  }
}

/** Refus de `removeTreeSync` devant un dossier d'un autre système de fichiers (point de montage) : erreur système `EXDEV`. */
function otherFileSystem(path: string | Buffer): NodeJS.ErrnoException {
  const text = typeof path === 'string' ? path : path.toString();
  const message = `EXDEV: retrait arrêté, « ${text} » est sur un autre volume ou système de fichiers (point de montage) : jamais parcouru ni vidé, à retirer à la main après l’avoir démonté.`;
  return Object.assign(new Error(message), { code: 'EXDEV', syscall: 'rmdir', path: text });
}
