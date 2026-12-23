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
 * Codes SQLite primaires qui viennent du système et non du logiciel : base impossible à ouvrir, en lecture seule, disque
 * plein, erreur d'entrée-sortie (revue MC78-CO-1). Une base lue mais endommagée (`SQLITE_CORRUPT`, `SQLITE_NOTADB`) n'en
 * fait pas partie.
 */
const SQLITE_SYSTEM: ReadonlySet<string> = new Set(['SQLITE_READONLY', 'SQLITE_IOERR', 'SQLITE_FULL', 'SQLITE_CANTOPEN']);

/**
 * Code du système (`ENAMETOOLONG`…), y compris celui porté par une `SystemError` de Node (`ERR_FS_EISDIR` →
 * `EISDIR`). Le code libuv `UNKNOWN` (lecteur réseau ou support amovible interrompu sous Windows) est admis :
 * `fsErrorMessage` le connaît ; sinon il resterait une erreur interne sans explication (revue MC66-CO-5).
 */
function systemCode(e: unknown): string | null {
  const x = e as { code?: unknown; info?: { code?: unknown } } | null;
  for (const code of [x?.code, x?.info?.code]) {
    if (typeof code === 'string' && (/^E[A-Z]+$/.test(code) || code === 'UNKNOWN')) return code;
  }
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

/**
 * Nom du refus du système rendu par SQLite (`SQLITE_CANTOPEN`, `SQLITE_READONLY`, `SQLITE_FULL`, `SQLITE_IOERR`), sinon
 * `null`. Le moteur (`db/sqlite.ts`) porte dans `code` le nom du code étendu (`SQLITE_CANTOPEN_ISDIR`, `SQLITE_IOERR_WRITE`…),
 * ramené ici à son code primaire.
 */
export function sqliteSystemCode(e: unknown): string | null {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code !== 'string') return null;
  // Manque de mémoire (SQLITE_IOERR_NOMEM) : pas une faute du support (revue MC79-CO-7).
  if (code === 'SQLITE_IOERR_NOMEM') return null;
  const primary = /^SQLITE_[A-Z]+/.exec(code)?.[0];
  return primary && SQLITE_SYSTEM.has(primary) ? primary : null;
}

/** Cause système d'un échec : code retenu, code d'origine et phrase d'explication ; `null` pour une autre erreur. */
export interface SystemFailure {
  code: string;
  reported: string;
  reason: string;
}

/**
 * Explication d'un échec du système sur le dossier d'un espace, sans préfixe (réutilisée par la sauvegarde préalable à
 * une mise à jour, revue MC79-CO-9). `withLength` : citer la longueur d'un chemin long dans la phrase.
 */
export function systemFailure(e: unknown, directory: string, verb: 'créé' | 'ouvert', withLength = true): SystemFailure | null {
  if (PosError.is(e)) return null;
  const reported = systemCode(e) ?? sqliteSystemCode(e);
  if (!reported) return null;
  // Un nom de dossier du chemin au-delà de la borne du système est la cause, quel que soit le code rendu : Windows rend
  // `ENOENT` là où Linux rend `ENAMETOOLONG` (recette Windows du 2026-10-05 sur 57bbe490). Code d'origine en détail.
  const code = componentTooLong(directory) ? 'ENAMETOOLONG' : reported;
  const long =
    withLength && directory.length > LONG_WORKSPACE_PATH
      ? ` Le chemin du dossier est long (${directory.length} caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court.`
      : '';
  return { code, reported, reason: reason(code, verb, long).trim() };
}

/**
 * Rend une `PosError` lisible pour une erreur du système, sinon l'erreur reçue inchangée. `verb` : « créé » ou
 * « ouvert ». Le chemin et la cause d'origine restent dans les détails (journal, aide au diagnostic).
 */
export function explainWorkspaceFsFailure(e: unknown, directory: string, verb: 'créé' | 'ouvert'): unknown {
  const failure = systemFailure(e, directory, verb);
  if (!failure) return e;
  return new PosError('VALIDATION', `L’Espace de travail n’a pas pu être ${verb} dans ce dossier. ${failure.reason}`, {
    directory,
    length: directory.length,
    code: failure.code,
    ...(failure.code !== failure.reported ? { systemCode: failure.reported } : {}),
    message: e instanceof Error ? e.message : String(e),
  });
}

function reason(code: string, verb: 'créé' | 'ouvert', long: string): string {
  const known = fsErrorMessage(code);
  // SEC-D-5 (CH-102) : sous Windows, un espace durci puis copié d'un autre poste garde les droits NTFS d'un
  // compte étranger — « accès refusé » attendu ; la réparation appartient à l'utilisateur (propriétaire du
  // dossier dans les propriétés de sécurité), pas au logiciel.
  const acl =
    process.platform === 'win32' && (code === 'EACCES' || code === 'EPERM' || code === 'SQLITE_CANTOPEN')
      ? ' Si cet Espace de travail a été copié ou déplacé depuis un autre poste, ses droits NTFS peuvent encore appartenir à un autre compte : reprenez-en possession (Propriétés du dossier, onglet Sécurité).'
      : '';
  if (known) return ` ${known}${acl}${code === 'ENAMETOOLONG' ? '' : long}`;
  switch (code) {
    case 'SQLITE_CANTOPEN':
      return ` La base de données de l’Espace de travail n’a pas pu être ${verb === 'créé' ? 'créée' : 'ouverte'} à cet emplacement.${long || ' Vérifiez que le dossier est accessible en écriture.'}${acl}`;
    case 'SQLITE_READONLY':
      return ` La base de données de l’Espace de travail est en lecture seule : vérifiez l’attribut « Lecture seule » du fichier ${DB_FILE} et les droits sur le dossier.`;
    case 'SQLITE_FULL':
      return ` ${fsErrorMessage('ENOSPC') ?? ''}`;
    case 'SQLITE_IOERR':
      return ` ${fsErrorMessage('EIO') ?? ''}${long}`;
    default:
      return ` Le système a refusé l’opération (${code}).${long}`;
  }
}
