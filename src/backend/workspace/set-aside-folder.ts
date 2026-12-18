/**
 * Dossier des fichiers mis de côté (D-420, `fichiers-mis-de-cote/` à la racine de l'espace) : contenu et vidage à la demande de
 * la personne (D-461). L'application ne le vide jamais d'elle-même.
 *
 * Règle de prudence du vidage : seuls sont supprimés les **fichiers ordinaires** et les **dossiers ordinaires** situés sous ce
 * dossier ; rien d'autre n'est touché.
 * - Le dossier lui-même doit être un vrai dossier, directement dans le dossier réel de l'espace (un lien ou une jonction à sa place :
 *   rien n'est lu ni supprimé).
 * - Un lien symbolique ou une jonction trouvé dedans n'est jamais suivi ni supprimé : il reste en place (compté « laissé »). Un
 *   élément spécial (tube, périphérique) aussi.
 * - Avant de lister un sous-dossier, il est relu sans suivre de lien : même numéro de fichier que lors de sa découverte et chemin
 *   réel attendu (sous le dossier réel des fichiers mis de côté) ; sinon il est laissé.
 * - Jamais de suppression récursive du système (`rmSync` récursif) : chaque fichier est retiré par `unlink` (qui retire un lien
 *   lui-même, jamais sa cible) et chaque dossier vidé par `rmdir` (qui refuse un dossier non vide).
 * - Un fichier lié physiquement à un fichier de l'espace (même fichier sous deux noms) : seul le nom mis de côté est retiré.
 */
import { lstatSync, readdirSync, realpathSync, rmdirSync, unlinkSync, type BigIntStats } from 'node:fs';
import { join } from 'node:path';
import type { SetAsideFiles } from '../../core/contracts/api/backup';
import { SET_ASIDE_DIR } from './orphan-files';

const fold = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);

/** Dossier des fichiers mis de côté s'il est un vrai dossier, directement dans le dossier réel de l'espace ; `null` sinon. */
function setAsideRoot(directory: string): { abs: string; real: string; st: BigIntStats } | null {
  const abs = join(directory, SET_ASIDE_DIR);
  try {
    const st = lstatSync(abs, { bigint: true });
    if (!st.isDirectory() || st.isSymbolicLink()) return null;
    const real = realpathSync.native(abs);
    if (fold(real) !== fold(join(realpathSync.native(directory), SET_ASIDE_DIR))) return null;
    return { abs, real, st };
  } catch {
    return null;
  }
}

/** Nombre et taille des fichiers ordinaires mis de côté (liens jamais suivis) ; `null` s'il n'y en a aucun. Lecture seule. */
export function setAsideContent(directory: string): SetAsideFiles | null {
  const root = setAsideRoot(directory);
  if (!root) return null;
  let files = 0;
  let bytes = 0;
  const walk = (abs: string): void => {
    let names: string[];
    try {
      names = readdirSync(abs);
    } catch {
      return;
    }
    for (const name of names) {
      try {
        const st = lstatSync(join(abs, name));
        if (st.isSymbolicLink()) continue;
        if (st.isDirectory()) walk(join(abs, name));
        else if (st.isFile()) {
          files++;
          bytes += st.size;
        }
      } catch {
        /* élément disparu ou illisible : non compté */
      }
    }
  };
  walk(root.abs);
  return files > 0 ? { files, bytes } : null;
}

export interface EmptySetAsideResult {
  removed: number;
  bytes: number;
  left: number;
}

/**
 * Vide le dossier des fichiers mis de côté (règle de prudence en tête du fichier). Rend ce qui a été supprimé et ce qui est resté.
 * Le dossier lui-même est retiré s'il a été entièrement vidé. `unlink` : retrait d'un fichier (essais seulement).
 */
export function emptySetAside(directory: string, unlink: (path: string) => void = unlinkSync): EmptySetAsideResult {
  const out: EmptySetAsideResult = { removed: 0, bytes: 0, left: 0 };
  const root = setAsideRoot(directory);
  if (!root) return out;
  if (emptyDir(root.abs, root.real, root.st, out, unlink)) {
    try {
      rmdirSync(root.abs);
    } catch {
      /* retenu par un autre programme : il reste, vide */
    }
  }
  return out;
}

/** Vide `abs` (dossier découvert avec `seen`, chemin réel attendu `real`) ; vrai si tout ce qu'il contenait a été retiré. */
function emptyDir(abs: string, real: string, seen: BigIntStats, out: EmptySetAsideResult, unlink: (path: string) => void): boolean {
  // Relu juste avant d'être listé : toujours le même vrai dossier, au même endroit réel (pas remplacé par un lien entre-temps).
  try {
    const now = lstatSync(abs, { bigint: true });
    if (!now.isDirectory() || now.isSymbolicLink() || now.ino !== seen.ino || now.dev !== seen.dev) throw new Error('remplacé');
    if (fold(realpathSync.native(abs)) !== fold(real)) throw new Error('ailleurs');
  } catch {
    out.left++;
    return false;
  }
  let names: string[];
  try {
    names = readdirSync(abs);
  } catch {
    out.left++;
    return false;
  }
  let all = true;
  for (const name of names) {
    const path = join(abs, name);
    let st: BigIntStats;
    try {
      st = lstatSync(path, { bigint: true });
    } catch {
      all = false;
      continue;
    }
    if (st.isSymbolicLink()) {
      // Lien ou jonction : jamais suivi, jamais retiré (rien hors du dossier n'est touché, même par erreur de plateforme).
      out.left++;
      all = false;
    } else if (st.isDirectory()) {
      if (emptyDir(path, join(real, name), st, out, unlink)) {
        try {
          rmdirSync(path);
        } catch {
          all = false;
        }
      } else all = false;
    } else if (st.isFile()) {
      try {
        unlink(path);
        out.removed++;
        out.bytes += Number(st.size);
      } catch {
        out.left++;
        all = false;
      }
    } else {
      out.left++;
      all = false;
    }
  }
  return all;
}

/** Phrase du Journal d'un vidage. */
export function emptySetAsideSummary(r: EmptySetAsideResult, size: string): string {
  const n = r.removed;
  const done = `${n} fichier${n > 1 ? 's' : ''} mis de côté (${size}) ${n > 1 ? 'ont été supprimés' : 'a été supprimé'} définitivement à la demande de la personne.`;
  const left = r.left > 0 ? ` ${r.left} élément${r.left > 1 ? 's' : ''} ${r.left > 1 ? 'sont restés' : 'est resté'} en place (lien vers un autre emplacement ou fichier retenu).` : '';
  return done + left;
}
