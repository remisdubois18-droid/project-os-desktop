/**
 * Fichiers d'échange des connecteurs (UC-39) : lecture (réutilise le décodage et la lecture CSV de l'import,
 * `core/imports`), écriture sûre (fichier temporaire, contrôle que le fichier n'a pas changé depuis l'analyse, copie de
 * la version précédente dans l'espace, renommage), messages lisibles en cas de fichier verrouillé ou protégé.
 */
import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { CONNECTOR_MAX_BYTES } from '../../../core/contracts/api/connectors';
import type { ImportDelimiter } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { readCsvCell } from '../../../core/domain/csv';
import { slugify } from '../../../core/domain/text';
import { decodeBytes, detectDelimiter, readTable, type CsvTable } from '../../../core/imports';
import { sha256 } from '../../util/hash';

export interface ExchangeFile {
  table: CsvTable;
  sha256: string;
  size: number;
  delimiter: ImportDelimiter;
}

/** Octets d'un fichier existant, `null` s'il n'existe pas. */
export function readBytes(path: string): Uint8Array | null {
  let size: number;
  try {
    const st = statSync(path);
    if (!st.isFile()) throw new PosError('VALIDATION', `« ${path} » n’est pas un fichier.`);
    size = st.size;
  } catch (e) {
    if (PosError.is(e)) throw e;
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new PosError('NOT_FOUND', `Fichier illisible : ${path}`, { message: e instanceof Error ? e.message : String(e) });
  }
  if (size > CONNECTOR_MAX_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${CONNECTOR_MAX_BYTES / 1024 / 1024} Mo pour un connecteur.`);
  try {
    return new Uint8Array(readFileSync(path));
  } catch (e) {
    throw new PosError('CONFLICT', lockedMessage(path, e, 'lu'), { message: e instanceof Error ? e.message : String(e) });
  }
}

/**
 * Tableur d'échange CSV : décodage (UTF-8 avec ou sans BOM, Windows-1252), séparateur détecté, tableau. `ownFile` :
 * fichier déjà écrit par Project OS, relu par `readCsvCell` (aller-retour fidèle) ; sinon lu tel quel, comme l'import.
 */
export function readExchange(path: string, ownFile: boolean): ExchangeFile | null {
  if (extname(path).toLowerCase() !== '.csv') {
    throw new PosError('UNSUPPORTED', 'Le tableur d’échange s’écrit en CSV : enregistrez la feuille au format CSV depuis votre tableur, puis choisissez ce fichier.');
  }
  const bytes = readBytes(path);
  if (!bytes) return null;
  const decoded = decodeBytes(bytes, 'auto');
  if (decoded.encoding === 'utf-16le') throw new PosError('UNSUPPORTED', 'Ce fichier est en UTF-16 : enregistrez-le en « CSV UTF-8 » ou « CSV (séparateur : point-virgule) ».');
  const delimiter = decoded.text.trim() ? detectDelimiter(decoded.text).delimiter : ';';
  const table = readTable(decoded.text, delimiter);
  if (ownFile) for (const r of table.rows) r.cells = r.cells.map(readCsvCell);
  return { table, sha256: sha256(bytes), size: bytes.length, delimiter };
}

function lockedMessage(path: string, e: unknown, verb: 'lu' | 'écrit'): string {
  const code = (e as NodeJS.ErrnoException)?.code;
  const name = basename(path);
  if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES' || code === 'EROFS') {
    return `Le fichier « ${name} » ne peut pas être ${verb} : il est verrouillé ou protégé en écriture (ouvert dans un tableur ?). Fermez-le, puis relancez l’analyse. Rien n’a été modifié.`;
  }
  return `Le fichier « ${name} » ne peut pas être ${verb} (${code ?? (e instanceof Error ? e.message : String(e))}). Rien n’a été modifié ; relancez l’analyse.`;
}

export interface WriteOutcome {
  sha256: string;
  /** Copie de la version précédente (chemin absolu), `null` si le fichier n'existait pas. */
  previousCopy: string | null;
  /** Remet la version précédente en place (échec après le renommage). */
  restore(): void;
}

/**
 * Écrit `content` à la place du fichier, en dernier : contrôle que le fichier est toujours celui qui a été analysé
 * (`expectedSha`, `null` = absent), copie la version précédente dans `backupPath`, écrit un fichier temporaire à côté
 * de la cible puis le renomme. Toute erreur laisse le fichier d'origine intact.
 */
export function writeExchange(path: string, content: string, expectedSha: string | null, backupPath: string): WriteOutcome {
  const current = readBytes(path);
  const currentSha = current ? sha256(current) : null;
  if (currentSha !== expectedSha) {
    throw new PosError('CONFLICT', `Le fichier « ${basename(path)} » a été modifié pendant l’opération : rien n’a été modifié. Relancez l’analyse.`);
  }
  if (!existsSync(dirname(path))) throw new PosError('NOT_FOUND', `Le dossier du fichier n’existe plus : ${dirname(path)}. Rien n’a été modifié.`);
  let previousCopy: string | null = null;
  if (current) {
    mkdirSync(dirname(backupPath), { recursive: true });
    writeFileSync(backupPath, current);
    previousCopy = backupPath;
  }
  const temp = `${path}.project-os-tmp`;
  const bytes = new TextEncoder().encode(content);
  try {
    const fd = openSync(temp, 'w');
    try {
      writeFileSync(fd, bytes);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, path);
  } catch (e) {
    try {
      if (existsSync(temp)) unlinkSync(temp);
    } catch {
      /* fichier temporaire resté : sans effet sur le fichier d'origine */
    }
    throw new PosError('CONFLICT', lockedMessage(path, e, 'écrit'), { message: e instanceof Error ? e.message : String(e) });
  }
  return {
    sha256: sha256(bytes),
    previousCopy,
    restore() {
      try {
        if (previousCopy) copyFileSync(previousCopy, path);
        else if (existsSync(path)) unlinkSync(path);
      } catch {
        /* restauration impossible : la copie reste disponible dans l'espace */
      }
    },
  };
}

/** Copie de la version précédente, rangée par synchronisation : nom sûr par la règle unique du noyau (`slugify` ; CH-11, revue du moment C de J, C-J-1). */
export function backupFileName(syncId: string, path: string): string {
  const ext = extname(path).toLowerCase().replace(/[^.a-z0-9]/g, '');
  return join(syncId, `avant-${slugify(basename(path, extname(path)), 60)}${ext}`);
}
