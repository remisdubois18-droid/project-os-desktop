/**
 * Échec du système pendant la création ou l'ouverture d'un espace (EC-60, recette Windows du 2026-10-05, W2) : jamais
 * « Erreur interne inattendue » sans explication. Seules les erreurs du système de fichiers (code `E…`) et l'ouverture
 * refusée de la base SQLite sont traduites ; toute autre erreur reste telle quelle (un défaut du logiciel reste
 * `INTERNAL`, sans être déguisé en faute de l'utilisateur).
 */
import { posix, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { fsErrorMessage } from '../../core/backup/errors';

/** Au-delà, la longueur est citée dans le message (Windows : 260 caractères par défaut pour un chemin complet). */
export const LONG_WORKSPACE_PATH = 200;

/** Code SQLite « impossible d'ouvrir la base » (`SQLITE_CANTOPEN`). */
const SQLITE_CANTOPEN = 14;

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

function sqliteCantOpen(e: unknown): boolean {
  const x = e as { code?: unknown; errcode?: unknown } | null;
  return x?.code === 'ERR_SQLITE_ERROR' && typeof x.errcode === 'number' && (x.errcode & 0xff) === SQLITE_CANTOPEN;
}

/**
 * Rend une `PosError` lisible pour une erreur du système, sinon l'erreur reçue inchangée. `verb` : « créé » ou
 * « ouvert ». Le chemin et la cause d'origine restent dans les détails (journal, aide au diagnostic).
 */
export function explainWorkspaceFsFailure(e: unknown, directory: string, verb: 'créé' | 'ouvert'): unknown {
  if (PosError.is(e)) return e;
  const reported = systemCode(e);
  const cantOpen = sqliteCantOpen(e);
  if (!reported && !cantOpen) return e;
  // Un nom de dossier du chemin au-delà de la borne du système est la cause, quel que soit le code rendu : Windows rend
  // `ENOENT` là où Linux rend `ENAMETOOLONG` (recette Windows du 2026-10-05 sur eef4ffcf). Code d'origine en détail.
  const original = reported ?? 'SQLITE_CANTOPEN';
  const code = componentTooLong(directory) ? 'ENAMETOOLONG' : reported;
  const length = directory.length;
  const cause = e instanceof Error ? e.message : String(e);
  const long =
    length > LONG_WORKSPACE_PATH
      ? ` Le chemin du dossier est long (${length} caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court.`
      : '';
  const known = code ? fsErrorMessage(code) : null;
  const reason = known
    ? ` ${known}${code === 'ENAMETOOLONG' ? '' : long}`
    : cantOpen
      ? ` La base de données de l’espace n’a pas pu être ${verb === 'créé' ? 'créée' : 'ouverte'} à cet emplacement.${long || ' Vérifiez que le dossier est accessible en écriture.'}`
      : ` Le système a refusé l’opération (${code}).${long}`;
  return new PosError('VALIDATION', `L’espace n’a pas pu être ${verb} dans ce dossier.${reason}`, {
    directory,
    length,
    code: code ?? original,
    ...(code && code !== original ? { systemCode: original } : {}),
    message: cause,
  });
}
