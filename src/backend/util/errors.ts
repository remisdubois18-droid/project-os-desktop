/**
 * Traduction d'une erreur pour la frontière de l'API (déplacée de `api/dispatcher.ts`, qui la réexporte ; relecture
 * croisée du 2026-10-16) : un module qui doit compléter le message d'une erreur quelconque (avertissement d'un dossier
 * de travail resté, imports) l'emploie sans dépendre de la couche API.
 */
import { PosError, type PosErrorData } from '../../core/contracts/errors';

/**
 * Erreur interne expurgée pour l'appelant (CH-80, constat C-5) : la frontière de l'API ne reçoit que le code système (`ENOENT`,
 * `ERR_SQLITE_ERROR`…) quand il existe. Le message natif (`ENOENT: … open 'C:\\…'`, erreur SQLite, pile…) n'est **pas** rendu ;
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

/** `PosError` gardée ; figée (`IMMUTABLE`) et valeur déjà utilisée (`CONFLICT`) traduites ; sinon `INTERNAL` expurgée. */
export function toErrorData(e: unknown): PosErrorData {
  if (PosError.is(e)) return e.toData();
  const message = e instanceof Error ? e.message : String(e);
  if (message.includes('IMMUTABLE')) {
    return { code: 'IMMUTABLE', message: 'Cette donnée est figée et ne peut pas être modifiée.', details: { message } };
  }
  if (message.includes('UNIQUE constraint failed')) {
    return { code: 'CONFLICT', message: 'Cette valeur est déjà utilisée.', details: { message } };
  }
  return internalErrorData(e, 'Erreur interne inattendue. L’opération n’a pas été enregistrée.');
}
