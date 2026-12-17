/**
 * Traduction d'une erreur pour la frontière de l'API (déplacée de `api/dispatcher.ts`, qui la réexporte ; relecture
 * croisée du 2026-10-16) : un module qui doit compléter le message d'une erreur quelconque (avertissement d'un dossier
 * de travail resté, imports) l'emploie sans dépendre de la couche API.
 */
import { PosError, type PosErrorData } from '../../core/contracts/errors';
import { fsErrorMessage } from '../../core/backup/errors';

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

/**
 * Disque qui refuse l'écriture (DATA-N06) : la base (`SQLITE_FULL`, `SQLITE_IOERR…`, `SQLITE_READONLY…`, codes étendus
 * compris) ou le système de fichiers (`ENOSPC`, `EDQUOT`, `EIO`, `EROFS`). Code `STORAGE` (l'écran sait qu'un nouvel essai
 * peut aboutir), phrase qui dit quoi faire ; `null` pour toute autre erreur, laissée à `INTERNAL`.
 */
export function storageErrorData(e: unknown): PosErrorData | null {
  const code = e && typeof e === 'object' ? (e as { code?: unknown }).code : undefined;
  if (typeof code !== 'string') return null;
  const kind = code.startsWith('SQLITE_FULL') || code === 'ENOSPC' || code === 'EDQUOT'
    ? 'full'
    : code.startsWith('SQLITE_IOERR') || code === 'EIO'
      ? 'io'
      : code.startsWith('SQLITE_READONLY') || code === 'EROFS'
        ? 'readonly'
        : null;
  if (!kind) return null;
  const why =
    kind === 'full'
      ? 'Le disque de l’espace est plein : libérez de la place, puis réessayez.'
      : kind === 'io'
        ? `${fsErrorMessage('EIO')} Réessayez une fois le support rétabli.`
        : 'Le dossier de l’espace est en lecture seule : vérifiez l’attribut « Lecture seule » et les droits sur le dossier, puis réessayez.';
  return { code: 'STORAGE', message: `L’opération n’a pas été enregistrée. ${why}`, details: { systemCode: code } };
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
