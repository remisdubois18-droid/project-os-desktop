/**
 * Destination d'un export choisie par l'utilisateur (EC-51, décision R-41, mécanisme commun V7-08 ; lot R3 du
 * chantier R). Une seule règle pour tous les exports :
 * - jamais dans le dossier de l'espace ouvert (`refuseInsideDirectory`, chemin réel, EC-32) ;
 * - un fichier existant n'est remplacé que si la personne l'a confirmé (`overwrite: true`, qui vient de
 *   `shell.chooseSaveTarget` → `replaceConfirmed`, ou d'une confirmation explicite de l'écran) ; sinon `CONFLICT` ;
 * - remplacement atomique (temporaire du même dossier, synchronisé, puis renommage) : jamais d'écriture partielle ;
 *   un fichier protégé en écriture n'est jamais remplacé ; le fichier remplacé garde ses droits (POSIX : mode copié sur
 *   le temporaire). Limite sous Windows (MC55-R-3) : seul l'attribut lecture seule est garanti (refus) ; le
 *   renommage donne au fichier les ACL et attributs du temporaire : ACL explicites, attributs caché ou système de
 *   l'ancien fichier ne sont pas reportés (limites voisines : fiche du chantier R, note d'usage des exports, point 6) ;
 * - chemin, taille, empreinte SHA-256 et `replaced` sont rendus pour que l'appelant trace le remplacement dans
 *   l'historique de son module (l'aide n'écrit aucun historique).
 * Réutilise `writeFileAtomic` et `copyFileAtomic` (`files.ts`) : aucune seconde écriture atomique. Chaque export migre
 * vers cette aide dans les fichiers de son responsable (moments B de L, N, G, M, coordination).
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, statSync } from 'node:fs';
import { basename, dirname, extname } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { copyFileAtomic, publishWithoutReplace, renameWithRetrySync, writeFileAtomic } from './files';
import { sha256File } from './hash';
import { refuseInsideDirectory, requireAbsolute } from './paths';
import { presentSync, removeTemporary, temporaryFor, writeRefusal } from './temp-files';

export interface ExportTarget {
  /** Chemin absolu normalisé de la destination. */
  path: string;
  /** Vrai si un fichier existe à cet emplacement et sera remplacé (remplacement confirmé). */
  replacing: boolean;
}

export interface ExportTargetOptions {
  /** Dossier de l'espace ouvert (`null` : aucun espace, rien n'est refusé à ce titre). */
  workspaceDir: string | null | undefined;
  /** Remplacement confirmé par la personne (fenêtre du système ou confirmation de l'écran). */
  overwrite?: boolean | undefined;
  /** Sujet du message de refus dans l'espace (« Le paquet de méthode exporté »…). */
  what: string;
  /** Exemple de chemin complet pour le message d'un chemin relatif. */
  example: string;
  /**
   * Extension attendue (« .vsdx », MC18-VSDX-7, facultative) : ajoutée au nom choisi s'il n'en porte pas d'autre ou
   * en porte une autre (la fenêtre GTK ne l'ajoute pas) ; les contrôles portent ensuite sur le nom complété, qui n'est
   * jamais remplacé, même avec `overwrite` (MC20-R-3 : la confirmation portait sur le nom choisi).
   */
  extension?: string | undefined;
  /**
   * Contrôle du chemin tapé, avant tout autre contrôle de l'aide : un dossier n'est jamais complété en "dossier.pdf" à
   * côté de lui (CH-12, BAO-22). Facultatif : sans lui, la conduite d'avant est gardée.
   */
  refuseTypedDirectory?: boolean | undefined;
}

/** Refus « le chemin indiqué est un dossier » (texte d'avant, mot pour mot). */
export const EXPORT_DIRECTORY_REFUSAL = 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.';

/**
 * Aide unique du contrôle « le chemin choisi est un dossier » (demande de BAO-22, CH-12) : `VALIDATION` si le chemin
 * existe et est un dossier, avec le détail `{ path }` (sans détail si `details: false`, comme le paquet de méthode).
 * Sert au chemin tapé (option `refuseTypedDirectory`, paquet de méthode) comme au nom complété (`prepareExportTarget`).
 * Aucune autre règle : un fichier, un nom absent ou un lien pendant passent.
 */
export function refuseDirectoryTarget(path: string, { details = true }: { details?: boolean } = {}): void {
  if (existsSync(path) && statSync(path).isDirectory()) {
    throw details ? new PosError('VALIDATION', EXPORT_DIRECTORY_REFUSAL, { path }) : new PosError('VALIDATION', EXPORT_DIRECTORY_REFUSAL);
  }
}

/** Contrôle de la destination, avant toute écriture. */
export function prepareExportTarget(path: string, opts: ExportTargetOptions): ExportTarget {
  if (opts.refuseTypedDirectory) refuseDirectoryTarget(path);
  let target = requireAbsolute(path, opts.example);
  const completed = !!opts.extension && extname(target).toLowerCase() !== opts.extension.toLowerCase();
  if (completed) target = `${target}${opts.extension}`;
  refuseInsideDirectory(opts.workspaceDir, target, opts.what);
  const folder = dirname(target);
  if (!presentOr(folder, '') || !statSync(folder).isDirectory()) {
    throw new PosError('NOT_FOUND', `Le dossier de destination n’existe pas : ${folder}`, { path: folder });
  }
  if (!existsSync(target)) {
    // Lien symbolique pendant (MC18-VSDX-8) : jamais suivi ni remplacé ; message propre au cas.
    let link = false;
    try {
      link = lstatSync(target).isSymbolicLink();
    } catch {
      link = false;
    }
    if (link) {
      throw new PosError('CONFLICT', `« ${basename(target)} » est un lien vers un emplacement absent : rien n’a été écrit. Choisissez un autre nom.`, { path: target });
    }
    return { path: target, replacing: false };
  }
  refuseDirectoryTarget(target);
  // MC20-R-3 : la confirmation de la fenêtre portait sur le nom choisi, pas sur le nom complété : jamais remplacé.
  if (completed) {
    throw new PosError('CONFLICT', `Le fichier « ${basename(target)} » existe déjà : rien n’a été remplacé. Choisissez un autre nom.`, { path: target });
  }
  if (!opts.overwrite) {
    throw new PosError('CONFLICT', `Le fichier « ${basename(target)} » existe déjà : rien n’a été remplacé. Confirmez le remplacement ou choisissez un autre nom.`, { path: target });
  }
  return { path: target, replacing: true };
}

/** Le chemin est-il là ? Un emplacement qui ne répond plus est un refus dit comme tel, jamais une absence. */
function presentOr(target: string, failure: string): boolean {
  try {
    return presentSync(target);
  } catch (e) {
    throw writeRefusal(e, target, failure);
  }
}

/** Ce qu'un export a écrit, pour sa trace. */
export interface ExportWritten {
  path: string;
  size: number;
  sha256: string;
  /** Vrai si un fichier existant a été remplacé (remplacement confirmé). */
  replaced: boolean;
}

/**
 * Écrit le contenu à la destination contrôlée : création, ou remplacement atomique confirmé. Si un fichier est apparu
 * depuis le contrôle alors que le remplacement n'était pas confirmé, rien n'est remplacé (`CONFLICT`). Sans
 * remplacement confirmé, la publication ne remplace jamais un fichier apparu entre-temps (R-7, revue MC10).
 */
export function writeExportFile(target: ExportTarget, content: Uint8Array | string, failure: string): ExportWritten {
  const exists = presentOr(target.path, failure);
  if (exists && !target.replacing) throw new PosError('CONFLICT', `Le fichier « ${basename(target.path)} » existe déjà : rien n’a été remplacé.`, { path: target.path });
  const bytes = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  if (target.replacing) {
    // Temporaire propre à l'appel (MC18-L-8) : un fichier de la personne nommé `<cible>.project-os-tmp` n'est jamais
    // supprimé ni réutilisé.
    const temp = temporaryFor(target.path);
    writeFileAtomic(temp, bytes, { failure });
    replaceWithTemp(temp, target.path, failure);
  } else {
    // Création seule (R-7) : temporaire propre à l'appel, puis publication sans jamais remplacer un fichier apparu
    // entre-temps (`publishWithoutReplace` : `CONFLICT`).
    const temp = temporaryFor(target.path);
    writeFileAtomic(temp, bytes, { failure });
    try {
      publishWithoutReplace(temp, target.path);
    } catch (e) {
      removeTemporary(temp);
      throw writeRefusal(e, target.path, failure);
    }
  }
  return { path: target.path, size: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex'), replaced: exists };
}

/**
 * Écriture **en flux** d'un export (CH-100, levée de la limite CH-85) : le producteur écrit le fichier
 * temporaire exclusif (`temp-files.ts`) **au fil de l'eau** — jamais le document entier
 * matérialisé en mémoire ni deux fois sur disque. Le rappel `write` reçoit le chemin du temporaire et
 * possède son cycle de vie complet (ouverture, écritures, synchronisation, fermeture) ; au retour le
 * temporaire doit être complet et fermé. Publication ensuite identique à `writeExportFile` : renommage
 * seul (aucune recopie) — `publishWithoutReplace` pour une création, `replaceWithTemp` pour un
 * remplacement confirmé. Une écriture interrompue (annulation, erreur) : le temporaire est supprimé
 * et rien ne subsiste à la destination, comme pour les archives `.posbackup`.
 */
export async function streamExportFile(
  target: ExportTarget,
  failure: string,
  write: (tempPath: string) => void | Promise<void>,
): Promise<ExportWritten> {
  const exists = presentOr(target.path, failure);
  if (exists && !target.replacing) throw new PosError('CONFLICT', `Le fichier « ${basename(target.path)} » existe déjà : rien n’a été remplacé.`, { path: target.path });
  const temp = temporaryFor(target.path);
  try {
    await write(temp);
    if (target.replacing) {
      replaceWithTemp(temp, target.path, failure);
    } else {
      publishWithoutReplace(temp, target.path);
    }
  } catch (e) {
    removeTemporary(temp);
    throw writeRefusal(e, target.path, failure);
  }
  const size = statSync(target.path).size;
  const sha256 = await sha256File(target.path);
  return { path: target.path, size, sha256, replaced: exists };
}

/**
 * Copie en flux d'un fichier produit (archive, document) vers la destination contrôlée : copie atomique vers un
 * temporaire unique du même dossier (`copyFileAtomic`), puis renommage sur la cible (remplacement confirmé seulement).
 */
export async function copyExportFile(source: string, target: ExportTarget, failure: string): Promise<ExportWritten> {
  if (!target.replacing) {
    const r = await copyFileAtomic(source, target.path, { failure });
    return { path: target.path, replaced: false, ...r };
  }
  const temp = temporaryFor(target.path);
  const r = await copyFileAtomic(source, temp, { failure });
  return { path: target.path, replaced: replaceWithTemp(temp, target.path, failure), ...r };
}

/**
 * Remplacement confirmé par un temporaire écrit et synchronisé du même dossier : fichier protégé en écriture jamais
 * remplacé (`CONFLICT`), droits du fichier remplacé gardés, puis renommage ; le temporaire est retiré en cas d'échec.
 * Rend vrai si un fichier a été remplacé.
 */
function replaceWithTemp(temp: string, target: string, failure: string): boolean {
  let replaced = false;
  try {
    replaced = presentSync(target);
    if (replaced) {
      const mode = statSync(target).mode;
      if ((mode & 0o200) === 0) {
        throw new PosError('CONFLICT', 'Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez.', { target });
      }
      chmodSync(temp, mode & 0o777);
    }
    renameWithRetrySync(temp, target);
    return replaced;
  } catch (e) {
    removeTemporary(temp);
    throw writeRefusal(e, target, failure, replaced);
  }
}
