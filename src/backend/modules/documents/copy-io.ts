/**
 * Documents — copie en flux des fichiers, sources choisies et refus de place, partagés par les couches du service (`service.ts`, US-053).
 */
import { createHash } from 'node:crypto';
import { chmodSync, closeSync, fstatSync, fsyncSync, lstatSync, openSync, readSync, statSync, unlinkSync, writeSync, type BigIntStats, type Stats } from '../../util/fs';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { MAX_ONE_INPUT_BYTES } from '../../../core/documents/one';
import { makeWritable, publishWithoutReplace, renameWithRetrySync } from '../../util/files';
import { ensureFolderOf, freshTemporary, presentSync, writeRefusal } from '../../util/temp-files';
import { openNoFollowSync, READ_NONBLOCK, readBoundedFile } from '../../util/bounded-file';
import { samePlace } from '../../util/place';
import { isAltered } from '../../workspace/kept-contents';
import { MOUNT_ADVICE } from '../../workspace/mount-port';
import { ADAPTERS } from './adapters';
import { CONVERTED_PIECES } from './conversions';
import { READ_TOOL_MAX_BYTES, textTooLargeNote } from './package';
import { readerFor } from './readers';
import { isProgramFile, PROGRAM_IMPORT_REFUSAL } from '../../../core/documents/program-files';
import { ZipReader, ZipWriter } from '../../util/zip';
import { COPY_PLACE, type MountRefusal, WRITE_FAILURE, isAbsent } from './service-support';

/* ------------------------------------------------------------------ Copie en flux des documents (T2b, D-SD-5) */

/** Taille des blocs de la lecture et de l'écriture en flux d'un document (1 Mio). */
export const DOCUMENT_CHUNK_BYTES = 1024 * 1024;
let copyChunk: Buffer | undefined;

/**
 * Lecture et écriture d'un bloc de la copie en flux. Remplaçables par un essai seulement (disque plein simulé, relevé de
 * la mémoire à chaque bloc) ; le produit ne les change jamais.
 */
export const documentCopyIo = {
  read: (fd: number, buffer: Buffer): number => readSync(fd, buffer, 0, buffer.length, null),
  write: (fd: number, buffer: Buffer, length: number): number => writeSync(fd, buffer, 0, length),
};

/** Fichier écrit en flux dans l'espace, pas encore publié : taille et empreinte des octets écrits, calculées au passage. */
export interface StagedFile {
  path: string;
  size: number;
  sha256: string;
}

/** D-288 (Doc-F, ajout) : fichier d'origine copié tel quel, avec son nom, en attente d'être gardé avec sa version. */
export interface KeptOriginal extends StagedFile {
  fileName: string;
}

/** D-288 (Doc-F, relance 1) : ancre de l'original, portée par l'événement d'import (base, historique en ajout seul). */
export interface OriginalAnchor {
  versionId: string;
  fileName: string;
  size: number;
  sha256: string;
}

/** Octets copiés (taille, empreinte), ou source illisible : `absent`, `unreadable`, `longer` (au-delà de `maxBytes`). */
export type CopyOutcome = { size: number; sha256: string } | 'absent' | 'unreadable' | 'longer';

export const NO_SPACE_CODES = new Set(['ENOSPC', 'EDQUOT']);

export function systemCodeOf(e: unknown): string | undefined {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code !== '' ? code : undefined;
}

/**
 * Échec d'une écriture dans l'espace pendant une copie : place insuffisante (`ENOSPC`, `EDQUOT`) dite telle quelle, avec
 * ce qui n'a pas été fait (`what`) ; avec `target`, fichier ouvert ailleurs, dossier muet et nom trop long sont dits aussi
 * (`writeRefusal`) ; autre échec : message commun d'écriture (fichier ouvert dans un éditeur ?).
 */
export function copyWriteFailure(e: unknown, what: string, target?: { path: string; replacing?: boolean }): PosError {
  if (PosError.is(e)) return e;
  const code = systemCodeOf(e);
  if (code && NO_SPACE_CODES.has(code)) {
    return new PosError('INTERNAL', `Place insuffisante sur le disque de l’espace : ${what} ; rien n’a été remplacé. Libérez de la place, puis réessayez.`, { systemCode: code });
  }
  if (target) return writeRefusal(e, target.path, WRITE_FAILURE, target.replacing);
  return new PosError('INTERNAL', WRITE_FAILURE, { message: e instanceof Error ? e.message : String(e), ...(code ? { systemCode: code } : {}) });
}

/** Retire un temporaire de la copie en flux s'il existe (jamais un fichier de la personne : nom propre à l'appel). */
export function removeTemp(path: string): void {
  try {
    unlinkSync(path);
  } catch {
    /* absent ou déjà publié */
  }
}

/** Nom d'un temporaire propre à un appel, à côté de `target` (ignoré par le réalignement : `TEMP_SUFFIX`). */
export const tempBeside = (target: string): string => freshTemporary(dirname(target), `${basename(target)}.`);

/**
 * Copie **en flux** de `source` vers le fichier neuf `temp` (création exclusive), par blocs de `DOCUMENT_CHUNK_BYTES`,
 * empreinte SHA-256 calculée au passage : le fichier n'est jamais chargé en mémoire, quelle que soit sa taille (D-SD-5 :
 * aucune limite de taille d'un document en usage individuel). La source est lue sur un descripteur (`READ_NONBLOCK`,
 * lien jamais suivi avec `noFollow`) : `absent` si elle n'existe pas ; `unreadable` si elle ne peut être lue jusqu'au
 * bout (droits, verrou d'un éditeur, autre chose qu'un fichier ordinaire) ou change de taille pendant la lecture
 * (éditeur qui enregistre) ; `longer` si elle dépasse `maxBytes` (lecture arrêtée là). Une écriture impossible (place
 * insuffisante, droits) lève un refus explicite (`copyWriteFailure`). Hors d'une copie réussie, `temp` est retiré.
 */
export function copyToNewFile(source: string, temp: string, what: string, opts: { noFollow?: boolean; maxBytes?: number; unread?: (e: unknown) => void } = {}): CopyOutcome {
  let input: number;
  try {
    input = opts.noFollow ? openNoFollowSync(source, READ_NONBLOCK) : openSync(source, READ_NONBLOCK);
  } catch (e) {
    opts.unread?.(e);
    return isAbsent(e) ? 'absent' : 'unreadable';
  }
  try {
    return copyFdToNewFile(input, temp, what, { ...(opts.maxBytes === undefined ? {} : { maxBytes: opts.maxBytes }), ...(opts.unread ? { unread: opts.unread } : {}) });
  } finally {
    closeSync(input);
  }
}

/**
 * Corps de la copie en flux, à partir du descripteur `input` déjà ouvert sur la source (D234-IMPORT-DOCUMENT-SANS-LIEN : découpage
 * de `copyToNewFile`, qui garde l'ouverture et la fermeture ; la source choisie sous une racine est copiée sur le descripteur
 * contrôlé par `withChosenSource`). Ne ferme jamais `input` : l'appelant l'a ouvert, il le ferme. Copie **synchrone**, temporaire
 * créé en exclusif, sans borne (D-SD-5) ; `mode` : droits du temporaire créé, là où la plate-forme les applique (défaut : ceux du
 * processus, comme avant). Mêmes résultats que `copyToNewFile` ; hors d'une copie réussie, `temp` est retiré s'il a été créé ici.
 * Une copie par genre (CH-12) : la copie asynchrone est `copyFileAtomic` (`util/files.ts`) ; aucune des deux n'appelle l'autre.
 */
export function copyFdToNewFile(input: number, temp: string, what: string, opts: { maxBytes?: number; mode?: number; unread?: (e: unknown) => void } = {}): CopyOutcome {
  let output: number | null = null;
  let created = false;
  let complete = false;
  try {
    let before: Stats;
    try {
      before = fstatSync(input);
    } catch {
      return 'unreadable';
    }
    if (!before.isFile()) return 'unreadable';
    try {
      ensureFolderOf(temp);
      output = opts.mode === undefined ? openSync(temp, 'wx') : openSync(temp, 'wx', opts.mode);
      created = true;
    } catch (e) {
      throw copyWriteFailure(e, what, { path: temp });
    }
    const hash = createHash('sha256');
    const chunk = (copyChunk ??= Buffer.allocUnsafe(DOCUMENT_CHUNK_BYTES));
    let total = 0;
    for (;;) {
      let n: number;
      try {
        n = documentCopyIo.read(input, chunk);
      } catch (e) {
        opts.unread?.(e);
        return 'unreadable';
      }
      if (n === 0) break;
      total += n;
      if (opts.maxBytes !== undefined && total > opts.maxBytes) return 'longer';
      // Fichier allongé pendant la lecture : d'autres octets que ceux annoncés, relevé à refaire une fois lisible.
      if (total > before.size) return 'unreadable';
      hash.update(chunk.subarray(0, n));
      try {
        for (let done = 0; done < n; ) done += documentCopyIo.write(output, done === 0 ? chunk : chunk.subarray(done), n - done);
      } catch (e) {
        throw copyWriteFailure(e, what, { path: temp });
      }
    }
    try {
      if (total !== before.size || fstatSync(input).size !== before.size) return 'unreadable';
    } catch {
      return 'unreadable';
    }
    try {
      fsyncSync(output);
      const fd = output;
      output = null;
      closeSync(fd);
    } catch (e) {
      throw copyWriteFailure(e, what, { path: temp });
    }
    complete = true;
    return { size: total, sha256: hash.digest('hex') };
  } finally {
    if (output !== null) {
      try {
        closeSync(output);
      } catch {
        /* le refus déjà levé prime */
      }
    }
    if (created && !complete) removeTemp(temp);
  }
}

/**
 * Publie un fichier écrit en flux comme fichier de version : jamais par-dessus un fichier existant (`CONFLICT`), puis en
 * lecture seule. En cas d'échec, l'appelant retire le temporaire (`StagedFile.path`).
 */
export function publishVersionFile(staged: StagedFile, target: string): void {
  try {
    ensureFolderOf(target);
    publishWithoutReplace(staged.path, target);
  } catch (e) {
    if (PosError.is(e) && e.code === 'CONFLICT') throw new PosError('CONFLICT', 'Un fichier de version existe déjà à cet emplacement : rien n’a été remplacé.', { target });
    throw copyWriteFailure(e, 'la version n’a pas été enregistrée', { path: target });
  }
  chmodSync(target, 0o444);
}

/**
 * Remplace `target` (copie de travail) par le fichier complet `temp`, comme `writeFileAtomic` : protection en écriture
 * levée, droits de la copie gardés, renommage ; la copie reste entière jusqu'au renommage. `temp` est retiré si le
 * remplacement échoue (fichier encore ouvert dans un éditeur ?).
 */
export function replaceWithFile(temp: string, target: string): void {
  let replacing = false;
  try {
    replacing = presentSync(target);
    if (replacing) {
      makeWritable(target);
      try {
        chmodSync(temp, statSync(target).mode & 0o7777);
      } catch {
        /* droits par défaut */
      }
    }
    renameWithRetrySync(temp, target);
  } catch (e) {
    removeTemp(temp);
    throw copyWriteFailure(e, 'la copie de travail n’a pas été remplacée', { path: target, replacing });
  }
}

/**
 * Copie en flux `source` vers le fichier complet `target` (copie de travail), contrôlée contre la taille et l'empreinte
 * attendues avant de remplacer quoi que ce soit : d'autres octets ne sont jamais publiés (`WORKSPACE_INVALID` par
 * `altered`). Source absente ou illisible : `missing(outcome)`.
 */
export function copyCheckedTo(
  source: string,
  target: string,
  expected: { size: number; sha256: string },
  what: string,
  refuse: { missing: (outcome: 'absent' | 'unreadable', cause: unknown) => PosError; altered: () => PosError },
): void {
  const temp = tempBeside(target);
  let cause: unknown;
  const copied = copyToNewFile(source, temp, what, { maxBytes: expected.size, unread: (e) => (cause = e) });
  if (copied === 'unreadable' && isAltered(cause)) throw refuse.altered();
  if (copied === 'absent' || copied === 'unreadable') throw refuse.missing(copied, cause);
  if (copied === 'longer' || copied.size !== expected.size || copied.sha256 !== expected.sha256) {
    removeTemp(temp);
    throw refuse.altered();
  }
  replaceWithFile(temp, target);
}

/**
 * Note d'une version dont le texte n'a pas été lu parce que le fichier dépasse la capacité de l'outil qui le lirait
 * (lecteur, adaptateur ou conversion) ; `null` pour un format qu'aucun outil ne lit ou un fichier dans la capacité.
 */
export function capacityNote(fileName: string, size: number): string | null {
  if (size <= READ_TOOL_MAX_BYTES) return null;
  const ext = extname(fileName).toLowerCase();
  const read = !!readerFor(fileName) || ADAPTERS.some((a) => a.extensions.includes(ext)) || ext in CONVERTED_PIECES;
  return read ? textTooLargeNote() : null;
}

/**
 * Comparaison d'un fichier de l'espace à sa taille et à son empreinte enregistrées. `unreadable` : présent mais illisible,
 * jamais confondu avec `missing` par une décision (une copie qu'on n'a pas pu relire n'est ni remplacée ni figée).
 */
export type FileCheck = 'missing' | 'unreadable' | 'same' | 'different';

/**
 * Lecture bornée d'une copie OneNote (`readBoundedFile`, lien jamais suivi). Une erreur système à l'ouverture (copie
 * verrouillée par l'éditeur, déplacée entre le contrôle et la lecture, lien symbolique : EBUSY, ENOENT, ELOOP…) devient
 * un refus propre à ce document : le relevé d'un projet le signale et continue (relecture du correctif du 2026-10-16 :
 * une erreur brute arrêtait encore tout le relevé, « Erreur interne inattendue »). Code système seul en détail.
 */
export function readOneCopy(path: string): Buffer {
  try {
    return readBoundedFile(path, MAX_ONE_INPUT_BYTES, 'La copie OneNote', { noFollow: true, checkMtime: true });
  } catch (e) {
    if (PosError.is(e)) {
      // Au-delà de la capacité du lecteur OneNote (16 Mio) : une copie plus grosse prend le chemin « trop gros pour le
      // lecteur » (T2c, D-SD-14 A, `syncOne`), décidé sur sa taille relevée avant cette lecture ; elle n'arrive ici que si
      // elle a grossi entre ce relevé et la lecture. La cause est dite, rien n'est créé, le relevé suivant la prendra.
      // Taille relevée sans suivre les liens (`lstat`) : sous Windows, sans `O_NOFOLLOW`, la lecture suit un lien posé à
      // la place de la copie ; la taille de sa cible ne doit pas être dite comme celle de la copie (relecture des
      // finitions T2c). Un lien garde alors le refus d'origine, « n'est pas un fichier ordinaire ».
      let size = 0;
      try {
        const st = lstatSync(path);
        if (st.isFile()) size = st.size;
      } catch {
        /* message d'origine */
      }
      if (size > MAX_ONE_INPUT_BYTES) {
        throw new PosError(
          'CONFLICT',
          `La copie OneNote a changé pendant sa lecture : elle pèse maintenant ${Math.ceil(size / 1024 / 1024)} Mio, au-delà de la capacité du lecteur OneNote (${MAX_ONE_INPUT_BYTES / 1024 / 1024} Mio). Aucune version n’a été créée ; la copie modifiée reste sur le disque, relancez la vérification.`,
          { size, maxBytes: MAX_ONE_INPUT_BYTES },
        );
      }
      throw e;
    }
    const code = (e as { code?: unknown } | null)?.code;
    throw copyReadRefusal(true, typeof code === 'string' && code !== '' ? code : null);
  }
}

/**
 * Refus d'une copie de travail qui n'a pas pu être lue, avec son code système (`ELOOP` pour une copie remplacée par un
 * lien, D229-COPIES-SANS-LIEN, décision (A) d'ORCH) : texte OneNote d'origine, mot pour mot ; pour les autres formats,
 * même forme avec un libellé neutre qui dit quoi faire (l'ouverture recrée la copie, `pathToOpen`).
 */
export function copyReadRefusal(isOne: boolean, code: string | null): PosError {
  const known = code ? ` (${code})` : '';
  return new PosError(
    'CONFLICT',
    isOne
      ? `La copie OneNote n’a pas pu être lue${known} : vérifiez qu’elle est fermée dans l’éditeur du poste et toujours à sa place, puis relancez la vérification. Aucune version n’a été créée.`
      : `La copie de travail n’a pas pu être lue${known} : un lien a pris sa place. Ouvrez le document pour recréer la copie depuis sa dernière version, puis réessayez. Aucune version n’a été créée.`,
    code ? { systemCode: code } : undefined,
  );
}

/**
 * Macros du modèle reprises dans le document produit (M3-L-9, ADR-L3-1 (a)) : information tirée des remarques du
 * contenu actif enregistrées à l'import du modèle (aucune règle nouvelle ; jamais exécutées par le produit).
 */
export function macroNotices(templateNotices: string[]): string[] {
  const macros = templateNotices.filter((n) => /^Contenu actif : (Macros|Feuille de macros|Script en ligne)/.test(n)).map((n) => n.replace(/^Contenu actif : /, '').replace(/ : du code .*$/, ''));
  return macros.length ? [`Ce document contient les macros du modèle (${macros.join(' ; ')}) : Project OS ne les exécute jamais ; l’application qui ouvre le fichier peut les exécuter.`] : [];
}

/** Refus d'un fichier programme à l'import (SEC-OUVERTURE-PROGRAMMES) : rien n'est lu, copié ni enregistré. */
export function refuseProgramFile(sourcePath: string): void {
  if (isProgramFile(sourcePath)) throw new PosError('VALIDATION', PROGRAM_IMPORT_REFUSAL);
}

/**
 * Retire le lien `link` lui-même, posé à la place de la copie de travail (`unlink` ne suit pas un lien, sous Windows
 * compris ; D229-COPIES-SANS-LIEN). Échec : refus d'écriture commun, rien n'est recréé.
 */
export function removeLink(link: string): void {
  try {
    unlinkSync(link);
  } catch (e) {
    throw copyWriteFailure(e, 'la copie de travail n’a pas été recréée');
  }
}

/**
 * Dossier d'un document remplacé par un lien (D229-COPIES-SANS-LIEN, décisions (3) et (4) d'ORCH) : rien n'est écrit à
 * travers lui (relevé, publication d'une version, réception) ni changé (`opening` : ouverture de la copie de travail).
 */
export function folderLinkRefusal(link: string, documentDir: string, opening = false, mount: MountRefusal | null = null): PosError {
  const own = link === documentDir;
  if (mount) {
    return new PosError(
      'CONFLICT',
      `${own ? 'Le dossier de ce document' : `Le dossier « ${basename(link)} » de ce document`} est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien ${opening ? 'changé' : 'écrit'}. ${MOUNT_ADVICE}, puis réessayez.`,
      { path: link, mount: { place: mount.place, path: mount.path } },
    );
  }
  return new PosError(
    'CONFLICT',
    `${own ? 'Le dossier de ce document' : `Le dossier « ${basename(link)} » de ce document`} a été remplacé par un lien : Project OS ne le suit pas et n’y a rien ${opening ? 'changé' : 'écrit'}. Remettez ${own ? 'le dossier du document' : 'ce dossier'} à sa place, puis réessayez.`,
    { path: link },
  );
}

/** Descripteur gardé du fichier d'une version à publier, et ce qui a empêché de le protéger (`holdTemplateVersionFile`). */
export interface HeldVersionFile {
  fd: number | null;
  /** Lien (fichier ou dossier du chemin) : rien protégé. */
  linked: boolean;
  /** Autre nœud à ce chemin, sans lien : rien protégé. */
  changed: boolean;
  /** Fichier à plusieurs noms (lien physique) : rien protégé. */
  named: boolean;
}

/** Historique d'un fichier de version à plusieurs noms qu'un abandon n'a pas retiré (Windows). */
export const OTHER_NAME_KEPT = 'un autre nom existe : rien retiré ni changé';

/** Geste local refusé devant un lien dans les modèles : écrire (import, copie, bibliothèque), publier (pas de `chmod`) ou retirer (abandon). */
export type TemplateGesture = 'write' | 'publish' | 'remove';

/**
 * Dossier ou fichier d'un modèle remplacé par un lien (D231-MODELES-SANS-LIEN, m7 de la revue de D229-COPIES-SANS-LIEN) :
 * rien n'est écrit à travers lui (import d'une version, copie, bibliothèque), protégé (publication : pas de `chmod`) ni
 * retiré (abandon d'un brouillon). Ne vaut que pour le geste local : une opération reçue n'est jamais refusée (le point fait foi).
 */
export function templateLinkRefusal(link: string, root: string, gesture: TemplateGesture = 'write', mount: MountRefusal | null = null): PosError {
  const name = relative(root, link).split(sep).join('/');
  const did = gesture === 'publish' ? 'publié ni changé' : gesture === 'remove' ? 'retiré ni changé' : 'écrit';
  if (mount) {
    return new PosError(
      'CONFLICT',
      `Un dossier des modèles est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien ${did}. ${MOUNT_ADVICE}, puis réessayez.`,
      { path: link, mount: { place: mount.place, path: mount.path } },
    );
  }
  const put = gesture === 'write' ? 'dossier ou ce fichier' : gesture === 'remove' ? 'dossier' : 'fichier ou ce dossier';
  return new PosError(
    'CONFLICT',
    `« ${name} », dans les modèles, a été remplacé par un lien : Project OS ne le suit pas et n’y a rien ${did}. Remettez ce ${put} à sa place, puis réessayez.`,
    { path: link },
  );
}

/**
 * Fichier de version de modèle qui a plus d'un nom (lien physique, `nlink` supérieur à 1 ; D231-MODELES-SANS-LIEN, relance 5) :
 * ni un lien symbolique ni un fichier remplacé, un second nom ailleurs sur le disque. Protéger, remplacer ou retirer ce nom
 * par son chemin atteindrait l'autre nom, hors de l'espace : le geste local est refusé (CONFLICT), rien n'est écrit, protégé ni retiré.
 */
export function templateOtherNameRefusal(path: string, gesture: 'publish' | 'import' | 'remove'): PosError {
  const did = gesture === 'remove' ? 'n’a rien retiré ni changé' : `ne l’a ni protégé ni ${gesture === 'publish' ? 'publié' : 'importé'}`;
  return new PosError('CONFLICT', `Ce fichier a un autre nom ailleurs sur le disque (lien physique) : Project OS ${did}. Retirez l’autre nom, puis réessayez.`, { path });
}

/** Windows (ou Windows simulé par les essais, `COPY_PLACE.platform`) : un fichier en lecture seule n'y est retiré qu'en perdant l'attribut, commun à tous ses noms. */
export function onWindows(): boolean {
  return (COPY_PLACE.platform ?? process.platform) === 'win32';
}

/**
 * Relevé final de la source choisie (`readChosenSource`, D-232) : le chemin (`now`, `lstat` bigint) désigne-t-il encore le nœud ouvert
 * et lu (`held`, `fstat` bigint du descripteur), et en est-il le seul nom ? `names` : un second nom ; `changed` : absent, autre chose
 * qu'un fichier ordinaire, ou autre nœud ; `same` sinon. Même nœud : même numéro ; numéro 0 (système de fichiers qui n'en donne pas) :
 * même taille et même date de modification, le recoupement d'`openNoFollowSync` sous Windows. Volume comparé hors Windows seulement
 * (sous Windows, deux API de relevé : risque de faux refus non éprouvé). Limite écrite : sous une vraie course entre processus, le
 * nombre de noms peut se lire 1 pendant le retrait d'un second nom (constaté sous Linux, ext4) ; Node n'offre ni `openat` ni lecture
 * sûre par descripteur de dossier.
 */
export function chosenNodeVerdict(held: BigIntStats, now: BigIntStats | undefined, windows: boolean): 'same' | 'names' | 'changed' {
  if (now === undefined || !now.isFile()) return 'changed';
  if (now.nlink > 1n) return 'names';
  if (!windows && now.dev !== held.dev) return 'changed';
  const sameNode = held.ino !== 0n ? now.ino === held.ino : now.size === held.size && now.mtimeNs === held.mtimeNs;
  return sameNode ? 'same' : 'changed';
}

/**
 * Raison d'un refus de la lecture contrôlée d'une source choisie (`withChosenSource`) : `tookPlace`, un lien a pris la place du
 * fichier entre la marche et l'ouverture ; `link`, le fichier est un lien ou l'un de ses dossiers est un lien ou n'est pas à sa
 * place ; `names`, le fichier a plus d'un nom ; `changed`, le chemin ne désigne plus le nœud ouvert, ou sa taille ou sa date ont
 * changé pendant l'usage.
 */
export type ChosenSourceRefusal = 'tookPlace' | 'link' | 'names' | 'changed';

/**
 * Usage du descripteur contrôlé par `withChosenSource` : `fd` est ouvert en lecture sur la source, `held` est son relevé d'avant
 * l'usage (`fstat` en `bigint`). `verify()` fait les contrôles d'après (voir `withChosenSource`, étape 6) : un usage qui publie
 * lui-même ce qu'il a lu l'appelle juste avant de publier. Dès son premier appel, qu'elle réussisse ou lève un refus, ces contrôles
 * sont tenus pour faits et ne sont jamais refaits : un usage qui attrape son refus ne garde ni ne publie rien. L'usage ne ferme
 * jamais `fd`. Il peut rendre une promesse : la suite s'enchaîne sur elle.
 */
export type ChosenSourceUse<R> = (fd: number, held: BigIntStats, verify: () => void) => R;

/** Réglages de `withChosenSource`, tous facultatifs ; sans eux, le comportement de la lecture d'un modèle (D-232). */
export interface ChosenSourceOptions<R> {
  /** Erreur de l'ouverture (autre qu'un lien) ou du premier relevé : valeur rendue à la place ; absent, l'erreur est relancée. */
  openFailure?: (e: unknown) => R;
  /** Faux pour une valeur dont rien n'a été gardé (copie qui n'a pas abouti) : elle est rendue sans les contrôles d'après. */
  afterUse?: (value: Awaited<R>) => boolean;
  /** Marche à refaire : premier élément lié du chemin, ou `null`. Défaut : la marche de la source choisie (`chosenSourceLink`). */
  walk?: (path: string) => string | null;
  /** Erreur à lever pour un refus ; `path` est l'élément lié pour `link`, le chemin lu sinon. Défaut : les textes des modèles. */
  refusal?: (why: ChosenSourceRefusal, path: string) => unknown;
}

/** Le chemin est un fichier ordinaire qui a plus d'un nom (`lstat` bigint ; ni lien symbolique ni dossier, dont `nlink` ne compte pas les noms). */
export function hasOtherName(path: string): boolean {
  try {
    const st = lstatSync(path, { bigint: true, throwIfNoEntry: false });
    return st !== undefined && st.isFile() && st.nlink > 1n;
  } catch {
    return false;
  }
}

/**
 * Fichier de travail (copie anonymisée, paquet, source de l'espace) remplacé par un lien pendant l'opération : refus CONFLICT,
 * rien n'est lu à travers ni écrit. Tourné sans participe à accorder : « Le paquet… » → « du paquet… », « La copie… » → « de la copie… ».
 */
export function linkTookPlace(subject: string): PosError {
  const owner = subject.startsWith('Le ') ? `du ${subject.slice(3)}` : subject.startsWith('La ') ? `de la ${subject.slice(3)}` : `de ${subject.toLowerCase()}`;
  return new PosError('CONFLICT', `Un lien a pris la place ${owner} pendant l’opération : Project OS ne le suit pas et n’a rien écrit. Réessayez.`);
}

/**
 * Source choisie par la personne, sous la racine des documents ou de l'espace, qui est un lien ou dont un dossier est un lien
 * (D231-MODELES-SANS-LIEN, relance 4, décision du propriétaire D-226 point 8) : jamais lue à travers, rien n'est écrit.
 */
export function chosenSourceLink(link: string, why: 'link' | 'names' = 'link'): PosError {
  if (why === 'names') {
    return new PosError('CONFLICT', 'Le fichier choisi a un autre nom ailleurs sur le disque (lien physique) : Project OS n’a rien importé. Retirez l’autre nom ou choisissez une copie du fichier, puis réessayez.', { path: link });
  }
  return new PosError(
    'CONFLICT',
    `Le fichier choisi est un lien, ou se trouve dans un dossier qui est un lien (« ${basename(link)} ») : Project OS ne le suit pas et n’a rien importé. Choisissez le fichier à son emplacement réel.`,
    { path: link },
  );
}

/** Ferme un descripteur sans erreur (la fermeture d'une précaution ne fait jamais échouer le geste). */
export function closeQuietly(fd: number): void {
  try {
    closeSync(fd);
  } catch {
    /* déjà fermé */
  }
}

/**
 * Source choisie par la personne seulement (`chosenSourceLink`, décision 9 d'ORCH de D233 : hors de la règle à deux signes, lue
 * comme avant). Les dossiers d'un document passent par `placeRefusalOf` (`util/place.ts`, verdict à deux signes).
 * Dossier `dir` sous `root` à sa place (D229-COPIES-SANS-LIEN (5), règle d'`atItsPlace` de `projectfile/shared.ts`) : sous
 * Windows, une jonction vers un chemin de volume (`\\?\Volume{…}\…`) n'est pas vue comme un lien par `lstat` de Node. Son
 * chemin réel doit être celui de `root` suivi du chemin relatif ; à la casse près sous Windows, à la casse et à la forme
 * Unicode près sous macOS (`samePlace`, D-231). Chemin réel qui ne
 * se relève pas : à sa place (jamais un faux refus).
 */
export function atItsPlace(root: string, dir: string): boolean {
  let expected: string;
  let actual: string;
  try {
    expected = join(COPY_PLACE.realpath(root), relative(root, dir));
    actual = COPY_PLACE.realpath(dir);
  } catch {
    return true;
  }
  return samePlace(actual, expected, COPY_PLACE.platform ?? process.platform, dir);
}

/** Retire un fichier sans erreur ; un lien (même sans cible) est retiré lui-même, jamais rendu inscriptible (D229-COPIES-SANS-LIEN (1)). */
export function removeQuietly(path: string): void {
  try {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (!st) return;
    if (!st.isSymbolicLink()) makeWritable(path);
    unlinkSync(path);
  } catch {
    /* fichier orphelin : sans conséquence sur les données */
  }
}

export const normSearch = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/* ------------------------------------------------------------------ Service */

/** Date fixe des entrées d'un paquet rendu reproductible (CH-154) : 1980-01-01 00:00, heure locale comme `dosDateTime`. */
export const MINUTES_FIXED_DATE = new Date(1980, 0, 1, 0, 0, 0);

/** Réécrit un paquet ZIP rendu avec des dates d'entrées fixes (ordre et entrées stockées gardés) : deux rendus égaux à l'octet. */
export function reproducibleZip(raw: Buffer): Buffer {
  const z = ZipReader.fromBytes(raw);
  const w = ZipWriter.inMemory();
  for (const e of z.entries) w.add(e.name, z.read(e), MINUTES_FIXED_DATE, { store: e.method === 0 });
  w.finish();
  return w.bytes();
}
