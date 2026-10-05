/**
 * Échec du système pendant la création ou l'ouverture d'un espace (EC-60, recette Windows du 2026-10-05, W2) : jamais
 * « Erreur interne inattendue » sans explication. Seules les erreurs du système de fichiers (code `E…`) et les refus
 * du système rendus par SQLite (ouverture, lecture seule, disque plein, erreur d'entrée-sortie) sont traduits ; toute
 * autre erreur reste telle quelle (un défaut du logiciel reste `INTERNAL`, sans être déguisé en faute de
 * l'utilisateur).
 */
import { posix, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { fsErrorMessage } from '../../core/backup/errors';
import { DB_FILE } from './layout';

/** Au-delà, la longueur est citée dans le message (Windows : 260 caractères par défaut pour un chemin complet). */
export const LONG_WORKSPACE_PATH = 200;

/**
 * Codes SQLite (octet bas d'`errcode`) qui viennent du système et non du logiciel : base impossible à ouvrir, en lecture
 * seule, disque plein, erreur d'entrée-sortie (revue MC78-CO-1). Une base lue mais endommagée (`SQLITE_CORRUPT`,
 * `SQLITE_NOTADB`) n'en fait pas partie.
 */
const SQLITE_SYSTEM: Readonly<Record<number, string>> = { 8: 'SQLITE_READONLY', 10: 'SQLITE_IOERR', 13: 'SQLITE_FULL', 14: 'SQLITE_CANTOPEN' };

/** Code du système (`ENAMETOOLONG`…), y compris celui porté par une `SystemError` de Node (`ERR_FS_EISDIR` → `EISDIR`). */
function systemCode(e: unknown): string | null {
  const x = e as { code?: unknown; info?: { code?: unknown } } | null;
  for (const code of [x?.code, x?.info?.code]) if (typeof code === 'string' && /^E[A-Z]+$/.test(code)) return code;
  return null;
}

/**
 * Un nom de dossier du chemin dépasse la borne du système (255 caractères sous Windows, 255 octets ailleurs) ? Même règle
 * que `pathComponentTooLong` du magasin des contenus (K), que la frontière du magasin interdit d'importer ici.
 */
function componentTooLong(directory: string): boolean {
  const windows = process.platform === 'win32';
  const parts = windows ? win32.resolve(directory).split(/[\\/]+/) : posix.resolve(directory).split('/');
  return parts.some((c) => (windows ? c.length : Buffer.byteLength(c, 'utf8')) > 255);
}

/** Nom du refus du système rendu par SQLite (`SQLITE_CANTOPEN`, `SQLITE_READONLY`, `SQLITE_FULL`, `SQLITE_IOERR`), sinon `null`. */
export function sqliteSystemCode(e: unknown): string | null {
  const x = e as { code?: unknown; errcode?: unknown } | null;
  if (x?.code !== 'ERR_SQLITE_ERROR' || typeof x.errcode !== 'number') return null;
  return SQLITE_SYSTEM[x.errcode & 0xff] ?? null;
}

/**
 * Rend une `PosError` lisible pour une erreur du système, sinon l'erreur reçue inchangée. `verb` : « créé » ou
 * « ouvert ». Le chemin et la cause d'origine restent dans les détails (journal, aide au diagnostic).
 */
export function explainWorkspaceFsFailure(e: unknown, directory: string, verb: 'créé' | 'ouvert'): unknown {
  if (PosError.is(e)) return e;
  const reported = systemCode(e) ?? sqliteSystemCode(e);
  if (!reported) return e;
  // Un nom de dossier du chemin au-delà de la borne du système est la cause, quel que soit le code rendu : Windows rend
  // `ENOENT` là où Linux rend `ENAMETOOLONG` (recette Windows du 2026-10-05 sur eef4ffcf). Code d'origine en détail.
  const code = componentTooLong(directory) ? 'ENAMETOOLONG' : reported;
  const length = directory.length;
  const cause = e instanceof Error ? e.message : String(e);
  const long =
    length > LONG_WORKSPACE_PATH
      ? ` Le chemin du dossier est long (${length} caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court.`
      : '';
  return new PosError('VALIDATION', `L’espace n’a pas pu être ${verb} dans ce dossier.${reason(code, verb, long)}`, {
    directory,
    length,
    code,
    ...(code !== reported ? { systemCode: reported } : {}),
    message: cause,
  });
}

function reason(code: string, verb: 'créé' | 'ouvert', long: string): string {
  const known = fsErrorMessage(code);
  if (known) return ` ${known}${code === 'ENAMETOOLONG' ? '' : long}`;
  switch (code) {
    case 'SQLITE_CANTOPEN':
      return ` La base de données de l’espace n’a pas pu être ${verb === 'créé' ? 'créée' : 'ouverte'} à cet emplacement.${long || ' Vérifiez que le dossier est accessible en écriture.'}`;
    case 'SQLITE_READONLY':
      return ` La base de données de l’espace est en lecture seule : vérifiez l’attribut « Lecture seule » du fichier ${DB_FILE} et les droits sur le dossier.`;
    case 'SQLITE_FULL':
      return ` ${fsErrorMessage('ENOSPC') ?? ''}`;
    case 'SQLITE_IOERR':
      return ` ${fsErrorMessage('EIO') ?? ''}${long}`;
    default:
      return ` Le système a refusé l’opération (${code}).${long}`;
  }
}
