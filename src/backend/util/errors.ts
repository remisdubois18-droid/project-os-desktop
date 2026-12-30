/**
 * Traduction d'une erreur pour la frontière de l'API (déplacée de `api/dispatcher.ts`, qui la réexporte ; relecture
 * croisée du 2026-10-16) : un module qui doit compléter le message d'une erreur quelconque (avertissement d'un dossier
 * de travail resté, imports) l'emploie sans dépendre de la couche API.
 */
import { PosError, type PosErrorData } from '../../core/contracts/errors';
import { fsErrorMessage } from '../../core/backup/errors';
import { isSilent } from './temp-files';

/**
 * Erreur interne expurgée pour l'appelant (CH-80, constat C-5) : la frontière de l'API ne reçoit que le code système (`ENOENT`,
 * `SQLITE_FULL`…) quand il existe. Le message natif (`ENOENT: … open 'C:\\…'`, erreur SQLite, pile…) n'est **pas** rendu ;
 * depuis COORD-FUITES-D268 (relance 2, D14), le dispatcher ne l'écrit plus non plus sur la sortie d'erreur (`printInternal` de
 * `api/dispatcher.ts` : méthode, `INTERNAL` et code système seulement, comme le journal technique). Un autre appelant de cette
 * fonction décide lui-même de ce qu'il écrit ; ce commentaire ne promet plus que le message natif reste au journal du poste.
 */
export function internalErrorData(e: unknown, message: string): PosErrorData {
  const code = e instanceof Error ? (e as { code?: unknown }).code : undefined;
  return {
    code: 'INTERNAL',
    message,
    details: typeof code === 'string' && code !== '' ? { systemCode: code } : undefined,
  };
}

/** Droits, partage ou antivirus (FSE-03) : ce que la personne peut vérifier quand le système refuse l'accès. */
const ACCESS_ADVICE =
  'Vérifiez vos droits sur ce fichier et sur le dossier de l’Espace de travail, et que le disque ou le partage réseau est bien connecté. Si un antivirus ou un outil de synchronisation les surveille, attendez un instant, puis réessayez.';

/**
 * Disque qui refuse l'écriture (DATA-N06) : la base (`SQLITE_FULL`, `SQLITE_IOERR…`, `SQLITE_READONLY…`, codes étendus
 * compris) ou le système de fichiers (`ENOSPC`, `EDQUOT`, `EFBIG`, `EIO`, `EROFS`) ; dossier ou fichier devenu inaccessible
 * (FSE-03 : `SQLITE_CANTOPEN…`, `SQLITE_PERM`, `EACCES`, `EPERM`, `EBUSY`) ; partage ou lecteur qui ne répond plus. Code `STORAGE` (l'écran sait qu'un nouvel essai
 * peut aboutir), phrase qui dit quoi faire ; `null` pour toute autre erreur, laissée à `INTERNAL`.
 */
export function storageErrorData(e: unknown): PosErrorData | null {
  if (!e || typeof e !== 'object') return null;
  const code = (e as { code?: unknown }).code;
  if (typeof code !== 'string') return null;
  const why = storageReason(code) ?? (isCutFolder(e, code) ? 'Un dossier est injoignable : il ne répond plus (serveur ou lecteur réseau coupé ?). Rétablissez l’accès, puis réessayez.' : null);
  return why === null ? null : { code: 'STORAGE', message: `L’opération n’a pas été enregistrée. ${why}`, details: { systemCode: code } };
}

/** Place manquante, que l'erreur vienne du système, de la base, ou d'une écriture qui l'a déjà expliquée (`systemCode`). */
export function isDiskFull(e: unknown): boolean {
  const own = (e as { code?: unknown } | null)?.code;
  const code = PosError.is(e) ? (e.details as { systemCode?: unknown } | undefined)?.systemCode : own;
  return typeof code === 'string' && (code.startsWith('SQLITE_FULL') || code === 'ENOSPC' || code === 'EDQUOT');
}

/** Appel de fichier resté sans réponse. Les mêmes codes viennent aussi d'une connexion ou d'un programme lancé : sans chemin, ou `spawn`. */
function isCutFolder(e: object, code: string): boolean {
  const { path, syscall } = e as { path?: unknown; syscall?: unknown };
  if (!isSilent(e) || String(syscall ?? '').startsWith('spawn')) return false;
  return typeof path === 'string' || ['UNKNOWN', 'ENXIO', 'ENODEV', 'ESTALE'].includes(code);
}

function storageReason(code: string): string | null {
  // Manque de mémoire (SQLITE_IOERR_NOMEM) : pas une faute du disque (même règle que `sqliteSystemCode`).
  if (code === 'SQLITE_IOERR_NOMEM') return null;
  if (code.startsWith('SQLITE_FULL') || code === 'ENOSPC' || code === 'EDQUOT') return 'Le disque de l’Espace de travail est plein : libérez de la place, puis réessayez.';
  if (code === 'EFBIG') return fsErrorMessage('EFBIG');
  if (code.startsWith('SQLITE_IOERR') || code === 'EIO') return `${fsErrorMessage('EIO')} Réessayez une fois le support rétabli.`;
  if (code.startsWith('SQLITE_READONLY') || code === 'EROFS') {
    return 'Le dossier de l’Espace de travail est en lecture seule : vérifiez l’attribut « Lecture seule » et les droits sur le dossier, puis réessayez.';
  }
  if (code.startsWith('SQLITE_CANTOPEN') || code === 'SQLITE_PERM') return `Le dossier de l’Espace de travail n’accepte plus d’écriture. ${ACCESS_ADVICE}`;
  // Le fichier en cause peut être hors de l'espace (fichier choisi, dossier de destination) : la phrase ne l'accuse pas.
  if (code === 'EACCES' || code === 'EPERM') return `Le système a refusé l’accès à un fichier ou à un dossier. ${ACCESS_ADVICE}`;
  if (code === 'EBUSY') return 'Un fichier est utilisé par un autre programme (antivirus, synchronisation, fichier resté ouvert). Fermez-le ou attendez un instant, puis réessayez.';
  return null;
}

/**
 * `PosError` gardée ; figée (`IMMUTABLE`) et valeur déjà utilisée (`CONFLICT`) traduites ; disque qui refuse l'écriture
 * (`STORAGE`, DATA-N06) ; sinon `INTERNAL` expurgée.
 */
export function toErrorData(e: unknown): PosErrorData {
  if (PosError.is(e)) return e.toData();
  const message = e instanceof Error ? e.message : String(e);
  if (message.includes('IMMUTABLE')) {
    return { code: 'IMMUTABLE', message: 'Cette donnée est figée et ne peut pas être modifiée.', details: { message } };
  }
  if (message.includes('UNIQUE constraint failed')) {
    return { code: 'CONFLICT', message: 'Cette valeur est déjà utilisée.', details: { message } };
  }
  const storage = storageErrorData(e);
  if (storage) return storage;
  return internalErrorData(e, 'Erreur interne inattendue. L’opération n’a pas été enregistrée.');
}
