/** Contrôles du disque communs à la suppression définitive et à la reprise de ses fichiers (`purge.ts`, `pending-files.ts`). */
import { existsSync, lstatSync, readdirSync, realpathSync, rmdirSync } from 'node:fs';
import { join, sep } from 'node:path';

/** Dossiers de fichiers rangés par objet : `files/<dossier>/<id de l'élément>/…` (cartes, réunions, documents, enregistrements). */
export const OBJECT_FILE_DIRS: ReadonlySet<string> = new Set(['cards', 'meetings', 'documents', 'recordings']);

/**
 * Vrai si aucun maillon de `files/…/<fichier>` n'est un lien (lien symbolique, jonction Windows) et si le dossier parent réel reste
 * sous le dossier `files/` (ou `under`) réel de l'espace : un dossier remplacé par un lien ne fait jamais effacer un fichier hors de l'espace.
 */
export function safeOnDisk(directory: string, parts: readonly string[], under = 'files'): boolean {
  try {
    let at = directory;
    for (const p of parts) {
      at = join(at, p);
      if (!existsSync(at)) return false;
      if (lstatSync(at).isSymbolicLink()) return false;
    }
    const root = realpathSync(join(directory, under));
    const parent = realpathSync(join(directory, ...parts.slice(0, -1)));
    return parent === root || parent.startsWith(root + sep);
  } catch {
    return false;
  }
}

/** Dossiers vides laissés par ce fichier, sous le dossier de son élément. */
export function removeEmptyItemDirs(directory: string, parts: readonly string[]): void {
  if (parts[0] === 'files' && parts.length >= 4 && OBJECT_FILE_DIRS.has(parts[1]!)) removeEmptyDirs(join(directory, ...parts.slice(0, 3)));
}

/** Retire les dossiers **vides** laissés sous `files/<dossier>/<id effacé>/` (jamais un lien, jamais un dossier qui garde un fichier). */
export function removeEmptyDirs(abs: string): void {
  try {
    if (!existsSync(abs) || lstatSync(abs).isSymbolicLink() || !lstatSync(abs).isDirectory()) return;
    for (const name of readdirSync(abs)) removeEmptyDirs(join(abs, name));
    if (readdirSync(abs).length === 0) rmdirSync(abs);
  } catch {
    // Dossier verrouillé ou disparu : il reste, sans effet sur la suppression.
  }
}
