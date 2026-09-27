/**
 * Fichiers d'échange des connecteurs (UC-39) : lecture (réutilise le décodage et la lecture CSV de l'import,
 * `core/imports`), écriture sûre (fichier temporaire, contrôle que le fichier n'a pas changé depuis l'analyse, copie de
 * la version précédente dans l'espace, renommage), messages lisibles en cas de fichier verrouillé ou protégé.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { CONNECTOR_MAX_BYTES } from '../../../core/contracts/api/connectors';
import type { ImportDelimiter } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { readCsvCell } from '../../../core/domain/csv';
import { slugify } from '../../../core/domain/text';
import type { SheetTable } from '../../../core/connectors';
import { decodeBytes, detectDelimiter, encodeWindows1252, parseCsv, tableFromRecords, type DecodedText } from '../../../core/imports';
import { writeFileAtomic } from '../../util/files';
import { sha256 } from '../../util/hash';

export interface ExchangeFile {
  /** Tableau (logique de l'import) et enregistrements bruts, pour réécrire à l'identique ce qui ne change pas. */
  table: SheetTable;
  sha256: string;
  size: number;
  delimiter: ImportDelimiter;
  /** Encodage, BOM et fins de ligne d'origine, conservés à la réécriture si possible. */
  encoding: DecodedText['encoding'];
  bom: boolean;
  /** Fichier entièrement ASCII : son encodage réel n'est pas connu (UTF-8 et Windows-1252 s'y confondent). */
  ascii: boolean;
  eol: '\r\n' | '\n' | '\r';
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

/** Refus d'un autre format que CSV, identique à la création d'une connexion et à la lecture. */
export const CSV_ONLY_MESSAGE = 'Le tableur d’échange s’écrit en CSV : enregistrez la feuille au format CSV depuis votre tableur, puis choisissez ce fichier.';

/**
 * Tableur d'échange CSV : décodage (UTF-8 avec ou sans BOM, Windows-1252), séparateur détecté, tableau. `ownFile` :
 * fichier déjà écrit par Project OS, relu par `readCsvCell` (aller-retour fidèle) ; sinon lu tel quel, comme l'import.
 */
export function readExchange(path: string, ownFile: boolean): ExchangeFile | null {
  if (extname(path).toLowerCase() !== '.csv') throw new PosError('UNSUPPORTED', CSV_ONLY_MESSAGE);
  const bytes = readBytes(path);
  if (!bytes) return null;
  const decoded = decodeBytes(bytes, 'auto');
  if (decoded.encoding === 'utf-16le') throw new PosError('UNSUPPORTED', 'Ce fichier est en UTF-16 : enregistrez-le en « CSV UTF-8 » ou « CSV (séparateur : point-virgule) ».');
  const delimiter = decoded.text.trim() ? detectDelimiter(decoded.text).delimiter : ';';
  // Texte brut de chaque enregistrement (`raw` + `end`) : un enregistrement inchangé est réécrit à l'octet près.
  const parsed = parseCsv(decoded.text, delimiter, { raw: true });
  const table: SheetTable = { ...tableFromRecords(parsed), raw: { records: parsed.records, delimiter } };
  if (ownFile) for (const r of table.rows) r.cells = r.cells.map(readCsvCell);
  // Fin de ligne des lignes ajoutées : celle qui termine les enregistrements (pas celle d'une cellule, NOUVEAU-J2-5).
  const eol = (parsed.records.find((r) => r.end)?.end ?? '\r\n') as ExchangeFile['eol'];
  return { table, sha256: sha256(bytes), size: bytes.length, delimiter, encoding: decoded.encoding, bom: decoded.bom, eol, ascii: bytes.every((b) => b < 0x80) };
}

/**
 * Octets d'un tableur d'échange (NOUVEAU-J-5). Encodage et BOM d'origine conservés quand c'est sûr :
 * - nouveau fichier : UTF-8 avec BOM ;
 * - Windows-1252, ou UTF-8 avec BOM, ou UTF-8 sans BOM contenant déjà des caractères non ASCII : conservé ;
 * - fichier ASCII sans BOM dont la réécriture contient des caractères non ASCII (encodage inconnu : un tableur lirait
 *   de l'UTF-8 sans BOM comme « RÃ©union ») : Windows-1252 si tout y est représentable, sinon UTF-8 avec BOM ;
 * - Windows-1252 dont une valeur n'y est pas représentable : UTF-8 avec BOM.
 * `note` décrit tout changement d'encodage, pour l'analyse (avant confirmation) et la trace.
 */
export function encodeExchange(
  text: string,
  source: Pick<ExchangeFile, 'encoding' | 'bom' | 'ascii'> | null,
): { bytes: Uint8Array; converted: boolean; note: string | null } {
  const utf8Bom = (): Uint8Array => new TextEncoder().encode(`\uFEFF${text}`);
  if (!source) return { bytes: utf8Bom(), converted: false, note: null };
  const asciiText = /^[\x00-\x7f]*$/.test(text);
  if (source.encoding === 'windows-1252' || (source.encoding === 'utf-8' && !source.bom && source.ascii && !asciiText)) {
    try {
      const bytes = encodeWindows1252(text);
      return source.encoding === 'windows-1252'
        ? { bytes, converted: false, note: null }
        : { bytes, converted: true, note: 'le fichier, jusqu’ici en ASCII sans indication d’encodage, sera réécrit en Windows-1252 pour ses caractères non ASCII' };
    } catch {
      return {
        bytes: utf8Bom(),
        converted: true,
        note:
          source.encoding === 'windows-1252'
            ? 'une valeur n’est pas représentable en Windows-1252 (encodage d’origine) : le fichier sera réécrit en UTF-8 avec BOM'
            : 'le fichier, jusqu’ici en ASCII sans indication d’encodage, sera réécrit en UTF-8 avec BOM (une valeur n’est pas représentable en Windows-1252)',
      };
    }
  }
  return { bytes: source.bom ? utf8Bom() : new TextEncoder().encode(text), converted: false, note: null };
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
  /**
   * Remet la version précédente en place (échec après le renommage) ; rend `null` si c'est fait, sinon la cause, à
   * tracer (la copie reste alors dans l'espace).
   */
  restore(): string | null;
}

/**
 * Écrit `content` à la place du fichier, en dernier : contrôle que le fichier est toujours celui qui a été analysé
 * (`expectedSha`, `null` = absent), copie la version précédente dans `backupPath`, écrit un fichier temporaire à côté
 * de la cible puis le renomme. Toute erreur laisse le fichier d'origine intact.
 */
export function writeExchange(path: string, content: string | Uint8Array, expectedSha: string | null, backupPath: string): WriteOutcome {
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
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  try {
    // Écriture atomique commune (CH-11) : temporaire exclusif synchronisé, puis renommé sur le fichier.
    writeFileAtomic(path, bytes, { failure: `Le fichier « ${basename(path)} » n’a pas pu être écrit.` });
  } catch (e) {
    // Rien n'a été écrit : la copie de la version précédente n'a plus d'objet (pas de copie orpheline).
    if (previousCopy) rmSync(dirname(previousCopy), { recursive: true, force: true });
    const cause = PosError.is(e) ? ((e.details as { message?: string } | undefined)?.message ?? e.message) : e instanceof Error ? e.message : String(e);
    // Code système (EBUSY, EPERM…) repris du message d'origine, pour expliquer un fichier verrouillé.
    // Refus de l'aide commune (fichier protégé en écriture) : même explication qu'un refus du système (EACCES).
    const code = PosError.is(e) && e.code === 'CONFLICT' ? 'EACCES' : /\bE[A-Z]{2,}\b/.exec(cause)?.[0];
    const errno = Object.assign(new Error(cause), { code });
    throw new PosError('CONFLICT', lockedMessage(path, errno, 'écrit'), { message: cause });
  }
  return {
    sha256: sha256(bytes),
    previousCopy,
    restore() {
      try {
        if (previousCopy) {
          copyFileSync(previousCopy, path);
          // Version remise en place : la copie n'est référencée par aucune synchronisation, elle est retirée.
          rmSync(dirname(previousCopy), { recursive: true, force: true });
        } else if (existsSync(path)) unlinkSync(path);
        return null;
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        return previousCopy
          ? `la version précédente n’a pas pu être remise en place (${why}) ; elle reste disponible dans l’espace : ${previousCopy}`
          : `il n’a pas pu être retiré (${why})`;
      }
    },
  };
}

/** Copie de la version précédente, rangée par synchronisation : nom sûr par la règle unique du noyau (`slugify` ; CH-11, revue du moment C de J, C-J-1). */
export function backupFileName(syncId: string, path: string): string {
  const ext = extname(path).toLowerCase().replace(/[^.a-z0-9]/g, '');
  return join(syncId, `avant-${slugify(basename(path, extname(path)), 60)}${ext}`);
}
